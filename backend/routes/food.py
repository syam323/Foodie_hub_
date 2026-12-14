import os
import uuid

from flask import current_app
from PIL import Image, ImageOps, UnidentifiedImageError

from flask import Blueprint, request, jsonify
from flask_jwt_extended import get_jwt

from extensions import db
from models import Food, Restaurant
from services.order_services import publish_event
from utils.decorators import role_required, current_user_id as get_owner_id
from utils.validators import validate_price

food_bp = Blueprint("food", __name__, url_prefix="/api/foods")


def get_food_for_user(food_id):
    food = db.session.get(Food, food_id)

    if not food:
        return None, (jsonify({"message": "Food not found"}), 404)

    role = get_jwt().get("role")

    if role == "admin":
        return food, None

    if role != "restaurant_owner":
        return None, (jsonify({"message": "Access denied"}), 403)

    owner_id = get_owner_id()

    if food.restaurant.owner_id != owner_id:
        return None, (jsonify({"message": "You cannot manage another restaurant's food"}), 403)

    if food.restaurant.approval_status in ["rejected", "suspended"]:
        return None, (jsonify({"message": "Your restaurant cannot manage food in its current status"}), 403)

    return food, None


def serialize_food(food):
    return {
        "id": food.id,
        "restaurant_id": food.restaurant_id,
        "restaurant_name": food.restaurant.name,
        "restaurant_is_open": food.restaurant.is_open,
        "restaurant_address": food.restaurant.address,
        "name": food.name,
        "category": food.category,
        "description": food.description,
        "price": str(food.price),
        "image_url": food.image_url,
        "is_veg": food.is_veg,
        "available": food.available,
        "preparation_time": food.preparation_time
    }


# PUBLIC: LIST FOOD FROM APPROVED RESTAURANTS
@food_bp.route("/", methods=["GET"])
def get_foods():
    foods = (
        Food.query
        .join(Restaurant)
        .filter(
            Food.available.is_(True),
            Restaurant.approval_status == "approved"
        )
        .order_by(Food.id.desc())
        .all()
    )

    return jsonify({
        "foods": [serialize_food(food) for food in foods]
    }), 200


# PUBLIC: VIEW ONE AVAILABLE FOOD ITEM
@food_bp.route("/<int:food_id>", methods=["GET"])
def get_food(food_id):
    food = (
        Food.query
        .join(Restaurant)
        .filter(
            Food.id == food_id,
            Food.available.is_(True),
            Restaurant.approval_status == "approved"
        )
        .first()
    )

    if not food:
        return jsonify({"message": "Food not found"}), 404

    return jsonify({"food": serialize_food(food)}), 200


# OWNER: VIEW OWN RESTAURANT MENU
@food_bp.route("/my", methods=["GET"])
@role_required("restaurant_owner")
def get_my_foods():
    owner_id = get_owner_id()

    restaurant = Restaurant.query.filter_by(
        owner_id=owner_id
    ).order_by(Restaurant.id.desc()).first()

    if not restaurant:
        return jsonify({"message": "Restaurant not found"}), 404

    foods = Food.query.filter_by(
        restaurant_id=restaurant.id
    ).order_by(Food.id.desc()).all()

    return jsonify({
        "restaurant_id": restaurant.id,
        "restaurant_status": restaurant.approval_status,
        "foods": [serialize_food(food) for food in foods]
    }), 200


