
from collections import defaultdict
from decimal import Decimal

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required

from extensions import db
from models import Order, OrderItem, Food, Restaurant, Payment
from services.order_services import publish_event, compute_restaurant_metrics
from utils.decorators import current_user_id, get_active_user


orders_bp = Blueprint("orders", __name__, url_prefix="/api/orders")


def serialize_order(order):
    return {
        "id": order.id,
        "customer_id": order.user_id,
        "customer_name": order.customer.name if order.customer else None,
        "customer_email": order.customer.email if order.customer else None,
        "restaurant_id": order.restaurant_id,
        "restaurant_name": order.restaurant.name,
        "restaurant_address": order.restaurant.address,
        "restaurant_phone": order.restaurant.phone,
        "total_amount": str(order.total_amount),
        "status": order.status,
        "payment_method": order.payment_method,
        "payment_status": order.payment_status,
        "delivery_address": order.delivery_address,
        "customer_phone": order.customer_phone,
        "created_at": (
            order.created_at.isoformat()
            if order.created_at else None
        ),
        "items": [
            {
                "food_id": item.food_id,
                "food_name": item.food.name,
                "food_image_url": item.food.image_url,
                "is_veg": item.food.is_veg,
                "quantity": item.quantity,
                "unit_price": str(item.unit_price),
                "subtotal": str(item.unit_price * item.quantity)
            }
            for item in order.items
        ]
    }


def get_order_for_owner(order_id):
    user = get_active_user("restaurant_owner")

    if not user:
        return None, (
            jsonify({"message": "Active restaurant owner account required"}),
            403
        )

    order = db.session.get(Order, order_id)

    if not order:
        return None, (jsonify({"message": "Order not found"}), 404)

    if order.restaurant.owner_id != user.id:
        return None, (
            jsonify({"message": "You cannot access another restaurant's order"}),
            403
        )

    if order.restaurant.approval_status != "approved":
        return None, (
            jsonify({"message": "Restaurant is not approved"}),
            403
        )

    return order, None


# CUSTOMER: PLACE ORDERS
@orders_bp.route("/", methods=["POST"])
@jwt_required()
def place_order():
    customer = get_active_user("customer")
    if not customer:
        return jsonify({"message": "Customer access required"}), 403

    data = request.get_json(silent=True) or {}

    items = data.get("items")
    delivery_address = data.get("delivery_address")
    customer_phone = data.get("customer_phone")
    payment_method = str(data.get("payment_method", "cod")).lower().strip()

    if not isinstance(items, list) or not items:
        return jsonify({"message": "Cart items are required"}), 400

    if not isinstance(delivery_address, str) or not delivery_address.strip():
        return jsonify({"message": "Delivery address is required"}), 400

    if not isinstance(customer_phone, str) or not customer_phone.strip():
        return jsonify({"message": "Customer phone is required"}), 400

    if payment_method not in ["cod", "online"]:
        return jsonify({"message": "Payment method must be cod or online"}), 400

    # Combine duplicate food IDs and validate quantities.
    quantities = defaultdict(int)

    for item in items:
        if not isinstance(item, dict):
            return jsonify({"message": "Invalid cart item"}), 400

        food_id = item.get("food_id")
        quantity = item.get("quantity")

        if isinstance(food_id, bool) or not isinstance(food_id, int):
            return jsonify({"message": "Invalid food ID"}), 400

        if (
            isinstance(quantity, bool)
            or not isinstance(quantity, int)
            or quantity < 1
            or quantity > 20
        ):
            return jsonify({"message": "Quantity must be between 1 and 20"}), 400

        quantities[food_id] += quantity

        if quantities[food_id] > 20:
            return jsonify({"message": "Maximum quantity per food item is 20"}), 400

    # Fetch actual database records and prices.
    foods = Food.query.filter(
        Food.id.in_(list(quantities.keys()))
    ).all()

    food_by_id = {food.id: food for food in foods}

    if len(food_by_id) != len(quantities):
        return jsonify({"message": "One or more food items do not exist"}), 404

    # Group food by restaurant.
    restaurant_groups = defaultdict(list)

    for food_id, quantity in quantities.items():
        food = food_by_id[food_id]

        if not food.available:
            return jsonify({
                "message": f"{food.name} is currently unavailable"
            }), 400

        restaurant = food.restaurant

        if restaurant.approval_status != "approved":
            return jsonify({
                "message": f"{restaurant.name} is not approved"
            }), 400

        if not restaurant.is_open:
            return jsonify({
                "message": f"{restaurant.name} is currently closed"
            }), 400

        restaurant_groups[restaurant.id].append((food, quantity))

    customer_id = current_user_id()
    created_orders = []

    try:
        # One separate order for each restaurant.
        for restaurant_id, restaurant_items in restaurant_groups.items():
            total = sum(
                (food.price * quantity for food, quantity in restaurant_items),
                Decimal("0.00")
            )

            restaurant = db.session.get(Restaurant, restaurant_id)

            order = Order(
                user_id=customer_id,
                restaurant_id=restaurant_id,
                total_amount=total,
                status="pending",
                payment_method=payment_method,
                payment_status="pending",
                delivery_address=delivery_address.strip(),
                customer_phone=customer_phone.strip()
            )

            db.session.add(order)
            db.session.flush()

            for food, quantity in restaurant_items:
                db.session.add(OrderItem(
                    order_id=order.id,
                    food_id=food.id,
                    quantity=quantity,
                    unit_price=food.price
                ))

            # Create a pending payment record for both payment methods.
            db.session.add(Payment(
                order_id=order.id,
                amount=total,
                method=payment_method,
                status="pending"
            ))

            created_orders.append(order)

        db.session.commit()

    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not place your order"}), 500

    serialized_orders = [serialize_order(order) for order in created_orders]
    for order_payload in serialized_orders:
        publish_event(
            "order_created",
            {"order": order_payload},
            user_id=order_payload["customer_id"],
            restaurant_id=order_payload["restaurant_id"],
            include_admins=True,
        )

    return jsonify({
        "message": "Order placed successfully",
        "orders_created": len(created_orders),
        "orders": serialized_orders
    }), 201


