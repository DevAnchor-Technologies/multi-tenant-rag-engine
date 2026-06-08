import http.server
import socketserver
import os
import sys

PORT = int(os.environ.get("PORT", "5173"))
DIRECTORY = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dist/public")

class SPAHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_GET(self):
        # Check if the requested path exists as a file
        file_path = os.path.join(DIRECTORY, self.path.lstrip('/').split('?')[0])
        if not os.path.exists(file_path) or os.path.isdir(file_path):
            # SPA fallback — serve index.html for client-side routes
            self.path = '/index.html'
        return super().do_GET()

    def log_message(self, format, *args):
        # Suppress request logs to reduce noise
        pass

socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("0.0.0.0", PORT), SPAHandler) as httpd:
    print(f"Serving SPA at http://0.0.0.0:{PORT}")
    httpd.serve_forever()
