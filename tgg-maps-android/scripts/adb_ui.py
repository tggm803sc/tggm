#!/usr/bin/env python3
"""Tiny adb UI helper: dump texts, tap a node by text/content-desc, or take a screenshot."""
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

ADB = os.environ.get("ADB", os.path.expanduser("~/toolchain/sdk/platform-tools/adb"))


def sh(*args):
    return subprocess.run([ADB, "shell", *args], capture_output=True, text=True).stdout


def dump():
    for _ in range(3):
        sh("uiautomator", "dump", "/sdcard/ui.xml")
        raw = sh("cat", "/sdcard/ui.xml")
        if raw.strip().startswith("<?xml"):
            try:
                return ET.fromstring(raw)
            except ET.ParseError:
                pass
        time.sleep(0.5)
    raise SystemExit("ui dump failed")


def nodes():
    return list(dump().iter("node"))


def center(node):
    nums = list(map(int, re.findall(r"\d+", node.attrib["bounds"])))
    return (nums[0] + nums[2]) // 2, (nums[1] + nums[3]) // 2


def find(query, by="any"):
    for n in nodes():
        text = n.attrib.get("text") or ""
        desc = n.attrib.get("content-desc") or ""
        hay = (text + " " + desc) if by == "any" else (text if by == "text" else desc)
        if query.lower() in hay.lower():
            return n
    return None


def main():
    cmd = sys.argv[1]
    if cmd == "texts":
        for n in nodes():
            t = n.attrib.get("text") or ""
            d = n.attrib.get("content-desc") or ""
            if t or d:
                print(repr(t), "|desc:", repr(d), "|", n.attrib.get("bounds"), "|", n.attrib.get("class"))
    elif cmd == "tap":
        query = sys.argv[2]
        by = sys.argv[3] if len(sys.argv) > 3 else "any"
        n = find(query, by)
        if n is None:
            print("NOT FOUND:", query)
            sys.exit(1)
        x, y = center(n)
        print("tap", repr(n.attrib.get("text")), repr(n.attrib.get("content-desc")), x, y)
        sh("input", "tap", str(x), str(y))
    elif cmd == "shot":
        path = sys.argv[2]
        with open(path, "wb") as f:
            subprocess.run([ADB, "exec-out", "screencap", "-p"], stdout=f)
        print("saved", path)
    else:
        raise SystemExit("unknown command")


if __name__ == "__main__":
    main()
