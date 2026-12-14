import { useEffect, useMemo, useState } from "react";
import FoodCard from "../components/Foodcard";
import RestaurantCard from "../components/RestaurantCard";
import {
  Icon,
  ORDER_FLOW,
  STATUS_META,
  apiRequest,
  formatDateTime,
  formatINR,
  useApp,
} from "../components/Protectedroute";

export default function Home({ view = "explore" }) {
  const {
    foods,
    restaurants,
    orders,
    cart,
    token,
    user,
    addToCart,
    changeCartQuantity,
    refreshStorefront,
    refreshOrders,
    updateCustomerProfile,
    navigate,
    showToast,
  } = useApp();

  const [search, setSearch] = useState("");
  const [selectedRestaurantId, setSelectedRestaurantId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [dietFilter, setDietFilter] = useState("all");
  const [openOnly, setOpenOnly] = useState(false);

  // Profile state
  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    address: user?.address || "",
  });
  const [profileLoading, setProfileLoading] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);

  useEffect(() => {
    if (view === "orders" && token && user?.role === "customer") {
      refreshOrders();
    }
  }, [view, token, user?.role, refreshOrders]);

  useEffect(() => {
    if (view === "profile" && token && user?.role === "customer") {
      apiRequest("/customers/me", {}, token)
        .then((data) => {
          if (data.customer) {
            setProfileForm({
              name: data.customer.name || "",
              phone: data.customer.phone || "",
              address: data.customer.address || "",
            });
          }
        })
        .catch(() => {});
    }
  }, [view, token, user?.role]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(foods.map((f) => f.category).filter(Boolean))
    );
    return ["All", ...unique];
  }, [foods]);

  const dishCountByRestaurant = useMemo(() => {
    const map = {};
    for (const f of foods) {
      map[f.restaurant_id] = (map[f.restaurant_id] || 0) + 1;
    }
    return map;
  }, [foods]);

  const restaurantOpenMap = useMemo(() => {
    const map = {};
    for (const r of restaurants) {
      map[r.id] = r.is_open;
    }
    return map;
  }, [restaurants]);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return foods.filter((food) => {
      if (
        selectedRestaurantId &&
        food.restaurant_id !== selectedRestaurantId
      ) {
        return false;
      }
      if (
        selectedCategory !== "All" &&
        food.category !== selectedCategory
      ) {
        return false;
      }
      if (dietFilter === "veg" && !food.is_veg) return false;
      if (dietFilter === "nonveg" && food.is_veg) return false;

      const isOpen =
        food.restaurant_is_open ?? restaurantOpenMap[food.restaurant_id] ?? true;
      if (openOnly && !isOpen) return false;

      if (q) {
        const hay = `${food.name} ${food.category} ${food.description || ""} ${
          food.restaurant_name || ""
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    foods,
    search,
    selectedRestaurantId,
    selectedCategory,
    dietFilter,
    openOnly,
    restaurantOpenMap,
  ]);

  const activeCustomerOrders = useMemo(
    () =>
      orders.filter(
        (o) => !["completed", "cancelled"].includes(o.status)
      ),
    [orders]
  );

  async function handleCancelOrder(orderId) {
    setCancellingOrderId(orderId);
    try {
      await apiRequest(
        `/orders/${orderId}/cancel`,
        { method: "PATCH" },
        token
      );
      showToast(`Order #${orderId} cancelled.`, "info");
      await refreshOrders();
    } catch (err) {
      showToast(err.message || "Could not cancel order.", "error");
    } finally {
      setCancellingOrderId(null);
    }
  }

  async function handleProfileSave(e) {
    e.preventDefault();
    setProfileLoading(true);
    try {
      const data = await apiRequest(
        "/customers/me",
        {
          method: "PUT",
          body: JSON.stringify({
            name: profileForm.name.trim(),
            phone: profileForm.phone.trim(),
            address: profileForm.address.trim(),
          }),
        },
        token
      );
      if (data.customer) {
        updateCustomerProfile(data.customer);
      }
      showToast("Delivery profile updated!", "success");
    } catch (err) {
      showToast(err.message || "Failed to update profile.", "error");
    } finally {
      setProfileLoading(false);
    }
  }

  // -------------------- VIEW: CUSTOMER LIVE ORDERS --------------------
  if (view === "orders") {
    return (
      <div className="fh-container fh-animate-in">
        <div className="fh-page-header">
          <div>
            <h1>Live Order Tracker &amp; History</h1>
            <p>
              Real-time kitchen progress updates automatically as restaurants
              accept, prepare, and complete your meals.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button
              type="button"
              className="fh-btn fh-btn-outline"
              onClick={refreshOrders}
            >
              <Icon name="refresh" size={16} />
              Refresh
            </button>
            <button
              type="button"
              className="fh-btn fh-btn-primary"
              onClick={() => navigate("/")}
            >
              <Icon name="utensils" size={16} />
              Order More Food
            </button>
          </div>
        </div>

        {orders.length === 0 ? (
          <div className="fh-empty" style={{ marginBottom: 48 }}>
            <div
              className="fh-kpi-icon"
              style={{ margin: "0 auto 14px", width: 48, height: 48 }}
            >
              <Icon name="receipt" size={22} />
            </div>
            <h3 style={{ marginBottom: 6 }}>No orders placed yet</h3>
            <p style={{ marginBottom: 18 }}>
              Explore fresh dishes from our verified partner kitchens and place
              your first order.
            </p>
            <button
              type="button"
              className="fh-btn fh-btn-primary"
              onClick={() => navigate("/")}
            >
              Browse Menu
            </button>
          </div>
        ) : (
          <div style={{ paddingBottom: 48 }}>
            {orders.map((order) => {
              const meta = STATUS_META[order.status] || {
                label: order.status,
                badge: "fh-badge-neutral",
              };
              const currentIdx = ORDER_FLOW.indexOf(order.status);

              return (
                <article className="fh-order-card" key={order.id}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 14,
                      flexWrap: "wrap",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          marginBottom: 4,
                        }}
                      >
                        <strong style={{ fontSize: 18 }}>
                          Order #{order.id}
                        </strong>
                        <span className={`fh-badge ${meta.badge}`}>
                          {meta.label}
                        </span>
                        <span
                          className={`fh-badge ${
                            order.payment_status === "paid"
                              ? "fh-badge-success"
                              : "fh-badge-warning"
                          }`}
                        >
                          {order.payment_method === "online"
                            ? `Online · ${order.payment_status}`
                            : `COD · ${order.payment_status}`}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: 13.5,
                          color: "var(--ink-secondary)",
                        }}
                      >
                        <strong>{order.restaurant_name}</strong> · Placed{" "}
                        {formatDateTime(order.created_at)}
                      </div>
                    </div>

                    <div style={{ textAlign: "right" }}>
                      <div className="fh-price">
                        {formatINR(order.total_amount)}
                      </div>
                      {order.status === "pending" && (
                        <button
                          type="button"
                          className="fh-btn fh-btn-danger fh-btn-sm"
                          style={{ marginTop: 8 }}
                          disabled={cancellingOrderId === order.id}
                          onClick={() => handleCancelOrder(order.id)}
                        >
                          {cancellingOrderId === order.id
                            ? "Cancelling..."
                            : "Cancel Order"}
                        </button>
                      )}
                    </div>
                  </div>

                  {order.status !== "cancelled" && (
                    <div className="fh-order-timeline">
                      {ORDER_FLOW.map((step, idx) => {
                        const reached = currentIdx >= idx;
                        const isCurrent = currentIdx === idx;
                        return (
                          <div
                            key={step}
                            className={`fh-timeline-step ${
                              reached ? "reached" : ""
                            } ${isCurrent ? "current" : ""}`}
                          >
                            <div className="fh-timeline-bar" />
                            <span className="fh-timeline-label">
                              {STATUS_META[step]?.label || step}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1.4fr 1fr",
                      gap: 16,
                      paddingTop: 14,
                      borderTop: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          textTransform: "uppercase",
                          color: "var(--ink-muted)",
                          marginBottom: 6,
                        }}
                      >
                        Items Ordered
                      </div>
                      {order.items?.map((item, idx) => (
                        <div
                          key={`${item.food_id}-${idx}`}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 14,
                            padding: "4px 0",
                          }}
                        >
                          <span>
                            {item.quantity} × {item.food_name}
                          </span>
                          <span style={{ fontFamily: "var(--font-mono)" }}>
                            {formatINR(
                              item.subtotal ||
                                Number(item.unit_price) * item.quantity
                            )}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        fontSize: 13.5,
                        color: "var(--ink-secondary)",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          textTransform: "uppercase",
                          color: "var(--ink-muted)",
                          marginBottom: 6,
                        }}
                      >
                        Delivery Details
                      </div>
                      <p style={{ marginBottom: 4 }}>
                        <Icon name="mapPin" size={13} />{" "}
                        {order.delivery_address}
                      </p>
                      <p>
                        <Icon name="phone" size={13} /> {order.customer_phone}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // -------------------- VIEW: CUSTOMER PROFILE --------------------
  if (view === "profile") {
    return (
      <div
        className="fh-container fh-animate-in"
        style={{ maxWidth: 680, paddingBottom: 56 }}
      >
        <div className="fh-page-header">
          <div>
            <h1>Account &amp; Delivery Profile</h1>
            <p>
              Keep your default contact number and delivery address ready for
              instant checkout.
            </p>
          </div>
        </div>

        <div className="fh-card">
          <form onSubmit={handleProfileSave}>
            <div className="fh-form-row">
              <div className="fh-form-group">
                <label className="fh-label" htmlFor="prof-name">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  className="fh-input"
                  value={profileForm.name}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, name: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="fh-form-group">
                <label className="fh-label" htmlFor="prof-phone">
                  Phone Number
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  className="fh-input"
                  value={profileForm.phone}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, phone: e.target.value }))
                  }
                  required
                />
              </div>
            </div>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="prof-email">
                Email Address (verified)
              </label>
              <input
                id="prof-email"
                type="email"
                className="fh-input"
                value={user?.email || ""}
                disabled
                style={{ background: "var(--bg-subtle)" }}
              />
            </div>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="prof-address">
                Default Delivery Address
              </label>
              <textarea
                id="prof-address"
                rows={3}
                className="fh-textarea"
                value={profileForm.address}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, address: e.target.value }))
                }
                required
              />
            </div>

            <button
              type="submit"
              className="fh-btn fh-btn-primary"
              disabled={profileLoading}
            >
              {profileLoading ? "Saving Changes..." : "Save Profile"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isCustomer = Boolean(token && user?.role === "customer");

  function handleSelectRestaurant(restaurant) {
    if (!token) {
      showToast(
        "Please sign in or register as a customer to open restaurants and order.",
        "info"
      );
      navigate("/login");
      return;
    }
    setSelectedRestaurantId((prev) =>
      prev === restaurant.id ? null : restaurant.id
    );
  }

  function handleAddFood(food) {
    if (!token) {
      showToast(
        "Please sign in or register as a customer to add items to your cart.",
        "info"
      );
      navigate("/login");
      return;
    }
    addToCart(food);
  }

  // -------------------- VIEW: EXPLORE STOREFRONT --------------------
  const openRestaurantsCount = restaurants.filter((r) => r.is_open).length;

  return (
    <div className="fh-container fh-animate-in">
      {/* Hero Banner */}
      <section className="fh-hero">
        <div className="fh-hero-banner">
          <div>
            <span className="fh-hero-kicker">
              <span className="fh-live-dot" />
              Live Culinary Marketplace · Real-Time Updates
            </span>
            <h1 className="fh-hero-title">
              Freshly crafted dishes, delivered straight from local kitchens.
            </h1>
            <p className="fh-hero-desc">
              Browse verified neighborhood restaurants, filter by cravings or
              dietary preference, and watch your meal progress live from
              preparation to doorstep.
            </p>

            <div className="fh-hero-search">
              <div className="fh-hero-search-input">
                <Icon name="search" size={18} />
                <input
                  type="text"
                  placeholder="Search biryani, curries, starters, or kitchen..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {search && (
                <button
                  type="button"
                  className="fh-btn fh-btn-ghost fh-btn-sm"
                  onClick={() => setSearch("")}
                >
                  Clear
                </button>
              )}
              <a href="#menu-catalog" className="fh-btn fh-btn-primary">
                Explore Menu
              </a>
            </div>
          </div>

          <div className="fh-hero-metrics">
            <div className="fh-hero-stat-card">
              <strong>{restaurants.length}</strong>
              <span>Verified Partner Kitchens</span>
            </div>
            <div className="fh-hero-stat-card">
              <strong>{openRestaurantsCount}</strong>
              <span>Kitchens Open Right Now</span>
            </div>
            <div className="fh-hero-stat-card">
              <strong>{foods.length}</strong>
              <span>Fresh Dishes Available</span>
            </div>
            <div className="fh-hero-stat-card">
              <strong>Live</strong>
              <span>SSE Order &amp; Menu Sync</span>
            </div>
          </div>
        </div>
      </section>

      {/* Active Order Live Banner */}
      {token && user?.role === "customer" && activeCustomerOrders.length > 0 && (
        <div
          className="fh-card"
          style={{
            marginBottom: 26,
            background: "linear-gradient(90deg, #fff7ed 0%, #ffffff 100%)",
            borderColor: "var(--brand-border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span className="fh-kpi-icon">
              <Icon name="chef" size={18} />
            </span>
            <div>
              <strong style={{ fontSize: 15 }}>
                {activeCustomerOrders.length} active{" "}
                {activeCustomerOrders.length === 1 ? "order" : "orders"} in
                progress
              </strong>
              <p style={{ fontSize: 13.5, color: "var(--ink-secondary)" }}>
                Latest: Order #{activeCustomerOrders[0].id} from{" "}
                {activeCustomerOrders[0].restaurant_name} ·{" "}
                <strong style={{ color: "var(--brand-primary)" }}>
                  {STATUS_META[activeCustomerOrders[0].status]?.label ||
                    activeCustomerOrders[0].status}
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            className="fh-btn fh-btn-primary fh-btn-sm"
            onClick={() => navigate("/orders")}
          >
            Track Live Orders
            <Icon name="arrowRight" size={15} />
          </button>
        </div>
      )}

      {/* Partner Kitchens Section */}
      <section className="fh-section">
        <div className="fh-section-head">
          <div>
            <h2>Partner Kitchens</h2>
            <p>
              Select a restaurant to focus its menu, or browse everything below.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {selectedRestaurantId && (
              <button
                type="button"
                className="fh-btn fh-btn-outline fh-btn-sm"
                onClick={() => setSelectedRestaurantId(null)}
              >
                Show All Restaurants
              </button>
            )}
            <button
              type="button"
              className="fh-btn fh-btn-ghost fh-btn-sm"
              onClick={refreshStorefront}
            >
              <Icon name="refresh" size={15} />
              Sync
            </button>
          </div>
        </div>

        {restaurants.length === 0 ? (
          <div className="fh-empty">
            <p style={{ fontWeight: 700 }}>
              No approved partner restaurants available yet.
            </p>
            <p style={{ fontSize: 13.5, marginTop: 4 }}>
              Register a restaurant partner and approve it from the Admin
              Console to go live.
            </p>
          </div>
        ) : (
          <div className="fh-restaurant-grid">
            {restaurants.map((restaurant) => (
              <RestaurantCard
                key={restaurant.id}
                restaurant={restaurant}
                dishCount={dishCountByRestaurant[restaurant.id] || 0}
                isAuthenticated={isCustomer}
                selected={selectedRestaurantId === restaurant.id}
                onSelect={handleSelectRestaurant}
              />
            ))}
          </div>
        )}
      </section>

      {/* Food Menu Catalog */}
      <section className="fh-section" id="menu-catalog">
        <div className="fh-section-head">
          <div>
            <h2>
              {selectedRestaurantId
                ? `${
                    restaurants.find((r) => r.id === selectedRestaurantId)
                      ?.name || "Selected Kitchen"
                  } Menu`
                : "Curated Menu"}
            </h2>
            <p>
              Showing {filteredFoods.length} of {foods.length} available dishes.
            </p>
          </div>
        </div>

        <div className="fh-filter-bar">
          <div className="fh-pill-row">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`fh-chip ${
                  selectedCategory === cat ? "active" : ""
                }`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="fh-pill-row">
            <button
              type="button"
              className={`fh-chip ${dietFilter === "all" ? "active" : ""}`}
              onClick={() => setDietFilter("all")}
            >
              All Diets
            </button>
            <button
              type="button"
              className={`fh-chip ${dietFilter === "veg" ? "active" : ""}`}
              onClick={() => setDietFilter("veg")}
            >
              Pure Veg
            </button>
            <button
              type="button"
              className={`fh-chip ${dietFilter === "nonveg" ? "active" : ""}`}
              onClick={() => setDietFilter("nonveg")}
            >
              Non-Veg
            </button>
            <button
              type="button"
              className={`fh-chip ${openOnly ? "active" : ""}`}
              onClick={() => setOpenOnly((prev) => !prev)}
            >
              Open Kitchens Only
            </button>
          </div>
        </div>

        {filteredFoods.length === 0 ? (
          <div className="fh-empty">
            <p style={{ fontWeight: 700, marginBottom: 6 }}>
              No dishes match your current filters
            </p>
            <p style={{ fontSize: 13.5, marginBottom: 16 }}>
              Try clearing your search query or switching category/diet filters.
            </p>
            <button
              type="button"
              className="fh-btn fh-btn-outline fh-btn-sm"
              onClick={() => {
                setSearch("");
                setSelectedCategory("All");
                setSelectedRestaurantId(null);
                setDietFilter("all");
                setOpenOnly(false);
              }}
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="fh-food-grid">
            {filteredFoods.map((food) => {
              const enrichedFood = {
                ...food,
                restaurant_is_open:
                  food.restaurant_is_open ??
                  restaurantOpenMap[food.restaurant_id],
              };
              return (
                <FoodCard
                  key={food.id}
                  food={enrichedFood}
                  quantity={isCustomer ? cart[food.id]?.quantity || 0 : 0}
                  isCustomer={isCustomer}
                  onAdd={handleAddFood}
                  onChangeQuantity={changeCartQuantity}
                  onViewCart={() => navigate("/cart")}
                  disabled={
                    user?.role === "admin" || user?.role === "restaurant_owner"
                  }
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
