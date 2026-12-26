#!/usr/bin/env bash
# Run instrumentation and capture current evidence before the hosted emulator shuts down.
set -euo pipefail
: "${RUNNER_TEMP:?Expected GitHub Actions runner temp directory}"
out="$RUNNER_TEMP/tgg-maps-phase4-emulator"
mkdir "$out"
mkdir "$out/screenshots"
# Never collect screenshots or crash logs from a physical phone.
if [[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" != 1 && "$(adb shell getprop ro.boot.qemu | tr -d '\r')" != 1 ]]; then
  echo "Refusing emulator receipt capture without an emulator signal." >&2
  exit 1
fi
adb emu geo fix -81.2143 34.7049 || true
test_rc=0
capture_rc=0
./gradlew --no-daemon connectedDebugAndroidTest || test_rc=$?
python3 scripts/phase4_device_evidence.py --output "$out/device-evidence.json" || capture_rc=1
python3 scripts/phase4_instrumentation_receipt.py --build-dir app/build --output "$out/instrumentation" --min-tests 6 || capture_rc=1
timeout 45 adb pull /sdcard/Download/tgg-maps-screenshots/. "$out/screenshots/" || capture_rc=1
timeout 20 adb logcat -d -b crash > "$out/crash-logcat.txt" || capture_rc=1
if ! find "$out/screenshots" -maxdepth 1 -type f -name '*.png' -print -quit | grep -q .; then
  echo "No fresh screenshots collected." >&2
  capture_rc=1
fi
printf 'Fresh screenshot count: '
find "$out/screenshots" -maxdepth 1 -type f -name '*.png' | wc -l
printf 'Fresh crash log bytes: '
wc -c < "$out/crash-logcat.txt"
printf 'Gradle exit: %s, receipt capture exit: %s\n' "$test_rc" "$capture_rc"
if [[ "$test_rc" -ne 0 ]]; then exit "$test_rc"; fi
exit "$capture_rc"
