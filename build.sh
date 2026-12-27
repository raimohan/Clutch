#!/usr/bin/env bash
# Clutch for Android. The preview is isolated from both the personal and release apps.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK directory}"
mode="${1:-preview}"
case "$mode" in
  release) : "${KEYSTORE:?Set KEYSTORE}" "${STOREPASS:?Set STOREPASS}" ;;
  preview|unsigned) ;;
  *) echo "Usage: ./build.sh [preview|unsigned|release]" >&2; exit 2 ;;
esac
bt="${BT:-$ANDROID_HOME/build-tools/35.0.0}"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
libs="$PWD/libs"
version=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' app/AndroidManifest.xml)
out="$PWD/build"
mkdir -p "$out"
work=$(mktemp -d "$out/task.XXXXXX")
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/classes" "$work/dex"
manifest="$work/AndroidManifest.xml"
target="$out/Clutch-Android-$version.apk"
cp app/AndroidManifest.xml "$manifest"
if [[ "$mode" == preview ]]; then
  sed -e 's/package="io.github.raimohan.clutch"/package="io.github.raimohan.clutch.preview"/' \
      -e 's/android:label="Clutch"/android:label="Clutch Preview"/' app/AndroidManifest.xml > "$manifest"
  target="$out/Clutch-Preview-$version.apk"
  KEYSTORE="$work/preview.p12"
  STOREPASS=$(python3 -c 'import secrets; print(secrets.token_hex(24))')
  export STOREPASS
  keytool -genkeypair -noprompt -alias preview -keyalg RSA -keysize 2048 -validity 3650 \
    -keystore "$KEYSTORE" -storetype PKCS12 -storepass:env STOREPASS -dname "CN=Clutch Local Preview"
fi
(cd "$libs" && sha256sum -c SHA256SUMS)
jars=("$libs/okhttp.jar" "$libs/okio.jar" "$libs/qrcore.jar")
compiler=(javac)
if ! command -v javac >/dev/null; then compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
"${compiler[@]}" -encoding UTF-8 -proc:none -source 8 -target 8 -Xlint:-options \
  -cp "$platform:$libs/okhttp.jar:$libs/okio.jar:$libs/qrcore.jar" \
  -d "$work/classes" app/src/com/clutchdeck/remote/*.java
"$bt/aapt2" compile --dir app/res -o "$work/res.zip"
"$bt/aapt2" link -o "$work/unsigned.apk" --manifest "$manifest" -I "$platform" -A web "$work/res.zip"
(cd "$work/classes" && zip -q -r "$work/code.jar" .)
"$bt/d8" --release --min-api 26 --lib "$platform" --output "$work/dex" "$work/code.jar" "${jars[@]}"
(cd "$work/dex" && zip -q -0 "$work/unsigned.apk" classes*.dex)
zip -qr "$work/unsigned.apk" notices/
"$bt/zipalign" -f -p 4 "$work/unsigned.apk" "$work/aligned.apk"
if [[ "$mode" == unsigned ]]; then
  mv "$work/aligned.apk" "$out/Clutch-Unsigned-$version.apk"
  exit
fi
"$bt/apksigner" sign --ks "$KEYSTORE" --ks-pass env:STOREPASS --v4-signing-enabled false \
  --out "$work/signed.apk" "$work/aligned.apk"
"$bt/apksigner" verify --verbose --print-certs "$work/signed.apk"
"$bt/zipalign" -c -p 4 "$work/signed.apk"
mv "$work/signed.apk" "$target"
echo "Built $target"
