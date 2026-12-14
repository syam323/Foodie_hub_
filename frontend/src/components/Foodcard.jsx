import { useState } from "react";
import { Icon, formatINR, resolveImageUrl } from "./Protectedroute";

export default function FoodCard({
  food,
  quantity = 0,
  isCustomer = false,
  onAdd,
  onChangeQuantity,
  onViewCart,
  disabled = false,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const imageSrc = resolveImageUrl(food.image_url);
  const kitchenClosed = food.restaurant_is_open === false;
  const unavailable = food.available === false;

  return (
    <article className="fh-food-card">
      <div className="fh-food-media">
        {imageSrc && !imgFailed ? (
          <img
            src={imageSrc}
            alt={food.name}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="fh-food-placeholder">
            <Icon name="utensils" size={32} />
            <span style={{ fontSize: 12, opacity: 0.85 }}>{food.category}</span>
          </div>
        )}

        <div className="fh-food-badges">
          <span
            className={`fh-veg-mark ${food.is_veg ? "veg" : "nonveg"}`}
            title={food.is_veg ? "Vegetarian" : "Non-Vegetarian"}
          >
            <span className="fh-veg-dot" />
          </span>

          <span className="fh-prep-pill">
            <Icon name="clock" size={12} />
            {food.preparation_time || 20} mins
          </span>
        </div>
      </div>

      <div className="fh-food-body">
        <div className="fh-food-top">
          <span className="fh-food-category">{food.category}</span>
          <span className="fh-food-restaurant">
            {food.restaurant_name}
          </span>
        </div>

        <h3 className="fh-food-title">{food.name}</h3>

        <p className="fh-food-desc">
          {food.description ||
            "Prepared fresh to order using house-blended spices and seasonal ingredients."}
        </p>

        <div className="fh-food-footer">
          <div>
            <div className="fh-price">{formatINR(food.price)}</div>
            {kitchenClosed && (
              <span style={{ fontSize: 11.5, color: "var(--danger)", fontWeight: 600 }}>
                Kitchen closed
              </span>
            )}
          </div>

          {isCustomer && quantity > 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div className="fh-stepper">
                <button
                  type="button"
                  onClick={() => onChangeQuantity?.(food.id, -1)}
                  aria-label={`Decrease quantity of ${food.name}`}
                >
                  <Icon name="minus" size={14} />
                </button>
                <span>{quantity}</span>
                <button
                  type="button"
                  onClick={() => onChangeQuantity?.(food.id, 1)}
                  disabled={quantity >= 20}
                  aria-label={`Increase quantity of ${food.name}`}
                >
                  <Icon name="plus" size={14} />
                </button>
              </div>
              {onViewCart && (
                <button
                  type="button"
                  className="fh-btn fh-btn-dark fh-btn-sm"
                  onClick={onViewCart}
                  title="Open Cart"
                >
                  <Icon name="bag" size={13} />
                  Cart
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="fh-btn fh-btn-primary fh-btn-sm"
              disabled={disabled || kitchenClosed || unavailable}
              onClick={() => onAdd?.(food)}
            >
              {kitchenClosed ? (
                "Closed"
              ) : unavailable ? (
                "Sold Out"
              ) : !isCustomer ? (
                <>
                  <Icon name="lock" size={13} />
                  Sign in to Add
                </>
              ) : (
                <>
                  <Icon name="plus" size={14} />
                  Add
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
