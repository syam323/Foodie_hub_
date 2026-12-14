
from pathlib import Path

from flask import Blueprint, jsonify, request, current_app
from flask_jwt_extended import jwt_required
from sqlalchemy import select

from extensions import db
from models import Order, OrderItem, Payment, User, Food, Restaurant
from services.order_services import publish_event
from utils.decorators import get_active_user

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def admin_required():
    return get_active_user("admin")


def restaurant_data(restaurant):
    return {
        "id": restaurant.id,
        "owner_id": restaurant.owner_id,
        "name": restaurant.name,
        "description": restaurant.description,
        "phone": restaurant.phone,
        "email": restaurant.email,
        "address": restaurant.address,
        "image_url": restaurant.image_url,
        "approval_status": restaurant.approval_status,
        "is_open": restaurant.is_open,
        "created_at": (
            restaurant.created_at.isoformat()
            if restaurant.created_at else None
        )
    }


# VIEW ALL CUSTOMER ORDERS
@admin_bp.route("/orders", methods=["GET"])
@jwt_required()
def get_all_orders():
    if not admin_required():
        return jsonify({"message": "Admin access required"}), 403

    orders = db.session.execute(
        select(Order, User, Restaurant)
        .join(User, Order.user_id == User.id)
        .join(Restaurant, Order.restaurant_id == Restaurant.id)
        .order_by(Order.created_at.desc())
    ).all()

    result = []

    for order, user, restaurant in orders:
        items = db.session.execute(
            select(OrderItem, Food)
            .join(Food, OrderItem.food_id == Food.id)
            .where(OrderItem.order_id == order.id)
        ).all()

        result.append({
            "id": order.id,
            "customer_name": user.name,
            "customer_email": user.email,
            "customer_phone": order.customer_phone,
            "delivery_address": order.delivery_address,
            "restaurant_id": order.restaurant_id,
            "restaurant_name": restaurant.name,
            "total_amount": str(order.total_amount),
            "status": order.status,
            "payment_method": order.payment_method,
            "payment_status": order.payment_status,
            "created_at": (
                order.created_at.isoformat()
                if order.created_at else None
            ),
            "items": [
                {
                    "food_id": food.id,
                    "food_name": food.name,
                    "quantity": item.quantity,
                    "unit_price": str(item.unit_price)
                }
                for item, food in items
            ]
        })

    return jsonify({"orders": result}), 200


# VIEW ALL CUSTOMERS AND RESTAURANT OWNERS
@admin_bp.route("/users", methods=["GET"])
@jwt_required()
def get_all_users():
    if not admin_required():
        return jsonify({"message": "Admin access required"}), 403

    users = User.query.filter(
        User.role.in_(["customer", "restaurant_owner"])
    ).order_by(User.created_at.desc()).all()

    return jsonify({
        "users": [
            {
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "phone": user.phone,
                "role": user.role,
                "is_active": user.is_active,
                "created_at": (
                    user.created_at.isoformat()
                    if user.created_at else None
                )
            }
            for user in users
        ]
    }), 200


# ENABLE OR DISABLE A CUSTOMER OR RESTAURANT OWNER
@admin_bp.route("/users/<int:user_id>/status", methods=["PATCH"])
@jwt_required()
def update_user_status(user_id):
    if not admin_required():
        return jsonify({"message": "Admin access required"}), 403

    user = db.session.get(User, user_id)

    if not user or user.role not in ["customer", "restaurant_owner"]:
        return jsonify({"message": "User not found"}), 404

    # Do not allow disabling an account while preserving its access.
    from flask import request
    data = request.get_json(silent=True) or {}

    if not isinstance(data.get("is_active"), bool):
        return jsonify({
            "message": "is_active must be true or false"
        }), 400

    user.is_active = data["is_active"]

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not update user status"}), 500

    publish_event(
        "user_updated",
        {"user_id": user.id, "is_active": user.is_active},
        user_id=user.id,
        include_admins=True,
    )

    return jsonify({
        "message": "User status updated",
        "user_id": user.id,
        "is_active": user.is_active
    }), 200


# VIEW ALL RESTAURANTS
@admin_bp.route("/restaurants", methods=["GET"])
@jwt_required()
def get_all_restaurants():
    if not admin_required():
        return jsonify({"message": "Admin access required"}), 403

    restaurants = Restaurant.query.order_by(
        Restaurant.created_at.desc()
    ).all()

    return jsonify({
        "restaurants": [restaurant_data(r) for r in restaurants]
    }), 200


# VIEW PENDING RESTAURANT APPLICATIONS
@admin_bp.route("/restaurants/pending", methods=["GET"])
@jwt_required()
def get_pending_restaurants():
    if not admin_required():
        return jsonify({"message": "Admin access required"}), 403

    restaurants = Restaurant.query.filter_by(
        approval_status="pending"
    ).order_by(Restaurant.created_at.asc()).all()

    return jsonify({
        "restaurants": [restaurant_data(r) for r in restaurants]
    }), 200


