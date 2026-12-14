import { useState } from "react";
import { Icon, apiRequest, useApp } from "../components/Protectedroute";

export default function RestaurantLogin() {
  const { navigate, loginWithResponse, showToast } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const userRole = data.user?.role;
      if (userRole === "customer") {
        setError(
          "This account is registered as a customer. Please use the Customer Login portal."
        );
        setLoading(false);
        return;
      }

      loginWithResponse(data);
      showToast(
        userRole === "admin"
          ? "Signed in as FoodieHub Admin."
          : `Welcome to ${data.restaurant?.name || "your kitchen"}, ${data.user.name}!`,
        "success"
      );

      navigate(userRole === "admin" ? "/admin" : "/restaurant/dashboard");
    } catch (err) {
      setError(err.message || "Unable to sign in to Partner Portal.");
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

          <span className="fh-auth-pill">
            <span className="fh-live-dot" />
            Kitchen Command Center
          </span>
        </div>

        <div className="fh-auth-hero-copy">
          <h1>Run your kitchen in real time with zero missed orders.</h1>
          <p>
            Accept incoming tickets instantly, toggle store open/closed hours
            live, manage dish availability and photography, and track COD &amp;
            online payouts from one refined workspace.
          </p>

          <div className="fh-auth-preview-card">
            <div className="fh-auth-preview-header">
              <div>
                <div style={{ fontSize: 12, color: "rgba(255,245,235,0.65)" }}>
                  NEW INCOMING TICKET
                </div>
                <strong style={{ fontSize: 16 }}>
                  Tableless Delivery · ₹640.00
                </strong>
              </div>
              <span
                className="fh-badge"
                style={{
                  background: "rgba(34, 197, 94, 0.22)",
                  color: "#bbf7d0",
                  border: "1px solid rgba(34, 197, 94, 0.4)",
                }}
              >
                Paid Online
              </span>
            </div>
            <div style={{ fontSize: 13, color: "rgba(255,245,235,0.8)" }}>
              2x Hyderabadi Biryani · 1x Garlic Naan · 1x Mango Lassi
            </div>
          </div>
        </div>

        <div className="fh-auth-features">
          <div className="fh-auth-feature">
            <strong>Live Order Queue</strong>
            <span>Instant alerts on every checkout</span>
          </div>
          <div className="fh-auth-feature">
            <strong>Menu Studio</strong>
            <span>Update prices &amp; stock in seconds</span>
          </div>
          <div className="fh-auth-feature">
            <strong>Store Controls</strong>
            <span>Open or pause orders with one click</span>
          </div>
        </div>
      </aside>

      <main className="fh-auth-form-pane">
        <div style={{ width: "100%", maxWidth: 456, marginBottom: 14 }}>
          <button
            type="button"
            className="fh-btn fh-btn-ghost fh-btn-sm"
            onClick={() => navigate("/")}
          >
            <Icon name="arrowLeft" size={15} />
            Back to Storefront
          </button>
        </div>

        <div className="fh-auth-card">
          <div className="fh-auth-switcher">
            <button
              type="button"
              className="fh-auth-switch-btn"
              onClick={() => navigate("/login")}
            >
              <Icon name="user" size={15} />
              Customer / Admin
            </button>
            <button
              type="button"
              className="fh-auth-switch-btn active"
              onClick={() => navigate("/restaurant/login")}
            >
              <Icon name="store" size={15} />
              Restaurant Partner
            </button>
          </div>

          <div className="fh-auth-heading">
            <h2>Partner Sign In</h2>
            <p>Access your restaurant dashboard, live tickets, and menu studio.</p>
          </div>

          {error && (
            <div className="fh-alert error" role="alert">
              <Icon name="alert" size={18} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="fh-form-group">
              <label className="fh-label" htmlFor="partner-email">
                Owner Email Address
              </label>
              <div className="fh-input-wrap">
                <span className="fh-input-icon">
                  <Icon name="mail" size={17} />
                </span>
                <input
                  id="partner-email"
                  type="email"
                  className="fh-input has-icon"
                  placeholder="owner@restaurant.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="partner-password">
                Password
              </label>
              <div className="fh-input-wrap">
                <span className="fh-input-icon">
                  <Icon name="lock" size={17} />
                </span>
                <input
                  id="partner-password"
                  type={showPassword ? "text" : "password"}
                  className="fh-input has-icon has-action"
                  placeholder="Enter your partner password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="fh-input-action"
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  <Icon name={showPassword ? "eyeOff" : "eye"} size={17} />
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="fh-btn fh-btn-dark fh-btn-lg"
              style={{ width: "100%", marginTop: 8 }}
              disabled={loading}
            >
              {loading ? "Signing in..." : "Open Kitchen Console"}
              {!loading && <Icon name="arrowRight" size={17} />}
            </button>
          </form>

          <div className="fh-auth-footer">
            Want to list your restaurant on FoodieHub?{" "}
            <button
              type="button"
              className="fh-link-btn"
              onClick={() => navigate("/restaurant/register")}
            >
              Register your kitchen
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
