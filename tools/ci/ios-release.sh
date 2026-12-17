#!/usr/bin/env bash
# Release archive for the App Store without signing: clean web build, version + build number,
# `xcodebuild archive` in the Release configuration. Proves the store build compiles; signing and
# upload happen in Xcode (Organizer › Distribute App) with your Apple developer account.
set -euo pipefail
BUILD=${1:-1}
npm run build
cd platforms/mobile
# the simulator build's derived data (ios/App/build) makes `pod install`'s clean step fail
rm -rf ios/App/build
npx cap sync ios
node ../../tools/set-mobile-version.mjs "$BUILD"
cd ios/App
xcodebuild archive -workspace App.xcworkspace -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath archive/Puzzlara.xcarchive \
  CODE_SIGNING_ALLOWED=NO | tail -20
APP=archive/Puzzlara.xcarchive/Products/Applications/App.app
test -d "$APP"
/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' -c 'Print :CFBundleVersion' -c 'Print :NSPhotoLibraryAddUsageDescription' "$APP/Info.plist"
if compgen -G "$APP/public/assets/selftest-*" >/dev/null; then echo 'store build contains the CI self-test' >&2; exit 1; fi
echo "iOS release archive OK"
