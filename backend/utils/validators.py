import re
from decimal import Decimal, InvalidOperation


EMAIL_REGEX = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


def valid_email(email):
    """Return True if email is a valid string within 120 characters."""
    return bool(
        isinstance(email, str)
        and len(email) <= 120
        and EMAIL_REGEX.fullmatch(email)
    )


def valid_password(password):
    """Return True if password is a string between 8 and 128 characters."""
    return isinstance(password, str) and 8 <= len(password) <= 128


def validate_price(value):
    """Parse a positive Decimal price or return None if invalid."""
    try:
        price = Decimal(str(value))
        if not price.is_finite() or price <= 0:
            raise InvalidOperation
        return price
    except (InvalidOperation, ValueError, TypeError):
        return None