# CUSTOMER: VIEW OWN ORDER HISTORY
@orders_bp.route("/", methods=["GET"])
@jwt_required()
def get_my_orders():
    customer = get_active_user("customer")
    if not customer:
        return jsonify({"message": "Customer access required"}), 403

    orders = Order.query.filter_by(
        user_id=customer.id
    ).order_by(Order.created_at.desc()).all()

    return jsonify({
        "orders": [serialize_order(order) for order in orders]
    }), 200


# RESTAURANT OWNER: VIEW OWN RESTAURANT ORDERS
@orders_bp.route("/restaurant", methods=["GET"])
@jwt_required()
def get_restaurant_orders():
    owner = get_active_user("restaurant_owner")
    if not owner:
        return jsonify({"message": "Restaurant owner access required"}), 403

    restaurant = Restaurant.query.filter_by(
        owner_id=owner.id
    ).order_by(Restaurant.id.desc()).first()

    if not restaurant:
        return jsonify({"message": "Restaurant not found"}), 404

    orders = Order.query.filter_by(
        restaurant_id=restaurant.id
    ).order_by(Order.created_at.desc()).all()

    return jsonify({
        "restaurant_id": restaurant.id,
        "metrics": compute_restaurant_metrics(orders),
        "orders": [serialize_order(order) for order in orders]
    }), 200


# CUSTOMER: VIEW ONE OF THEIR ORDERS
@orders_bp.route("/<int:order_id>", methods=["GET"])
@jwt_required()
def get_order(order_id):
    customer = get_active_user("customer")
    if not customer:
        return jsonify({"message": "Customer access required"}), 403

    order = db.session.get(Order, order_id)

    if not order or order.user_id != customer.id:
        return jsonify({"message": "Order not found"}), 404

    return jsonify({"order": serialize_order(order)}), 200


# CUSTOMER: CANCEL OWN PENDING ORDER
@orders_bp.route("/<int:order_id>/cancel", methods=["PATCH"])
@jwt_required()
def cancel_my_order(order_id):
    customer = get_active_user("customer")
    if not customer:
        return jsonify({"message": "Customer access required"}), 403

    order = db.session.get(Order, order_id)
    if not order or order.user_id != customer.id:
        return jsonify({"message": "Order not found"}), 404

    if order.status != "pending":
        return jsonify({
            "message": "Only pending orders can be cancelled"
        }), 400

    order.status = "cancelled"
    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not cancel order"}), 500

    payload = serialize_order(order)
    publish_event(
        "order_updated",
        {"order": payload},
        user_id=order.user_id,
        restaurant_id=order.restaurant_id,
        include_admins=True,
    )

    return jsonify({
        "message": "Order cancelled successfully",
        "order": payload,
    }), 200


# RESTAURANT OWNER: UPDATE ORDER STATUS
@orders_bp.route("/<int:order_id>/status", methods=["PATCH"])
@jwt_required()
def update_order_status(order_id):
    owner = get_active_user("restaurant_owner")
    if not owner:
        return jsonify({"message": "Restaurant owner access required"}), 403

    order, error = get_order_for_owner(order_id)

    if error:
        return error

    data = request.get_json(silent=True) or {}
    new_status = data.get("status")

    if not isinstance(new_status, str):
    	return jsonify({"message": "Status must be text"}), 400


    allowed_transitions = {
        "pending": ["accepted", "cancelled"],
        "accepted": ["preparing", "cancelled"],
        "preparing": ["ready"],
        "ready": ["completed"],
        "completed": [],
        "cancelled": []
    }

    if new_status not in allowed_transitions:
        return jsonify({"message": "Invalid order status"}), 400

    if new_status not in allowed_transitions.get(order.status, []):
        return jsonify({
            "message": f"Cannot change order from {order.status} to {new_status}"
        }), 400
    # Online orders must be paid before restaurant acceptance.
    if (
        new_status == "accepted"
        and order.payment_method == "online"
        and order.payment_status != "paid"
    ):
        return jsonify({
            "message": "Customer must complete online payment before order acceptance"
        }), 400

    order.status = new_status

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not update order status"}), 500

    payload = serialize_order(order)
    publish_event(
        "order_updated",
        {"order": payload},
        user_id=order.user_id,
        restaurant_id=order.restaurant_id,
        include_admins=True,
    )

    return jsonify({
        "message": "Order status updated",
        "order_id": order.id,
        "status": order.status,
        "order": payload
    }), 200
