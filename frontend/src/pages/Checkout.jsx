import { useEffect, useState } from "react";
import {
  Icon,
  apiRequest,
  formatINR,
  useApp,
} from "../components/Protectedroute";

export default function Checkout() {
  const {
    cart,
    cartCount,
    cartTotal,
    clearCart,
    token,
    user,
    refreshOrders,
    navigate,
    showToast,
  } = useApp();

  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || "");
  const [customerPhone, setCustomerPhone] = useState(user?.phone || "");
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Interactive test/demo payment modal state when Razorpay placeholder keys are configured
  const [pendingPayments, setPendingPayments] = useState([]);
  const [verifyingDemo, setVerifyingDemo] = useState(false);

  useEffect(() => {
    if (!token || user?.role !== "customer") return;
    apiRequest("/customers/me", {}, token)
      .then((data) => {
        if (data.customer) {
          setDeliveryAddress((prev) => prev || data.customer.address || "");
          setCustomerPhone((prev) => prev || data.customer.phone || "");
        }
      })
      .catch(() => {});
  }, [token, user?.role]);

  const cartItems = Object.values(cart);

  async function processOnlinePayment(order) {
    const createRes = await apiRequest(
      `/payments/orders/${order.id}/create`,
      { method: "POST" },
      token
    );

    if (createRes.demo_mode || !window.Razorpay) {
      return { needsDemoModal: true, gateway: createRes, order };
    }

    return new Promise((resolve, reject) => {
      const rzp = new window.Razorpay({
        key: createRes.razorpay_key_id,
        amount: createRes.amount,
        currency: createRes.currency,
        name: "FoodieHub",
        description: `Order #${order.id} · ${order.restaurant_name}`,
        order_id: createRes.razorpay_order_id,
        prefill: {
          name: user?.name || "",
          email: user?.email || "",
          contact: customerPhone,
        },
        handler: async (response) => {
          try {
            await apiRequest(
              `/payments/orders/${order.id}/verify`,
              {
                method: "POST",
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                }),
              },
              token
            );
            resolve({ paid: true });
          } catch (verifyErr) {
            reject(verifyErr);
          }
        },
        modal: {
          ondismiss: () =>
            reject(new Error("Payment popup dismissed before completion.")),
        },
      });
      rzp.open();
    });
  }

  async function handleConfirmDemoPayments() {
    setVerifyingDemo(true);
    try {
      for (const item of pendingPayments) {
        await apiRequest(
          `/payments/orders/${item.order.id}/verify`,
          {
            method: "POST",
            body: JSON.stringify({
              razorpay_order_id: item.gateway.razorpay_order_id,
              razorpay_payment_id: `pay_demo_${item.order.id}_${Date.now()}`,
              razorpay_signature: `sig_demo_${item.order.id}`,
            }),
          },
          token
        );
      }
      setPendingPayments([]);
      clearCart();
      await refreshOrders();
      showToast("Online payment verified and order confirmed!", "success");
      navigate("/orders");
    } catch (err) {
      setError(err.message || "Payment verification failed.");
    } finally {
      setVerifyingDemo(false);
    }
  }

  async function handlePlaceOrder(event) {
    event.preventDefault();
    setError("");

    if (cartItems.length === 0) {
      setError("Your cart is empty.");
      return;
    }

    if (!deliveryAddress.trim() || !customerPhone.trim()) {
      setError("Delivery address and phone number are required.");
      return;
    }

    setSubmitting(true);
    try {
      const orderData = await apiRequest(
        "/orders/",
        {
          method: "POST",
          body: JSON.stringify({
            items: cartItems.map((entry) => ({
              food_id: entry.food.id,
              quantity: entry.quantity,
            })),
            delivery_address: deliveryAddress.trim(),
            customer_phone: customerPhone.trim(),
            payment_method: paymentMethod,
          }),
        },
        token
      );

      const createdOrders = orderData.orders || [];

      if (paymentMethod === "online") {
        const demoQueue = [];
        for (const ord of createdOrders) {
          const res = await processOnlinePayment(ord);
          if (res?.needsDemoModal) {
            demoQueue.push(res);
          }
        }
        if (demoQueue.length > 0) {
          setPendingPayments(demoQueue);
          setSubmitting(false);
          return;
        }
      }

      clearCart();
      await refreshOrders();
      showToast(
        `${createdOrders.length} ${
          createdOrders.length === 1 ? "order" : "orders"
        } placed successfully!`,
        "success"
      );
      navigate("/orders");
    } catch (err) {
      setError(err.message || "Could not complete checkout.");
    } finally {
      setSubmitting(false);
    }
  }

  if (cartCount === 0 && pendingPayments.length === 0) {
    return (
      <div className="fh-container" style={{ padding: "56px 24px" }}>
        <div className="fh-empty">
          <h2 style={{ fontFamily: "var(--font-display)", marginBottom: 8 }}>
            Nothing to checkout
          </h2>
          <p style={{ marginBottom: 18 }}>
            Add items from the menu to proceed with delivery and payment.
          </p>
          <button
            type="button"
            className="fh-btn fh-btn-primary"
            onClick={() => navigate("/")}
          >
            Browse Menu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fh-container fh-animate-in">
      <div className="fh-page-header">
        <div>
          <h1>Secure Checkout</h1>
          <p>
            Confirm your doorstep details and choose Cash on Delivery or Online
            Payment.
          </p>
        </div>
        <button
          type="button"
          className="fh-btn fh-btn-outline fh-btn-sm"
          onClick={() => navigate("/cart")}
        >
          <Icon name="arrowLeft" size={15} />
          Edit Cart
        </button>
      </div>

      {error && (
        <div className="fh-alert error" role="alert">
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </div>
      )}

      <form className="fh-two-col" onSubmit={handlePlaceOrder}>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Delivery Details */}
          <section className="fh-card">
            <h2 className="fh-card-title">
              <span>1. Delivery Information</span>
              <span className="fh-badge fh-badge-neutral">Doorstep</span>
            </h2>

            <div className="fh-form-group">
              <label className="fh-label" htmlFor="chk-phone">
                Contact Phone Number
              </label>
              <div className="fh-input-wrap">
                <span className="fh-input-icon">
                  <Icon name="phone" size={16} />
                </span>
                <input
                  id="chk-phone"
                  type="tel"
                  className="fh-input has-icon"
                  placeholder="+91 98765 43210"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="fh-form-group" style={{ marginBottom: 0 }}>
              <label className="fh-label" htmlFor="chk-address">
                Full Delivery Address
              </label>
              <div className="fh-input-wrap">
                <span className="fh-input-icon" style={{ top: 13 }}>
                  <Icon name="mapPin" size={16} />
                </span>
                <textarea
                  id="chk-address"
                  rows={3}
                  className="fh-textarea"
                  style={{ paddingLeft: 40 }}
                  placeholder="Apartment, street, landmark, and city"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  required
                />
              </div>
            </div>
          </section>

          {/* Payment Method */}
          <section className="fh-card">
            <h2 className="fh-card-title">
              <span>2. Payment Method</span>
              <span className="fh-badge fh-badge-success">Encrypted</span>
            </h2>

            <div style={{ display: "grid", gap: 12 }}>
              <button
                type="button"
                className={`fh-pay-option ${
                  paymentMethod === "cod" ? "selected" : ""
                }`}
                onClick={() => setPaymentMethod("cod")}
              >
                <span className="fh-kpi-icon">
                  <Icon name="cash" size={18} />
                </span>
                <div>
                  <strong style={{ display: "block", fontSize: 15 }}>
                    Cash on Delivery (COD)
                  </strong>
                  <span style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
                    Pay directly upon receiving your fresh meal at the door.
                  </span>
                </div>
              </button>

              <button
                type="button"
                className={`fh-pay-option ${
                  paymentMethod === "online" ? "selected" : ""
                }`}
                onClick={() => setPaymentMethod("online")}
              >
                <span className="fh-kpi-icon">
                  <Icon name="card" size={18} />
                </span>
                <div>
                  <strong style={{ display: "block", fontSize: 15 }}>
                    Online Payment (Razorpay · UPI / Card)
                  </strong>
                  <span style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
                    Instant digital settlement verified before kitchen prep.
                  </span>
                </div>
              </button>
            </div>
          </section>
        </div>

        {/* Summary */}
        <aside className="fh-card" style={{ position: "sticky", top: 90 }}>
          <h2 className="fh-card-title">Final Order Review</h2>

          <div style={{ marginBottom: 14 }}>
            {cartItems.map(({ food, quantity }) => (
              <div className="fh-summary-row" key={food.id}>
                <span>
                  {quantity} × {food.name}
                </span>
                <strong style={{ fontFamily: "var(--font-mono)" }}>
                  {formatINR(Number(food.price) * quantity)}
                </strong>
              </div>
            ))}
          </div>

          <div className="fh-summary-row">
            <span>Delivery Fee</span>
            <span style={{ color: "var(--success)", fontWeight: 700 }}>
              Free
            </span>
          </div>

          <div className="fh-summary-total">
            <span>Total Payable</span>
            <span style={{ fontFamily: "var(--font-mono)" }}>
              {formatINR(cartTotal)}
            </span>
          </div>

          <button
            type="submit"
            className="fh-btn fh-btn-primary fh-btn-lg"
            style={{ width: "100%", marginTop: 20 }}
            disabled={submitting}
          >
            {submitting
              ? "Processing Order..."
              : paymentMethod === "online"
                ? `Pay ${formatINR(cartTotal)} & Place Order`
                : `Place COD Order (${formatINR(cartTotal)})`}
            {!submitting && <Icon name="arrowRight" size={17} />}
          </button>
        </aside>
      </form>

      {/* Interactive Test Gateway Modal when Razorpay Sandbox Keys are Placeholders */}
      {pendingPayments.length > 0 && (
        <div className="fh-modal-backdrop">
          <div className="fh-modal">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
              }}
            >
              <span className="fh-badge fh-badge-brand">
                Razorpay Test Gateway
              </span>
              <button
                type="button"
                className="fh-btn fh-btn-ghost fh-btn-sm"
                onClick={() => {
                  setPendingPayments([]);
                  clearCart();
                  navigate("/orders");
                }}
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 24,
                marginBottom: 8,
              }}
            >
              Complete Online Payment
            </h2>
            <p
              style={{
                fontSize: 13.5,
                color: "var(--ink-secondary)",
                marginBottom: 18,
              }}
            >
              Sandbox test mode is active. Confirm below to simulate an instant
              UPI/Card capture and verify payment for{" "}
              {pendingPayments.length}{" "}
              {pendingPayments.length === 1 ? "order" : "orders"}.
            </p>

            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: "var(--bg-subtle)",
                marginBottom: 18,
              }}
            >
              {pendingPayments.map((item) => (
                <div
                  key={item.order.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 14,
                    padding: "4px 0",
                  }}
                >
                  <span>
                    Order #{item.order.id} · {item.order.restaurant_name}
                  </span>
                  <strong style={{ fontFamily: "var(--font-mono)" }}>
                    {formatINR(item.order.total_amount)}
                  </strong>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                className="fh-btn fh-btn-primary"
                style={{ flex: 1 }}
                disabled={verifyingDemo}
                onClick={handleConfirmDemoPayments}
              >
                {verifyingDemo
                  ? "Verifying Payment..."
                  : "Authorize & Capture Payment"}
              </button>
              <button
                type="button"
                className="fh-btn fh-btn-outline"
                onClick={() => {
                  setPendingPayments([]);
                  clearCart();
                  showToast(
                    "Order saved with pending payment. You can view it in Live Orders.",
                    "info"
                  );
                  navigate("/orders");
                }}
              >
                Pay Later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
