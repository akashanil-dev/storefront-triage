"""Local, deterministic OpenAI-compatible fixture for the Compose smoke test."""
import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/v1/chat/completions":
            self.send_error(404)
            return
        text = self.rfile.read(int(self.headers["Content-Length"])).decode()
        if "provider-error" in text:
            self.send_error(503)
            return
        if "timeout" in text:
            time.sleep(4)
        if "slow-success" in text:
            time.sleep(.65)
        content = json.dumps({
            "category": "UNKNOWN" if "unknown-category" in text else "BOOKING_PAYMENT",
            "priority": "HIGH",
            "summary": "Check the booking confirmation request for a stalled response."
        })
        if "malformed" in text:
            content = "unparseable output"
        body = json.dumps({"choices": [{"message": {"content": content}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass  # The client gave up on the intentionally slow response.


ThreadingHTTPServer(("0.0.0.0", 9000), Handler).serve_forever()
