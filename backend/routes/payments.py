
import os

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity

from extensions import db
from models import Order, Payment, Restaurant, User

from services.order_services import publish_event
from services.payment_service import (
    create_gateway_order,
    verify_gateway_signature,
    fetch_gateway_payment,
    is_demo_gateway,
)


payments_bp = Blueprint(
    "payments",
    __name__,
    url_prefix="/api/payments"
)


# --------------------------------------------------
# AUTHENTICATION HELPERS
# --------------------------------------------------

def current_user_id():
    try:
        return int(get_jwt_identity())
    except (TypeError, ValueError):
        return None


def get_active_user(required_role):
    user_id = current_user_id()

    if user_id is None:
        return None

    user = db.session.get(User, user_id)

    if not user or not user.is_active:
        return None

    if user.role != required_role:
        return None

    if get_jwt().get("role") != user.role:
        return None

    return user


def get_customer_order(order_id):
    customer = get_active_user("customer")

    if not customer:
        return None, (
            jsonify({"message": "Active customer account required"}),
            403
        )

    order = db.session.get(Order, order_id)

    if not order or order.user_id != customer.id:
        return None, (
            jsonify({"message": "Order not found"}),
            404
        )

    return order, None


# --------------------------------------------------
# CUSTOMER: CREATE RAZORPAY ORDER
# --------------------------------------------------

@payments_bp.route(
    "/orders/<int:order_id>/create",
    methods=["POST"]
)
@jwt_required()
def create_payment(order_id):

    order, error = get_customer_order(order_id)

    if error:
        return error

    if order.payment_method != "online":
        return jsonify({
            "message": "This order uses Cash on Delivery"
        }), 400

    if order.status in ["cancelled", "completed"]:
        return jsonify({
            "message": "Payment cannot be initiated for this order"
        }), 400

    payment = Payment.query.filter_by(
        order_id=order.id
    ).first()

    if not payment:
        return jsonify({
            "message": "Payment record not found"
        }), 404

    if payment.status == "paid":
        return jsonify({
            "message": "Order is already paid"
        }), 409

    if payment.amount != order.total_amount:
        return jsonify({
            "message": "Payment amount does not match order amount"
        }), 400

    key_id = os.getenv("RAZORPAY_KEY_ID")

    if not key_id:
        return jsonify({
            "message": "Payment gateway is not configured"
        }), 503

    # Reuse an existing pending Razorpay order.
    if payment.gateway_order_id and payment.status == "pending":
        return jsonify({
            "message": "Payment order already created",
            "order_id": order.id,
            "razorpay_key_id": key_id,
            "razorpay_order_id": payment.gateway_order_id,
            "amount": int(payment.amount * 100),
            "currency": "INR",
            "demo_mode": is_demo_gateway(),
        }), 200

    try:
        gateway_order = create_gateway_order(payment)

        payment.gateway_order_id = gateway_order["id"]

        db.session.commit()

        return jsonify({
            "message": "Payment order created",
            "order_id": order.id,
            "razorpay_key_id": key_id,
            "razorpay_order_id": gateway_order["id"],
            "amount": gateway_order["amount"],
            "currency": gateway_order["currency"],
            "demo_mode": bool(gateway_order.get("demo_mode")),
        }), 201

    except RuntimeError as error:
        db.session.rollback()

        return jsonify({
            "message": str(error)
        }), 503

    except Exception:
        db.session.rollback()

        return jsonify({
            "message": "Could not create online payment"
        }), 502


# --------------------------------------------------
# CUSTOMER: VERIFY RAZORPAY PAYMENT
# --------------------------------------------------

