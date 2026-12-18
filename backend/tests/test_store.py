import json
import tempfile
import threading
import unittest
import sys
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server


class StoreTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.original_db = server.DB_PATH
        server.DB_PATH = Path(self.temp.name) / "test.db"
        server.init_db()

    def tearDown(self):
        server.DB_PATH = self.original_db
        self.temp.cleanup()

    def test_order_persists_and_reduces_stock(self):
        order = server.create_order({"customer":"Alex", "email":"a@example.com", "phone":"1234567890",
                                     "address":"1 College Road", "items":[{"product_id":1,"quantity":2}]})
        self.assertEqual(order["total"], 158)
        self.assertEqual(server.get_order(order["id"])["items"][0]["quantity"], 2)
        with server.connect() as db:
            self.assertEqual(db.execute("SELECT stock FROM products WHERE id=1").fetchone()[0], 118)

    def test_rejects_quantity_over_stock_without_order(self):
        with self.assertRaisesRegex(ValueError, "Only 120"):
            server.create_order({"customer":"Alex", "email":"a@example.com", "phone":"1234567890",
                                 "address":"1 College Road", "items":[{"product_id":1,"quantity":121}]})
        with server.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM orders").fetchone()[0], 0)

    def test_combines_repeated_product_lines_for_stock_check(self):
        with self.assertRaisesRegex(ValueError, "Only 120"):
            server.create_order({"customer":"Alex", "email":"a@example.com", "phone":"1234567890",
                                 "address":"1 College Road", "items":[{"product_id":1,"quantity":70},{"product_id":1,"quantity":60}]})

    def test_api_products_and_order_routes(self):
        http = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        thread = threading.Thread(target=http.serve_forever, daemon=True)
        thread.start()
        base = f"http://127.0.0.1:{http.server_port}"
        try:
            products = json.loads(urlopen(base + "/api/products?q=notebook").read())
            self.assertTrue(products)
            request = Request(base + "/api/orders", data=json.dumps({"customer":"Alex", "email":"a@example.com", "phone":"1234567890", "address":"1 Road", "items":[{"product_id":2,"quantity":1}]}).encode(), headers={"Content-Type":"application/json"})
            response = urlopen(request)
            self.assertEqual(response.status, 201)
            order = json.loads(response.read())
            self.assertEqual(json.loads(urlopen(base + f"/api/orders/{order['id']}").read())["id"], order["id"])
            bad = Request(base + "/api/orders", data=b"{}", headers={"Content-Type":"application/json"})
            try:
                urlopen(bad)
                self.fail("Invalid order should return HTTP 400")
            except HTTPError as error:
                self.assertEqual(error.code, 400)
                error.close()
        finally:
            http.shutdown()
            http.server_close()


if __name__ == "__main__":
    unittest.main()
