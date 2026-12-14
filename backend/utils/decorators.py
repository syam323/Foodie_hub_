from functools import wraps

from flask import jsonify
from flask_jwt_extended import get_jwt, get_jwt_identity, jwt_required

from extensions import db
from models import User


def current_user_id():
    """Safely parse the integer user ID from the JWT identity."""
    try:
        return int(get_jwt_identity())
    except (TypeError, ValueError):
        return None


def get_active_user(required_role=None):
    """Return the active User matching the JWT identity and optional role."""
    user_id = current_user_id()
    if user_id is None:
        return None

    user = db.session.get(User, user_id)
    if not user or not user.is_active:
        return None

    token_role = get_jwt().get("role")
    if token_role != user.role:
        return None

    if required_role and user.role != required_role:
        return None

    return user


def role_required(*allowed_roles):
    """Decorator enforcing JWT auth, active status, and role membership."""
    def decorator(function):
        @wraps(function)
        @jwt_required()
        def wrapper(*args, **kwargs):
            user_id = current_user_id()
            if user_id is None:
                return jsonify({"message": "Invalid user identity"}), 401

            user = db.session.get(User, user_id)
            if not user or not user.is_active:
                return jsonify({"message": "Account is inactive or not found"}), 403

            token_role = get_jwt().get("role")
            if token_role != user.role:
                return jsonify({
                    "message": "Your role has changed. Please log in again."
                }), 401

            if user.role not in allowed_roles:
                return jsonify({"message": "Access denied"}), 403

            return function(*args, **kwargs)

        return wrapper
    return decorator
