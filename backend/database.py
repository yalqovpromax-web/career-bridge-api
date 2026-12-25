import os

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./career_bridge.db")
if SQLALCHEMY_DATABASE_URL.startswith("postgres://"):
    SQLALCHEMY_DATABASE_URL = "postgresql://" + SQLALCHEMY_DATABASE_URL.removeprefix(
        "postgres://"
    )

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False}
    if SQLALCHEMY_DATABASE_URL.startswith("sqlite:")
    else {},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables_and_migrate() -> None:
    Base.metadata.create_all(bind=engine)
    migrations = {
        "users": {
            "avatar_url": "VARCHAR(500)",
            "bio": "TEXT",
            "skills_json": "TEXT NOT NULL DEFAULT '[]'",
        },
        "applications": {
            "languages_json": "TEXT NOT NULL DEFAULT '[]'",
            "cover_letter": "TEXT NOT NULL DEFAULT ''",
            "attachment_url": "VARCHAR(500)",
            "attachment_name": "VARCHAR(255)",
        },
    }

    with engine.begin() as connection:
        for table_name, columns in migrations.items():
            existing_columns = {
                column["name"] for column in inspect(connection).get_columns(table_name)
            }
            for column_name, column_definition in columns.items():
                if column_name not in existing_columns:
                    connection.execute(
                        text(
                            f"ALTER TABLE {table_name} ADD COLUMN "
                            f"{column_name} {column_definition}"
                        )
                    )
