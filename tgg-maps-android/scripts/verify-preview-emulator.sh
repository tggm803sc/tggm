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
# Pinned source fixtures only. These rebuilds use runner test signing, not
# the user's existing certificates, APKs, or data.
PREVIOUS=242162760c9c39a23ca96eb4fb699ac82f5195b2
TOOLS="$ANDROID_HOME/build-tools/35.0.0"
build_fixture() {
 local sha="$1" root="$2" package="$3" label="$4"
 mkdir -p "$root"
 git -C "$ROOT/.." cat-file -e "$sha^{commit}"
 git -C "$ROOT/.." archive "$sha" tgg-maps-android | tar -x -C "$root"
 (cd "$root/tgg-maps-android" && chmod +x gradlew && ./gradlew --no-daemon assembleDebug)
 local apk="$root/tgg-maps-android/app/build/outputs/apk/debug/app-debug.apk"
 "$TOOLS/aapt2" dump badging "$apk" > "$root/badging.txt"
 grep -F "package: name='$package'" "$root/badging.txt"
 grep -F "application-label:'$label'" "$root/badging.txt"
 "$TOOLS/apksigner" verify --print-certs "$apk" > "$root/certificate.txt"
 adb install "$apk"
}
build_fixture "$BASE" "$RUNNER_TEMP/maps-original" com.tgg.maps 'TGG Maps 2027'
build_fixture "$PREVIOUS" "$RUNNER_TEMP/maps-previous-preview" com.tgg.maps.preview 'TGG Maps Preview'
./gradlew --no-daemon assembleDebug
APK=app/build/outputs/apk/debug/app-debug.apk
"$TOOLS/aapt2" dump badging "$APK" > "$RUNNER_TEMP/maps-ai-preview-badging.txt"
grep -F "package: name='com.tgg.maps.aipreview'" "$RUNNER_TEMP/maps-ai-preview-badging.txt"
grep -F "application-label:'TGG Maps AI Preview'" "$RUNNER_TEMP/maps-ai-preview-badging.txt"
"$TOOLS/apksigner" verify --print-certs "$APK" > "$RUNNER_TEMP/maps-ai-preview-certificate.txt"
adb install "$APK"
apk_sha="$(sha256sum "$APK" | awk '{print $1}')"
package_path(){ adb shell pm path "$1" | tr -d '\r'; }
package_uid(){ adb shell cmd package list packages -U | tr -d '\r' | awk -v p="package:$1" '$1==p{print $2}'; }
assert_three() {
 local i p q uid path scheme resolver
 local -a pkgs=(com.tgg.maps com.tgg.maps.preview com.tgg.maps.aipreview)
 local -a schemes=(tggmaps tggmaps-preview tggmaps-ai-preview)
 local -a uids=()
 for i in 0 1 2; do
   p="${pkgs[i]}"; scheme="${schemes[i]}"
   path="$(package_path "$p")"; uid="$(package_uid "$p")"
   test -n "$path" && test -n "$uid"
   for q in "${uids[@]}"; do test "$uid" != "$q"; done
   uids+=("$uid")
   printf '%s %s %s\n' "$p" "$uid" "$path"
   resolver="$(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d "$scheme://navigate?lat=1" | tr -d '\r')"
   printf '%s\n' "$resolver"
   grep -Fqx "$p/com.tgg.maps.MainActivity" <<< "$resolver" || { test "$i" = 0 && grep -Fqx "$p/.MainActivity" <<< "$resolver"; }
 done
}
old_path="$(package_path com.tgg.maps)"
old_uid="$(package_uid com.tgg.maps)"
previous_path="$(package_path com.tgg.maps.preview)"
previous_uid="$(package_uid com.tgg.maps.preview)"
{
 echo "Synthetic emulator only; original source $BASE; previous preview source $PREVIOUS"
 echo "AI preview source $(git rev-parse HEAD)"
 echo "Fixture signatures are runner-created test certificates, not user's installed certificates."
 for cert in "$RUNNER_TEMP/maps-original/certificate.txt" "$RUNNER_TEMP/maps-previous-preview/certificate.txt" "$RUNNER_TEMP/maps-ai-preview-certificate.txt"; do
   grep -F 'certificate SHA-256 digest:' "$cert"
 done
 assert_three
} | tee preview-receipts/coexistence.txt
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
# Gradle may remove the synthetic AI Preview app under test during cleanup.
# Reinstall only the exact candidate and check both earlier apps unchanged.
test "$(sha256sum "$APK" | awk '{print $1}')" = "$apk_sha"
post_test_preview="$(package_path com.tgg.maps.aipreview 2>/dev/null || true)"
printf 'After instrumentation, AI preview path before reinstall: %s\n' "${post_test_preview:-absent}" | tee -a preview-receipts/coexistence.txt
assert_prior_unchanged(){
 test "$(package_path com.tgg.maps)" = "$old_path"
 test "$(package_uid com.tgg.maps)" = "$old_uid"
 test "$(package_path com.tgg.maps.preview)" = "$previous_path"
 test "$(package_uid com.tgg.maps.preview)" = "$previous_uid"
}
assert_prior_unchanged
adb install -r "$APK"
assert_prior_unchanged
{
 echo "Post-instrumentation reinstall same AI preview SHA256 $apk_sha"
 assert_three
 echo "PASS both prior packages unchanged; exact AI preview reinstalled, three distinct UIDs and URI resolvers; 6 fresh instrumented tests passed"
} | tee preview-receipts/post-coexistence.txt
