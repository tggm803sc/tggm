"""Package a trusted TGG Engine Studio web-content update, without publishing it."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
from urllib.parse import urlsplit

LIMIT = 512 * 1024 * 1024
STAMP = "tgg-desktop-build.json"
PROGRAMS = {".exe", ".dll", ".msi", ".ps1", ".bat", ".cmd", ".com", ".scr"}


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def commit(root):
    value = json.loads((root / STAMP).read_text(encoding="utf-8-sig"))["commit"]
    if not re.fullmatch(r"[0-9a-f]{40}", value):
        raise ValueError("Invalid Studio build stamp")
    return value


def plan(base, target, output, blob_base_url):
    # Inputs must be trusted, complete content trees, never an install root.
    roots = (base.resolve(), target.resolve())
    out = output.resolve()
    if any(out.is_relative_to(root) or root.is_relative_to(out) for root in roots):
        raise ValueError("Choose a separate output folder")
    base_url = urlsplit(blob_base_url)
    if (base_url.scheme != "https" or not base_url.hostname or base_url.username or base_url.password or
            base_url.query or base_url.fragment or not base_url.path.endswith("/")):
        raise ValueError("Provide a preapproved HTTPS blob folder URL ending with a slash")
    base_sha, target_sha = map(commit, roots)
    if base_sha == target_sha or not all((target / p).is_file() for p in ("world.html", "game-studio/index.html")):
        raise ValueError("Expected two distinct, complete builds")
    rows, names, changed = [], set(), {}
    total = 0
    for f in sorted(target.rglob("*")):
        if f.is_symlink() or getattr(f, "is_junction", lambda: False)():
            raise ValueError("Links are not valid Studio content")
        if not f.is_file():
            continue
        path = f.relative_to(target).as_posix()
        if len(path) >= 240 or f.suffix.lower() in PROGRAMS or path.casefold() in names:
            raise ValueError("Unexpected Studio content path")
        for part in path.split("/"):
            if (part in ("", ".", "..") or part.endswith((" ", ".")) or
                    re.search(r'[\x00-\x1f<>:"\\|?*]', part) or
                    re.match(r"(?i)^(?:CON|PRN|AUX|NUL|COM[0-9¹²³]|LPT[0-9¹²³])(?:\.|$)", part)):
                raise ValueError("Unexpected Studio content path")
        names.add(path.casefold())
        size = f.stat().st_size
        total += size
        if total > LIMIT or len(rows) >= 12000:
            raise ValueError("Studio content limits exceeded")
        sha = digest(f)
        rows.append({"path": path, "sha256": sha, "bytes": size})
        prev = base / path
        if path == STAMP or not prev.is_file() or prev.stat().st_size != size or digest(prev) != sha:
            changed[sha] = (f, size)
    blobs = out / "blobs"
    out.mkdir(parents=True, exist_ok=False)
    blobs.mkdir()
    for sha, (source, _) in changed.items():
        dest = blobs / sha
        shutil.copyfile(source, dest)
        if digest(dest) != sha:
            raise ValueError("Target build changed while packaging")
    receipt = {"baseCommit": base_sha, "targetCommit": target_sha, "blobBaseUrl": blob_base_url, "files": rows}
    data = json.dumps(receipt, separators=(",", ":"), ensure_ascii=True).encode()
    if len(data) > 4 * 1024 * 1024:
        raise ValueError("Approval receipt exceeds Studio limits")
    (out / "approved-delivery.json").write_bytes(data)
    return {"totalBytes": total, "changedBytes": sum(size for _, size in changed.values()), "blobCount": len(changed)}


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("base", type=Path)
    p.add_argument("target", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--blob-base-url", required=True)
    args = p.parse_args()
    print(json.dumps(plan(args.base, args.target, args.output, args.blob_base_url)))
