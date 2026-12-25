import hashlib
import hmac
import json
import os
from contextlib import asynccontextmanager
from typing import Literal, Optional

from dotenv import load_dotenv

load_dotenv()

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from database import SessionLocal, create_tables_and_migrate, get_db
from models import Application, Job, ProfileFile, User
from profiles import asset_for_url, router as profile_router
from seed import hash_password, seed_database
from security import create_access_token, get_current_user


def verify_password(password: str, stored_password: str) -> bool:
    try:
        scheme, salt, expected_digest = stored_password.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        actual_digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt), 310_000
        ).hex()
        return hmac.compare_digest(actual_digest, expected_digest)
    except (ValueError, TypeError):
        return False


@asynccontextmanager
async def lifespan(_: FastAPI):
    create_tables_and_migrate()
    from profiles import UPLOAD_DIR

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    with SessionLocal() as db:
        seed_database(db)
    yield


app = FastAPI(title="Career Bridge API", lifespan=lifespan)
cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "*").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(profile_router)


@app.get("/health")
def health_check():
    return {"status": "ok"}


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=128)
    role: Literal["student", "employer"]
    language: Optional[str] = None
    level: Optional[str] = None


class LoginRequest(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str


class JobCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    company_name: str = Field(min_length=2, max_length=150)
    category: Literal["Tarjima", "Turizm", "Ta'lim", "Boshqa"]
    language_required: str
    level_required: str
    salary: str
    description: str
    placement_fee: float = Field(ge=0)
    employer_id: int = Field(gt=0)


class ApplicationCreate(BaseModel):
    job_id: int = Field(gt=0)
    student_id: Optional[int] = Field(default=None, gt=0)
    message: str = Field(default="", max_length=5000)
    languages: list["LanguageLevel"] = Field(default_factory=list, max_length=20)
    cover_letter: str = Field(default="", max_length=5000)
    attachment_url: Optional[str] = Field(default=None, max_length=500)
    attachment_name: Optional[str] = Field(default=None, max_length=255)


class LanguageLevel(BaseModel):
    language: str = Field(min_length=1, max_length=80)
    level: str = Field(min_length=1, max_length=20)


ApplicationCreate.model_rebuild()


class ApplicationStatusUpdate(BaseModel):
    status: Literal["pending", "accepted", "rejected"]


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    role: str
    language: Optional[str]
    level: Optional[str]
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    skills_json: str = "[]"
    access_token: Optional[str] = None


class JobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    company_name: str
    category: str
    language_required: str
    level_required: str
    salary: str
    description: str
    placement_fee: float
    employer_id: int


class ApplicationResponse(BaseModel):
    id: int
    job_id: int
    student_id: int
    status: str
    message: str
    languages: list[LanguageLevel]
    cover_letter: str
    attachment_url: Optional[str]
    attachment_name: Optional[str]
    student_profile: dict


def auth_response(user: User) -> dict:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "language": user.language,
        "level": user.level,
        "avatar_url": user.avatar_url,
        "bio": user.bio,
        "skills_json": user.skills_json,
        "access_token": create_access_token(user.id),
    }


def application_response(application: Application, db: Session) -> dict:
    student = db.query(User).filter(User.id == application.student_id).first()
    profile_files = (
        db.query(ProfileFile)
        .filter(ProfileFile.user_id == application.student_id)
        .order_by(ProfileFile.uploaded_at.desc())
        .all()
    )
    try:
        languages = json.loads(application.languages_json or "[]")
        if not isinstance(languages, list):
            languages = []
    except json.JSONDecodeError:
        languages = []
    return {
        "id": application.id,
        "job_id": application.job_id,
        "student_id": application.student_id,
        "status": application.status,
        "message": application.message,
        "languages": languages,
        "cover_letter": application.cover_letter,
        "attachment_url": application.attachment_url,
        "attachment_name": application.attachment_name,
        "student_profile": {
            "id": student.id,
            "full_name": student.full_name,
            "email": student.email,
            "avatar_url": student.avatar_url,
            "bio": student.bio,
            "profile_files": [
                {
                    "id": item.id,
                    "title": item.title,
                    "file_url": item.file_url,
                    "file_type": item.file_type,
                    "uploaded_at": item.uploaded_at.isoformat(),
                }
                for item in profile_files
            ],
        }
        if student
        else None,
    }


