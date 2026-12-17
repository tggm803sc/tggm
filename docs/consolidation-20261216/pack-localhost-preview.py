#!/usr/bin/env python3
"""Build only the audited browser-game static dependency closure, without source maps."""
from pathlib import Path
import argparse, hashlib, json, re, shutil, zipfile

ORIGIN = "http://localhost:8088"
PREFIX = "tgg_preview_867_"
TEXTURES = tuple(f"{base}_{channel}_1k.jpg" for base in (
    "asphalt_02", "concrete_floor_02", "concrete_wall", "red_brick_03", "metal_plate", "wood_planks",
) for channel in ("diff", "nor", "rough", "ao"))
PUBLIC = (
    "geo/721-east.json", "geo/charlotte.json", "geo/chester.json", "geo/fort-mill.json",
    "geo/i77.json", "geo/rock-hill.json", "game-runtime.js",
    "assets/studio/studio-monolith-source.glb", "assets/studio/studio-monolith-pc.glb", "assets/studio/studio-monolith-mobile.glb",
) + tuple("assets/2026/web/" + name for name in TEXTURES)
HASHED = re.compile(r"assets/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(js|css|glb|hdr|png|jpg|jpeg|webp|svg|woff2|md)$")
MAPPED = re.compile(r"(?:/|\./)(assets/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(?:js|css|glb|hdr|png|jpg|jpeg|webp|svg|woff2|md))")
KIT = ("package.json", "package-lock.json", "scripts/ai_beta_watch.mjs")
CAP = 116 * 1024 * 1024

def replace_once(text, original, replacement):
    if text.count(original) != 1:
        raise SystemExit(f"changed preview transform anchor: {original[:72]}")
    return text.replace(original, replacement, 1)

