
from flask import Flask, jsonify, request, Response, stream_with_context
from flask_cors import CORS
from flask_jwt_extended import decode_token

from config import Config
from extensions import db, jwt, migrate

from routes.auth import auth_bp
from routes.food import food_bp
from routes.orders import orders_bp
from routes.admin import admin_bp
from routes.customers import customers_bp
from routes.restaurants import restaurants_bp
from routes.payments import payments_bp

import models
from models import Restaurant, User
from services.order_services import sse_stream


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": [
                    "http://localhost:5173",
                    "http://127.0.0.1:5173",
                    "http://localhost:5174",
                    "http://127.0.0.1:5174",			
                ]
            }
        }
    )

    db.init_app(app)
    jwt.init_app(app)
    migrate.init_app(app, db)

    app.register_blueprint(auth_bp)
    app.register_blueprint(food_bp)
    app.register_blueprint(orders_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(customers_bp)
    app.register_blueprint(restaurants_bp)
    app.register_blueprint(payments_bp)

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({
            "status": "success",
            "application": "FoodieHub",
            "message": "Backend is running"
        }), 200

    @app.route("/api/stream", methods=["GET"])
    def realtime_stream():
        """Server-Sent Events stream for real-time orders, menus, and status updates."""
        token = request.args.get("token", "").strip()
        if not token:
            auth_header = request.headers.get("Authorization", "")
            if auth_header.startswith("Bearer "):
                token = auth_header[7:].strip()

        user_id = None
        role = None
        restaurant_id = None

        if token:
            try:
                decoded = decode_token(token)
                raw_sub = decoded.get("sub")
                uid = int(raw_sub) if raw_sub is not None else None
                if uid is not None:
                    user = db.session.get(User, uid)
                    if user and user.is_active:
                        user_id = user.id
                        role = user.role
                        if role == "restaurant_owner":
                            rest = Restaurant.query.filter_by(
                                owner_id=user.id
                            ).order_by(Restaurant.id.desc()).first()
                            if rest:
                                restaurant_id = rest.id
            except Exception:
                pass

        return Response(
            stream_with_context(
                sse_stream(
                    user_id=user_id,
                    role=role,
                    restaurant_id=restaurant_id,
                )
            ),
            mimetype="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
                "Connection": "keep-alive",
            },
        )

    return app


app = create_app()

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=5000,
        debug=True
    )
