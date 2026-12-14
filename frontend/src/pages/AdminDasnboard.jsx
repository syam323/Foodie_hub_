import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Icon,
  STATUS_META,
  apiRequest,
  formatDateTime,
  formatINR,
  useApp,
} from "../components/Protectedroute";

function AdminDashboard({ token: propToken, onLogout }) {
  const app = useApp();
  const token = propToken || app.token;
  const liveVersion = app.liveVersion;
  const showToast = app.showToast;

  const [restaurants, setRestaurants] = useState([]);
  const [pending, setPending] = useState([]);
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [restFilter, setRestFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    try {
      const [restRes, pendingRes, ordersRes, usersRes] = await Promise.all([
        apiRequest("/admin/restaurants", {}, token),
        apiRequest("/admin/restaurants/pending", {}, token),
        apiRequest("/admin/orders", {}, token),
        apiRequest("/admin/users", {}, token),
      ]);

      setRestaurants(restRes.restaurants || []);
      setPending(pendingRes.restaurants || []);
      setOrders(ordersRes.orders || []);
      setUsers(usersRes.users || []);
    } catch (err) {
      showToast(err.message || "Failed to load admin console.", "error");
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, liveVersion]);

  async function runRestaurantAction(id, action) {
    setBusyKey(`rest-${id}-${action}`);
    try {
      const res = await apiRequest(
        `/admin/restaurants/${id}/${action}`,
        { method: "POST" },
        token
      );
      showToast(res.message || `Restaurant #${id} ${action}d.`, "success");
      await loadDashboard();
    } catch (err) {
      showToast(err.message || `Could not ${action} restaurant.`, "error");
    } finally {
      setBusyKey("");
    }
  }

  async function confirmDeleteRestaurant() {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setBusyKey(`rest-${id}-delete`);
    try {
      const res = await apiRequest(
        `/admin/restaurants/${id}`,
        { method: "DELETE" },
        token
      );
      showToast(
        res.message || `Restaurant #${id} deleted permanently.`,
        "success"
      );
      setDeleteTarget(null);
      await loadDashboard();
    } catch (err) {
      showToast(err.message || "Could not delete restaurant.", "error");
    } finally {
      setBusyKey("");
    }
  }

  async function toggleUserStatus(userItem) {
    setBusyKey(`user-${userItem.id}`);
    try {
      const res = await apiRequest(
        `/admin/users/${userItem.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ is_active: !userItem.is_active }),
        },
        token
      );
      showToast(
        `${userItem.name} is now ${res.is_active ? "Active" : "Disabled"}.`,
        "info"
      );
      await loadDashboard();
    } catch (err) {
      showToast(err.message || "Could not update user status.", "error");
    } finally {
      setBusyKey("");
    }
  }

  const totalRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status !== "cancelled")
        .reduce((acc, o) => acc + Number(o.total_amount || 0), 0),
    [orders]
  );

  const filteredRestaurants = useMemo(() => {
    if (restFilter === "all") return restaurants;
    return restaurants.filter((r) => r.approval_status === restFilter);
  }, [restaurants, restFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) =>
      `#${o.id} ${o.restaurant_name || ""} ${o.customer_name || ""} ${
        o.customer_email || ""
      } ${o.status}`
        .toLowerCase()
        .includes(q)
    );
  }, [orders, orderSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  return (
    <div className="fh-container fh-animate-in" style={{ paddingBottom: 56 }}>
      <div className="fh-page-header">
        <div>
          <h1>Platform Admin Console</h1>
          <p>
            Approve partner restaurants, monitor live order flow, and govern
            platform accounts.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            className="fh-btn fh-btn-outline"
            onClick={loadDashboard}
          >
            <Icon name="refresh" size={16} />
            Sync Now
          </button>
          {onLogout && (
            <button
              type="button"
              className="fh-btn fh-btn-dark"
              onClick={onLogout}
            >
              <Icon name="logout" size={16} />
              Logout
            </button>
          )}
        </div>
      </div>

      {/* Executive KPI Cards */}
      <div className="fh-kpi-grid">
        <div className="fh-kpi-card">
          <div className="fh-kpi-top">
            <span>Partner Restaurants</span>
            <span className="fh-kpi-icon">
              <Icon name="store" size={17} />
            </span>
          </div>
          <div className="fh-kpi-value">{restaurants.length}</div>
        </div>

        <div className="fh-kpi-card">
          <div className="fh-kpi-top">
            <span>Pending Approvals</span>
            <span
              className="fh-kpi-icon"
              style={{
                background: pending.length > 0 ? "var(--warning-soft)" : undefined,
                color: pending.length > 0 ? "var(--warning)" : undefined,
              }}
            >
              <Icon name="clock" size={17} />
            </span>
          </div>
          <div className="fh-kpi-value">{pending.length}</div>
        </div>

        <div className="fh-kpi-card">
          <div className="fh-kpi-top">
            <span>Platform Orders</span>
            <span className="fh-kpi-icon">
              <Icon name="receipt" size={17} />
            </span>
          </div>
          <div className="fh-kpi-value">{orders.length}</div>
        </div>

        <div className="fh-kpi-card">
          <div className="fh-kpi-top">
            <span>Gross Order Value</span>
            <span className="fh-kpi-icon">
              <Icon name="card" size={17} />
            </span>
          </div>
          <div className="fh-kpi-value">{formatINR(totalRevenue)}</div>
        </div>

        <div className="fh-kpi-card">
          <div className="fh-kpi-top">
            <span>Registered Accounts</span>
            <span className="fh-kpi-icon">
              <Icon name="user" size={17} />
            </span>
          </div>
          <div className="fh-kpi-value">{users.length}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="fh-tabs">
        {[
          { id: "overview", label: "Overview" },
          { id: "restaurants", label: `Restaurants (${restaurants.length})` },
          { id: "orders", label: `Orders (${orders.length})` },
          { id: "users", label: `Users (${users.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`fh-tab ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="fh-empty">Loading platform telemetry...</div>
      ) : (
        <>
          {activeTab === "overview" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
              <section>
                <div className="fh-section-head">
                  <div>
                    <h2>Pending Restaurant Applications</h2>
                    <p>Review new kitchen onboarding submissions.</p>
                  </div>
                </div>
                <RestaurantTable
                  items={pending}
                  busyKey={busyKey}
                  onAction={runRestaurantAction}
                  onDeleteRequest={setDeleteTarget}
                  emptyText="All partner applications have been reviewed."
                />
              </section>

              <section>
                <div className="fh-section-head">
                  <div>
                    <h2>Latest Platform Orders</h2>
                    <p>Real-time activity across all partner kitchens.</p>
                  </div>
                </div>
                <OrdersTable items={orders.slice(0, 8)} />
              </section>
            </div>
          )}

          {activeTab === "restaurants" && (
            <>
              <div className="fh-pill-row" style={{ marginBottom: 18 }}>
                {["all", "pending", "approved", "rejected", "suspended"].map(
                  (status) => (
                    <button
                      key={status}
                      type="button"
                      className={`fh-chip ${
                        restFilter === status ? "active" : ""
                      }`}
                      onClick={() => setRestFilter(status)}
                    >
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </button>
                  )
                )}
              </div>

              <RestaurantTable
                items={filteredRestaurants}
                busyKey={busyKey}
                onAction={runRestaurantAction}
                onDeleteRequest={setDeleteTarget}
                emptyText="No restaurants match this filter."
              />
            </>
          )}

          {activeTab === "orders" && (
            <>
              <div style={{ marginBottom: 16, maxWidth: 380 }}>
                <div className="fh-input-wrap">
                  <span className="fh-input-icon">
                    <Icon name="search" size={16} />
                  </span>
                  <input
                    type="text"
                    className="fh-input has-icon"
                    placeholder="Search order ID, customer, or restaurant..."
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                  />
                </div>
              </div>
              <OrdersTable items={filteredOrders} />
            </>
          )}

          {activeTab === "users" && (
            <>
              <div style={{ marginBottom: 16, maxWidth: 380 }}>
                <div className="fh-input-wrap">
                  <span className="fh-input-icon">
                    <Icon name="search" size={16} />
                  </span>
                  <input
                    type="text"
                    className="fh-input has-icon"
                    placeholder="Search users by name, email, or role..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="fh-empty">No matching user accounts.</div>
              ) : (
                <div className="fh-table-wrap">
                  <table className="fh-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u) => (
                        <tr key={u.id}>
                          <td>
                            <strong>{u.name}</strong>
                          </td>
                          <td>{u.email}</td>
                          <td>{u.phone || "—"}</td>
                          <td>
                            <span className="fh-badge fh-badge-neutral">
                              {u.role.replace("_", " ")}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`fh-badge ${
                                u.is_active
                                  ? "fh-badge-success"
                                  : "fh-badge-danger"
                              }`}
                            >
                              {u.is_active ? "Active" : "Disabled"}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`fh-btn fh-btn-sm ${
                                u.is_active ? "fh-btn-danger" : "fh-btn-success"
                              }`}
                              disabled={busyKey === `user-${u.id}`}
                              onClick={() => toggleUserStatus(u)}
                            >
                              {u.is_active ? "Disable" : "Enable"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Permanent Restaurant Deletion Confirmation Modal */}
      {deleteTarget && (
        <div className="fh-modal-backdrop">
          <div className="fh-modal">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <span className="fh-badge fh-badge-danger">
                Permanent Deletion
              </span>
              <button
                type="button"
                className="fh-btn fh-btn-ghost fh-btn-sm"
                onClick={() => setDeleteTarget(null)}
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 22,
                marginBottom: 8,
              }}
            >
              Delete {deleteTarget.name}?
            </h2>
            <p
              style={{
                fontSize: 13.5,
                color: "var(--ink-secondary)",
                marginBottom: 18,
                lineHeight: 1.55,
              }}
            >
              This action cannot be undone. It will permanently delete{" "}
              <strong>{deleteTarget.name}</strong> (ID #{deleteTarget.id}),
              including all menu dishes, order history, payment records,
              uploaded images, and its orphaned owner profile.
            </p>

            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                className="fh-btn fh-btn-danger"
                style={{ flex: 1 }}
                disabled={busyKey === `rest-${deleteTarget.id}-delete`}
                onClick={confirmDeleteRestaurant}
              >
                <Icon name="trash" size={15} />
                {busyKey === `rest-${deleteTarget.id}-delete`
                  ? "Deleting..."
                  : "Delete Complete Restaurant"}
              </button>
              <button
                type="button"
                className="fh-btn fh-btn-outline"
                disabled={busyKey === `rest-${deleteTarget.id}-delete`}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RestaurantTable({
  items,
  busyKey,
  onAction,
  onDeleteRequest,
  emptyText,
}) {
  if (items.length === 0) {
    return <div className="fh-empty">{emptyText}</div>;
  }

  return (
    <div className="fh-table-wrap">
      <table className="fh-table">
        <thead>
          <tr>
            <th>Restaurant</th>
            <th>Contact</th>
            <th>Address</th>
            <th>Approval</th>
            <th>Storefront</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => {
            const meta = STATUS_META[r.approval_status] || {
              label: r.approval_status,
              badge: "fh-badge-neutral",
            };
            return (
              <tr key={r.id}>
                <td>
                  <strong>{r.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    ID #{r.id}
                  </div>
                </td>
                <td>
                  <div>{r.email}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    {r.phone}
                  </div>
                </td>
                <td style={{ maxWidth: 230 }}>{r.address}</td>
                <td>
                  <span className={`fh-badge ${meta.badge}`}>{meta.label}</span>
                </td>
                <td>
                  <span
                    className={`fh-badge ${
                      r.is_open ? "fh-badge-success" : "fh-badge-neutral"
                    }`}
                  >
                    {r.is_open ? "Open" : "Closed"}
                  </span>
                </td>
                <td>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {r.approval_status !== "approved" && (
                      <button
                        type="button"
                        className="fh-btn fh-btn-success fh-btn-sm"
                        disabled={busyKey === `rest-${r.id}-approve`}
                        onClick={() => onAction(r.id, "approve")}
                      >
                        Approve
                      </button>
                    )}
                    {r.approval_status !== "approved" &&
                      r.approval_status !== "rejected" && (
                        <button
                          type="button"
                          className="fh-btn fh-btn-danger fh-btn-sm"
                          disabled={busyKey === `rest-${r.id}-reject`}
                          onClick={() => onAction(r.id, "reject")}
                        >
                          Reject
                        </button>
                      )}
                    {r.approval_status === "approved" && (
                      <button
                        type="button"
                        className="fh-btn fh-btn-danger fh-btn-sm"
                        disabled={busyKey === `rest-${r.id}-suspend`}
                        onClick={() => onAction(r.id, "suspend")}
                      >
                        Suspend
                      </button>
                    )}
                    <button
                      type="button"
                      className="fh-btn fh-btn-danger fh-btn-sm"
                      disabled={busyKey === `rest-${r.id}-delete`}
                      onClick={() => onDeleteRequest?.(r)}
                      title="Permanently delete complete restaurant details"
                    >
                      <Icon name="trash" size={14} />
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function OrdersTable({ items }) {
  if (items.length === 0) {
    return <div className="fh-empty">No orders found.</div>;
  }

  return (
    <div className="fh-table-wrap">
      <table className="fh-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Restaurant</th>
            <th>Items</th>
            <th>Total</th>
            <th>Status</th>
            <th>Payment</th>
          </tr>
        </thead>
        <tbody>
          {items.map((o) => {
            const meta = STATUS_META[o.status] || {
              label: o.status,
              badge: "fh-badge-neutral",
            };
            return (
              <tr key={o.id}>
                <td>
                  <strong>#{o.id}</strong>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    {formatDateTime(o.created_at)}
                  </div>
                </td>
                <td>
                  <div>{o.customer_name || "Customer"}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    {o.customer_email}
                  </div>
                </td>
                <td>{o.restaurant_name || `Kitchen #${o.restaurant_id}`}</td>
                <td>
                  {o.items
                    ?.map((i) => `${i.quantity}× ${i.food_name}`)
                    .join(", ")}
                </td>
                <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                  {formatINR(o.total_amount)}
                </td>
                <td>
                  <span className={`fh-badge ${meta.badge}`}>{meta.label}</span>
                </td>
                <td>
                  <span
                    className={`fh-badge ${
                      o.payment_status === "paid"
                        ? "fh-badge-success"
                        : "fh-badge-warning"
                    }`}
                  >
                    {o.payment_method?.toUpperCase()} · {o.payment_status}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default AdminDashboard;
