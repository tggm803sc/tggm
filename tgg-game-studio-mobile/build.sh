#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
: "${SDK:?Set ANDROID_HOME to your Android SDK directory}"
PLATFORM="$SDK/platforms/android-35/android.jar"
BT="$(find "$SDK/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)"
test -f "$PLATFORM"
mkdir -p build/classes build/dex
"$BT/aapt2" link -I "$PLATFORM" --manifest AndroidManifest.xml -o build/unsigned.apk
javac -source 8 -target 8 -classpath "$PLATFORM" -d build/classes $(find src -name '*.java')
"$BT/d8" --lib "$PLATFORM" --min-api 23 --output build/dex $(find build/classes -name '*.class')
(cd build/dex && zip -q ../unsigned.apk classes.dex)
"$BT/zipalign" -f 4 build/unsigned.apk build/aligned.apk
if [[ ! -f build/debug.keystore ]]; then keytool -genkeypair -keystore build/debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Android Debug,O=TGG,C=US'; fi
"$BT/apksigner" sign --ks build/debug.keystore --ks-pass pass:android --key-pass pass:android --out build/TGG-Game-Studio-2027-debug.apk build/aligned.apk
"$BT/apksigner" verify --verbose build/TGG-Game-Studio-2027-debug.apk
