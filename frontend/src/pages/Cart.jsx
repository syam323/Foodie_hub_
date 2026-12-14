import { useMemo } from "react";
import {
  Icon,
  formatINR,
  resolveImageUrl,
  useApp,
} from "../components/Protectedroute";

export default function Cart() {
  const {
    cart,
    cartCount,
    cartTotal,
    changeCartQuantity,
    removeFromCart,
    clearCart,
    token,
    user,
    navigate,
  } = useApp();

  const groupedByRestaurant = useMemo(() => {
    const groups = {};
    for (const entry of Object.values(cart)) {
      const restId = entry.food.restaurant_id;
      if (!groups[restId]) {
        groups[restId] = {
          restaurant_id: restId,
          restaurant_name: entry.food.restaurant_name || `Kitchen #${restId}`,
          items: [],
          subtotal: 0,
        };
      }
      groups[restId].items.push(entry);
      groups[restId].subtotal += Number(entry.food.price) * entry.quantity;
    }
    return Object.values(groups);
  }, [cart]);

  return (
    <div className="fh-container fh-animate-in">
      <div className="fh-page-header">
        <div>
          <h1>Your Culinary Cart</h1>
          <p>
            {cartCount === 0
              ? "Add fresh dishes from our partner kitchens to begin."
              : `${cartCount} ${
                  cartCount === 1 ? "item" : "items"
                } across ${groupedByRestaurant.length} ${
                  groupedByRestaurant.length === 1 ? "kitchen" : "kitchens"
                }.`}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {cartCount > 0 && (
            <button
              type="button"
              className="fh-btn fh-btn-danger fh-btn-sm"
              onClick={clearCart}
            >
              <Icon name="trash" size={15} />
              Clear Cart
            </button>
          )}
          <button
            type="button"
            className="fh-btn fh-btn-outline fh-btn-sm"
            onClick={() => navigate("/")}
          >
            <Icon name="arrowLeft" size={15} />
            Continue Browsing
          </button>
        </div>
      </div>

      {cartCount === 0 ? (
        <div className="fh-empty" style={{ marginBottom: 56 }}>
          <div
            className="fh-kpi-icon"
            style={{ margin: "0 auto 14px", width: 52, height: 52 }}
          >
            <Icon name="bag" size={24} />
          </div>
          <h2 style={{ fontFamily: "var(--font-display)", marginBottom: 8 }}>
            Your cart is empty
          </h2>
          <p style={{ marginBottom: 20 }}>
            Discover freshly cooked dishes from open kitchens near you.
          </p>
          <button
            type="button"
            className="fh-btn fh-btn-primary"
            onClick={() => navigate("/")}
          >
            Explore Menu
            <Icon name="arrowRight" size={16} />
          </button>
        </div>
      ) : (
        <div className="fh-two-col">
          <div>
            {groupedByRestaurant.map((group) => (
              <section
                className="fh-card fh-cart-group"
                key={group.restaurant_id}
              >
                <div className="fh-cart-group-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className="fh-kpi-icon">
                      <Icon name="store" size={17} />
                    </span>
                    <div>
                      <strong style={{ fontSize: 16 }}>
                        {group.restaurant_name}
                      </strong>
                      <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                        Separate kitchen order · Subtotal{" "}
                        {formatINR(group.subtotal)}
                      </div>
                    </div>
                  </div>
                </div>

                {group.items.map(({ food, quantity }) => {
                  const img = resolveImageUrl(food.image_url);
                  return (
                    <div className="fh-cart-item" key={food.id}>
                      <div className="fh-cart-thumb">
                        {img ? (
                          <img src={img} alt={food.name} />
                        ) : (
                          <Icon name="utensils" size={22} />
                        )}
                      </div>

                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <span
                            className={`fh-veg-mark ${
                              food.is_veg ? "veg" : "nonveg"
                            }`}
                            style={{ width: 16, height: 16 }}
                          >
                            <span
                              className="fh-veg-dot"
                              style={{ width: 7, height: 7 }}
                            />
                          </span>
                          <strong style={{ fontSize: 15.5 }}>
                            {food.name}
                          </strong>
                        </div>
                        <div
                          style={{
                            fontSize: 13,
                            color: "var(--ink-secondary)",
                            marginTop: 3,
                          }}
                        >
                          {formatINR(food.price)} each · {food.category}
                        </div>
                      </div>

                      <div className="fh-stepper">
                        <button
                          type="button"
                          onClick={() => changeCartQuantity(food.id, -1)}
                        >
                          <Icon name="minus" size={14} />
                        </button>
                        <span>{quantity}</span>
                        <button
                          type="button"
                          onClick={() => changeCartQuantity(food.id, 1)}
                          disabled={quantity >= 20}
                        >
                          <Icon name="plus" size={14} />
                        </button>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <strong style={{ fontFamily: "var(--font-mono)" }}>
                          {formatINR(Number(food.price) * quantity)}
                        </strong>
                        <button
                          type="button"
                          className="fh-btn fh-btn-ghost fh-btn-sm"
                          onClick={() => removeFromCart(food.id)}
                          aria-label={`Remove ${food.name}`}
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>

          {/* Summary Card */}
          <aside className="fh-card" style={{ position: "sticky", top: 90 }}>
            <h2 className="fh-card-title">Order Summary</h2>

            <div className="fh-summary-row">
              <span>Items Subtotal ({cartCount})</span>
              <span>{formatINR(cartTotal)}</span>
            </div>
            <div className="fh-summary-row">
              <span>Kitchen Orders Created</span>
              <span>{groupedByRestaurant.length}</span>
            </div>
            <div className="fh-summary-row">
              <span>Platform &amp; Packaging</span>
              <span style={{ color: "var(--success)", fontWeight: 700 }}>
                Free
              </span>
            </div>

            <div className="fh-summary-total">
              <span>Grand Total</span>
              <span style={{ fontFamily: "var(--font-mono)" }}>
                {formatINR(cartTotal)}
              </span>
            </div>

            <div style={{ marginTop: 20 }}>
              {!token ? (
                <>
                  <button
                    type="button"
                    className="fh-btn fh-btn-primary fh-btn-lg"
                    style={{ width: "100%" }}
                    onClick={() => navigate("/login")}
                  >
                    Sign In to Checkout
                    <Icon name="arrowRight" size={17} />
                  </button>
                  <p
                    style={{
                      fontSize: 12.5,
                      color: "var(--ink-muted)",
                      textAlign: "center",
                      marginTop: 10,
                    }}
                  >
                    Your cart items are preserved when you sign in.
                  </p>
                </>
              ) : user?.role !== "customer" ? (
                <div className="fh-alert info" style={{ marginBottom: 0 }}>
                  <Icon name="alert" size={18} />
                  <span>
                    Only customer accounts can place orders. Sign in with a
                    customer account to checkout.
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="fh-btn fh-btn-primary fh-btn-lg"
                  style={{ width: "100%" }}
                  onClick={() => navigate("/checkout")}
                >
                  Proceed to Checkout
                  <Icon name="arrowRight" size={17} />
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
