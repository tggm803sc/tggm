#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
BASE=cc113b1347c04d08b1f3e8e68f08130c4a402d98
test "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" = "1"
adb emu geo fix -81.2143 34.7049 || true
mkdir -p "$RUNNER_TEMP/maps-original" receipts
git -C "$ROOT/.." cat-file -e "$BASE^{commit}"
git -C "$ROOT/.." archive "$BASE" tgg-maps-android | tar -x -C "$RUNNER_TEMP/maps-original"
(cd "$RUNNER_TEMP/maps-original/tgg-maps-android" && chmod +x gradlew && ./gradlew --no-daemon assembleDebug)
OLD="$RUNNER_TEMP/maps-original/tgg-maps-android/app/build/outputs/apk/debug/app-debug.apk"
TOOLS="$ANDROID_HOME/build-tools/35.0.0"
"$TOOLS/aapt2" dump badging "$OLD" > "$RUNNER_TEMP/maps-original-badging.txt"
grep -F "package: name='com.tgg.maps'" "$RUNNER_TEMP/maps-original-badging.txt"
adb install "$OLD"
./gradlew --no-daemon assembleDebug
APK=app/build/outputs/apk/debug/app-debug.apk
"$TOOLS/aapt2" dump badging "$APK" > "$RUNNER_TEMP/maps-preview-badging.txt"
grep -F "package: name='com.tgg.maps.preview'" "$RUNNER_TEMP/maps-preview-badging.txt"
adb install "$APK"
{
 echo "Synthetic emulator only; original source $BASE"
 echo "Preview source $(git rev-parse HEAD)"
 adb shell pm path com.tgg.maps
 adb shell pm path com.tgg.maps.preview
 adb shell cmd package list packages -U | tr -d '\r' | grep -E '^package:com\.tgg\.maps(\.preview)? uid:'
} | tee receipts/coexistence.txt
old_uid="$(awk '/^package:com\.tgg\.maps uid:/{print $2}' receipts/coexistence.txt)"
preview_uid="$(awk '/^package:com\.tgg\.maps\.preview uid:/{print $2}' receipts/coexistence.txt)"
test -n "$old_uid" && test -n "$preview_uid" && test "$old_uid" != "$preview_uid"
# Resolve without launching; the preview must not claim the production scheme.
old_resolver="$(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'tggmaps://navigate?lat=1' | tr -d '\r')"
preview_resolver="$(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'tggmaps-preview://navigate?lat=1' | tr -d '\r')"
printf '%s\n%s\n' "$old_resolver" "$preview_resolver" | tee -a receipts/coexistence.txt
grep -q '^com\.tgg\.maps/' <<< "$old_resolver"
grep -q '^com\.tgg\.maps\.preview/' <<< "$preview_resolver"
./gradlew --no-daemon connectedDebugAndroidTest
adb shell pm path com.tgg.maps | grep -F package: | tee -a receipts/coexistence.txt
adb shell pm path com.tgg.maps.preview | grep -F package: | tee -a receipts/coexistence.txt
echo "PASS side-by-side original and preview packages with distinct UIDs and link resolvers" | tee -a receipts/coexistence.txt
