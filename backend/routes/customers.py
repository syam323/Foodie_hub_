from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity

from extensions import db
from models import User


customers_bp = Blueprint(
    "customers",
    __name__,
    url_prefix="/api/customers"
)


def get_current_customer():
    try:
        user_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return None

    customer = User.query.filter_by(
        id=user_id,
        role="customer",
        is_active=True
    ).first()

    if not customer:
        return None

    if get_jwt().get("role") != customer.role:
        return None

    return customer


def serialize_customer(user):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "address": user.address,
        "role": user.role,
        "created_at": (
            user.created_at.isoformat()
            if user.created_at else None
        )
    }


# CUSTOMER: VIEW OWN PROFILE
@customers_bp.route("/me", methods=["GET"])
@jwt_required()
def get_my_profile():

    customer = get_current_customer()

    if not customer:
        return jsonify({"message": "Customer account not found or inactive"}), 404

    return jsonify({
        "customer": serialize_customer(customer)
    }), 200


# CUSTOMER: UPDATE OWN PROFILE
@customers_bp.route("/me", methods=["PUT"])
@jwt_required()
def update_my_profile():

    customer = get_current_customer()

    if not customer:
        return jsonify({"message": "Customer account not found or inactive"}), 404

    data = request.get_json(silent=True) or {}

    allowed_fields = ["name", "phone", "address"]

    for field in allowed_fields:
        if field in data:
            value = data[field]

            if not isinstance(value, str) or not value.strip():
                return jsonify({
                    "message": f"{field} must be a non-empty string"
                }), 400

            if field == "name" and len(value.strip()) > 100:
                return jsonify({"message": "Name is too long"}), 400

            if field == "phone" and len(value.strip()) > 20:
                return jsonify({"message": "Phone number is too long"}), 400

            setattr(customer, field, value.strip())

    if not any(field in data for field in allowed_fields):
        return jsonify({"message": "No valid profile fields provided"}), 400

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not update customer profile"}), 500

    return jsonify({
        "message": "Profile updated successfully",
        "customer": serialize_customer(customer)
    }), 200
