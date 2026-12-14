import { Icon, useApp, formatINR } from "./Protectedroute";

export default function Navbar() {
  const {
    route,
    navigate,
    user,
    token,
    logout,
    cartCount,
    cartTotal,
    liveConnected,
  } = useApp();

  const homeDestination =
    user?.role === "admin"
      ? "/admin"
      : user?.role === "restaurant_owner"
        ? "/restaurant/dashboard"
        : "/";

  return (
    <header className="fh-navbar">
      <div className="fh-navbar-inner">
        <button
          type="button"
          className="fh-brand"
          onClick={() => navigate(homeDestination)}
        >
          <span className="fh-brand-mark">
            <Icon name="utensils" size={20} />
          </span>
          <span>
            <span className="fh-brand-title">FoodieHub</span>
            <span className="fh-brand-sub">Real-Time Kitchens</span>
          </span>
        </button>

        <nav className="fh-nav-links" aria-label="Primary navigation">
          {(!user || user.role === "customer") && (
            <>
              <button
                type="button"
                className={`fh-nav-link ${route === "/" ? "active" : ""}`}
                onClick={() => navigate("/")}
              >
                <Icon name="sparkles" size={16} />
                Explore Menu
              </button>
              {token && user?.role === "customer" && (
                <>
                  <button
                    type="button"
                    className={`fh-nav-link ${route === "/orders" ? "active" : ""}`}
                    onClick={() => navigate("/orders")}
                  >
                    <Icon name="receipt" size={16} />
                    Live Orders
                  </button>
                  <button
                    type="button"
                    className={`fh-nav-link ${route === "/profile" ? "active" : ""}`}
                    onClick={() => navigate("/profile")}
                  >
                    <Icon name="user" size={16} />
                    Profile
                  </button>
                </>
              )}
            </>
          )}

          {user?.role === "restaurant_owner" && (
            <>
              <button
                type="button"
                className={`fh-nav-link ${
                  route === "/restaurant/dashboard" ? "active" : ""
                }`}
                onClick={() => navigate("/restaurant/dashboard")}
              >
                <Icon name="chef" size={16} />
                Kitchen Console
              </button>
              <button
                type="button"
                className={`fh-nav-link ${route === "/restaurant/menu" ? "active" : ""}`}
                onClick={() => navigate("/restaurant/menu")}
              >
                <Icon name="utensils" size={16} />
                Menu Studio
              </button>
            </>
          )}

          {user?.role === "admin" && (
            <button
              type="button"
              className={`fh-nav-link ${route === "/admin" ? "active" : ""}`}
              onClick={() => navigate("/admin")}
            >
              <Icon name="shield" size={16} />
              Admin Console
            </button>
          )}
        </nav>

        <div className="fh-nav-actions">
          <span
            className="fh-live-pill"
            title={
              liveConnected
                ? "Real-time server stream connected"
                : "Auto-sync polling active"
            }
          >
            <span
              className="fh-live-dot"
              style={{ background: liveConnected ? "#22c55e" : "#f59e0b" }}
            />
            {liveConnected ? "Live Sync" : "Syncing"}
          </span>

          {token && user?.role === "customer" && route !== "/" && (
            <button
              type="button"
              className="fh-cart-btn"
              onClick={() => navigate("/cart")}
            >
              <Icon name="bag" size={16} />
              <span>{cartCount > 0 ? formatINR(cartTotal) : "Cart"}</span>
              <span className="fh-cart-count">{cartCount}</span>
            </button>
          )}

          {token && user ? (
            <>
              <div className="fh-user-pill">
                <span className="fh-user-avatar">
                  {(user.name || "U").charAt(0).toUpperCase()}
                </span>
                <span className="fh-user-meta">
                  <span className="fh-user-name">{user.name}</span>
                  <span className="fh-user-role">
                    {user.role.replace("_", " ")}
                  </span>
                </span>
              </div>
              <button
                type="button"
                className="fh-btn fh-btn-outline fh-btn-sm"
                onClick={logout}
                title="Sign out"
              >
                <Icon name="logout" size={15} />
                Logout
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="fh-btn fh-btn-ghost fh-btn-sm"
                onClick={() => navigate("/restaurant/login")}
              >
                Partner Portal
              </button>
              <button
                type="button"
                className="fh-btn fh-btn-primary fh-btn-sm"
                onClick={() => navigate("/login")}
              >
                Sign In
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