def prepare(root):
    save = root / "src/world/save.js"
    s = save.read_text()
    s = replace_once(s, "export const SAVE_KEY = typeof location", "export const SAVE_KEY = 'tgg_preview_867_' + (typeof location")
    s = replace_once(s, ": 'tgg-world:saves:v1';", ": 'tgg-world:saves:v1');")
    s = replace_once(s, "const probe = 'tgg-world:probe';", "const probe = 'tgg_preview_867_tgg-world:probe';")
    save.write_text(s)
    # The base code addresses these approved first-party aliases at runtime.
    art = root / "src/world/assets/2026"
    public_art = root / "public/assets/2026/web"
    public_art.mkdir(parents=True, exist_ok=True)
    for name in TEXTURES:
        src, dst = art / name, public_art / name
        if not src.is_file() or src.is_symlink() or src.stat().st_size > 2 * 1024 * 1024:
            raise SystemExit(f"unexpected street material: {name}")
        if dst.exists():
            if dst.is_symlink() or not dst.is_file(): raise SystemExit(f"unexpected material alias: {name}")
        else:
            shutil.copyfile(src, dst)
    vite = root / "vite.config.js"
    s = replace_once(vite.read_text(), "    target: 'es2020',", "    manifest: true,\n    target: 'es2020',")
    vite.write_text(s)

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def package(dist, dest, archive, stamp, kit):
    if dest.exists() or archive.exists():
        raise SystemExit("refusing to overwrite staged preview output")
    m = json.loads((dist / ".vite/manifest.json").read_text())
    if "world.html" not in m or not m["world.html"].get("isEntry"):
        raise SystemExit("real World entry absent")
    nodes, files = set(), set(PUBLIC)
    def add(p):
        if p not in PUBLIC and not HASHED.fullmatch(p):
            raise SystemExit(f"unapproved dependency: {p}")
        f = dist / p
        if not f.is_file() or f.is_symlink() or f.stat().st_size <= 0:
            raise SystemExit(f"bad preview dependency: {p}")
        files.add(p)
    def visit(key):
        if key in nodes: return
        nodes.add(key)
        x = m[key]
        add(x["file"])
        for field in ("css", "assets"):
            for p in x.get(field, []): add(p)
        for field in ("imports", "dynamicImports"):
            for k in x.get(field, []): visit(k)
    visit("world.html")
    # Vite may put literal runtime asset URLs into chunks rather than manifest edges.
    known = set()
    while known != files:
        pending = files - known
        known |= pending
        for p in pending:
            if p.startswith("assets/") and p.endswith((".js", ".css")):
                for ref in MAPPED.findall((dist / p).read_text()):
                    add(ref)
    licenses = [p.name for p in (dist / "assets").glob("LICENSE-*.md")]
    if len(licenses) != 1: raise SystemExit("missing or ambiguous licensed-character notice")
    add("assets/" + licenses[0])
    h = (dist / "world.html").read_text()
    scripts = re.findall(r'<script type="module"[^>]* src="\./([^"]+)"></script>', h)
    if scripts != [m["world.html"]["file"]]:
        raise SystemExit("unexpected generated World entry scripts")
    h = re.sub(r'<script type="module"[^>]*></script>|<link rel="modulepreload"[^>]*>', "", h)
    styles = re.findall(r'<link rel="stylesheet"[^>]* href="\./([^"]+)"[^>]*>', h)
    for css in styles: add(css)
    h = re.sub(r'<link rel="stylesheet"[^>]*>', "", h)
    if re.search(r"<script\b", h, flags=re.I):
        raise SystemExit("unexpected ungated script")
    h = replace_once(h, "<title>TGG World</title>", "<title>TGG World #867 | Local Preview</title>")
    tag = """<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob: data:; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">"""
    h = replace_once(h, '<meta charset="utf-8" />', '<meta charset="utf-8" />\n' + tag)
    h = replace_once(h, "</body>", '<p id="tgg-preview-guard">Local preview requires http://localhost:8088.</p>\n<script type="module" src="./preview-boot.js"></script>\n</body>')
    dest.mkdir(parents=True)
    for p in sorted(files):
        add(p)
        out = dest / p
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(dist / p, out)
    (dest / "world.html").write_text(h)
    (dest / "index.html").write_text(h)
    (dest / "preview-boot.js").write_text(
        f"if(location.origin==={json.dumps(ORIGIN)}){{"
        "document.getElementById('tgg-preview-guard').remove();"
        f"for(const p of {json.dumps(['./' + css for css in styles])}){{"
        "await new Promise((yes,no)=>{const l=document.createElement('link');"
        "l.rel='stylesheet';l.href=p;l.onload=yes;l.onerror=no;document.head.append(l);});}"
        f"await import({json.dumps('./' + scripts[0])});"
        "} else { document.documentElement.dataset.tggPreview = 'blocked'; }\n"
    )
    (dest / "BUILD.json").write_text(json.dumps(dict(**stamp, origin=ORIGIN, entry="world.html", careerPrefix=PREFIX), indent=2) + "\n")
    (dest / "README.txt").write_text("TGG World #867 local playtest only. Serve this directory on http://localhost:8088 from a loopback-bound server; open world.html or index.html. Career saves use a dedicated preview key. This package does not include private audio, a live service, or a production deployment. Verify SHA256SUMS before refreshing.\n")
    for name in KIT:
        src, dst = kit / name, dest / "tools/beta-watch" / name
        if not src.is_file() or src.is_symlink() or src.stat().st_size > 65536:
            raise SystemExit(f"unexpected optional beta watch file: {name}")
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
    (dest / "tools/beta-watch/README.txt").write_text("Optional local beta watch. From this folder run npm ci --ignore-scripts, then npm run beta:watch (uses installed Chrome). A versioned path can be passed after --. Nothing is installed or launched by opening the game. Uses a fresh browser context; outputs screenshots and a scoped report in beta-report. Unsupported scenarios are explicitly listed as not run.\n")
    listed = sorted(p for p in dest.rglob("*") if p.is_file())
    if sum(p.stat().st_size for p in listed) > CAP: raise SystemExit("preview byte cap exceeded")
    (dest / "SHA256SUMS").write_text("".join(f"{sha(p)}  {p.relative_to(dest).as_posix()}\n" for p in listed))
    with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p in sorted([*listed, dest / "SHA256SUMS"]):
            z.write(p, p.relative_to(dest).as_posix())
    print("TGG_LOCAL_PREVIEW_ZIP", archive.name, archive.stat().st_size, sha(archive), len(listed)+1)

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("mode", choices=("prepare", "package"))
    p.add_argument("root", type=Path)
    p.add_argument("--dest", type=Path)
    p.add_argument("--kit", type=Path)
    p.add_argument("--archive", type=Path)
    p.add_argument("--tree")
    p.add_argument("--carrier")
    p.add_argument("--run")
    a = p.parse_args()
    if a.mode == "prepare":
        prepare(a.root)
    else:
        if not all(re.fullmatch("[a-f0-9]{40}", s or "") for s in (a.tree, a.carrier)) or not re.fullmatch("[0-9]+", a.run or ""):
            raise SystemExit("exact git provenance required")
        package(a.root, a.dest, a.archive, dict(tree=a.tree, carrier=a.carrier, run=a.run), a.kit)
