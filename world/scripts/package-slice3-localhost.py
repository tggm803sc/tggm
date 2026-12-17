"""Package a completed Slice 3 Vite build and a standard-library local server."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

PORT = 43673
URL = f"http://127.0.0.1:{PORT}/world.html"
SERVER = """from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST, PORT = "127.0.0.1", 43673
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != f"{HOST}:{PORT}":
            self.send_error(421)
            return
        super().do_GET()

    def do_HEAD(self):
        if self.headers.get("Host") != f"{HOST}:{PORT}":
            self.send_error(421)
            return
        super().do_HEAD()

    def list_directory(self, path):
        self.send_error(404)
        return None

if __name__ == "__main__":
    game = Path(__file__).resolve().parent / "game"
    with ThreadingHTTPServer((HOST, PORT), partial(Handler, directory=str(game))) as server:
        print(f"Open http://{HOST}:{PORT}/world.html (Ctrl+C to stop).", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
"""


def package(dist, output, commit):
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Supply the full tested source SHA")
    if not (dist / "world.html").is_file():
        raise ValueError("Not a built World directory")
    files = sorted(dist.rglob("*"))
    if any(p.is_symlink() for p in files):
        raise ValueError("Refusing to archive a build containing symlinks")
    scripts = [p for p in dist.rglob("*.js") if p.is_file()]
    if not any(b"tgg-world:qa:slice-3:saves:v1" in p.read_bytes() for p in scripts):
        raise ValueError("Not a Slice 3 portable build; build with VITE_TGG_SLICE3_PORTABLE=1")
    with TemporaryDirectory() as temp:
        root = Path(temp)
        (root / "serve.py").write_text(SERVER, encoding="utf-8")
        (root / "Start Slice 3.cmd").write_bytes(b'@echo off\r\ncd /d "%~dp0"\r\nwhere py >nul 2>&1\r\nif errorlevel 1 (\r\n  python serve.py\r\n) else (\r\n  py -3 serve.py\r\n)\r\npause\r\n')
        (root / "README.txt").write_text(f"""TGG World Slice 3 · private localhost preview
Source commit: {commit}

1. Extract the entire ZIP to a new folder.
2. On Windows double-click Start Slice 3.cmd, or run python3 serve.py.
   The launcher uses Python 3 and needs no npm install.
3. Open {URL} in a browser.

Start a disposable New Life for this preview. The preview uses a dedicated
loopback origin and a separate career key. It does not load the live game
or transfer your regular career. No internet connection is needed for the
new local features. Do not publish this archive or replace a live build.
""", encoding="utf-8")
        html = (dist / "world.html").read_bytes()
        manifest = {"commit": commit, "entry": URL, "worldHtmlSha256": hashlib.sha256(html).hexdigest()}
        (root / "build.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        output.parent.mkdir(parents=True, exist_ok=True)
        with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=6) as z:
            for p in sorted(root.iterdir()):
                z.write(p, f"TGG-World-Slice-3/{p.name}")
            for p in files:
                if p.is_file():
                    z.write(p, "TGG-World-Slice-3/game/" + p.relative_to(dist).as_posix())
    with ZipFile(output) as z:
        bad_entry = z.testzip()
        if bad_entry:
            raise ValueError("Corrupt archive entry: " + bad_entry)
    print(json.dumps({**manifest, "sha256": hashlib.file_digest(output.open("rb"), "sha256").hexdigest(), "bytes": output.stat().st_size}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("dist", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("commit")
    args = parser.parse_args()
    package(args.dist.resolve(), args.output.resolve(), args.commit)
