import { useState } from "react";
import { Icon, apiRequest, useApp } from "../components/Protectedroute";

export default function CustomerLogin() {
  const { navigate, loginWithResponse, showToast } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(true);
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
      if (userRole === "restaurant_owner") {
        loginWithResponse(data);
        showToast(`Welcome back, ${data.user.name}!`, "success");
        navigate("/restaurant/dashboard");
        return;
      }

      if (userRole === "admin") {
        loginWithResponse(data);
        showToast("Signed in to FoodieHub Admin Console.", "success");
        navigate("/admin");
        return;
      }

      if (rememberEmail) {
        localStorage.setItem("foodiehub_last_email", email.trim());
      } else {
        localStorage.removeItem("foodiehub_last_email");
      }

      loginWithResponse(data);
      showToast(`Welcome back, ${data.user.name}!`, "success");
      navigate("/");
    } catch (err) {
      setError(err.message || "Unable to sign in. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fh-auth-page">
      {/* Editorial Brand Showcase */}
      <aside className="fh-auth-showcase">
        <div className="fh-auth-grid-overlay" />

        <div className="fh-auth-top">
          <button
            type="button"
            className="fh-auth-brand"
            onClick={() => navigate("/")}
          >
            <span className="fh-brand-mark">
              <Icon name="utensils" size={20} />
            </span>
            <span className="fh-auth-brand-name">FoodieHub</span>
          </button>

          <span className="fh-auth-pill">
            <span className="fh-live-dot" />
            Real-Time Kitchen Network
          </span>
        </div>

        <div className="fh-auth-hero-copy">
          <h1>Crafted meals from verified kitchens, tracked to the second.</h1>
          <p>
            Sign in to explore curated local restaurants, build multi-kitchen
            carts seamlessly, pay securely online or via cash on delivery, and watch
            your order move live from stove to doorstep.
          </p>

          <div className="fh-auth-preview-card">
            <div className="fh-auth-preview-header">
              <div>
                <div style={{ fontSize: 12, color: "rgba(255,245,235,0.65)" }}>
                  LIVE ORDER TRACKER
                </div>
                <strong style={{ fontSize: 16 }}>
                  Order #1042 · Spice Garden
                </strong>
              </div>
              <span
                className="fh-badge"
                style={{
                  background: "rgba(249, 115, 22, 0.22)",
                  color: "#fed7aa",
                  border: "1px solid rgba(249, 115, 22, 0.4)",
                }}
              >
                <Icon name="chef" size={13} />
                Preparing Fresh
              </span>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 13,
                color: "rgba(255,245,235,0.8)",
              }}
            >
              <span>2x Chicken Biryani · Hyderabadi Style</span>
              <strong style={{ fontFamily: "var(--font-mono)" }}>₹440.00</strong>
            </div>
            <div className="fh-auth-preview-steps">
              <div className="fh-preview-step done" />
              <div className="fh-preview-step done" />
              <div className="fh-preview-step done" />
              <div className="fh-preview-step" />
            </div>
          </div>
        </div>

        <div className="fh-auth-features">
          <div className="fh-auth-feature">
            <strong>Instant SSE Sync</strong>
            <span>Zero-refresh live kitchen updates</span>
          </div>
          <div className="fh-auth-feature">
            <strong>Verified Kitchens</strong>
            <span>Admin-approved culinary partners</span>
          </div>
          <div className="fh-auth-feature">
            <strong>Flexible Checkout</strong>
            <span>Razorpay online &amp; Cash on Delivery</span>
          </div>
        </div>
      </aside>

      {/* Sign In Card */}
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
              className="fh-auth-switch-btn active"
              onClick={() => navigate("/login")}
            >
              <Icon name="user" size={15} />
              Customer / Admin
            </button>
            <button
              type="button"
              className="fh-auth-switch-btn"
              onClick={() => navigate("/restaurant/login")}
            >
              <Icon name="store" size={15} />
              Restaurant Partner
            </button>
          </div>

          <div className="fh-auth-heading">
            <h2>Welcome back</h2>
            <p>Sign in with your FoodieHub email and password to continue.</p>
          </div>

          {error && (
            <div className="fh-alert error" role="alert">
              <Icon name="alert" size={18} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="fh-form-group">
              <label className="fh-label" htmlFor="cust-email">
                Email Address
              </label>
              <div className="fh-input-wrap">
                <span className="fh-input-icon">
                  <Icon name="mail" size={17} />
                </span>
                <input
                  id="cust-email"
                  type="email"
                  className="fh-input has-icon"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="cust-password">
                <span>Password</span>
              </label>
              <div className="fh-input-wrap">
                <span className="fh-input-icon">
                  <Icon name="lock" size={17} />
                </span>
                <input
                  id="cust-password"
                  type={showPassword ? "text" : "password"}
                  className="fh-input has-icon has-action"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="fh-input-action"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <Icon name={showPassword ? "eyeOff" : "eye"} size={17} />
                </button>
              </div>
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 13.5,
                color: "var(--ink-secondary)",
                marginBottom: 20,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={rememberEmail}
                onChange={(e) => setRememberEmail(e.target.checked)}
              />
              Keep my session preferences on this browser
            </label>

            <button
              type="submit"
              className="fh-btn fh-btn-primary fh-btn-lg"
              style={{ width: "100%" }}
              disabled={loading}
            >
              {loading ? "Signing in..." : "Sign In to FoodieHub"}
              {!loading && <Icon name="arrowRight" size={17} />}
            </button>
          </form>

          <div className="fh-auth-footer">
            New to FoodieHub?{" "}
            <button
              type="button"
              className="fh-link-btn"
              onClick={() => navigate("/register")}
            >
              Create a customer account
            </button>
            <div style={{ marginTop: 8 }}>
              Own a kitchen?{" "}
              <button
                type="button"
                className="fh-link-btn"
                onClick={() => navigate("/restaurant/register")}
              >
                Partner with FoodieHub
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
