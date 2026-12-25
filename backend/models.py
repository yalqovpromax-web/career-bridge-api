from datetime import datetime

from sqlalchemy import CheckConstraint, Column, DateTime, Float, ForeignKey, Integer, String, Text

from database import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('student', 'employer', 'admin')", name="valid_user_role"),
    )

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password = Column(String(256), nullable=False)
    role = Column(String(20), nullable=False)
    language = Column(String(80), nullable=True)
    level = Column(String(80), nullable=True)
    avatar_url = Column(String(500), nullable=True)
    bio = Column(Text, nullable=True)
    skills_json = Column(Text, nullable=False, default="[]")


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (
        CheckConstraint(
            "category IN ('Tarjima', 'Turizm', 'Ta''lim', 'Boshqa')",
            name="valid_job_category",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    company_name = Column(String(150), nullable=False)
    category = Column(String(30), nullable=False)
    language_required = Column(String(80), nullable=False)
    level_required = Column(String(80), nullable=False)
    salary = Column(String(100), nullable=False)
    description = Column(Text, nullable=False)
    placement_fee = Column(Float, nullable=False, default=0)
    employer_id = Column(Integer, ForeignKey("users.id"), nullable=False)


class Application(Base):
    __tablename__ = "applications"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected')",
            name="valid_application_status",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    message = Column(Text, nullable=False, default="")
    languages_json = Column(Text, nullable=False, default="[]")
    cover_letter = Column(Text, nullable=False, default="")
    attachment_url = Column(String(500), nullable=True)
    attachment_name = Column(String(255), nullable=True)


class ProfileFile(Base):
    __tablename__ = "profile_files"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    file_url = Column(String(500), nullable=False)
    file_type = Column(String(30), nullable=False)
    uploaded_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class UploadedAsset(Base):
    __tablename__ = "uploaded_assets"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    filename = Column(String(80), unique=True, nullable=False, index=True)
    original_filename = Column(String(255), nullable=False)
    content_type = Column(String(120), nullable=False)
    size = Column(Integer, nullable=False)
    uploaded_at = Column(DateTime, nullable=False, default=datetime.utcnow)
