#!/usr/bin/env python3
"""Read-only Android certification metadata; no logs, coordinates, credentials or serials."""
import argparse
import datetime
import json
import re
import subprocess
from pathlib import Path

PACKAGE = "com.tgg.maps"
CHECKS = {
    "connect": "Private HTTPS identity, scoped registry/tasks, approval and authorized worker receipt",
    "physical_phone": "Install and launch this exact APK on actual Android hardware",
    "offline_roads": "Downloaded graph route and reroute with network disconnected",
    "lane_speed": "Compare posted signs and mapped lane data while safely stationary",
    "travel_profiles": "Live driving, walking, cycling and approximate truck route",
    "android_auto": "Authorized head unit or DHU companion session",
    "traffic": "Real attributed feed, freshness and route relevance",
    "street_imagery": "Open an authorized street photo and confirm attribution",
    "ecosystem": "Actual sibling app receives and acknowledges a destination",
    "voice_battery": "Physical microphone, audible TTS and measured battery behavior",
}

def adb(serial, *args):
    cmd = ["adb"] + (["-s", serial] if serial else []) + list(args)
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=12, check=False)
        return p.stdout.strip() if p.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired):
        return None

def numeric(value):
    return int(value) if value and re.fullmatch(r"[0-9]{1,12}", value) else None

def field(raw, pattern):
    m = re.search(pattern, raw or "", re.MULTILINE)
    return m.group(1) if m else None

def collect(serial=None, runner=adb):
    run = lambda *args: runner(serial, *args)
    connected = run("get-state") == "device"
    report = {
        "schema": "tgg.maps.phase4.device-evidence.v1",
        "captured_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "device_connected": connected,
        "device_kind": "unknown",
        "checks": {key: {"status": "NOT_TESTED", "required_evidence": desc} for key, desc in CHECKS.items()},
    }
    if not connected:
        return report
    qemu = [run("shell", "getprop", key) for key in ("ro.kernel.qemu", "ro.boot.qemu")]
    # Emulator signals are useful but absence is not independent physical proof.
    report["device_kind"] = "emulator" if "1" in qemu else "unconfirmed-hardware"
    report["android_sdk"] = numeric(run("shell", "getprop", "ro.build.version.sdk"))
    mem = run("shell", "cat", "/proc/meminfo")
    report["ram_kib"] = numeric(field(mem, r"^MemTotal:\s+([0-9]+)\s+kB"))
    package = run("shell", "dumpsys", "package", PACKAGE)
    report["app_version_code"] = numeric(field(package, r"^\s*versionCode=([0-9]+)\b"))
    report["app_version_name"] = field(package, r"^\s*versionName=([0-9]+(?:\.[0-9]+){1,4})\s*$")
    battery = run("shell", "dumpsys", "battery")
    level = numeric(field(battery, r"^\s*level:\s*([0-9]+)\s*$"))
    report["battery_percent"] = level if level is not None and level <= 100 else None
    report["battery_is_charging"] = any(
        field(battery, rf"^\s*{key}:\s*(true|false)\s*$") == "true"
        for key in ("AC powered", "USB powered", "Wireless powered")
    ) if battery is not None else None
    return report

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--serial", help="Optional ADB device selector; never written to receipt")
    ap.add_argument("--output", type=Path, default=Path("phase4-device-evidence.json"))
    args = ap.parse_args()
    result = collect(args.serial)
    # Refuse overwrite so old evidence is preserved.
    with args.output.open("x", encoding="utf-8") as out:
        json.dump(result, out, indent=2)
        out.write("\n")
    print("Device metadata captured." if result["device_connected"] else "No authorized ADB device detected.")
    return 0 if result["device_connected"] else 2

if __name__ == "__main__":
    raise SystemExit(main())
