import io
import json
import os
import re
import uuid
import zipfile
from pathlib import Path
from typing import Optional
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from supabase import create_client

from database import get_db
from models import Application, Job, ProfileFile, UploadedAsset, User
from security import get_current_user

router = APIRouter()
UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"
MAX_UPLOAD_SIZE = 10 * 1024 * 1024
ALLOWED_TYPES = {
    ".pdf": ("application/pdf", "PDF hujjati"),
    ".docx": (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Word hujjati",
    ),
    ".png": ("image/png", "PNG rasm"),
    ".jpg": ("image/jpeg", "JPG rasm"),
    ".jpeg": ("image/jpeg", "JPG rasm"),
}
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "")
SUPABASE_BUCKET = "uploads"


class ProfileUpdate(BaseModel):
    avatar_url: Optional[str] = None
    bio: Optional[str] = Field(default=None, max_length=2000)
    skills: Optional[list[str]] = None
    language: Optional[str] = Field(default=None, max_length=80)
    level: Optional[str] = Field(default=None, max_length=20)


class ProfileFileCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    file_url: str = Field(min_length=1, max_length=500)


def parse_json_list(value: Optional[str]) -> list:
    try:
        result = json.loads(value or "[]")
        return result if isinstance(result, list) else []
    except (TypeError, json.JSONDecodeError):
        return []


def profile_response(user: User, db: Session) -> dict:
    files = (
        db.query(ProfileFile)
        .filter(ProfileFile.user_id == user.id)
        .order_by(ProfileFile.uploaded_at.desc(), ProfileFile.id.desc())
        .all()
    )
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "language": user.language,
        "level": user.level,
        "avatar_url": user.avatar_url,
        "bio": user.bio,
        "skills": parse_json_list(user.skills_json),
        "profile_files": [
            {
                "id": item.id,
                "title": item.title,
                "file_url": item.file_url,
                "file_type": item.file_type,
                "uploaded_at": item.uploaded_at.isoformat(),
            }
            for item in files
        ],
    }


def _validate_content(extension: str, content: bytes) -> None:
    valid = False
    if extension == ".pdf":
        valid = content.startswith(b"%PDF-")
    elif extension in {".jpg", ".jpeg"}:
        valid = content.startswith(b"\xff\xd8\xff")
    elif extension == ".png":
        valid = content.startswith(b"\x89PNG\r\n\x1a\n")
    elif extension == ".docx":
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                names = set(archive.namelist())
                valid = {
                    "[Content_Types].xml",
                    "word/document.xml",
                }.issubset(names)
        except (OSError, zipfile.BadZipFile):
            valid = False
    if not valid:
        raise HTTPException(
            status_code=400,
            detail="Fayl mazmuni tanlangan formatga mos kelmaydi",
        )


def _storage_bucket():
    if not SUPABASE_URL or not SUPABASE_KEY:
        return None
    return create_client(SUPABASE_URL, SUPABASE_KEY).storage.from_(SUPABASE_BUCKET)


def _asset_filename(url: str) -> Optional[str]:
    local_match = re.fullmatch(
        r"/uploads/([a-f0-9]{32}\.(?:pdf|docx|png|jpg|jpeg))", url
    )
    if local_match:
        return local_match.group(1)

    if SUPABASE_URL:
        base = urlsplit(SUPABASE_URL)
        parsed = urlsplit(url)
        public_prefix = (
            f"{base.path.rstrip('/')}/storage/v1/object/public/{SUPABASE_BUCKET}/"
        )
        if (
            parsed.scheme == base.scheme
            and parsed.netloc == base.netloc
            and parsed.path.startswith(public_prefix)
            and not parsed.query
            and not parsed.fragment
        ):
            filename = parsed.path[len(public_prefix):]
            if re.fullmatch(r"[a-f0-9]{32}\.(?:pdf|docx|png|jpg|jpeg)", filename):
                return filename
    return None


def asset_for_url(url: str, owner_id: int, db: Session) -> UploadedAsset:
    filename = _asset_filename(url)
    if not filename:
        raise HTTPException(status_code=400, detail="Fayl manzili noto‘g‘ri")
    asset = (
        db.query(UploadedAsset)
        .filter(
            UploadedAsset.filename == filename,
            UploadedAsset.owner_id == owner_id,
        )
        .first()
    )
    if asset is None:
        raise HTTPException(status_code=404, detail="Fayl topilmadi")
    return asset


def _remove_asset_if_unused(asset: UploadedAsset, db: Session) -> None:
    storage = _storage_bucket()
    urls = [f"/uploads/{asset.filename}"]
    if storage:
        urls.append(storage.get_public_url(asset.filename))
    referenced = (
        db.query(User.id).filter(User.avatar_url.in_(urls)).first()
        or db.query(ProfileFile.id).filter(ProfileFile.file_url.in_(urls)).first()
        or db.query(Application.id)
        .filter(Application.attachment_url.in_(urls))
        .first()
    )
    if not referenced:
        local_file = UPLOAD_DIR / asset.filename
        if local_file.is_file():
            os.remove(local_file)
        elif storage:
            storage.remove([asset.filename])
        db.delete(asset)


