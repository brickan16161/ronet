from collections import OrderedDict
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import BoundedSemaphore, Lock
from time import monotonic


RATE = 2
BURST = 20
MAX_CLIENTS = 4096
MAX_WORKERS = 256
buckets = OrderedDict()
buckets_lock = Lock()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory="/root/ronet-site", **kwargs)

    def log_message(self, format, *args):
        pass

    def do_GET(self):
        if not self.allowed():
            self.send_response(429)
            self.send_header("Retry-After", "1")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        super().do_GET()

    def do_HEAD(self):
        if not self.allowed():
            self.send_response(429)
            self.send_header("Retry-After", "1")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        super().do_HEAD()

    def allowed(self):
        address = self.headers.get("CF-Connecting-IP") or self.client_address[0]
        now = monotonic()
        with buckets_lock:
            tokens, updated = buckets.get(address, (BURST, now))
            tokens = min(BURST, tokens + (now - updated) * RATE)
            if tokens < 1:
                buckets[address] = (tokens, now)
                buckets.move_to_end(address)
                return False
            buckets[address] = (tokens - 1, now)
            buckets.move_to_end(address)
            if len(buckets) > MAX_CLIENTS:
                buckets.popitem(last=False)
            return True


class LimitedThreadingHTTPServer(ThreadingHTTPServer):
    request_queue_size = 512

    def __init__(self, *args, **kwargs):
        self.worker_slots = BoundedSemaphore(MAX_WORKERS)
        super().__init__(*args, **kwargs)

    def process_request(self, request, client_address):
        self.worker_slots.acquire()
        try:
            super().process_request(request, client_address)
        except Exception:
            self.worker_slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.worker_slots.release()


if __name__ == "__main__":
    LimitedThreadingHTTPServer(("127.0.0.1", 8000), Handler).serve_forever()
