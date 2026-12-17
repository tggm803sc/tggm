#!/usr/bin/env python3
"""Build a self-contained loopback-only ZIP from the exact integrated World dist."""
from hashlib import sha256
from pathlib import Path
import argparse, json, subprocess, zipfile

p = argparse.ArgumentParser()
p.add_argument("out", type=Path)
opts = p.parse_args()
world = Path(__file__).resolve().parents[1]
repo = world.parent
def git(*args):
    return subprocess.check_output(["git", "-C", str(repo), *args], text=True).strip()

pins = json.loads((world / "docs/engineering/TGG-MASTER-INPUTS.json").read_text())
if git("status", "--porcelain", "--untracked-files=no"):
    raise SystemExit("Refusing to stamp a dirty source tree")
commit = git("rev-parse", "HEAD")
dist = world / "dist"
if not (dist / "world.html").is_file() or not any(
    b"master-all-slices" in f.read_bytes() for f in (dist / "assets").glob("*.js")
):
    raise SystemExit("Run VITE_TGG_MASTER_LOCALHOST=1 TGG_COOP=1 npm run build first")
paths = {f"dist/{f.relative_to(dist).as_posix()}": f for f in dist.rglob("*") if f.is_file()}
for name, file in paths.items():
    if file.is_symlink() or name.endswith(".map") or any(part.startswith(".") for part in Path(name).parts):
        raise SystemExit(f"Unexpected private or linked build input: {name}")
paths.update({
    "scripts/slice5-localhost.mjs": world / "scripts/slice5-localhost.mjs",
    "server/lib/coop-rooms.mjs": world / "server/lib/coop-rooms.mjs",
    "src/world/game/coop-profile.mjs": world / "src/world/game/coop-profile.mjs",
    "notices/THREE-LICENSE.txt": world / "node_modules/three/LICENSE",
    "notices/CHARACTERS.md": world / "src/world/assets/characters/LICENSE.md",
    "notices/CASUAL-MAN-LICENSE.txt": world / "src/world/assets/characters/identity/LICENSE.txt",
})
if (repo / "LICENSE").is_file():
    paths["LICENSE"] = repo / "LICENSE"
payloads = {name: file.read_bytes() for name, file in paths.items()}
for label, mode in [("Solo", "--solo"), ("Coop", "--coop")]:
    payloads[f"Start-{label}.cmd"] = (
        '@echo off\r\ncd /d "%~dp0"\r\n'
        'where node >nul 2>nul\r\nif errorlevel 1 (echo Node.js is required to start TGG World.& pause & exit /b 1)\r\n'
        f'node scripts\\slice5-localhost.mjs {mode} 8090\r\n'
        'if errorlevel 1 pause\r\n'
    ).encode()
payloads["Open-TGG-World.url"] = b"[InternetShortcut]\r\nURL=http://127.0.0.1:8090/world.html\r\n"
payloads["BUILD.json"] = (json.dumps({
    "commit": commit, "tree": git("rev-parse", "HEAD^{tree}"), "inputs": pins,
    "defaultMode": "solo", "origin": "http://127.0.0.1:8090",
    "saveKey": "tgg-world:qa:master-all-slices:saves:v1",
}, indent=2) + "\n").encode()
payloads["START-HERE.txt"] = (
    "TGG World: Master All-Slices Localhost preview\r\n\r\n"
    "1. Extract the whole ZIP to a new folder. Do not replace another preview.\r\n"
    "2. Double-click Start-Solo.cmd and leave the window open. Node.js is required.\r\n"
    "3. Double-click Open-TGG-World.url or open http://127.0.0.1:8090/world.html.\r\n"
    "4. For local co-op, close Solo first and run Start-Coop.cmd. Open a second browser profile.\r\n"
    "   Co-op requires the same computer and is off in Solo. Do not forward this port.\r\n\r\n"
    "This is a private test build. It uses a dedicated browser career key.\r\n"
    "It neither imports regular saves nor changes TGG World on port 8088 or GitHub Pages.\r\n"
).encode()
payloads["SHA256SUMS"] = "".join(f"{sha256(data).hexdigest()}  {name}\n" for name, data in sorted(payloads.items())).encode()
opts.out.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(opts.out, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for name, data in sorted(payloads.items()):
        entry = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
        entry.compress_type = zipfile.ZIP_DEFLATED
        entry.external_attr = 0o100644 << 16
        z.writestr(entry, data)
print(f"{opts.out.name}  {opts.out.stat().st_size} bytes  SHA-256 {sha256(opts.out.read_bytes()).hexdigest()}")
