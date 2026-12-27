"""Serve only a separate extracted breakfast preview on Windows or Linux loopback."""
import functools
import http.server
import json
import pathlib
import webbrowser

root = pathlib.Path(__file__).resolve().parent
expected = "d38862da98ea79ccdaed9345aa053ce4d988abdb"
try:
    manifest = json.loads((root / "tgg-preview-build.json").read_text(encoding="utf-8"))
except (OSError, ValueError):
    raise SystemExit("Put these verifier files next to world.html in the separate #719 preview folder.")
if manifest.get("commit") != expected or not (root / "world.html").is_file():
    raise SystemExit("This is not the expected #719 breakfast preview. No server was started.")

class Handler(http.server.SimpleHTTPRequestHandler):
    def list_directory(self, path):
        self.send_error(404)
        return None
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

with http.server.ThreadingHTTPServer(("127.0.0.1", 18765), functools.partial(Handler, directory=str(root))) as server:
    url = "http://127.0.0.1:18765/breakfast-proof.html"
    print(url + " — Ctrl+C to stop. No LAN or internet listener.", flush=True)
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
