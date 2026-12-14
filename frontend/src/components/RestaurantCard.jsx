import { useState } from "react";
import { Icon, resolveImageUrl } from "./Protectedroute";

export default function RestaurantCard({
  restaurant,
  selected = false,
  dishCount,
  isAuthenticated = false,
  onSelect,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const imageSrc = resolveImageUrl(restaurant.image_url);
  const count = dishCount ?? restaurant.food_count ?? 0;

  return (
    <article
      className={`fh-restaurant-card ${selected ? "selected" : ""}`}
      onClick={() => onSelect?.(restaurant)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect?.(restaurant);
        }
      }}
    >
      <div className="fh-restaurant-cover">
        {imageSrc && !imgFailed ? (
          <img
            src={imageSrc}
            alt={restaurant.name}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="fh-cover-placeholder">
            <Icon name="store" size={34} />
          </div>
        )}

        <div className="fh-cover-overlay">
          <span
            className={`fh-badge ${
              restaurant.is_open ? "fh-badge-success" : "fh-badge-danger"
            }`}
            style={{ backdropFilter: "blur(8px)" }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: restaurant.is_open ? "#15803d" : "#dc2626",
              }}
            />
            {restaurant.is_open ? "Open Now" : "Closed"}
          </span>

          <span
            className="fh-prep-pill"
            style={{ fontSize: 12 }}
          >
            {count} {count === 1 ? "dish" : "dishes"}
          </span>
        </div>
      </div>

      <div className="fh-restaurant-body">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <h3>{restaurant.name}</h3>
          {selected && (
            <span className="fh-badge fh-badge-brand">Selected</span>
          )}
        </div>

        <p className="fh-restaurant-desc">
          {restaurant.description ||
            "Freshly prepared signature dishes crafted daily."}
        </p>

        <div className="fh-restaurant-meta">
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              maxWidth: "70%",
            }}
          >
            <Icon name="mapPin" size={13} />
            {restaurant.address}
          </span>
          <span style={{ color: "var(--brand-primary)", fontWeight: 700 }}>
            {!isAuthenticated
              ? "Sign in to open →"
              : selected
                ? "Show all"
                : "View menu →"}
          </span>
        </div>
      </div>
    </article>
  );
}
