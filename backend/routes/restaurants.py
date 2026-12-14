import os
import uuid

from pathlib import Path
from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from PIL import Image, ImageOps, UnidentifiedImageError

from extensions import db
from models import Restaurant, User
from services.order_services import publish_event

restaurants_bp = Blueprint(
    "restaurants",
    __name__,
    url_prefix="/api/restaurants"
)

def current_owner():
    claims = get_jwt()

    if claims.get("role") != "restaurant_owner":
        return None

    try:
        owner_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return None

    owner = db.session.get(User, owner_id)

    if not owner or not owner.is_active:
        return None

    if owner.role != "restaurant_owner":
        return None

    return owner_id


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
        "food_count": sum(1 for f in restaurant.foods if f.available),
        "created_at": (
            restaurant.created_at.isoformat()
            if restaurant.created_at else None
        )
    }


# PUBLIC: LIST APPROVED RESTAURANTS
@restaurants_bp.route("/", methods=["GET"])
def get_restaurants():
    restaurants = Restaurant.query.filter_by(
        approval_status="approved"
    ).order_by(Restaurant.id.desc()).all()

    return jsonify({
        "restaurants": [restaurant_data(r) for r in restaurants]
    }), 200


# PUBLIC: VIEW ONE APPROVED RESTAURANT
@restaurants_bp.route("/<int:restaurant_id>", methods=["GET"])
def get_restaurant(restaurant_id):
    restaurant = Restaurant.query.filter_by(
        id=restaurant_id,
        approval_status="approved"
    ).first()

    if not restaurant:
        return jsonify({"message": "Restaurant not found"}), 404

    return jsonify({"restaurant": restaurant_data(restaurant)}), 200


# OWNER: VIEW OWN RESTAURANT
@restaurants_bp.route("/my", methods=["GET"])
@jwt_required()
def get_my_restaurant():
    owner_id = current_owner()

    if owner_id is None:
        return jsonify({"message": "Restaurant owner access required"}), 403

    restaurant = Restaurant.query.filter_by(
        owner_id=owner_id
    ).order_by(Restaurant.id.desc()).first()

    if not restaurant:
        return jsonify({"message": "No restaurant found for this account"}), 404

    return jsonify({
        "restaurant": restaurant_data(restaurant)
    }), 200


# OWNER: UPDATE OWN RESTAURANT DETAILS
@restaurants_bp.route("/my", methods=["PUT"])
@jwt_required()
def update_my_restaurant():
    owner_id = current_owner()

    if owner_id is None:
        return jsonify({"message": "Restaurant owner access required"}), 403

    restaurant = Restaurant.query.filter_by(
        owner_id=owner_id
    ).order_by(Restaurant.id.desc()).first()

    if not restaurant:
        return jsonify({
            "message": "Restaurant not found"
        }), 404

    if restaurant.approval_status == "suspended":
    	return jsonify({
             "message": "Your restaurant is suspended. Profile updates are disabled."
    	}), 403

    data = request.get_json(silent=True) or {}

    allowed_fields = [
        "name",
        "description",
        "phone",
        "email",
        "address"
    ]

    for field in allowed_fields:
        if field in data:
            value = data[field]

            if not isinstance(value, str):
                return jsonify({
                    "message": f"{field} must be text"
                }), 400

            value = value.strip()

            if field in ["name", "phone", "email", "address"] and not value:
                return jsonify({
                    "message": f"{field} cannot be empty"
                }), 400

            setattr(restaurant, field, value)

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not update restaurant"}), 500

    publish_event(
        "restaurant_updated",
        {"restaurant": restaurant_data(restaurant)},
        public=True,
    )

    return jsonify({
        "message": "Restaurant details updated",
        "restaurant": restaurant_data(restaurant)
    }), 200


