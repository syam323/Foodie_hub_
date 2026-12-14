import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Icon,
  STATUS_META,
  apiRequest,
  formatDateTime,
  formatINR,
  resolveImageUrl,
  useApp,
} from "../components/Protectedroute";

export default function RestaurantDashboard() {
  const { token, liveVersion, navigate, showToast } = useApp();

  const [restaurant, setRestaurant] = useState(null);
  const [orders, setOrders] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("orders");
  const [orderFilter, setOrderFilter] = useState("all");
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [togglingOpen, setTogglingOpen] = useState(false);

  const [profileForm, setProfileForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    description: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      const [restRes, ordersRes] = await Promise.all([
        apiRequest("/restaurants/my", {}, token),
        apiRequest("/orders/restaurant", {}, token),
      ]);

      if (restRes.restaurant) {
        setRestaurant(restRes.restaurant);
        setProfileForm((prev) =>
          prev.name
            ? prev
            : {
                name: restRes.restaurant.name || "",
                phone: restRes.restaurant.phone || "",
                email: restRes.restaurant.email || "",
                address: restRes.restaurant.address || "",
                description: restRes.restaurant.description || "",
              }
        );
      }
      setOrders(ordersRes.orders || []);
      setMetrics(ordersRes.metrics || null);
    } catch (err) {
      showToast(err.message || "Failed to load kitchen console.", "error");
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData, liveVersion]);

  async function toggleOpenStatus() {
    if (!restaurant) return;
    setTogglingOpen(true);
    try {
      const res = await apiRequest(
        "/restaurants/my/status",
        {
          method: "PATCH",
          body: JSON.stringify({ is_open: !restaurant.is_open }),
        },
        token
      );
      setRestaurant((prev) => ({ ...prev, is_open: res.is_open }));
      showToast(
        res.is_open
          ? "Kitchen is now OPEN for live customer orders."
          : "Kitchen is now CLOSED.",
        "success"
      );
    } catch (err) {
      showToast(err.message || "Could not update open status.", "error");
    } finally {
      setTogglingOpen(false);
    }
  }

  async function changeOrderStatus(orderId, status) {
    setBusyOrderId(orderId);
    try {
      await apiRequest(
        `/orders/${orderId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
        token
      );
      showToast(`Order #${orderId} updated to ${status}.`, "success");
      await loadData();
    } catch (err) {
      showToast(err.message || "Unable to update order status.", "error");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function collectCod(orderId) {
    setBusyOrderId(orderId);
    try {
      await apiRequest(
        `/payments/orders/${orderId}/cod/collect`,
        { method: "POST" },
        token
      );
      showToast(`COD payment recorded for Order #${orderId}.`, "success");
      await loadData();
    } catch (err) {
      showToast(err.message || "Could not mark COD collected.", "error");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleProfileUpdate(event) {
    event.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest(
        "/restaurants/my",
        {
          method: "PUT",
          body: JSON.stringify({
            name: profileForm.name.trim(),
            phone: profileForm.phone.trim(),
            email: profileForm.email.trim(),
            address: profileForm.address.trim(),
            description: profileForm.description.trim(),
          }),
        },
        token
      );
      if (res.restaurant) {
        setRestaurant(res.restaurant);
      }
      showToast("Restaurant profile updated!", "success");
    } catch (err) {
      showToast(err.message || "Could not update profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const res = await apiRequest(
        "/restaurants/my/image",
        { method: "POST", body: formData },
        token
      );
      if (res.restaurant) {
        setRestaurant(res.restaurant);
      }
      showToast("Restaurant cover photo updated!", "success");
    } catch (err) {
      showToast(err.message || "Image upload failed.", "error");
    } finally {
      setUploadingImage(false);
      event.target.value = "";
    }
  }

  const filteredOrders = useMemo(() => {
    if (orderFilter === "all") return orders;
    if (orderFilter === "active") {
      return orders.filter((o) =>
        ["pending", "accepted", "preparing", "ready"].includes(o.status)
      );
    }
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  if (loading) {
    return (
      <div className="fh-container" style={{ padding: "64px 24px" }}>
        <div className="fh-empty">Loading Kitchen Command Center...</div>
      </div>
    );
  }

  const approvalMeta = STATUS_META[restaurant?.approval_status] || {
    label: restaurant?.approval_status || "Pending",
    badge: "fh-badge-warning",
  };

  return (
    <div className="fh-container fh-animate-in" style={{ paddingBottom: 56 }}>
      <div className="fh-page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <h1>{restaurant?.name || "Kitchen Command Center"}</h1>
            <span className={`fh-badge ${approvalMeta.badge}`}>
              {approvalMeta.label}
            </span>
          </div>
          <p>
            Manage live customer tickets, kitchen availability, and restaurant
            profile in real time.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`fh-btn ${
              restaurant?.is_open ? "fh-btn-success" : "fh-btn-outline"
            }`}
            disabled={
              togglingOpen || restaurant?.approval_status !== "approved"
            }
            onClick={toggleOpenStatus}
          >
            <Icon name="power" size={16} />
            {togglingOpen
              ? "Updating..."
              : restaurant?.is_open
                ? "Kitchen Open (Click to Close)"
                : "Kitchen Closed (Click to Open)"}
          </button>

          <button
            type="button"
            className="fh-btn fh-btn-primary"
            onClick={() => navigate("/restaurant/menu")}
          >
            <Icon name="utensils" size={16} />
            Manage Menu
          </button>
        </div>
      </div>

      {/* Approval Alert */}
      {restaurant?.approval_status !== "approved" && (
        <div
          className={`fh-alert ${
            restaurant?.approval_status === "pending" ? "info" : "error"
          }`}
        >
          <Icon name="alert" size={18} />
          <div>
            <strong>
              Kitchen status: {restaurant?.approval_status?.toUpperCase()}
            </strong>
            <div>
              {restaurant?.approval_status === "pending"
                ? "Your restaurant application is awaiting administrator approval. You can prepare your menu in Menu Studio while waiting."
                : "Your restaurant cannot accept orders or open in its current status."}
            </div>
          </div>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="fh-kpi-grid">
        <div className="fh-kpi-card">
          <div className="fh-kpi-top">
            <span>Active Kitchen Queue</span>
            <span className="fh-kpi-icon">
              <Icon name="chef" size={17} />
            </span>
          </div>
          <div className="fh-kpi-value">{metrics?.active_orders ?? 0}</div>
        </div>

        <div className="fh-kpi-card">
          <div className="fh-kpi-top">
            <span>Completed Orders</span>
            <span className="fh-kpi-icon">
              <Icon name="check" size={17} />
            </span>
          </div>
          <div className="fh-kpi-value">{metrics?.completed_orders ?? 0}</div>
        </div>

        <div className="fh-kpi-card">
          <div className="fh-kpi-top">
            <span>Collected Revenue</span>
            <span className="fh-kpi-icon">
              <Icon name="card" size={17} />
            </span>
          </div>
          <div className="fh-kpi-value">
            {formatINR(metrics?.collected_revenue ?? 0)}
          </div>
        </div>

        <div className="fh-kpi-card">
          <div className="fh-kpi-top">
            <span>Storefront Visibility</span>
            <span className="fh-kpi-icon">
              <Icon name="store" size={17} />
            </span>
          </div>
          <div className="fh-kpi-value">
            {restaurant?.is_open ? "Open" : "Closed"}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="fh-tabs">
        <button
          type="button"
          className={`fh-tab ${activeTab === "orders" ? "active" : ""}`}
          onClick={() => setActiveTab("orders")}
        >
          <Icon name="receipt" size={16} />
          Live Orders ({orders.length})
        </button>
        <button
          type="button"
          className={`fh-tab ${activeTab === "profile" ? "active" : ""}`}
          onClick={() => setActiveTab("profile")}
        >
          <Icon name="store" size={16} />
          Kitchen Profile &amp; Branding
        </button>
        <button
          type="button"
          className="fh-btn fh-btn-ghost fh-btn-sm"
          style={{ marginLeft: "auto" }}
          onClick={loadData}
        >
          <Icon name="refresh" size={15} />
          Refresh
        </button>
      </div>

      {activeTab === "orders" && (
        <>
          <div className="fh-pill-row" style={{ marginBottom: 18 }}>
            {[
              { id: "all", label: "All Tickets" },
              { id: "active", label: "Active Queue" },
              { id: "pending", label: "Pending" },
              { id: "preparing", label: "Preparing" },
              { id: "ready", label: "Ready" },
              { id: "completed", label: "Completed" },
              { id: "cancelled", label: "Cancelled" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`fh-chip ${
                  orderFilter === tab.id ? "active" : ""
                }`}
                onClick={() => setOrderFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="fh-empty">
              <p style={{ fontWeight: 700, marginBottom: 4 }}>
                No orders in this queue
              </p>
              <p style={{ fontSize: 13.5 }}>
                New customer orders appear here instantaneously when placed.
              </p>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const meta = STATUS_META[order.status] || {
                label: order.status,
                badge: "fh-badge-neutral",
              };
              const isBusy = busyOrderId === order.id;
              const waitingOnlinePay =
                order.payment_method === "online" &&
                order.payment_status !== "paid";

              return (
                <article className="fh-order-card" key={order.id}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 14,
                      flexWrap: "wrap",
                      marginBottom: 14,
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          flexWrap: "wrap",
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
                          {order.payment_method.toUpperCase()} ·{" "}
                          {order.payment_status}
                        </span>
                      </div>
                      <p
                        style={{
                          fontSize: 13.5,
                          color: "var(--ink-secondary)",
                          marginTop: 4,
                        }}
                      >
                        Customer: <strong>{order.customer_name || "Customer"}</strong>{" "}
                        ({order.customer_phone}) ·{" "}
                        {formatDateTime(order.created_at)}
                      </p>
                      <p
                        style={{
                          fontSize: 13,
                          color: "var(--ink-muted)",
                          marginTop: 2,
                        }}
                      >
                        <Icon name="mapPin" size={13} /> {order.delivery_address}
                      </p>
                    </div>

                    <div style={{ textAlign: "right" }}>
                      <div className="fh-price">
                        {formatINR(order.total_amount)}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "var(--bg-subtle)",
                      marginBottom: 14,
                    }}
                  >
                    {order.items?.map((item, idx) => (
                      <div
                        key={`${item.food_id}-${idx}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 14,
                          padding: "3px 0",
                        }}
                      >
                        <span>
                          <strong>{item.quantity} ×</strong> {item.food_name}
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

                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {order.status === "pending" && (
                      <>
                        <button
                          type="button"
                          className="fh-btn fh-btn-primary fh-btn-sm"
                          disabled={isBusy || waitingOnlinePay}
                          title={
                            waitingOnlinePay
                              ? "Waiting for customer to complete online payment"
                              : "Accept order"
                          }
                          onClick={() =>
                            changeOrderStatus(order.id, "accepted")
                          }
                        >
                          {waitingOnlinePay
                            ? "Awaiting Online Payment"
                            : "Accept Order"}
                        </button>
                        <button
                          type="button"
                          className="fh-btn fh-btn-danger fh-btn-sm"
                          disabled={isBusy}
                          onClick={() =>
                            changeOrderStatus(order.id, "cancelled")
                          }
                        >
                          Reject Order
                        </button>
                      </>
                    )}

                    {order.status === "accepted" && (
                      <>
                        <button
                          type="button"
                          className="fh-btn fh-btn-primary fh-btn-sm"
                          disabled={isBusy}
                          onClick={() =>
                            changeOrderStatus(order.id, "preparing")
                          }
                        >
                          Start Preparing
                        </button>
                        <button
                          type="button"
                          className="fh-btn fh-btn-danger fh-btn-sm"
                          disabled={isBusy}
                          onClick={() =>
                            changeOrderStatus(order.id, "cancelled")
                          }
                        >
                          Cancel
                        </button>
                      </>
                    )}

                    {order.status === "preparing" && (
                      <button
                        type="button"
                        className="fh-btn fh-btn-success fh-btn-sm"
                        disabled={isBusy}
                        onClick={() => changeOrderStatus(order.id, "ready")}
                      >
                        Mark Ready for Delivery
                      </button>
                    )}

                    {order.status === "ready" && (
                      <button
                        type="button"
                        className="fh-btn fh-btn-dark fh-btn-sm"
                        disabled={isBusy}
                        onClick={() =>
                          changeOrderStatus(order.id, "completed")
                        }
                      >
                        Mark Completed
                      </button>
                    )}

                    {order.status === "completed" &&
                      order.payment_method === "cod" &&
                      order.payment_status !== "paid" && (
                        <button
                          type="button"
                          className="fh-btn fh-btn-success fh-btn-sm"
                          disabled={isBusy}
                          onClick={() => collectCod(order.id)}
                        >
                          <Icon name="cash" size={15} />
                          Confirm COD Collected
                        </button>
                      )}
                  </div>
                </article>
              );
            })
          )}
        </>
      )}

      {activeTab === "profile" && (
        <div className="fh-two-col">
          <form className="fh-card" onSubmit={handleProfileUpdate}>
            <h2 className="fh-card-title">Restaurant Details</h2>

            <div className="fh-form-row">
              <div className="fh-form-group">
                <label className="fh-label" htmlFor="rp-name">
                  Restaurant Name
                </label>
                <input
                  id="rp-name"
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
                <label className="fh-label" htmlFor="rp-phone">
                  Phone
                </label>
                <input
                  id="rp-phone"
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
              <label className="fh-label" htmlFor="rp-email">
                Public Contact Email
              </label>
              <input
                id="rp-email"
                type="email"
                className="fh-input"
                value={profileForm.email}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, email: e.target.value }))
                }
                required
              />
            </div>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="rp-addr">
                Kitchen Address
              </label>
              <input
                id="rp-addr"
                type="text"
                className="fh-input"
                value={profileForm.address}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, address: e.target.value }))
                }
                required
              />
            </div>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="rp-desc">
                Description
              </label>
              <textarea
                id="rp-desc"
                rows={3}
                className="fh-textarea"
                value={profileForm.description}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, description: e.target.value }))
                }
              />
            </div>

            <button
              type="submit"
              className="fh-btn fh-btn-primary"
              disabled={
                savingProfile || restaurant?.approval_status === "suspended"
              }
            >
              {savingProfile ? "Saving..." : "Save Kitchen Profile"}
            </button>
          </form>

          <aside className="fh-card">
            <h2 className="fh-card-title">Kitchen Cover Artwork</h2>
            <div
              className="fh-restaurant-cover"
              style={{ borderRadius: 14, marginBottom: 16 }}
            >
              {restaurant?.image_url ? (
                <img
                  src={resolveImageUrl(restaurant.image_url)}
                  alt={restaurant.name}
                />
              ) : (
                <div className="fh-cover-placeholder">
                  <Icon name="store" size={34} />
                </div>
              )}
            </div>

            <p
              style={{
                fontSize: 13.5,
                color: "var(--ink-secondary)",
                marginBottom: 14,
              }}
            >
              Upload a high-resolution JPG, PNG, or WebP photograph representing
              your kitchen or signature dishes (max 5 MB).
            </p>

            <label className="fh-btn fh-btn-outline" style={{ width: "100%" }}>
              <Icon name="upload" size={16} />
              {uploadingImage ? "Uploading..." : "Upload New Cover Image"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: "none" }}
                disabled={
                  uploadingImage || restaurant?.approval_status === "suspended"
                }
                onChange={handleImageUpload}
              />
            </label>
          </aside>
        </div>
      )}
    </div>
  );
}
