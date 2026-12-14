
from datetime import datetime, timezone
from werkzeug.security import generate_password_hash, check_password_hash

from extensions import db


def utc_now():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(20), nullable=True)
    address = db.Column(db.Text, nullable=True)
    password_hash = db.Column(db.String(255), nullable=False)

    # customer, restaurant_owner, admin
    role = db.Column(db.String(30), nullable=False, default="customer")

    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utc_now)

    restaurants = db.relationship(
        "Restaurant",
        back_populates="owner",
        cascade="all, delete-orphan"
    )

    orders = db.relationship("Order", back_populates="customer")

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)


class Restaurant(db.Model):
    __tablename__ = "restaurants"

    id = db.Column(db.Integer, primary_key=True)

    owner_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id"),
        nullable=False
    )

    name = db.Column(db.String(150), nullable=False)
    description = db.Column(db.Text)
    phone = db.Column(db.String(20), nullable=False)
    email = db.Column(db.String(120), nullable=False)
    address = db.Column(db.Text, nullable=False)
    image_url = db.Column(db.String(500))

    # pending, approved, rejected, suspended
    approval_status = db.Column(
        db.String(20),
        nullable=False,
        default="pending"
    )

    is_open = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utc_now)

    owner = db.relationship("User", back_populates="restaurants")
    foods = db.relationship(
        "Food",
        back_populates="restaurant",
        cascade="all, delete-orphan"
    )
    orders = db.relationship("Order", back_populates="restaurant")


class Food(db.Model):
    __tablename__ = "foods"

    id = db.Column(db.Integer, primary_key=True)

    restaurant_id = db.Column(
        db.Integer,
        db.ForeignKey("restaurants.id"),
        nullable=False,
        index=True
    )

    name = db.Column(db.String(120), nullable=False)
    category = db.Column(db.String(60), nullable=False)
    description = db.Column(db.Text)
    price = db.Column(db.Numeric(10, 2), nullable=False)

    image_url = db.Column(db.String(500))

    is_veg = db.Column(db.Boolean, nullable=False, default=True)
    available = db.Column(db.Boolean, nullable=False, default=True)
    preparation_time = db.Column(db.Integer, default=20)

    created_at = db.Column(db.DateTime(timezone=True), default=utc_now)

    restaurant = db.relationship("Restaurant", back_populates="foods")
    order_items = db.relationship("OrderItem", back_populates="food")


class Order(db.Model):
    __tablename__ = "orders"

    id = db.Column(db.Integer, primary_key=True)

    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id"),
        nullable=False
    )

    restaurant_id = db.Column(
        db.Integer,
        db.ForeignKey("restaurants.id"),
        nullable=False
    )

    total_amount = db.Column(db.Numeric(10, 2), nullable=False)

    # pending, accepted, preparing, ready, completed, cancelled
    status = db.Column(
        db.String(30),
        nullable=False,
        default="pending"
    )

    # cod, online
    payment_method = db.Column(
        db.String(20),
        nullable=False,
        default="cod"
    )

    # pending, paid, failed, refunded
    payment_status = db.Column(
        db.String(20),
        nullable=False,
        default="pending"
    )

    delivery_address = db.Column(db.Text, nullable=False)
    customer_phone = db.Column(db.String(20), nullable=False)

    created_at = db.Column(db.DateTime(timezone=True), default=utc_now)

    customer = db.relationship("User", back_populates="orders")
    restaurant = db.relationship("Restaurant", back_populates="orders")

    items = db.relationship(
        "OrderItem",
        back_populates="order",
        cascade="all, delete-orphan"
    )

    payment = db.relationship(
        "Payment",
        back_populates="order",
        uselist=False,
        cascade="all, delete-orphan"
    )


class OrderItem(db.Model):
    __tablename__ = "order_items"

    id = db.Column(db.Integer, primary_key=True)

    order_id = db.Column(
        db.Integer,
        db.ForeignKey("orders.id"),
        nullable=False
    )

    food_id = db.Column(
        db.Integer,
        db.ForeignKey("foods.id"),
        nullable=False
    )

    quantity = db.Column(db.Integer, nullable=False)
    unit_price = db.Column(db.Numeric(10, 2), nullable=False)

    # Price at the time the customer ordered.
    order = db.relationship("Order", back_populates="items")
    food = db.relationship("Food", back_populates="order_items")


class Payment(db.Model):
    __tablename__ = "payments"

    id = db.Column(db.Integer, primary_key=True)

    order_id = db.Column(
        db.Integer,
        db.ForeignKey("orders.id"),
        unique=True,
        nullable=False
    )

    amount = db.Column(db.Numeric(10, 2), nullable=False)
    method = db.Column(db.String(20), nullable=False)

    # pending, paid, failed, refunded
    status = db.Column(
        db.String(20),
        nullable=False,
        default="pending"
    )

    gateway_order_id = db.Column(db.String(150), unique=True)
    gateway_payment_id = db.Column(db.String(150), unique=True)
    gateway_signature = db.Column(db.String(500))

    created_at = db.Column(db.DateTime(timezone=True), default=utc_now)

    order = db.relationship("Order", back_populates="payment")