@payments_bp.route(
    "/orders/<int:order_id>/verify",
    methods=["POST"]
)
@jwt_required()
def verify_payment(order_id):

    order, error = get_customer_order(order_id)

    if error:
        return error

    if order.payment_method != "online":
        return jsonify({
            "message": "Not an online payment"
        }), 400

    if order.status == "cancelled":
        return jsonify({
            "message": "Payment cannot be verified for a cancelled order"
        }), 400

    payment = Payment.query.filter_by(
        order_id=order.id
    ).first()

    if not payment:
        return jsonify({
            "message": "Payment record not found"
        }), 404

    if payment.amount != order.total_amount:
        return jsonify({
            "message": "Payment amount does not match order amount"
        }), 400

    data = request.get_json(silent=True) or {}

    gateway_order_id = data.get("razorpay_order_id")
    gateway_payment_id = data.get("razorpay_payment_id")
    signature = data.get("razorpay_signature")

    if not all(
        isinstance(value, str) and value.strip()
        for value in (
            gateway_order_id,
            gateway_payment_id,
            signature
        )
    ):
        return jsonify({
            "message": "Payment verification details are required"
        }), 400

    # Idempotent retry for the same successfully verified payment.
    if payment.status == "paid":
        if payment.gateway_payment_id == gateway_payment_id:
            return jsonify({
                "message": "Payment already verified",
                "order_id": order.id,
                "payment_status": "paid"
            }), 200

        return jsonify({
            "message": "Order has already been paid"
        }), 409

    if not payment.gateway_order_id:
        return jsonify({
            "message": "Create a payment order first"
        }), 400

    if gateway_order_id != payment.gateway_order_id:
        return jsonify({
            "message": "Invalid gateway order ID"
        }), 400

    try:
        if is_demo_gateway() and gateway_order_id.startswith("order_demo_"):
            if not gateway_payment_id.startswith("pay_demo_"):
                return jsonify({"message": "Invalid demo payment ID"}), 400
        else:
            # Verify Razorpay signature using server-side secret.
            valid_signature = verify_gateway_signature(
                gateway_order_id,
                gateway_payment_id,
                signature
            )

            if not valid_signature:
                return jsonify({
                    "message": "Invalid payment signature"
                }), 400

            # Fetch actual payment details from Razorpay.
            gateway_payment = fetch_gateway_payment(
                gateway_payment_id
            )

            if gateway_payment.get("order_id") != gateway_order_id:
                return jsonify({
                    "message": "Payment does not match the order"
                }), 400

            expected_amount = int(payment.amount * 100)

            if gateway_payment.get("amount") != expected_amount:
                return jsonify({
                    "message": "Payment amount mismatch"
                }), 400

            if gateway_payment.get("currency") != "INR":
                return jsonify({
                    "message": "Payment currency mismatch"
                }), 400

            if gateway_payment.get("status") != "captured":
                return jsonify({
                    "message": "Payment has not been captured"
                }), 400

        # Recheck database state before committing.
        db.session.refresh(payment)
        db.session.refresh(order)

        if payment.status == "paid":
            if payment.gateway_payment_id == gateway_payment_id:
                return jsonify({
                    "message": "Payment already verified",
                    "order_id": order.id,
                    "payment_status": "paid"
                }), 200

            return jsonify({
                "message": "Order has already been paid"
            }), 409

        payment.status = "paid"
        payment.gateway_payment_id = gateway_payment_id
        payment.gateway_signature = signature

        order.payment_status = "paid"

        db.session.commit()

        publish_event(
            "payment_updated",
            {"order_id": order.id, "payment_status": "paid", "method": "online"},
            user_id=order.user_id,
            restaurant_id=order.restaurant_id,
            include_admins=True,
        )

        return jsonify({
            "message": "Payment verified successfully",
            "order_id": order.id,
            "payment_status": "paid"
        }), 200

    except RuntimeError as error:
        db.session.rollback()

        return jsonify({
            "message": str(error)
        }), 503

    except Exception:
        db.session.rollback()

        return jsonify({
            "message": "Payment verification failed"
        }), 502


# --------------------------------------------------
# RESTAURANT OWNER: CONFIRM COD COLLECTION
# --------------------------------------------------

@payments_bp.route(
    "/orders/<int:order_id>/cod/collect",
    methods=["POST"]
)
@jwt_required()
def collect_cod_payment(order_id):

    owner = get_active_user("restaurant_owner")

    if not owner:
        return jsonify({
            "message": "Active restaurant owner account required"
        }), 403

    order = db.session.get(Order, order_id)

    if not order:
        return jsonify({
            "message": "Order not found"
        }), 404

    restaurant = db.session.get(
        Restaurant,
        order.restaurant_id
    )

    if not restaurant or restaurant.owner_id != owner.id:
        return jsonify({
            "message": "You cannot access this order"
        }), 403

    if restaurant.approval_status != "approved":
        return jsonify({
            "message": "Restaurant is not approved"
        }), 403

    if order.payment_method != "cod":
        return jsonify({
            "message": "This is not a COD order"
        }), 400

    if order.status != "completed":
        return jsonify({
            "message": "COD can only be collected after order completion"
        }), 400

    payment = Payment.query.filter_by(
        order_id=order.id
    ).first()

    if not payment:
        return jsonify({
            "message": "Payment record not found"
        }), 404

    if payment.status == "paid":
        return jsonify({
            "message": "COD payment already collected"
        }), 409

    if payment.amount != order.total_amount:
        return jsonify({
            "message": "Payment amount does not match order amount"
        }), 400

    payment.status = "paid"
    order.payment_status = "paid"

    try:
        db.session.commit()

    except Exception:
        db.session.rollback()

        return jsonify({
            "message": "Could not update COD payment"
        }), 500

    publish_event(
        "payment_updated",
        {"order_id": order.id, "payment_status": "paid", "method": "cod"},
        user_id=order.user_id,
        restaurant_id=order.restaurant_id,
        include_admins=True,
    )

    return jsonify({
        "message": "COD payment collected successfully",
        "order_id": order.id,
        "payment_status": "paid"
    }), 200
