#!/usr/bin/env bash
# Collect APK, test and device receipts for TGG Maps 2027.
# Safe to run locally or in CI. Never prints tokens or signing secrets.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export JAVA_HOME="${JAVA_HOME:-$HOME/toolchain/jdk-17.0.21.1+2}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/toolchain/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

APK="app/build/outputs/apk/debug/app-debug.apk"
BUILD_TOOLS="${BUILD_TOOLS:-$(ls -d "$ANDROID_HOME"/build-tools/* 2>/dev/null | sort -V | tail -1)}"
OUT="receipts"
mkdir -p "$OUT" "$OUT/instrumentation" "$OUT/screenshots"

if [ -f "$APK" ]; then
  sha256sum "$APK" | tee "$OUT/apk-sha256.txt"
  ls -l "$APK" | tee -a "$OUT/apk-sha256.txt"
  {
    echo "== aapt2 dump badging =="
    "$BUILD_TOOLS/aapt2" dump badging "$APK" | head -25
    echo
    echo "== apksigner verify --verbose --print-certs =="
    "$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$APK"
  } > "$OUT/apk-verify.txt" 2>&1
else
  echo "APK not found at $APK" > "$OUT/apk-sha256.txt"
fi

if command -v adb >/dev/null 2>&1; then
  {
    echo "== emulator / device =="
    adb devices -l
    echo
    echo "== properties =="
    adb shell getprop ro.build.version.release 2>/dev/null | tr -d '\r'
    adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r'
    adb shell getprop ro.product.cpu.abi 2>/dev/null | tr -d '\r'
    adb shell wm size 2>/dev/null | tr -d '\r'
    adb shell wm density 2>/dev/null | tr -d '\r'
    adb shell pm list packages 2>/dev/null | grep -E "com.google.android.tts|com.tgg.maps" | tr -d '\r'
    echo
    echo "== graphics =="
    adb shell dumpsys SurfaceFlinger 2>/dev/null | grep -iE "GLES|OpenGL|renderer" | head -5 | tr -d '\r'
  } > "$OUT/emulator-environment.txt" 2>&1
  adb logcat -d -b crash > "$OUT/crash-logcat.txt" 2>&1
fi

python3 - "$ROOT" <<'EOF'
import glob
import os
import sys
import xml.etree.ElementTree as ET

root = sys.argv[1]
out = os.path.join(root, "receipts")

def summarize(pattern, title):
    lines = [title]
    total = failures = errors = skipped = 0
    for path in sorted(glob.glob(pattern)):
        try:
            node = ET.parse(path).getroot()
        except Exception as exc:  # noqa: BLE001
            lines.append(f"unreadable: {path}: {exc}")
            continue
        total += int(node.attrib.get("tests", 0))
        failures += int(node.attrib.get("failures", 0))
        errors += int(node.attrib.get("errors", 0))
        skipped += int(node.attrib.get("skipped", 0))
        lines.append(f"suite: {node.attrib.get('name')}")
        for case in node.findall("testcase"):
            failed = case.find("failure") is not None or case.find("error") is not None
            lines.append(f"  {'FAIL' if failed else 'pass'}  {case.attrib.get('name')}  ({case.attrib.get('time')} s)")
    lines.insert(1, f"tests={total} failures={failures} errors={errors} skipped={skipped}")
    return "\n".join(lines) + "\n"

unit = summarize(os.path.join(root, "app/build/test-results/testDebugUnitTest/*.xml"), "TGG Maps 2027 unit tests (JVM)")
open(os.path.join(out, "unit-tests.txt"), "w").write(unit)

instr = summarize(os.path.join(root, "app/build/outputs/androidTest-results/connected/debug/TEST-*.xml"), "TGG Maps 2027 instrumentation tests (emulator)")
open(os.path.join(out, "instrumentation-tests.txt"), "w").write(instr)

for path in glob.glob(os.path.join(root, "app/build/outputs/androidTest-results/connected/debug/TEST-*.xml")):
    src = path
    dst = os.path.join(out, "instrumentation", os.path.basename(path))
    try:
        open(dst, "wb").write(open(src, "rb").read())
    except OSError:
        pass
EOF

echo "Receipts written to $OUT"