# OWNER / ADMIN: ADD FOOD
@food_bp.route("/", methods=["POST"])
@role_required("restaurant_owner", "admin")
def add_food():
    data = request.get_json(silent=True) or {}

    name = data.get("name")
    category = data.get("category")
    price = validate_price(data.get("price"))
    restaurant_id = data.get("restaurant_id")

    if not isinstance(name, str) or not name.strip():
        return jsonify({"message": "Food name is required"}), 400

    if not isinstance(category, str) or not category.strip():
        return jsonify({"message": "Food category is required"}), 400

    if price is None:
        return jsonify({"message": "Enter a valid positive price"}), 400

    role = get_jwt().get("role")

    if role == "restaurant_owner":
        restaurant = Restaurant.query.filter_by(
            owner_id=get_owner_id()
        ).order_by(Restaurant.id.desc()).first()

        if not restaurant:
            return jsonify({"message": "Restaurant not found"}), 404

        if restaurant.approval_status in ["rejected", "suspended"]:
            return jsonify({"message": "Your restaurant cannot add food"}), 403

        restaurant_id = restaurant.id

    else:
        if isinstance(restaurant_id, bool):
            restaurant_id = None

        try:
            restaurant_id = int(restaurant_id)
        except (TypeError, ValueError):
            return jsonify({"message": "Valid restaurant_id is required"}), 400

        restaurant = db.session.get(Restaurant, restaurant_id)

        if not restaurant:
            return jsonify({"message": "Restaurant not found"}), 404

    description = data.get("description", "")
    image_url = data.get("image_url")

    if not isinstance(description, str):
        return jsonify({"message": "Description must be text"}), 400

    if image_url is not None and not isinstance(image_url, str):
        return jsonify({"message": "Image URL must be text"}), 400

    is_veg = data.get("is_veg", True)
    if not isinstance(is_veg, bool):
        return jsonify({"message": "is_veg must be true or false"}), 400

    preparation_time = data.get("preparation_time", 20)
    if (
        isinstance(preparation_time, bool)
        or not isinstance(preparation_time, int)
        or preparation_time < 1
        or preparation_time > 300
    ):
        return jsonify({"message": "Preparation time must be between 1 and 300 minutes"}), 400

    food = Food(
        restaurant_id=restaurant.id,
        name=name.strip(),
        category=category.strip(),
        description=description.strip(),
        price=price,
        image_url=image_url.strip() if image_url else None,
        is_veg=is_veg,
        available=True,
        preparation_time=preparation_time
    )

    try:
        db.session.add(food)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not add food"}), 500

    publish_event(
        "menu_updated",
        {"action": "created", "food": serialize_food(food)},
        public=True,
    )

    return jsonify({
        "message": "Food added successfully",
        "food": serialize_food(food)
    }), 201


# OWNER / ADMIN: UPDATE FOOD
@food_bp.route("/<int:food_id>", methods=["PUT"])
@role_required("restaurant_owner", "admin")
def update_food(food_id):
    food, error = get_food_for_user(food_id)

    if error:
        return error

    data = request.get_json(silent=True) or {}

    if "name" in data:
        if not isinstance(data["name"], str) or not data["name"].strip():
            return jsonify({"message": "Invalid food name"}), 400
        food.name = data["name"].strip()

    if "category" in data:
        if not isinstance(data["category"], str) or not data["category"].strip():
            return jsonify({"message": "Invalid category"}), 400
        food.category = data["category"].strip()

    if "description" in data:
        if not isinstance(data["description"], str):
            return jsonify({"message": "Description must be text"}), 400
        food.description = data["description"].strip()

    if "price" in data:
        price = validate_price(data["price"])
        if price is None:
            return jsonify({"message": "Invalid price"}), 400
        food.price = price

    if "image_url" in data:
        if data["image_url"] is not None and not isinstance(data["image_url"], str):
            return jsonify({"message": "Image URL must be text"}), 400
        food.image_url = data["image_url"].strip() if data["image_url"] else None

    if "is_veg" in data:
        if not isinstance(data["is_veg"], bool):
            return jsonify({"message": "is_veg must be true or false"}), 400
        food.is_veg = data["is_veg"]

    if "preparation_time" in data:
        value = data["preparation_time"]
        if (
            isinstance(value, bool)
            or not isinstance(value, int)
            or value < 1
            or value > 300
        ):
            return jsonify({"message": "Invalid preparation time"}), 400
        food.preparation_time = value

    if "available" in data:
        if not isinstance(data["available"], bool):
            return jsonify({"message": "available must be true or false"}), 400
        food.available = data["available"]

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not update food"}), 500

    publish_event(
        "menu_updated",
        {"action": "updated", "food": serialize_food(food)},
        public=True,
    )

    return jsonify({
        "message": "Food updated successfully",
        "food": serialize_food(food)
    }), 200