@app.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Bu email avval ro‘yxatdan o‘tgan")

    user = User(
        full_name=payload.full_name,
        email=email,
        password=hash_password(payload.password),
        role=payload.role,
        language=payload.language,
        level=payload.level,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return auth_response(user)


@app.post("/login", response_model=UserResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if user is None or not verify_password(payload.password, user.password):
        raise HTTPException(status_code=401, detail="Email yoki parol noto‘g‘ri")
    return auth_response(user)


@app.get("/jobs", response_model=list[JobResponse])
def list_jobs(
    language: Optional[str] = Query(default=None),
    category: Optional[Literal["Tarjima", "Turizm", "Ta'lim", "Boshqa"]] = Query(
        default=None
    ),
    db: Session = Depends(get_db),
):
    query = db.query(Job)
    if language:
        query = query.filter(Job.language_required.ilike(f"%{language}%"))
    if category:
        query = query.filter(Job.category == category)
    return query.order_by(Job.id).all()


@app.post("/jobs", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
def create_job(
    payload: JobCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "employer" or payload.employer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Faqat ish beruvchi vakansiya qo‘sha oladi")
    employer = db.query(User).filter(User.id == payload.employer_id).first()
    if employer is None or employer.role != "employer":
        raise HTTPException(status_code=404, detail="Ish beruvchi topilmadi")
    job = Job(**payload.model_dump())
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


@app.post(
    "/applications",
    response_model=ApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_application(
    payload: ApplicationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "student":
        raise HTTPException(status_code=403, detail="Arizani faqat talaba yubora oladi")
    if payload.student_id is not None and payload.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Boshqa talaba nomidan ariza yuborib bo‘lmaydi")
    job = db.query(Job).filter(Job.id == payload.job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Vakansiya topilmadi")
    attachment_name = payload.attachment_name
    if payload.attachment_url:
        asset = asset_for_url(payload.attachment_url, current_user.id, db)
        attachment_name = attachment_name or asset.original_filename

    application = Application(
        job_id=payload.job_id,
        student_id=current_user.id,
        status="pending",
        message=payload.message or payload.cover_letter,
        languages_json=json.dumps(
            [language.model_dump() for language in payload.languages],
            ensure_ascii=False,
        ),
        cover_letter=payload.cover_letter,
        attachment_url=payload.attachment_url,
        attachment_name=attachment_name,
    )
    db.add(application)
    db.commit()
    db.refresh(application)
    return application_response(application, db)


@app.get("/applications", response_model=list[ApplicationResponse])
def list_applications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Application).join(Job, Application.job_id == Job.id)
    if current_user.role == "student":
        query = query.filter(Application.student_id == current_user.id)
    elif current_user.role == "employer":
        query = query.filter(Job.employer_id == current_user.id)
    return [
        application_response(application, db)
        for application in query.order_by(Application.id.desc()).all()
    ]


@app.patch("/applications/{application_id}/status", response_model=ApplicationResponse)
def update_application_status(
    application_id: int,
    payload: ApplicationStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    application = (
        db.query(Application).filter(Application.id == application_id).first()
    )
    if application is None:
        raise HTTPException(status_code=404, detail="Ariza topilmadi")
    job = db.query(Job).filter(Job.id == application.job_id).first()
    if current_user.role != "admin" and (
        current_user.role != "employer" or job.employer_id != current_user.id
    ):
        raise HTTPException(status_code=403, detail="Ushbu arizani boshqarish huquqi yo‘q")
    application.status = payload.status
    db.commit()
    db.refresh(application)
    return application_response(application, db)


@app.get("/stats")
def get_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Statistikani faqat admin ko‘ra oladi")
    student_count = db.query(User).filter(User.role == "student").count()
    job_count = db.query(Job).count()
    application_rows = (
        db.query(Application, Job)
        .join(Job, Application.job_id == Job.id)
        .all()
    )
    pending_revenue = 0.0
    accepted_revenue = 0.0
    matched_percentages = []
    companies: dict[str, dict] = {}
    level_order = {"A1": 1, "A2": 2, "B1": 3, "B2": 4, "C1": 5, "C2": 6}
    for company_name, in db.query(Job.company_name).distinct().all():
        companies[company_name] = {
            "company_name": company_name,
            "accepted_applications": 0,
            "accepted_revenue": 0.0,
            "pending_revenue": 0.0,
        }

    def normalized_language(value: str) -> str:
        return " ".join(str(value or "").lower().replace(" tili", "").split())

    for application, job in application_rows:
        company = companies[job.company_name]
        if application.status == "accepted":
            accepted_revenue += job.placement_fee
            company["accepted_applications"] += 1
            company["accepted_revenue"] += job.placement_fee
        elif application.status == "pending":
            pending_revenue += job.placement_fee
            company["pending_revenue"] += job.placement_fee

        try:
            languages = json.loads(application.languages_json or "[]")
        except json.JSONDecodeError:
            languages = []
        if not languages:
            student = db.query(User).filter(User.id == application.student_id).first()
            if student and student.language:
                languages = [{"language": student.language, "level": student.level or ""}]
        matching_languages = [
            item
            for item in languages
            if isinstance(item, dict)
            and normalized_language(item.get("language", ""))
            == normalized_language(job.language_required)
        ]
        language_match = bool(matching_languages)
        required_level = level_order.get(job.level_required.upper(), 0)
        level_match = any(
            level_order.get(str(item.get("level") or "").upper(), 0) >= required_level
            for item in matching_languages
        )
        matched_percentages.append((int(language_match) + int(level_match)) * 50)

    company_revenue = [
        {
            **values,
            "total_revenue": values["accepted_revenue"] + values["pending_revenue"],
        }
        for values in companies.values()
    ]
    company_revenue.sort(key=lambda item: item["accepted_revenue"], reverse=True)
    accepted_count = sum(
        1 for application, _ in application_rows if application.status == "accepted"
    )
    return {
        "students": student_count,
        "jobs": job_count,
        "accepted_applications": accepted_count,
        "placement_fee_revenue": accepted_revenue,
        "pending_revenue": pending_revenue,
        "accepted_revenue": accepted_revenue,
        "avg_match_rate": round(
            sum(matched_percentages) / len(matched_percentages), 1
        )
        if matched_percentages
        else 0,
        "company_revenue": company_revenue,
    }
