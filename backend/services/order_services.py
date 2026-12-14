import json
import queue
import threading
from datetime import datetime, timezone
from decimal import Decimal


class RealtimeBroker:
    """Thread-safe in-memory pub/sub broker for Server-Sent Events (SSE)."""

    def __init__(self):
        self._lock = threading.Lock()
        self._subscribers = []

    def subscribe(self, user_id=None, role=None, restaurant_id=None):
        q = queue.Queue(maxsize=100)
        entry = {
            "queue": q,
            "user_id": user_id,
            "role": role,
            "restaurant_id": restaurant_id,
        }
        with self._lock:
            self._subscribers.append(entry)
        return entry

    def unsubscribe(self, entry):
        with self._lock:
            if entry in self._subscribers:
                self._subscribers.remove(entry)

    def publish(
        self,
        event_type,
        payload,
        *,
        public=False,
        user_id=None,
        restaurant_id=None,
        include_admins=True,
    ):
        message = {
            "type": event_type,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "payload": payload,
        }
        serialized = json.dumps(message, default=str)

        with self._lock:
            subscribers = list(self._subscribers)

        for sub in subscribers:
            sub_role = sub["role"]
            sub_user_id = sub["user_id"]
            sub_restaurant_id = sub["restaurant_id"]

            matched = False
            if public:
                matched = True
            elif include_admins and sub_role == "admin":
                matched = True
            elif user_id is not None and sub_user_id == user_id:
                matched = True
            elif (
                restaurant_id is not None
                and sub_role == "restaurant_owner"
                and sub_restaurant_id == restaurant_id
            ):
                matched = True

            if not matched:
                continue

            try:
                sub["queue"].put_nowait((event_type, serialized))
            except queue.Full:
                try:
                    sub["queue"].get_nowait()
                    sub["queue"].put_nowait((event_type, serialized))
                except queue.Empty:
                    pass


broker = RealtimeBroker()


def publish_event(
    event_type,
    payload,
    *,
    public=False,
    user_id=None,
    restaurant_id=None,
    include_admins=True,
):
    """Broadcast a real-time SSE event to matching connected clients."""
    broker.publish(
        event_type,
        payload,
        public=public,
        user_id=user_id,
        restaurant_id=restaurant_id,
        include_admins=include_admins,
    )


def format_sse(event_type, data_json):
    return f"event: {event_type}\ndata: {data_json}\n\n"


def sse_stream(user_id=None, role=None, restaurant_id=None):
    """Generator yielding SSE frames with periodic keepalive heartbeats."""
    entry = broker.subscribe(
        user_id=user_id,
        role=role,
        restaurant_id=restaurant_id,
    )
    try:
        connected_payload = json.dumps({
            "type": "connected",
            "role": role or "guest",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })
        yield format_sse("connected", connected_payload)

        while True:
            try:
                event_type, data_json = entry["queue"].get(timeout=20)
                yield format_sse(event_type, data_json)
            except queue.Empty:
                yield ": keepalive\n\n"
    except GeneratorExit:
        pass
    finally:
        broker.unsubscribe(entry)


def compute_restaurant_metrics(orders):
    """Compute summary metrics for a restaurant's order list."""
    total_revenue = Decimal("0.00")
    active_count = 0
    completed_count = 0

    for order in orders:
        if order.status in ("pending", "accepted", "preparing", "ready"):
            active_count += 1
        if order.status == "completed":
            completed_count += 1
        if order.status != "cancelled" and order.payment_status == "paid":
            total_revenue += order.total_amount

    return {
        "total_orders": len(orders),
        "active_orders": active_count,
        "completed_orders": completed_count,
        "collected_revenue": str(total_revenue),
    }