# OWNER: OPEN OR CLOSE RESTAURANT
@restaurants_bp.route("/my/status", methods=["PATCH"])
@jwt_required()
def update_restaurant_status():
    owner_id = current_owner()

    if owner_id is None:
        return jsonify({"message": "Restaurant owner access required"}), 403

    restaurant = Restaurant.query.filter_by(
        owner_id=owner_id
    ).order_by(Restaurant.id.desc()).first()

    if not restaurant:
        return jsonify({"message": "Restaurant not found"}), 404

    if restaurant.approval_status != "approved":
        return jsonify({
            "message": "Your restaurant must be approved before it can open"
        }), 403

    data = request.get_json(silent=True) or {}
    is_open = data.get("is_open")

    if not isinstance(is_open, bool):
        return jsonify({
            "message": "is_open must be true or false"
        }), 400

    restaurant.is_open = is_open

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"message": "Could not update restaurant status"}), 500

    publish_event(
        "restaurant_updated",
        {"restaurant": restaurant_data(restaurant)},
        public=True,
    )

    return jsonify({
        "message": "Restaurant status updated",
        "is_open": restaurant.is_open
    }), 200

# OWNER: UPLOAD RESTAURANT LOGO / IMAGE
@restaurants_bp.route("/my/image", methods=["POST"])
@jwt_required()
def upload_restaurant_image():

    owner_id = current_owner()

    if owner_id is None:
        return jsonify({
            "message": "Restaurant owner access required"
        }), 403

    restaurant = Restaurant.query.filter_by(
        owner_id=owner_id
    ).order_by(Restaurant.id.desc()).first()

    if not restaurant:
        return jsonify({
            "message": "Restaurant not found"
        }), 404

    if restaurant.approval_status == "suspended":
        return jsonify({
            "message": "Suspended restaurants cannot upload images"
        }), 403

    if "image" not in request.files:
        return jsonify({
            "message": "Please select an image"
        }), 400

    file = request.files["image"]

    if not file or not file.filename:
        return jsonify({
            "message": "No image selected"
        }), 400

    allowed_formats = {
        "JPEG": ("jpg", "JPEG"),
        "PNG": ("png", "PNG"),
        "WEBP": ("webp", "WEBP")
    }

    upload_folder = Path(
        current_app.config["UPLOAD_FOLDER"]
    ) / "restaurants"

    new_file_path = None

    try:
        # Read and validate image format
        image = Image.open(file.stream)
        original_format = image.format

        if original_format not in allowed_formats:
            return jsonify({
                "message": "Only JPG, PNG and WebP images are allowed"
            }), 400

        image.verify()

        # Reopen after verify
        file.stream.seek(0)
        image = Image.open(file.stream)

        width, height = image.size

        if width <= 0 or height <= 0:
            return jsonify({
                "message": "Invalid image dimensions"
            }), 400

        if width > 6000 or height > 6000 or width * height > 20000000:
            return jsonify({
                "message": "Image dimensions are too large"
            }), 400

        image.load()

        # Correct image orientation using EXIF
        image = ImageOps.exif_transpose(image)

        extension, output_format = allowed_formats[original_format]

        # Resize large images while preserving aspect ratio
        image.thumbnail((1600, 1600))

        # Convert to supported color mode
        if output_format == "JPEG":
            image = image.convert("RGB")
        elif output_format == "PNG":
            image = image.convert("RGBA")
        else:
            image = image.convert("RGBA")

        upload_folder.mkdir(parents=True, exist_ok=True)

        filename = f"{uuid.uuid4().hex}.{extension}"
        new_file_path = upload_folder / filename

        image.save(
            new_file_path,
            format=output_format,
            optimize=True
        )

        image_url = f"/static/uploads/restaurants/{filename}"

        old_image_url = restaurant.image_url

        restaurant.image_url = image_url

        db.session.commit()

        # Delete old local restaurant image after successful commit
        if old_image_url and old_image_url.startswith(
            "/static/uploads/restaurants/"
        ):
            old_filename = old_image_url.rsplit("/", 1)[-1]
            old_path = upload_folder / old_filename

            if old_path.is_file():
                old_path.unlink()

        publish_event(
            "restaurant_updated",
            {"restaurant": restaurant_data(restaurant)},
            public=True,
        )

        return jsonify({
            "message": "Restaurant image uploaded successfully",
            "image_url": restaurant.image_url,
            "restaurant": restaurant_data(restaurant)
        }), 200

    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        db.session.rollback()

        if new_file_path and new_file_path.exists():
            new_file_path.unlink()

        return jsonify({
            "message": "Invalid or corrupted image file"
        }), 400

    except Exception:
        db.session.rollback()

        if new_file_path and new_file_path.exists():
            new_file_path.unlink()

        current_app.logger.exception(
            "Restaurant image upload failed"
        )

        return jsonify({
            "message": "Could not upload restaurant image"
        }), 500
