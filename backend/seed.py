import hashlib
import os
import secrets

from sqlalchemy.orm import Session

from models import Job, User


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt), 310_000
    ).hex()
    return f"pbkdf2_sha256${salt}${digest}"


def seed_database(db: Session) -> None:
    if db.query(User.id).first() is not None or db.query(Job.id).first() is not None:
        return

    users = [
        User(
            full_name="Platforma administratori",
            email="admin@careerbridge.uz",
            password=hash_password(os.getenv("CAREER_BRIDGE_SEED_PASSWORD", "Admin123!")),
            role="admin",
            language="O‘zbek",
            level="C2",
        ),
        User(
            full_name="Madina Karimova",
            email="madina@student.uz",
            password=hash_password("Talaba123!"),
            role="student",
            language="Ingliz tili",
            level="B2",
        ),
        User(
            full_name="Jasur Rahimov",
            email="jasur@student.uz",
            password=hash_password("Talaba123!"),
            role="student",
            language="Rus tili",
            level="B1",
        ),
        User(
            full_name="Dilnoza Ismoilova",
            email="hr@zamintravel.uz",
            password=hash_password("Ish123!"),
            role="employer",
            language=None,
            level=None,
        ),
        User(
            full_name="Azizbek Tursunov",
            email="jobs@lingua.uz",
            password=hash_password("Ish123!"),
            role="employer",
            language=None,
            level=None,
        ),
        User(
            full_name="Malika Sobirova",
            email="career@bilim.uz",
            password=hash_password("Ish123!"),
            role="employer",
            language=None,
            level=None,
        ),
    ]
    db.add_all(users)
    db.flush()

    employers = {user.email: user.id for user in users if user.role == "employer"}
    jobs = [
        Job(
            title="Ingliz tilidan tarjimon",
            company_name="Lingua Tarjima Markazi",
            category="Tarjima",
            language_required="Ingliz tili",
            level_required="B2",
            salary="4 000 000 – 6 000 000 so‘m",
            description="Shartnomalar va mijozlar uchun hujjatlarni ingliz tilidan o‘zbek tiliga tarjima qilish.",
            placement_fee=350000,
            employer_id=employers["jobs@lingua.uz"],
        ),
        Job(
            title="Rus tilidan tarjimon yordamchisi",
            company_name="Lingua Tarjima Markazi",
            category="Tarjima",
            language_required="Rus tili",
            level_required="B1",
            salary="3 500 000 – 5 000 000 so‘m",
            description="Tahririyat jamoasiga yozma tarjima va matnlarni tekshirishda ko‘maklashish.",
            placement_fee=300000,
            employer_id=employers["jobs@lingua.uz"],
        ),
        Job(
            title="Sayyohlar uchun gid",
            company_name="Zamin Travel",
            category="Turizm",
            language_required="Ingliz tili",
            level_required="B2",
            salary="Kuniga 250 000 so‘mdan",
            description="Samarqand va Buxoro bo‘ylab xorijiy sayyohlar uchun tarixiy sayohatlar o‘tkazish.",
            placement_fee=400000,
            employer_id=employers["hr@zamintravel.uz"],
        ),
        Job(
            title="Mehmonxona resepsheni xodimi",
            company_name="Zamin Travel",
            category="Turizm",
            language_required="Rus tili",
            level_required="B1",
            salary="4 500 000 so‘m",
            description="Mehmonlarni kutib olish, ro‘yxatdan o‘tkazish va sayohatlari bo‘yicha ma’lumot berish.",
            placement_fee=350000,
            employer_id=employers["hr@zamintravel.uz"],
        ),
        Job(
            title="Ingliz tili o‘qituvchisi",
            company_name="Bilim Ta’lim Markazi",
            category="Ta'lim",
            language_required="Ingliz tili",
            level_required="C1",
            salary="6 000 000 – 8 000 000 so‘m",
            description="Boshlang‘ich va o‘rta darajadagi talabalar uchun interaktiv darslar tashkil etish.",
            placement_fee=500000,
            employer_id=employers["career@bilim.uz"],
        ),
        Job(
            title="O‘quv kursi koordinatori",
            company_name="Bilim Ta’lim Markazi",
            category="Ta'lim",
            language_required="O‘zbek tili",
            level_required="B2",
            salary="4 000 000 – 5 500 000 so‘m",
            description="Dars jadvalini yuritish va talabalar bilan kundalik aloqani tashkil qilish.",
            placement_fee=300000,
            employer_id=employers["career@bilim.uz"],
        ),
        Job(
            title="Mehmonlar bilan ishlash bo‘yicha mutaxassis",
            company_name="Zamin Travel",
            category="Boshqa",
            language_required="Ingliz tili",
            level_required="B1",
            salary="4 200 000 so‘m",
            description="Mijozlarning savollariga javob berish va xizmatlar bo‘yicha maslahat berish.",
            placement_fee=300000,
            employer_id=employers["hr@zamintravel.uz"],
        ),
        Job(
            title="Kontent muharriri",
            company_name="Lingua Tarjima Markazi",
            category="Boshqa",
            language_required="Rus tili",
            level_required="B2",
            salary="5 000 000 so‘mdan",
            description="Ta’lim va sayohat mavzularidagi o‘zbekcha hamda ruscha matnlarni tahrirlash.",
            placement_fee=400000,
            employer_id=employers["jobs@lingua.uz"],
        ),
    ]
    db.add_all(jobs)
    db.commit()
