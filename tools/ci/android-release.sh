#!/usr/bin/env bash
# Store build for Google Play: clean web build (no self-test), version from package.json, build
# number from the argument, signed AAB. With the GitHub secrets ANDROID_KEYSTORE_BASE64,
# ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD it signs with your upload key
# and leaves the AAB in android-release/; without them it signs with a throwaway key only to prove
# that the release build works.
set -euo pipefail
BUILD=${1:-1}
ROOT=$(pwd)
OUT="$ROOT/android-release"
mkdir -p "$OUT"
npm run build
cd platforms/mobile
npx cap sync android
node ../../tools/set-mobile-version.mjs "$BUILD"
KS=$(mktemp -d)/upload.jks
if [ -n "${KEYSTORE_B64:-}" ]; then
  echo "$KEYSTORE_B64" | base64 -d > "$KS"
  REAL=1
else
  echo "::notice::No ANDROID_KEYSTORE_BASE64 secret – signing with a throwaway key to test the release build only"
  KEYSTORE_PASS=ci-test-pass KEY_ALIAS=ci KEY_PASS=ci-test-pass
  keytool -genkeypair -keystore "$KS" -storepass "$KEYSTORE_PASS" -keypass "$KEY_PASS" -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 2 -dname "CN=Puzzlara CI test" >/dev/null
  REAL=0
fi
# Gradle builds the unsigned bundle; signing is done here with SHA-256 – `cap build`'s jarsigner
# call uses SHA-1, which current JDKs (and stores) treat as unsigned.
(cd android && { ./gradlew bundleRelease --no-daemon -q || { sleep 90; ./gradlew bundleRelease --no-daemon -q; }; })
AAB="$(mktemp -d)/puzzlara-release.aab"
cp android/app/build/outputs/bundle/release/app-release.aab "$AAB"
jarsigner -sigalg SHA256withRSA -digestalg SHA-256 -keystore "$KS" -storepass "$KEYSTORE_PASS" \
  -keypass "$KEY_PASS" "$AAB" "$KEY_ALIAS" >/dev/null
rm -f "$KS"
# capture first: `cmd | grep -q` closes the pipe early and pipefail turns that into a failure
VERIFY=$(jarsigner -verify "$AAB" 2>&1 || true)
grep -m1 "^jar" <<<"$VERIFY" || true
grep -q 'jar verified' <<<"$VERIFY"
LISTING=$(unzip -l "$AAB")
if grep -q 'assets/selftest-' <<<"$LISTING"; then echo 'store build contains the CI self-test' >&2; exit 1; fi
grep -q 'base/manifest/AndroidManifest.xml' <<<"$LISTING"
grep -q 'public/index.html' <<<"$LISTING"
ls -la "$AAB"
if [ "$REAL" = 1 ]; then cp "$AAB" "$OUT/puzzlara-$(node -p "require('$ROOT/package.json').version")-$BUILD.aab"; fi
echo "Android release build OK (signed with $([ "$REAL" = 1 ] && echo 'your upload key' || echo 'a throwaway test key'))"
