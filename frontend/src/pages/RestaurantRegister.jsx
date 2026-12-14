import { useState } from "react";
import { Icon, apiRequest, useApp } from "../components/Protectedroute";

export default function RestaurantRegister() {
  const { navigate, showToast } = useApp();

  const [form, setForm] = useState({
    owner_name: "",
    email: "",
    phone: "",
    password: "",
    restaurant_name: "",
    restaurant_email: "",
    address: "",
    description: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submittedInfo, setSubmittedInfo] = useState(null);
  const [loading, setLoading] = useState(false);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        owner_name: form.owner_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        restaurant_name: form.restaurant_name.trim(),
        restaurant_email:
          form.restaurant_email.trim() || form.email.trim(),
        address: form.address.trim(),
        description: form.description.trim(),
      };

      const data = await apiRequest("/auth/register/restaurant", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setSubmittedInfo(data);
      showToast("Restaurant application submitted for admin approval!", "success");
    } catch (err) {
      setError(err.message || "Could not submit restaurant registration.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fh-auth-page">
      <aside className="fh-auth-showcase partner-theme">
        <div className="fh-auth-grid-overlay" />

        <div className="fh-auth-top">
          <button
            type="button"
            className="fh-auth-brand"
            onClick={() => navigate("/")}
          >
            <span className="fh-brand-mark">
              <Icon name="chef" size={20} />
            </span>
            <span className="fh-auth-brand-name">FoodieHub Partner</span>
          </button>
          <span className="fh-auth-pill">Kitchen Onboarding</span>
        </div>

        <div className="fh-auth-hero-copy">
          <h1>Launch your digital kitchen on FoodieHub.</h1>
          <p>
            Submit your restaurant profile once. Our platform team verifies new
            partners swiftly so you can upload dishes, set opening hours, and
            start accepting live orders.
          </p>
        </div>

        <div className="fh-auth-features">
          <div className="fh-auth-feature">
            <strong>1. Submit Details</strong>
            <span>Owner &amp; kitchen profile</span>
          </div>
          <div className="fh-auth-feature">
            <strong>2. Admin Approval</strong>
            <span>Fast verification for trust</span>
          </div>
          <div className="fh-auth-feature">
            <strong>3. Go Live</strong>
            <span>Open kitchen &amp; receive orders</span>
          </div>
        </div>
      </aside>

      <main className="fh-auth-form-pane">
        <div style={{ width: "100%", maxWidth: 520, marginBottom: 14 }}>
          <button
            type="button"
            className="fh-btn fh-btn-ghost fh-btn-sm"
            onClick={() => navigate("/restaurant/login")}
          >
            <Icon name="arrowLeft" size={15} />
            Back to Partner Login
          </button>
        </div>

        <div className="fh-auth-card" style={{ maxWidth: 520 }}>
          {submittedInfo ? (
            <div style={{ textAlign: "center", padding: "12px 0" }}>
              <div
                className="fh-kpi-icon"
                style={{
                  width: 56,
                  height: 56,
                  margin: "0 auto 16px",
                  background: "var(--success-soft)",
                  color: "var(--success)",
                }}
              >
                <Icon name="check" size={26} />
              </div>
              <h2 style={{ fontFamily: "var(--font-display)", marginBottom: 8 }}>
                Application Submitted
              </h2>
              <p style={{ color: "var(--ink-secondary)", marginBottom: 18 }}>
                <strong>{submittedInfo.restaurant?.name}</strong> is now in the
                admin approval queue (status:{" "}
                <span className="fh-badge fh-badge-warning">
                  {submittedInfo.restaurant?.approval_status || "pending"}
                </span>
                ). You can sign in to check approval status and prepare your menu.
              </p>
              <button
                type="button"
                className="fh-btn fh-btn-primary fh-btn-lg"
                onClick={() => navigate("/restaurant/login")}
              >
                Go to Partner Login
                <Icon name="arrowRight" size={17} />
              </button>
            </div>
          ) : (
            <>
              <div className="fh-auth-heading">
                <h2>Register your restaurant</h2>
                <p>Complete both owner credentials and kitchen profile below.</p>
              </div>

              {error && (
                <div className="fh-alert error" role="alert">
                  <Icon name="alert" size={18} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit}>
                <div className="fh-form-row">
                  <div className="fh-form-group">
                    <label className="fh-label" htmlFor="rr-owner">
                      Owner Full Name
                    </label>
                    <input
                      id="rr-owner"
                      type="text"
                      className="fh-input"
                      placeholder="Chef Vikram Rao"
                      value={form.owner_name}
                      onChange={(e) => updateField("owner_name", e.target.value)}
                      required
                    />
                  </div>
                  <div className="fh-form-group">
                    <label className="fh-label" htmlFor="rr-phone">
                      Contact Phone
                    </label>
                    <input
                      id="rr-phone"
                      type="tel"
                      className="fh-input"
                      placeholder="+91 98111 22334"
                      value={form.phone}
                      onChange={(e) => updateField("phone", e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="fh-form-row">
                  <div className="fh-form-group">
                    <label className="fh-label" htmlFor="rr-email">
                      Owner Login Email
                    </label>
                    <input
                      id="rr-email"
                      type="email"
                      className="fh-input"
                      placeholder="owner@kitchen.com"
                      value={form.email}
                      onChange={(e) => updateField("email", e.target.value)}
                      required
                    />
                  </div>
                  <div className="fh-form-group">
                    <label className="fh-label" htmlFor="rr-pass">
                      Password
                    </label>
                    <div className="fh-input-wrap">
                      <input
                        id="rr-pass"
                        type={showPassword ? "text" : "password"}
                        className="fh-input has-action"
                        placeholder="Min 8 chars"
                        value={form.password}
                        onChange={(e) => updateField("password", e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="fh-input-action"
                        onClick={() => setShowPassword((prev) => !prev)}
                      >
                        <Icon name={showPassword ? "eyeOff" : "eye"} size={16} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="fh-form-row">
                  <div className="fh-form-group">
                    <label className="fh-label" htmlFor="rr-rest-name">
                      Restaurant Name
                    </label>
                    <input
                      id="rr-rest-name"
                      type="text"
                      className="fh-input"
                      placeholder="Saffron Courtyard"
                      value={form.restaurant_name}
                      onChange={(e) =>
                        updateField("restaurant_name", e.target.value)
                      }
                      required
                    />
                  </div>
                  <div className="fh-form-group">
                    <label className="fh-label" htmlFor="rr-rest-email">
                      Restaurant Public Email
                    </label>
                    <input
                      id="rr-rest-email"
                      type="email"
                      className="fh-input"
                      placeholder="Optional (defaults to login)"
                      value={form.restaurant_email}
                      onChange={(e) =>
                        updateField("restaurant_email", e.target.value)
                      }
                    />
                  </div>
                </div>

                <div className="fh-form-group">
                  <label className="fh-label" htmlFor="rr-address">
                    Kitchen Address
                  </label>
                  <input
                    id="rr-address"
                    type="text"
                    className="fh-input"
                    placeholder="14 Brigade Road, Bengaluru"
                    value={form.address}
                    onChange={(e) => updateField("address", e.target.value)}
                    required
                  />
                </div>

                <div className="fh-form-group">
                  <label className="fh-label" htmlFor="rr-desc">
                    Culinary Description
                  </label>
                  <textarea
                    id="rr-desc"
                    rows={2}
                    className="fh-textarea"
                    placeholder="Authentic wood-fired biryanis, tandoor platters, and regional curries."
                    value={form.description}
                    onChange={(e) => updateField("description", e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="fh-btn fh-btn-primary fh-btn-lg"
                  style={{ width: "100%" }}
                  disabled={loading}
                >
                  {loading
                    ? "Submitting Application..."
                    : "Submit Restaurant Application"}
                  {!loading && <Icon name="arrowRight" size={17} />}
                </button>
              </form>

              <div className="fh-auth-footer">
                Already registered?{" "}
                <button
                  type="button"
                  className="fh-link-btn"
                  onClick={() => navigate("/restaurant/login")}
                >
                  Partner Sign In
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
