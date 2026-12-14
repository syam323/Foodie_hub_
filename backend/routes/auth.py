
from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token, jwt_required

from extensions import db
from models import User, Restaurant
from services.order_services import publish_event
from utils.decorators import get_active_user
from utils.validators import valid_email, valid_password

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def user_response(user):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "address": user.address,
        "role": user.role
    }


def create_user_token(user):
    return create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role}
    )


# CUSTOMER REGISTRATION
@auth_bp.route("/register", methods=["POST"])
def register_customer():
    data = request.get_json(silent=True) or {}

    name = data.get("name")
    email = data.get("email")
    password = data.get("password")
    phone = data.get("phone")
    address = data.get("address")

    if not all(
        isinstance(value, str) and value.strip()
        for value in [name, email, password, phone, address]
    ):
        return jsonify({"message": "All customer fields are required"}), 400

    name = name.strip()
    email = email.strip().lower()
    phone = phone.strip()
    address = address.strip()

    if not valid_email(email):
        return jsonify({"message": "Enter a valid email address"}), 400

    if not valid_password(password):
        return jsonify({
            "message": "Password must contain 8 to 128 characters"
        }), 400

    if len(name) > 100 or len(phone) > 20 or len(address) > 5000:
        return jsonify({"message": "One or more fields exceed the allowed length"}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"message": "Email already registered"}), 409

    user = User(
        name=name,
        email=email,
        phone=phone,
        address=address,
        role="customer"
    )
    user.set_password(password)

    try:
        db.session.add(user)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Registration failed"}), 500

    return jsonify({
        "message": "Customer registration successful",
        "user": user_response(user)
    }), 201


# RESTAURANT OWNER REGISTRATION
@auth_bp.route("/register/restaurant", methods=["POST"])
def register_restaurant():
    data = request.get_json(silent=True) or {}

    owner_name = data.get("owner_name")
    email = data.get("email")
    password = data.get("password")
    phone = data.get("phone")
    address = data.get("address")
    restaurant_name = data.get("restaurant_name")
    description = data.get("description", "")
    restaurant_email = data.get("restaurant_email", email)

    required = [
        owner_name, email, password, phone,
        address, restaurant_name
    ]

    if not all(
        isinstance(value, str) and value.strip()
        for value in required
    ):
        return jsonify({
            "message": "Owner name, email, password, phone, address and restaurant name are required"
        }), 400

    if not isinstance(description, str) or not isinstance(restaurant_email, str):
        return jsonify({"message": "Invalid restaurant details"}), 400

    owner_name = owner_name.strip()
    email = email.strip().lower()
    phone = phone.strip()
    address = address.strip()
    restaurant_name = restaurant_name.strip()
    description = description.strip()
    restaurant_email = restaurant_email.strip().lower()

    if not valid_email(email) or not valid_email(restaurant_email):
        return jsonify({"message": "Enter valid email addresses"}), 400

    if not valid_password(password):
        return jsonify({
            "message": "Password must contain 8 to 128 characters"
        }), 400

    if (
        len(owner_name) > 100
        or len(phone) > 20
        or len(restaurant_name) > 150
        or len(restaurant_email) > 120
        or len(address) > 5000
    ):
        return jsonify({"message": "One or more fields exceed the allowed length"}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"message": "Email already registered"}), 409

    owner = User(
        name=owner_name,
        email=email,
        phone=phone,
        address=address,
        role="restaurant_owner"
    )
    owner.set_password(password)

    restaurant = Restaurant(
        owner=owner,
        name=restaurant_name,
        description=description,
        phone=phone,
        email=restaurant_email,
        address=address,
        approval_status="pending",
        is_open=False
    )

    try:
        db.session.add(owner)
        db.session.add(restaurant)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Restaurant registration failed"}), 500

    publish_event(
        "restaurant_registered",
        {
            "restaurant_id": restaurant.id,
            "name": restaurant.name,
            "approval_status": restaurant.approval_status,
        },
        include_admins=True,
    )

    return jsonify({
        "message": "Restaurant registration submitted. Waiting for admin approval.",
        "user": user_response(owner),
        "restaurant": {
            "id": restaurant.id,
            "name": restaurant.name,
            "approval_status": restaurant.approval_status
        }
    }), 201


# CURRENT AUTHENTICATED USER PROFILE
@auth_bp.route("/me", methods=["GET"])
@jwt_required()
def get_me():
    user = get_active_user()
    if not user:
        return jsonify({"message": "Session is invalid or account is inactive"}), 401

    payload = {"user": user_response(user)}
    if user.role == "restaurant_owner":
        restaurant = Restaurant.query.filter_by(
            owner_id=user.id
        ).order_by(Restaurant.id.desc()).first()
        if restaurant:
            payload["restaurant"] = {
                "id": restaurant.id,
                "name": restaurant.name,
                "approval_status": restaurant.approval_status,
                "is_open": restaurant.is_open,
                "image_url": restaurant.image_url,
            }
    return jsonify(payload), 200


# LOGIN — CUSTOMER, RESTAURANT OWNER AND ADMIN
@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}

    email = data.get("email")
    password = data.get("password")

    if not isinstance(email, str) or not isinstance(password, str):
        return jsonify({
            "message": "Email and password are required"
        }), 400

    email = email.strip().lower()

    if not email or not password:
        return jsonify({
            "message": "Email and password are required"
        }), 400

    user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(password):
        return jsonify({"message": "Invalid email or password"}), 401

    if not user.is_active:
        return jsonify({"message": "Your account has been disabled"}), 403

    if user.role not in ["customer", "restaurant_owner", "admin"]:
        return jsonify({"message": "Account role is invalid"}), 403

    response = {
        "message": "Login successful",
        "access_token": create_user_token(user),
        "user": user_response(user)
    }

    if user.role == "restaurant_owner":
        restaurant = Restaurant.query.filter_by(
            owner_id=user.id
        ).order_by(Restaurant.id.desc()).first()

        if not restaurant:
            return jsonify({"message": "Restaurant profile not found"}), 403

        response["restaurant"] = {
            "id": restaurant.id,
            "name": restaurant.name,
            "approval_status": restaurant.approval_status,
            "is_open": restaurant.is_open
        }

    return jsonify(response), 200

