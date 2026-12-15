#!/usr/bin/env python3
"""Serve the verified TGG Android reconnect fixture on this phone only.

In Termux with Python 3: python tgg-android-reconnect-preview.py /path/to/tgg-live-preview.zip
Open the printed URL in Android Chrome. Use only Open disposable game.
The archive remains unchanged. Ctrl+C stops the server.
"""
import argparse
import hashlib
import io
import mimetypes
import shutil
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

EXPECTED = "99abd6c97cf587d1f0afd6b21b11e53391bb10e46c7ec4844733e47e71d957af"
HEAD = "30e8b75"
ENTRY = "game-studio/index.html"
QA_JS = b"""(() => {
  let paused = false, missed = 0;
  let report;
  window.addEventListener('message', event => {
    const frame = document.querySelector('iframe[title="TGG World beta gameplay"]');
    if (!frame || event.source !== frame.contentWindow || event.origin !== location.origin ||
        event.data?.scope !== 'tgg-beta-room-v1' || event.data.kind !== 'scene') return;
    if (paused) {
      missed++;
      event.stopImmediatePropagation();
      if (report) report.textContent = 'Feed paused; dropped updates: ' + missed;
    } else if (report && missed) {
      report.textContent = 'Feed returned; check that Your controls stays visible.';
    }
  }, true);
  window.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div');
    bar.style.cssText = 'position:sticky;top:0;z-index:10000;background:#182035;color:#fff;padding:8px;font:14px system-ui;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
    const title = document.createElement('strong');
    title.textContent = 'Private Android QA | 30e8b75';
    const toggle = document.createElement('button');
    toggle.textContent = 'Pause game feed';
    toggle.setAttribute('aria-pressed', 'false');
    toggle.style.cssText = 'min-height:42px;padding:4px 10px;color:#101321;background:#fff';
    report = document.createElement('span');
    report.setAttribute('role', 'status');
    report.textContent = 'Start a disposable game and enable Auto-approve first.';
    toggle.onclick = () => {
      paused = !paused;
      if (paused) missed = 0;
      toggle.setAttribute('aria-pressed', String(paused));
      toggle.textContent = paused ? 'Restore game feed' : 'Pause game feed';
      report.textContent = paused ? 'Pausing; wait for driving controls to disable.' :
          'Restoring; wait for a fresh update.';
    };
    bar.append(title, toggle, report);
    document.body.prepend(bar);
  });
})();"""

def open_verified(path):
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)
    if digest.hexdigest() != EXPECTED:
        raise ValueError("Wrong ZIP. The SHA-256 does not match the tested artifact.")
    z = zipfile.ZipFile(path)
    for name in (ENTRY, "world.html", "tgg-preview-build.json"):
        if name not in z.namelist():
            z.close()
            raise ValueError(f"Tested ZIP is missing {name}")
    return z

def handler_for(z):
    names = {name for name in z.namelist() if not name.endswith("/")}
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            host = f"127.0.0.1:{self.server.server_port}"
            if self.headers.get("Host") != host:
                self.send_error(403)
                return
            path = unquote(urlsplit(self.path).path).lstrip("/")
            if not path:
                self.send_response(303)
                self.send_header("Location", "/" + ENTRY)
                self.end_headers()
                return
            if path == "__tgg-android-qa.js":
                source = io.BytesIO(QA_JS)
                size = len(QA_JS)
            elif path == ENTRY:
                page = z.read(ENTRY)
                marker = b"<head>"
                if marker not in page:
                    self.send_error(500, "Missing QA insertion point")
                    return
                page = page.replace(marker, marker + b'<script src="/__tgg-android-qa.js"></script>', 1)
                source = io.BytesIO(page)
                size = len(page)
            elif path in names:
                size = z.getinfo(path).file_size
                source = z.open(path)
            else:
                self.send_error(404)
                return
            with source:
                self.send_response(200)
                self.send_header("Content-Type", mimetypes.guess_type(path)[0] or "application/octet-stream")
                self.send_header("Content-Length", str(size))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Cross-Origin-Resource-Policy", "same-origin")
                self.end_headers()
                try:
                    shutil.copyfileobj(source, self.wfile)
                except (BrokenPipeError, ConnectionResetError):
                    pass
    return Handler

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("preview_zip", type=Path)
    args = parser.parse_args()
    try:
        with open_verified(args.preview_zip) as z:
            if b"<head>" not in z.read(ENTRY):
                raise ValueError("The tested page has no expected QA insertion point.")
            # A fresh ephemeral loopback origin isolates test data from existing saves.
            with ThreadingHTTPServer(("127.0.0.1", 0), handler_for(z)) as server:
                print(f"BUILD {HEAD}; SHA-256 verified; Android only", flush=True)
                print(f"http://127.0.0.1:{server.server_port}/{ENTRY}", flush=True)
                server.serve_forever()
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        parser.exit(1, f"{error}\n")
    except KeyboardInterrupt:
        pass

if __name__ == "__main__":
    main()
