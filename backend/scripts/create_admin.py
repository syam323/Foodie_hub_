
import os
import sys
import re

sys.path.insert(
    0,
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

from app import app
from extensions import db
from models import User


def valid_email(email):
    return bool(
        re.fullmatch(
            r"[^@\s]+@[^@\s]+\.[^@\s]+",
            email
        )
    )


def valid_password(password):
    return (
        len(password) >= 12
        and any(c.isupper() for c in password)
        and any(c.islower() for c in password)
        and any(c.isdigit() for c in password)
        and any(not c.isalnum() for c in password)
    )


with app.app_context():

    email = os.getenv("ADMIN_EMAIL", "").strip().lower()
    password = os.getenv("ADMIN_PASSWORD", "")
    name = os.getenv("ADMIN_NAME", "FoodieHub Admin").strip()

    if not valid_email(email):
        raise SystemExit("Provide a valid ADMIN_EMAIL.")

    if not valid_password(password):
        raise SystemExit(
            "ADMIN_PASSWORD must contain at least 12 characters, "
            "uppercase, lowercase, a number and a special character."
        )

    if not name:
        raise SystemExit("ADMIN_NAME cannot be empty.")

    existing_user = User.query.filter_by(email=email).first()

    if existing_user:

        if existing_user.role != "admin":
            raise SystemExit(
                "This email belongs to a non-admin account. "
                "Use a separate email for the administrator."
            )

        existing_user.name = name
        existing_user.set_password(password)

        print("Existing administrator password updated.")

    else:

        admin = User(
            name=name,
            email=email,
            role="admin",
            is_active=True
        )

        admin.set_password(password)

        db.session.add(admin)

        print("Administrator account created.")

    try:
        db.session.commit()

    except Exception:
        db.session.rollback()
        raise

    print("Admin setup completed.")