# OWNER / ADMIN: DELETE FOOD (SOFT DELETE)
@food_bp.route("/<int:food_id>", methods=["DELETE"])
@role_required("restaurant_owner", "admin")
def delete_food(food_id):
    food, error = get_food_for_user(food_id)

    if error:
        return error

    food.available = False

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not delete food"}), 500

    publish_event(
        "menu_updated",
        {"action": "deleted", "food_id": food.id, "restaurant_id": food.restaurant_id},
        public=True,
    )

    return jsonify({
        "message": "Food marked as unavailable"
    }), 200


# OWNER / ADMIN: CHANGE FOOD AVAILABILITY
@food_bp.route("/<int:food_id>/availability", methods=["PATCH"])
@role_required("restaurant_owner", "admin")
def update_food_availability(food_id):
    food, error = get_food_for_user(food_id)

    if error:
        return error

    data = request.get_json(silent=True) or {}
    available = data.get("available")

    if not isinstance(available, bool):
        return jsonify({
            "message": "available must be true or false"
        }), 400

    food.available = available

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not update availability"}), 500

    publish_event(
        "menu_updated",
        {"action": "availability", "food": serialize_food(food)},
        public=True,
    )

    return jsonify({
        "message": "Food availability updated",
        "available": food.available
    }), 200

# OWNER / ADMIN: UPLOAD FOOD IMAGE
@food_bp.route("/<int:food_id>/image", methods=["POST"])
@role_required("restaurant_owner", "admin")
def upload_food_image(food_id):

    food, error = get_food_for_user(food_id)

    if error:
        return error

    if "image" not in request.files:
        return jsonify({"message": "Image file is required"}), 400

    image_file = request.files["image"]

    if not image_file or not image_file.filename:
        return jsonify({"message": "No image selected"}), 400

    try:
        image = Image.open(image_file.stream)

        # Only allow genuine JPEG, PNG and WebP images.
        format_map = {
            "JPEG": ("jpg", "JPEG"),
            "PNG": ("png", "PNG"),
            "WEBP": ("webp", "WEBP")
        }

        if image.format not in format_map:
            return jsonify({
                "message": "Only JPG, PNG and WebP images are allowed"
            }), 400

        image.verify()

        image_file.stream.seek(0)
        image = Image.open(image_file.stream)

        # Preserve original format before EXIF processing
        original_format = image.format

        if original_format not in format_map:
            return jsonify({"message": "Unsupported image format"}), 400

        image = ImageOps.exif_transpose(image)
        image.load()

        extension, output_format = format_map[original_format]

        if output_format == "JPEG":
            image = image.convert("RGB")
        elif output_format == "PNG":
            image = image.convert("RGBA")

        upload_folder = os.path.join(
            current_app.config["UPLOAD_FOLDER"],
            "foods"
        )

        os.makedirs(upload_folder, exist_ok=True)

        filename = f"{uuid.uuid4().hex}.{extension}"
        filepath = os.path.join(upload_folder, filename)

        image.save(filepath, format=output_format)

        image_url = f"/static/uploads/foods/{filename}"

        old_image_url = food.image_url
        food.image_url = image_url

        try:
            db.session.commit()
        except Exception:
            db.session.rollback()

            if os.path.exists(filepath):
                os.remove(filepath)

            raise

        # Remove an older locally stored image after successful commit.
        if old_image_url and old_image_url.startswith(
            "/static/uploads/foods/"
        ):
            old_filename = os.path.basename(old_image_url)
            old_filepath = os.path.join(upload_folder, old_filename)

            if os.path.isfile(old_filepath):
                os.remove(old_filepath)

        publish_event(
            "menu_updated",
            {"action": "image_updated", "food": serialize_food(food)},
            public=True,
        )

        return jsonify({
            "message": "Food image uploaded successfully",
            "image_url": image_url,
            "food": serialize_food(food)
        }), 200

    except (UnidentifiedImageError, OSError, ValueError):
        return jsonify({
            "message": "Invalid or corrupted image file"
        }), 400