# APPROVE RESTAURANT
@admin_bp.route("/restaurants/<int:restaurant_id>/approve", methods=["POST"])
@jwt_required()
def approve_restaurant(restaurant_id):
    if not admin_required():
        return jsonify({"message": "Admin access required"}), 403

    restaurant = db.session.get(Restaurant, restaurant_id)

    if not restaurant:
        return jsonify({"message": "Restaurant not found"}), 404

    if restaurant.approval_status not in ["pending", "rejected", "suspended"]:
        return jsonify({"message": "Restaurant is already approved"}), 400

    restaurant.approval_status = "approved"
    restaurant.is_open = False

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not approve restaurant"}), 500

    payload = restaurant_data(restaurant)
    publish_event(
        "restaurant_updated",
        {"restaurant": payload},
        public=True,
        restaurant_id=restaurant.id,
    )

    return jsonify({
        "message": "Restaurant approved successfully",
        "restaurant": payload
    }), 200


# REJECT RESTAURANT
@admin_bp.route("/restaurants/<int:restaurant_id>/reject", methods=["POST"])
@jwt_required()
def reject_restaurant(restaurant_id):
    if not admin_required():
        return jsonify({"message": "Admin access required"}), 403

    restaurant = db.session.get(Restaurant, restaurant_id)

    if not restaurant:
        return jsonify({"message": "Restaurant not found"}), 404

    if restaurant.approval_status == "approved":
        return jsonify({
            "message": "Suspend the restaurant instead of rejecting an approved restaurant"
        }), 400

    restaurant.approval_status = "rejected"
    restaurant.is_open = False

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not reject restaurant"}), 500

    payload = restaurant_data(restaurant)
    publish_event(
        "restaurant_updated",
        {"restaurant": payload},
        public=True,
        restaurant_id=restaurant.id,
    )

    return jsonify({
        "message": "Restaurant rejected",
        "restaurant": payload
    }), 200


# SUSPEND APPROVED RESTAURANT
@admin_bp.route("/restaurants/<int:restaurant_id>/suspend", methods=["POST"])
@jwt_required()
def suspend_restaurant(restaurant_id):
    if not admin_required():
        return jsonify({"message": "Admin access required"}), 403

    restaurant = db.session.get(Restaurant, restaurant_id)

    if not restaurant:
        return jsonify({"message": "Restaurant not found"}), 404

    if restaurant.approval_status != "approved":
        return jsonify({
            "message": "Only approved restaurants can be suspended"
        }), 400

    restaurant.approval_status = "suspended"
    restaurant.is_open = False

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not suspend restaurant"}), 500

    payload = restaurant_data(restaurant)
    publish_event(
        "restaurant_updated",
        {"restaurant": payload},
        public=True,
        restaurant_id=restaurant.id,
    )

    return jsonify({
        "message": "Restaurant suspended successfully",
        "restaurant": payload
    }), 200


# DELETE COMPLETE RESTAURANT DETAILS (FOODS, ORDERS, PAYMENTS, IMAGES, OWNER)
@admin_bp.route("/restaurants/<int:restaurant_id>", methods=["DELETE"])
@jwt_required()
def delete_restaurant(restaurant_id):
    if not admin_required():
        return jsonify({"message": "Admin access required"}), 403

    restaurant = db.session.get(Restaurant, restaurant_id)
    if not restaurant:
        return jsonify({"message": "Restaurant not found"}), 404

    restaurant_name = restaurant.name
    owner_id = restaurant.owner_id
    upload_root = Path(current_app.config["UPLOAD_FOLDER"])

    # Collect local uploaded image paths to remove after DB commit
    files_to_delete = []
    if restaurant.image_url and restaurant.image_url.startswith("/static/uploads/restaurants/"):
        files_to_delete.append(
            upload_root / "restaurants" / restaurant.image_url.rsplit("/", 1)[-1]
        )

    foods = Food.query.filter_by(restaurant_id=restaurant.id).all()
    for food in foods:
        if food.image_url and food.image_url.startswith("/static/uploads/foods/"):
            files_to_delete.append(
                upload_root / "foods" / food.image_url.rsplit("/", 1)[-1]
            )

    try:
        # Remove orders, order items, and payments tied to this restaurant first
        orders = Order.query.filter_by(restaurant_id=restaurant.id).all()
        for order in orders:
            Payment.query.filter_by(order_id=order.id).delete()
            OrderItem.query.filter_by(order_id=order.id).delete()
            db.session.delete(order)

        db.session.flush()

        # Remove restaurant (cascades to foods)
        db.session.delete(restaurant)
        db.session.flush()

        # Remove orphaned restaurant_owner account if no other restaurants or orders exist
        owner = db.session.get(User, owner_id)
        owner_deleted = False
        if owner and owner.role == "restaurant_owner":
            other_restaurants = Restaurant.query.filter_by(owner_id=owner.id).count()
            other_orders = Order.query.filter_by(user_id=owner.id).count()
            if other_restaurants == 0 and other_orders == 0:
                db.session.delete(owner)
                owner_deleted = True

        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not delete restaurant details"}), 500

    # Clean up stored image files after successful commit
    for file_path in files_to_delete:
        try:
            if file_path.is_file():
                file_path.unlink()
        except OSError:
            pass

    publish_event(
        "restaurant_deleted",
        {
            "restaurant_id": restaurant_id,
            "restaurant_name": restaurant_name,
            "owner_deleted": owner_deleted,
        },
        public=True,
        user_id=owner_id,
        restaurant_id=restaurant_id,
        include_admins=True,
    )
    publish_event(
        "menu_updated",
        {"action": "restaurant_deleted", "restaurant_id": restaurant_id},
        public=True,
    )

    return jsonify({
        "message": f"Restaurant '{restaurant_name}' and all associated data deleted permanently",
        "restaurant_id": restaurant_id,
        "owner_deleted": owner_deleted,
    }), 200
