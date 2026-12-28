#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
BASE=cc113b1347c04d08b1f3e8e68f08130c4a402d98
test "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" = "1"
adb emu geo fix -81.2143 34.7049 || true
mkdir -p "$RUNNER_TEMP/maps-original"
test ! -e preview-receipts
mkdir -p preview-receipts
# Current-run output only; never copy historical committed receipts.
collect_current(){
 local rc=$?
 set +e
 mkdir -p preview-receipts/screenshots
 timeout 30 adb pull /sdcard/Download/tgg-maps-screenshots/. preview-receipts/screenshots/ >/dev/null 2>&1
 timeout 15 adb logcat -d -b crash > preview-receipts/crash-logcat.txt 2>&1
 timeout 15 adb shell getprop > preview-receipts/emulator-getprop.txt 2>&1
 exit "$rc"
}
trap collect_current EXIT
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
apk_sha="$(sha256sum "$APK" | awk '{print $1}')"
old_path="$(adb shell pm path com.tgg.maps | tr -d '\r')"
{
 echo "Synthetic emulator only; original source $BASE"
 echo "Preview source $(git rev-parse HEAD)"
 adb shell pm path com.tgg.maps
 adb shell pm path com.tgg.maps.preview
 adb shell cmd package list packages -U | tr -d '\r' | grep -E '^package:com\.tgg\.maps(\.preview)? uid:'
} | tee preview-receipts/coexistence.txt
old_uid="$(awk '/^package:com\.tgg\.maps uid:/{print $2}' preview-receipts/coexistence.txt)"
preview_uid="$(awk '/^package:com\.tgg\.maps\.preview uid:/{print $2}' preview-receipts/coexistence.txt)"
test -n "$old_uid" && test -n "$preview_uid" && test "$old_uid" != "$preview_uid"
# Resolve without launching; the preview must not claim the production scheme.
old_resolver="$(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'tggmaps://navigate?lat=1' | tr -d '\r')"
preview_resolver="$(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'tggmaps-preview://navigate?lat=1' | tr -d '\r')"
printf '%s\n%s\n' "$old_resolver" "$preview_resolver" | tee -a preview-receipts/coexistence.txt
grep -q '^com\.tgg\.maps/' <<< "$old_resolver"
grep -q '^com\.tgg\.maps\.preview/' <<< "$preview_resolver"
export TGG_TEST_STARTED="$(date +%s)"
./gradlew --no-daemon connectedDebugAndroidTest
# Preserve only fresh actual instrumentation XML. The parent's historical
# receipts folder is not evidence for this run.
python3 - <<'PYTEST'
import hashlib, json, os, pathlib, shutil, xml.etree.ElementTree as ET
root=pathlib.Path("app/build")
out=pathlib.Path("preview-receipts/instrumentation")
out.mkdir()
rows=[]
seen=set()
for p in root.rglob("TEST-*.xml"):
    if p.stat().st_mtime < int(os.environ["TGG_TEST_STARTED"]):
        continue
    raw=p.read_bytes()
    digest=hashlib.sha256(raw).hexdigest()
    if digest in seen: continue
    seen.add(digest)
    tree=ET.fromstring(raw)
    cases=tree.findall(".//testcase")
    if not cases or not all(c.attrib.get("classname")=="com.tgg.maps.TggMapsInstrumentedTest" for c in cases):
        continue
    file=out / (digest[:12]+"-"+p.name)
    shutil.copyfile(p,file)
    rows.append({"source":str(p),"sha256":digest,"tests":len(cases),
        "failures":sum(c.find("failure") is not None for c in cases),
        "errors":sum(c.find("error") is not None for c in cases),
        "skipped":sum(c.find("skipped") is not None for c in cases),
        "names":[c.attrib.get("name") for c in cases]})
summary={k:sum(r[k] for r in rows) for k in ("tests","failures","errors","skipped")}
(out/"current-summary.json").write_text(json.dumps({"summary":summary,"rows":rows},indent=2))
print("CURRENT INSTRUMENTATION",summary)
assert summary=={"tests":6,"failures":0,"errors":0,"skipped":0},summary
PYTEST
# Gradle may remove the synthetic app under test during cleanup. Reinstall the
# exact same preview APK, not the original package or any real phone data.
test "$(sha256sum "$APK" | awk '{print $1}')" = "$apk_sha"
post_test_preview="$(adb shell pm path com.tgg.maps.preview 2>/dev/null | tr -d '\r' || true)"
printf 'After instrumentation, preview path before reinstall: %s\n' "${post_test_preview:-absent}" | tee -a preview-receipts/coexistence.txt
test "$(adb shell pm path com.tgg.maps | tr -d '\r')" = "$old_path"
adb install -r "$APK"
{
 echo "Post-instrumentation reinstall same preview SHA256 $apk_sha"
 adb shell pm path com.tgg.maps
 adb shell pm path com.tgg.maps.preview
 adb shell cmd package list packages -U | tr -d '\r' | grep -E '^package:com\.tgg\.maps(\.preview)? uid:'
} | tee preview-receipts/post-coexistence.txt
post_old="$(awk '/^package:com\.tgg\.maps uid:/{print $2}' preview-receipts/post-coexistence.txt)"
post_preview="$(awk '/^package:com\.tgg\.maps\.preview uid:/{print $2}' preview-receipts/post-coexistence.txt)"
test "$post_old" = "$old_uid" && test -n "$post_preview" && test "$post_old" != "$post_preview"
test "$(adb shell pm path com.tgg.maps | tr -d '\r')" = "$old_path"
old_resolver="$(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'tggmaps://navigate?lat=1' | tr -d '\r')"
preview_resolver="$(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'tggmaps-preview://navigate?lat=1' | tr -d '\r')"
printf '%s\n%s\n' "$old_resolver" "$preview_resolver" | tee -a preview-receipts/post-coexistence.txt
grep -q '^com\.tgg\.maps/' <<< "$old_resolver"
grep -q '^com\.tgg\.maps\.preview/' <<< "$preview_resolver"
echo "PASS original package unchanged; exact preview reinstalled, distinct UID and URI resolvers; 6 fresh instrumented tests passed" | tee -a preview-receipts/post-coexistence.txt
