import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

import Navbar from "./components/Navbar";
import ProtectedRoute, {
  API,
  AppContext,
  Icon,
  apiRequest,
} from "./components/Protectedroute";
import AdminDashboard from "./pages/AdminDasnboard";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import CustomerLogin from "./pages/CustomerLogin";
import CustomerRegister from "./pages/CustomerRegister";
import FoodManagement from "./pages/FoodManagement";
import Home from "./pages/Home";
import RestaurantDashboard from "./pages/RestaurantDashboard";
import RestaurantLogin from "./pages/RestaurantLogin";
import RestaurantRegister from "./pages/RestaurantRegister";

const CURRENT_YEAR = new Date().getFullYear();

const AUTH_ROUTES = new Set([
  "/login",
  "/customer/login",
  "/register",
  "/customer/register",
  "/restaurant/login",
  "/restaurant/register",
]);

function normalizePath(pathname) {
  if (!pathname || pathname === "") return "/";
  const clean = pathname.replace(/\/+$/, "");
  return clean || "/";
}

function loadSavedCart() {
  try {
    const raw = localStorage.getItem("foodiehub_cart");
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function App() {
  const [route, setRoute] = useState(() =>
    normalizePath(window.location.pathname)
  );
  const [token, setToken] = useState(
    () => sessionStorage.getItem("token") || ""
  );
  const [user, setUser] = useState(() => {
    try {
      const raw = sessionStorage.getItem("user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [authReady, setAuthReady] = useState(false);

  const [foods, setFoods] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cart, setCart] = useState(loadSavedCart);
  const [toasts, setToasts] = useState([]);
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveVersion, setLiveVersion] = useState(0);

  const toastCounter = useRef(0);

  const showToast = useCallback((message, type = "info") => {
    const id = ++toastCounter.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((to) => {
    const target = normalizePath(to);
    if (window.location.pathname !== target) {
      window.history.pushState({}, "", target);
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    function onPopState() {
      setRoute(normalizePath(window.location.pathname));
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("foodiehub_cart", JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const clearSession = useCallback(() => {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("role");
    sessionStorage.removeItem("user");
    setToken("");
    setUser(null);
    setOrders([]);
  }, []);

  // Validate saved token on startup
  useEffect(() => {
    let active = true;
    async function verifySession() {
      if (!token) {
        if (active) setAuthReady(true);
        return;
      }
      try {
        const data = await apiRequest("/auth/me", {}, token);
        if (active && data.user) {
          setUser(data.user);
          sessionStorage.setItem("role", data.user.role);
          sessionStorage.setItem("user", JSON.stringify(data.user));
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setAuthReady(true);
      }
    }
    verifySession();
    return () => {
      active = false;
    };
  }, [token, clearSession]);

  const loginWithResponse = useCallback((data) => {
    const accessToken = data.access_token;
    const nextUser = data.user;
    if (!accessToken || !nextUser) return;

    sessionStorage.setItem("token", accessToken);
    sessionStorage.setItem("role", nextUser.role);
    sessionStorage.setItem("user", JSON.stringify(nextUser));
    setToken(accessToken);
    setUser(nextUser);
    setAuthReady(true);
  }, []);

  const logout = useCallback(() => {
    clearSession();
    showToast("Signed out safely.", "info");
    navigate("/");
  }, [clearSession, navigate, showToast]);

  const updateCustomerProfile = useCallback((nextCustomer) => {
    setUser((prev) => {
      const merged = { ...(prev || {}), ...nextCustomer };
      sessionStorage.setItem("user", JSON.stringify(merged));
      return merged;
    });
  }, []);

  const refreshStorefront = useCallback(async () => {
    try {
      const [foodRes, restRes] = await Promise.all([
        apiRequest("/foods/"),
        apiRequest("/restaurants/"),
      ]);
      setFoods(foodRes.foods || []);
      setRestaurants(restRes.restaurants || []);
    } catch {
      // Silent retry on next poll/stream tick
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    if (!token || user?.role !== "customer") return;
    try {
      const data = await apiRequest("/orders/", {}, token);
      setOrders(data.orders || []);
    } catch {
      // Ignore transient errors
    }
  }, [token, user?.role]);

  useEffect(() => {
    refreshStorefront();
  }, [refreshStorefront]);

  useEffect(() => {
    if (token && user?.role === "customer") {
      refreshOrders();
    }
  }, [token, user?.role, refreshOrders]);

  // Real-time Server-Sent Events (SSE) subscription
  useEffect(() => {
    const streamUrl = token
      ? `${API}/stream?token=${encodeURIComponent(token)}`
      : `${API}/stream`;

    const source = new EventSource(streamUrl);

    const handleMenuOrRestaurant = () => {
      refreshStorefront();
      setLiveVersion((v) => v + 1);
    };

    const handleOrderEvent = (event) => {
      setLiveVersion((v) => v + 1);
      refreshOrders();

      try {
        const parsed = JSON.parse(event.data);
        const ord = parsed?.payload?.order;
        if (ord && event.type === "order_created" && user?.role !== "customer") {
          showToast(
            `New Order #${ord.id} received for ${ord.restaurant_name}!`,
            "info"
          );
        } else if (ord && event.type === "order_updated" && user?.role === "customer") {
          showToast(
            `Order #${ord.id} is now ${ord.status.toUpperCase()}!`,
            "info"
          );
        }
      } catch {
        // Ignore parse issues
      }
    };

    source.addEventListener("connected", () => setLiveConnected(true));
    source.addEventListener("menu_updated", handleMenuOrRestaurant);
    source.addEventListener("restaurant_updated", handleMenuOrRestaurant);
    source.addEventListener("restaurant_deleted", handleMenuOrRestaurant);
    source.addEventListener("restaurant_registered", () =>
      setLiveVersion((v) => v + 1)
    );
    source.addEventListener("user_updated", () =>
      setLiveVersion((v) => v + 1)
    );
    source.addEventListener("order_created", handleOrderEvent);
    source.addEventListener("order_updated", handleOrderEvent);
    source.addEventListener("payment_updated", () => {
      setLiveVersion((v) => v + 1);
      refreshOrders();
    });

    source.onerror = () => {
      setLiveConnected(false);
    };

    return () => {
      setLiveConnected(false);
      source.close();
    };
  }, [token, user?.role, refreshStorefront, refreshOrders, showToast]);

  // Gentle fallback sync when SSE is disconnected
  useEffect(() => {
    if (liveConnected) return undefined;
    const timer = window.setInterval(() => {
      refreshStorefront();
      if (token && user?.role === "customer") refreshOrders();
      setLiveVersion((v) => v + 1);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [liveConnected, refreshStorefront, refreshOrders, token, user?.role]);

  // Cart Actions
  const addToCart = useCallback(
    (food) => {
      if (!token || user?.role !== "customer") {
        showToast(
          "Please sign in with a customer account to add items to your cart.",
          "info"
        );
        navigate("/login");
        return;
      }
      setCart((prev) => {
        const existing = prev[food.id]?.quantity || 0;
        if (existing >= 20) {
          showToast("Maximum quantity per dish is 20.", "info");
          return prev;
        }
        return {
          ...prev,
          [food.id]: { food, quantity: existing + 1 },
        };
      });
      showToast(`Added ${food.name} to cart.`, "success");
    },
    [token, user?.role, navigate, showToast]
  );

  const changeCartQuantity = useCallback((foodId, delta) => {
    setCart((prev) => {
      const current = prev[foodId]?.quantity || 0;
      const next = current + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[foodId];
        return copy;
      }
      if (next > 20) return prev;
      return {
        ...prev,
        [foodId]: { ...prev[foodId], quantity: next },
      };
    });
  }, []);

  const removeFromCart = useCallback((foodId) => {
    setCart((prev) => {
      const copy = { ...prev };
      delete copy[foodId];
      return copy;
    });
  }, []);

  const clearCart = useCallback(() => setCart({}), []);

  const cartItems = useMemo(() => Object.values(cart), [cart]);
  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );
  const cartTotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + Number(item.food.price) * item.quantity,
        0
      ),
    [cartItems]
  );

  const contextValue = useMemo(
    () => ({
      route,
      navigate,
      token,
      user,
      authReady,
      loginWithResponse,
      logout,
      updateCustomerProfile,
      foods,
      restaurants,
      orders,
      cart,
      cartCount,
      cartTotal,
      addToCart,
      changeCartQuantity,
      removeFromCart,
      clearCart,
      refreshStorefront,
      refreshOrders,
      liveConnected,
      liveVersion,
      showToast,
    }),
    [
      route,
      navigate,
      token,
      user,
      authReady,
      loginWithResponse,
      logout,
      updateCustomerProfile,
      foods,
      restaurants,
      orders,
      cart,
      cartCount,
      cartTotal,
      addToCart,
      changeCartQuantity,
      removeFromCart,
      clearCart,
      refreshStorefront,
      refreshOrders,
      liveConnected,
      liveVersion,
      showToast,
    ]
  );

  const isAuthPage = AUTH_ROUTES.has(route);

  function renderPage() {
    switch (route) {
      case "/login":
      case "/customer/login":
        return <CustomerLogin />;
      case "/register":
      case "/customer/register":
        return <CustomerRegister />;
      case "/restaurant/login":
        return <RestaurantLogin />;
      case "/restaurant/register":
        return <RestaurantRegister />;
      case "/cart":
        return (
          <ProtectedRoute allowedRoles={["customer"]} redirectTo="/login">
            <Cart />
          </ProtectedRoute>
        );
      case "/checkout":
        return (
          <ProtectedRoute allowedRoles={["customer"]} redirectTo="/login">
            <Checkout />
          </ProtectedRoute>
        );
      case "/orders":
        return (
          <ProtectedRoute allowedRoles={["customer"]} redirectTo="/login">
            <Home view="orders" />
          </ProtectedRoute>
        );
      case "/profile":
        return (
          <ProtectedRoute allowedRoles={["customer"]} redirectTo="/login">
            <Home view="profile" />
          </ProtectedRoute>
        );
      case "/restaurant/dashboard":
        return (
          <ProtectedRoute
            allowedRoles={["restaurant_owner"]}
            redirectTo="/restaurant/login"
          >
            <RestaurantDashboard />
          </ProtectedRoute>
        );
      case "/restaurant/menu":
        return (
          <ProtectedRoute
            allowedRoles={["restaurant_owner"]}
            redirectTo="/restaurant/login"
          >
            <FoodManagement />
          </ProtectedRoute>
        );
      case "/admin":
        return (
          <ProtectedRoute allowedRoles={["admin"]} redirectTo="/login">
            <AdminDashboard token={token} onLogout={logout} />
          </ProtectedRoute>
        );
      case "/":
      default:
        if (user?.role === "admin") {
          return <AdminDashboard token={token} onLogout={logout} />;
        }
        if (user?.role === "restaurant_owner") {
          return <RestaurantDashboard />;
        }
        return <Home view="explore" />;
    }
  }

  return (
    <AppContext.Provider value={contextValue}>
      <div className="fh-shell">
        {!isAuthPage && <Navbar />}

        <main style={{ flex: 1 }}>{renderPage()}</main>

        {!isAuthPage && (
          <footer className="fh-footer">
            <div className="fh-footer-inner">
              <span>
                © {CURRENT_YEAR} <strong>FoodieHub</strong> ·
                Real-Time Culinary Delivery Platform
              </span>
              <div style={{ display: "flex", gap: 16 }}>
                <button
                  type="button"
                  className="fh-link-btn"
                  onClick={() => navigate("/login")}
                >
                  Customer Login
                </button>
                <button
                  type="button"
                  className="fh-link-btn"
                  onClick={() => navigate("/restaurant/login")}
                >
                  Partner Portal
                </button>
                <button
                  type="button"
                  className="fh-link-btn"
                  onClick={() => navigate("/restaurant/register")}
                >
                  List Your Kitchen
                </button>
              </div>
            </div>
          </footer>
        )}

        {/* Toast Notifications */}
        {toasts.length > 0 && (
          <div className="fh-toast-stack" aria-live="polite">
            {toasts.map((toast) => (
              <div key={toast.id} className={`fh-toast ${toast.type}`}>
                <Icon
                  name={
                    toast.type === "error"
                      ? "alert"
                      : toast.type === "success"
                        ? "check"
                        : "sparkles"
                  }
                  size={18}
                />
                <div className="fh-toast-body">{toast.message}</div>
                <button
                  type="button"
                  className="fh-toast-close"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                >
                  <Icon name="x" size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}
