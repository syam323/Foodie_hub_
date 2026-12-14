
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import URL


# Backend directory
BASE_DIR = Path(__file__).resolve().parent

# Load environment variables from backend/.env
load_dotenv(BASE_DIR / ".env")


def required_env(name):
    value = os.getenv(name)

    if not value:
        raise RuntimeError(
            f"Missing required environment variable: {name}"
        )

    return value


class Config:

    # MySQL database configuration
    SQLALCHEMY_DATABASE_URI = URL.create(
        drivername="mysql+pymysql",
        username=required_env("DB_USER"),
        password=required_env("DB_PASSWORD"),
        host=required_env("DB_HOST"),
        port=int(os.getenv("DB_PORT", "3306")),
        database=required_env("DB_NAME"),
    )

    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # JWT configuration
    JWT_SECRET_KEY = required_env("JWT_SECRET_KEY")
    JWT_ACCESS_TOKEN_EXPIRES = 3600

    # Image upload configuration
    UPLOAD_FOLDER = str(
        BASE_DIR / "static" / "uploads"
    )

    # Maximum request size: 5 MB
    MAX_CONTENT_LENGTH = 5 * 1024 * 1024

