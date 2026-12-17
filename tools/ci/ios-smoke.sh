#!/usr/bin/env bash
# Installs the simulator build (web part built with VITE_SELFTEST=1) on an iPhone simulator, launches
# it with its console attached and waits for the in-app self-test line. Output in ios-smoke/.
set -euo pipefail
APP=$(find platforms/mobile/ios/App/build/Build/Products/Debug-iphonesimulator -maxdepth 1 -name '*.app' | head -1)
OUT=ios-smoke
mkdir -p "$OUT"
DEV=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
d = json.load(sys.stdin)["devices"]
print(next(x["udid"] for k, v in sorted(d.items(), reverse=True) if "iOS" in k for x in v if x["name"].startswith("iPhone")))')
echo "simulator $DEV, app $APP"
xcrun simctl boot "$DEV" || true
xcrun simctl bootstatus "$DEV" -b
xcrun simctl install "$DEV" "$APP"
xcrun simctl launch --console-pty "$DEV" com.puzzlara.game > "$OUT/console.log" 2>&1 &
for _ in $(seq 1 240); do
  if grep -q '\[puzzlara\] selftest' "$OUT/console.log"; then break; fi
  sleep 2
done
xcrun simctl io "$DEV" screenshot "$OUT/puzzle.png" || true
grep puzzlara "$OUT/console.log" || tail -50 "$OUT/console.log"
grep '\[puzzlara\] selftest' "$OUT/console.log" | grep -q '"ok":true'
grep '\[puzzlara\] selftest' "$OUT/console.log" | grep -q '"info":"ios"'
echo "iOS smoke test passed"