@router.post("/upload", status_code=201)
async def upload_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    original_name = Path((file.filename or "").replace("\\", "/")).name
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Faqat PDF, DOCX, PNG va JPG fayllariga ruxsat beriladi",
        )

    content = await file.read(MAX_UPLOAD_SIZE + 1)
    if not content:
        raise HTTPException(status_code=400, detail="Bo‘sh fayl yuklab bo‘lmaydi")
    if len(content) > MAX_UPLOAD_SIZE:
        raise HTTPException(status_code=413, detail="Fayl hajmi 10 MB dan oshmasligi kerak")
    _validate_content(extension, content)

    filename = f"{uuid.uuid4().hex}{extension}"
    storage = _storage_bucket()
    if storage:
        storage.upload(
            filename,
            content,
            {"content-type": ALLOWED_TYPES[extension][0], "upsert": "false"},
        )
        file_url = storage.get_public_url(filename)
    else:
        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        try:
            with (UPLOAD_DIR / filename).open("xb") as saved_file:
                saved_file.write(content)
        except OSError as exc:
            raise HTTPException(status_code=500, detail="Faylni saqlab bo‘lmadi") from exc
        file_url = f"/uploads/{filename}"

    safe_original_name = "".join(
        character for character in original_name if character.isprintable()
    )[:255]
    mime_type, file_type = ALLOWED_TYPES[extension]
    asset = UploadedAsset(
        owner_id=current_user.id,
        filename=filename,
        original_filename=safe_original_name or f"fayl{extension}",
        content_type=mime_type,
        size=len(content),
    )
    db.add(asset)
    db.commit()
    return {
        "file_url": file_url,
        "original_filename": asset.original_filename,
        "file_type": file_type,
        "size": len(content),
    }


@router.get("/uploads/{filename}")
def download_upload(
    filename: str,
    inline: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not re.fullmatch(r"[a-f0-9]{32}\.(?:pdf|docx|png|jpg|jpeg)", filename):
        raise HTTPException(status_code=404, detail="Fayl topilmadi")
    asset = db.query(UploadedAsset).filter(UploadedAsset.filename == filename).first()
    local_file = UPLOAD_DIR / filename
    storage = None if local_file.is_file() else _storage_bucket()
    if asset is None or (not local_file.is_file() and storage is None):
        raise HTTPException(status_code=404, detail="Fayl topilmadi")

    permitted = current_user.role == "admin" or asset.owner_id == current_user.id
    if not permitted:
        permitted = (
            db.query(Application.id)
            .join(Job, Application.job_id == Job.id)
            .filter(
                Application.student_id == asset.owner_id,
                Job.employer_id == current_user.id,
            )
            .first()
            is not None
        )
    if not permitted:
        raise HTTPException(status_code=403, detail="Ushbu faylga ruxsatingiz yo‘q")

    if not local_file.is_file():
        return RedirectResponse(storage.get_public_url(filename))

    inline_type = asset.content_type.startswith("image/") or asset.content_type == "application/pdf"
    return FileResponse(
        local_file,
        media_type=asset.content_type,
        filename=asset.original_filename,
        content_disposition_type="inline" if inline and inline_type else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get("/users/me")
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return profile_response(current_user, db)


@router.patch("/users/me")
def update_my_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fields = payload.model_fields_set
    if "avatar_url" in fields:
        if payload.avatar_url is None:
            current_user.avatar_url = None
        else:
            asset = asset_for_url(payload.avatar_url, current_user.id, db)
            if not asset.content_type.startswith("image/"):
                raise HTTPException(status_code=400, detail="Avatar faqat rasm bo‘lishi mumkin")
            current_user.avatar_url = payload.avatar_url
    if "bio" in fields:
        current_user.bio = payload.bio
    if "language" in fields:
        current_user.language = payload.language
    if "level" in fields:
        current_user.level = payload.level
    if payload.skills is not None:
        current_user.skills_json = json.dumps(payload.skills, ensure_ascii=False)
    db.commit()
    db.refresh(current_user)
    return profile_response(current_user, db)


@router.post("/users/me/files", status_code=201)
def add_profile_file(
    payload: ProfileFileCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    asset = asset_for_url(payload.file_url, current_user.id, db)
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail="Fayl nomi bo‘sh bo‘lmasligi kerak")
    item = ProfileFile(
        user_id=current_user.id,
        title=title,
        file_url=payload.file_url,
        file_type=Path(asset.filename).suffix.lstrip(".").upper(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return {
        "id": item.id,
        "title": item.title,
        "file_url": item.file_url,
        "file_type": item.file_type,
        "uploaded_at": item.uploaded_at.isoformat(),
    }


@router.delete("/users/me/files/{file_id}", status_code=204)
def delete_profile_file(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(ProfileFile)
        .filter(ProfileFile.id == file_id, ProfileFile.user_id == current_user.id)
        .first()
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Profil fayli topilmadi")
    asset = (
        db.query(UploadedAsset)
        .filter(UploadedAsset.filename == _asset_filename(item.file_url))
        .first()
    )
    db.delete(item)
    db.flush()
    if asset:
        _remove_asset_if_unused(asset, db)
    db.commit()
    return None
