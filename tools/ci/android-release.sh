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
npx cap build android --androidreleasetype AAB --keystorepath "$KS" --keystorepass "$KEYSTORE_PASS" \
  --keystorealias "$KEY_ALIAS" --keystorealiaspass "$KEY_PASS" --signing-type jarsigner
rm -f "$KS"
DIR=android/app/build/outputs/bundle/release
AAB=$(ls "$DIR"/*signed*.aab 2>/dev/null | head -1 || true)
[ -n "$AAB" ] || AAB=$(ls "$DIR"/*.aab | head -1)
# capture first: `cmd | grep -q` closes the pipe early and pipefail turns that into a failure
VERIFY=$(jarsigner -verify "$AAB" 2>&1 || true)
echo "$VERIFY" | head -3
grep -q 'jar verified' <<<"$VERIFY"
LISTING=$(unzip -l "$AAB")
if grep -q 'assets/selftest-' <<<"$LISTING"; then echo 'store build contains the CI self-test' >&2; exit 1; fi
grep -q 'base/manifest/AndroidManifest.xml' <<<"$LISTING"
grep -q 'public/index.html' <<<"$LISTING"
ls -la "$AAB"
if [ "$REAL" = 1 ]; then cp "$AAB" "$OUT/puzzlara-$(node -p "require('$ROOT/package.json').version")-$BUILD.aab"; fi
echo "Android release build OK (signed with $([ "$REAL" = 1 ] && echo 'your upload key' || echo 'a throwaway test key'))"
