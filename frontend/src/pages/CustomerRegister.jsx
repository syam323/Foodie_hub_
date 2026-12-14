import { useMemo, useState } from "react";
import { Icon, apiRequest, useApp } from "../components/Protectedroute";

export default function CustomerRegister() {
  const { navigate, showToast } = useApp();

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const passwordStrength = useMemo(() => {
    const p = form.password;
    let score = 0;
    if (p.length >= 8) score += 1;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score += 1;
    if (/\d/.test(p)) score += 1;
    if (/[^A-Za-z0-9]/.test(p)) score += 1;
    return score;
  }, [form.password]);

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
      await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          password: form.password,
        }),
      });

      showToast("Account created! Please sign in with your credentials.", "success");
      navigate("/login");
    } catch (err) {
      setError(err.message || "Registration failed. Please verify your details.");
    } finally {
      setLoading(false);
    }
  }

  const strengthColors = ["#ef4444", "#f59e0b", "#3b82f6", "#15803d"];
  const strengthLabels = ["Too short", "Fair", "Good", "Strong"];

  return (
    <div className="fh-auth-page">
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
          <span className="fh-auth-pill">Customer Onboarding</span>
        </div>

        <div className="fh-auth-hero-copy">
          <h1>Your neighborhood culinary table awaits.</h1>
          <p>
            Create your FoodieHub profile in under a minute. Save your default
            delivery address and phone number for one-click checkout and live
            doorstep order updates.
          </p>
        </div>

        <div className="fh-auth-features">
          <div className="fh-auth-feature">
            <strong>One-Click Address</strong>
            <span>Saved securely for fast checkout</span>
          </div>
          <div className="fh-auth-feature">
            <strong>Live Order Feed</strong>
            <span>Real-time status notifications</span>
          </div>
          <div className="fh-auth-feature">
            <strong>Multi-Kitchen Cart</strong>
            <span>Auto-split seamlessly by restaurant</span>
          </div>
        </div>
      </aside>

      <main className="fh-auth-form-pane">
        <div style={{ width: "100%", maxWidth: 486, marginBottom: 14 }}>
          <button
            type="button"
            className="fh-btn fh-btn-ghost fh-btn-sm"
            onClick={() => navigate("/login")}
          >
            <Icon name="arrowLeft" size={15} />
            Back to Sign In
          </button>
        </div>

        <div className="fh-auth-card" style={{ maxWidth: 486 }}>
          <div className="fh-auth-heading">
            <h2>Create customer account</h2>
            <p>Enter your contact and delivery details to get started.</p>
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
                <label className="fh-label" htmlFor="reg-name">
                  Full Name
                </label>
                <div className="fh-input-wrap">
                  <span className="fh-input-icon">
                    <Icon name="user" size={16} />
                  </span>
                  <input
                    id="reg-name"
                    type="text"
                    className="fh-input has-icon"
                    placeholder="Aarav Sharma"
                    value={form.name}
                    onChange={(e) => updateField("name", e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="fh-form-group">
                <label className="fh-label" htmlFor="reg-phone">
                  Phone Number
                </label>
                <div className="fh-input-wrap">
                  <span className="fh-input-icon">
                    <Icon name="phone" size={16} />
                  </span>
                  <input
                    id="reg-phone"
                    type="tel"
                    className="fh-input has-icon"
                    placeholder="+91 98765 43210"
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="reg-email">
                Email Address
              </label>
              <div className="fh-input-wrap">
                <span className="fh-input-icon">
                  <Icon name="mail" size={16} />
                </span>
                <input
                  id="reg-email"
                  type="email"
                  className="fh-input has-icon"
                  placeholder="aarav@example.com"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="reg-address">
                Default Delivery Address
              </label>
              <div className="fh-input-wrap">
                <span className="fh-input-icon" style={{ top: 13 }}>
                  <Icon name="mapPin" size={16} />
                </span>
                <textarea
                  id="reg-address"
                  rows={2}
                  className="fh-textarea"
                  style={{ paddingLeft: 40, resize: "vertical" }}
                  placeholder="Flat 402, Green Park Residency, MG Road"
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="reg-password">
                <span>Password</span>
                {form.password && (
                  <span
                    style={{
                      fontSize: 12,
                      color:
                        strengthColors[Math.max(0, passwordStrength - 1)],
                    }}
                  >
                    {strengthLabels[Math.max(0, passwordStrength - 1)]}
                  </span>
                )}
              </label>
              <div className="fh-input-wrap">
                <span className="fh-input-icon">
                  <Icon name="lock" size={16} />
                </span>
                <input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  className="fh-input has-icon has-action"
                  placeholder="Minimum 8 characters"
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
              <div className="fh-strength-bar">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="fh-strength-seg"
                    style={{
                      background:
                        passwordStrength > idx
                          ? strengthColors[passwordStrength - 1]
                          : undefined,
                    }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="fh-btn fh-btn-primary fh-btn-lg"
              style={{ width: "100%", marginTop: 6 }}
              disabled={loading}
            >
              {loading ? "Creating account..." : "Create Account"}
              {!loading && <Icon name="arrowRight" size={17} />}
            </button>
          </form>

          <div className="fh-auth-footer">
            Already have an account?{" "}
            <button
              type="button"
              className="fh-link-btn"
              onClick={() => navigate("/login")}
            >
              Sign in here
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
