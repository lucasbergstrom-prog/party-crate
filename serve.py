"""Party Crate dev server.

Serves this folder twice and tells browsers not to cache, so edits show up on reload:
  http://localhost:5180          for playing with tabs on this computer
  https://<wifi-address>:5443    for real phones on the same Wi-Fi

Phones need the https address: browsers only allow the peer-to-peer connection on secure
pages. The certificate is self-made (stored in .cert/), so each phone shows a warning the
first time; tap "Advanced" / "Show details" and continue.

Usage:  python serve.py [http_port] [https_port]
"""
import http.server
import os
import shutil
import socket
import ssl
import subprocess
import sys
import threading

HTTP_PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5180
HTTPS_PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 5443
ROOT = os.path.dirname(os.path.abspath(__file__))
os.chdir(ROOT)


class NoCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass  # keep the terminal readable


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return None


def find_openssl():
    found = shutil.which("openssl")
    if found:
        return found
    for base in (os.environ.get("ProgramFiles", r"C:\Program Files"), os.environ.get("ProgramFiles(x86)", "")):
        p = os.path.join(base, "Git", "usr", "bin", "openssl.exe")
        if base and os.path.exists(p):
            return p
    return None


def make_cert(ip):
    """Self-signed certificate for this Wi-Fi address; remade when the address changes."""
    folder = os.path.join(ROOT, ".cert")
    os.makedirs(folder, exist_ok=True)
    cert, key = os.path.join(folder, f"{ip}.crt"), os.path.join(folder, f"{ip}.key")
    if os.path.exists(cert) and os.path.exists(key):
        return cert, key
    openssl = find_openssl()
    if not openssl:
        return None
    subprocess.run(
        [openssl, "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "825",
         "-keyout", key, "-out", cert, "-subj", "/CN=Party Crate",
         "-addext", f"subjectAltName=IP:{ip},DNS:localhost,IP:127.0.0.1"],
        check=True, capture_output=True,
    )
    return cert, key


def serve_https(ip):
    pair = make_cert(ip)
    if not pair:
        print("  (No openssl found, so no https server. Phones need https to connect.)")
        return False
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(*pair)
    srv = http.server.ThreadingHTTPServer(("", HTTPS_PORT), NoCache)
    srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return True


if __name__ == "__main__":
    ip = lan_ip()
    print("Party Crate is running.\n")
    print(f"  Testing with tabs on this computer:  http://localhost:{HTTP_PORT}")
    if ip and serve_https(ip):
        print(f"  Real phones (open this on the TV):   https://{ip}:{HTTPS_PORT}/host.html")
        print("\n  Phones show a security warning the first time. Tap Advanced, then continue.")
    print("\nPress Ctrl+C to stop.")
    http.server.ThreadingHTTPServer(("", HTTP_PORT), NoCache).serve_forever()
