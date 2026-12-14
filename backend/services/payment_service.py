
import os
import hmac
import hashlib
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP


def is_demo_gateway():
    key_id = os.getenv("RAZORPAY_KEY_ID", "")
    key_secret = os.getenv("RAZORPAY_KEY_SECRET", "")
    return (
        not key_id
        or not key_secret
        or key_id.startswith("rzp_test_your_")
        or key_secret.startswith("your_")
    )


def get_razorpay_client():
    key_id = os.getenv("RAZORPAY_KEY_ID")
    key_secret = os.getenv("RAZORPAY_KEY_SECRET")

    if not key_id or not key_secret:
        raise RuntimeError(
            "Razorpay credentials are not configured"
        )

    import razorpay

    return razorpay.Client(
        auth=(key_id, key_secret)
    )


def amount_to_paise(amount):
    try:
        rupees = Decimal(str(amount))

        if not rupees.is_finite() or rupees <= 0:
            raise ValueError("Invalid payment amount")

        paise = rupees * Decimal("100")

        if paise != paise.quantize(Decimal("1")):
            raise ValueError(
                "Payment amount cannot contain fractions of a paisa"
            )

        return int(
            paise.quantize(
                Decimal("1"),
                rounding=ROUND_HALF_UP
            )
        )

    except (InvalidOperation, TypeError, ValueError):
        raise ValueError("Invalid payment amount")


def create_gateway_order(payment):
    amount_paise = amount_to_paise(payment.amount)

    if is_demo_gateway():
        return {
            "id": f"order_demo_{payment.order_id}_{amount_paise}",
            "amount": amount_paise,
            "currency": "INR",
            "demo_mode": True,
        }

    client = get_razorpay_client()

    try:
        gateway_order = client.order.create(data={
            "amount": amount_paise,
            "currency": "INR",
            "receipt": f"foodiehub_{payment.order_id}",
            "notes": {
                "foodiehub_order_id": str(payment.order_id)
            }
        })

        return gateway_order

    except Exception as error:
        raise RuntimeError(
            "Unable to create Razorpay order"
        ) from error


def verify_gateway_signature(
    order_id,
    payment_id,
    signature
):
    secret = os.getenv("RAZORPAY_KEY_SECRET")

    if not secret:
        raise RuntimeError(
            "Razorpay secret is not configured"
        )

    if not all(
        isinstance(value, str) and value.strip()
        for value in (order_id, payment_id, signature)
    ):
        return False

    message = f"{order_id}|{payment_id}"

    expected_signature = hmac.new(
        secret.encode("utf-8"),
        message.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()

    return hmac.compare_digest(
        expected_signature,
        signature
    )


def fetch_gateway_payment(payment_id):
    if not isinstance(payment_id, str) or not payment_id.strip():
        raise ValueError("Invalid Razorpay payment ID")

    if is_demo_gateway() and payment_id.startswith("pay_demo_"):
        return None

    client = get_razorpay_client()

    try:
        return client.payment.fetch(payment_id)

    except Exception as error:
        raise RuntimeError(
            "Unable to fetch Razorpay payment details"
        ) from error
