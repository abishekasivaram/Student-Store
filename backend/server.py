"""Student Store demo API using Python's standard library and SQLite."""
from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

DB_PATH = Path(__file__).with_name("store.db")
PRODUCTS = [
    ("Classic Ruled Notebook", "Notebooks", 79, 120, "A durable 200-page notebook for lecture notes.", "📓"),
    ("Exam Prep Notebook Set", "Notebooks", 199, 50, "Three compact notebooks for revision and practice.", "📚"),
    ("Pastel Highlighter Set", "Pens and stationery", 129, 80, "Five soft-color highlighters for clear study notes.", "🖍️"),
    ("Everyday Gel Pen Pack", "Pens and stationery", 89, 95, "A smooth-writing pack of six pens for everyday classes.", "🖊️"),
    ("Campus Everyday Backpack", "College bags", 899, 24, "Lightweight backpack with a padded laptop sleeve.", "🎒"),
    ("Canvas College Tote", "College bags", 499, 32, "A roomy canvas carryall for books and daily essentials.", "👜"),
    ("Scientific Calculator", "Calculators", 549, 30, "A practical scientific calculator for coursework.", "🧮"),
    ("Compact Exam Calculator", "Calculators", 399, 22, "A clear-display calculator for quick study sessions.", "🔢"),
    ("Study Timer Cube", "Study accessories", 299, 26, "A simple flip timer for focused study intervals.", "⏱️"),
    ("Minimal Pencil Pouch", "Study accessories", 179, 42, "A roomy zip pouch for everyday stationery.", "✏️"),
    ("Adjustable Desk Organizer", "Desk organisers", 349, 18, "Keep pens, notes, and small essentials in reach.", "🗂️"),
    ("Desktop File Sorter", "Desk organisers", 429, 14, "Sort notebooks and papers neatly beside your desk.", "🗃️"),
]


@contextmanager
def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    with connect() as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL,
                price REAL NOT NULL, stock INTEGER NOT NULL, description TEXT NOT NULL, image TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT, customer TEXT NOT NULL, email TEXT NOT NULL,
                phone TEXT NOT NULL, address TEXT NOT NULL, total REAL NOT NULL,
                delivery_date TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id),
                product_id INTEGER NOT NULL REFERENCES products(id), product_name TEXT NOT NULL,
                quantity INTEGER NOT NULL, unit_price REAL NOT NULL
            );
        """)
        if db.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
            db.executemany("INSERT INTO products(name,category,price,stock,description,image) VALUES(?,?,?,?,?,?)", PRODUCTS)


def create_order(payload):
    """Validate stock and persist an order atomically. Raises ValueError for invalid requests."""
    name = str(payload.get("customer", "")).strip()
    email = str(payload.get("email", "")).strip()
    phone = str(payload.get("phone", "")).strip()
    address = str(payload.get("address", "")).strip()
    items = payload.get("items")
    if not name or "@" not in email or len(phone) < 7 or not address:
        raise ValueError("Enter your name, a valid email, phone number, and delivery address.")
    if not isinstance(items, list) or not items:
        raise ValueError("Your cart is empty.")
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        normalized = []
        total = 0
        requested = {}
        for item in items:
            try:
                product_id, quantity = int(item["product_id"]), int(item["quantity"])
            except (KeyError, TypeError, ValueError):
                raise ValueError("Each cart item needs a product and quantity.")
            if quantity < 1:
                raise ValueError("Quantity must be at least one.")
            requested[product_id] = requested.get(product_id, 0) + quantity
        for product_id, quantity in requested.items():
            product = db.execute("SELECT * FROM products WHERE id=?", (product_id,)).fetchone()
            if product is None:
                raise ValueError("A product in your cart is unavailable.")
            if quantity > product["stock"]:
                raise ValueError(f"Only {product['stock']} {product['name']} available.")
            normalized.append((product, quantity))
            total += product["price"] * quantity
        delivery = (date.today() + timedelta(days=5)).isoformat()
        cursor = db.execute("INSERT INTO orders(customer,email,phone,address,total,delivery_date) VALUES(?,?,?,?,?,?)",
                            (name, email, phone, address, round(total, 2), delivery))
        order_id = cursor.lastrowid
        for product, quantity in normalized:
            db.execute("INSERT INTO order_items(order_id,product_id,product_name,quantity,unit_price) VALUES(?,?,?,?,?)",
                       (order_id, product["id"], product["name"], quantity, product["price"]))
            db.execute("UPDATE products SET stock=stock-? WHERE id=?", (quantity, product["id"]))
        return get_order(order_id, db)


def get_order(order_id, db=None):
    if db is None:
        with connect() as owned_db:
            return get_order(order_id, owned_db)
    row = db.execute("SELECT * FROM orders WHERE id=?", (order_id,)).fetchone()
    if row is None:
        return None
    result = dict(row)
    result["items"] = [dict(x) for x in db.execute("SELECT product_id,product_name,quantity,unit_price FROM order_items WHERE order_id=?", (order_id,))]
    return result


class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, data):
        raw = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self):
        self.send_json(200, {"ok": True})

    def do_GET(self):
        path = urlparse(self.path)
        if path.path == "/api/health":
            return self.send_json(200, {"ok": True})
        if path.path == "/api/products":
            params = parse_qs(path.query)
            query = params.get("q", [""])[0].strip().lower()
            category = params.get("category", [""])[0]
            with connect() as db:
                rows = [dict(row) for row in db.execute("SELECT * FROM products ORDER BY id")]
            results = [p for p in rows if (not query or query in p["name"].lower() or query in p["description"].lower()) and (not category or category == "All" or p["category"] == category)]
            return self.send_json(200, results)
        if path.path.startswith("/api/orders/"):
            try: order_id = int(path.path.rsplit("/", 1)[1])
            except ValueError: return self.send_json(400, {"error": "Invalid order ID."})
            result = get_order(order_id)
            return self.send_json(200 if result else 404, result or {"error": "Order not found."})
        return self.send_json(404, {"error": "Route not found."})

    def do_POST(self):
        if urlparse(self.path).path != "/api/orders":
            return self.send_json(404, {"error": "Route not found."})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length))
            order = create_order(payload)
            self.send_json(201, order)
        except (ValueError, json.JSONDecodeError) as exc:
            self.send_json(400, {"error": str(exc)})

    def log_message(self, fmt, *args):
        print("%s - %s" % (self.log_date_time_string(), fmt % args))


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", "8000"))
    print(f"Student Store API running at http://localhost:{port}")
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
