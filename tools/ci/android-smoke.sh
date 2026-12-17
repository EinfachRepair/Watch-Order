#!/usr/bin/env bash
# Installs the debug APK (built with VITE_SELFTEST=1) on the running emulator, starts it and waits for
# the in-app self-test line in logcat. Leaves logcat + a screenshot in android-smoke/.
set -euo pipefail
APK=platforms/mobile/android/app/build/outputs/apk/debug/app-debug.apk
OUT=android-smoke
mkdir -p "$OUT"
adb install -r "$APK"
adb logcat -c
adb shell am start -W -n com.puzzlara.game/.MainActivity
for _ in $(seq 1 240); do
  if adb logcat -d | grep -q '\[puzzlara\] selftest'; then break; fi
  sleep 2
done
adb exec-out screencap -p > "$OUT/puzzle.png" || true
adb logcat -d > "$OUT/logcat.txt"
grep -E 'puzzlara|AndroidRuntime' "$OUT/logcat.txt" || true
adb shell pidof com.puzzlara.game # still alive
grep '\[puzzlara\] selftest' "$OUT/logcat.txt" | grep -q '"ok":true'
grep '\[puzzlara\] selftest' "$OUT/logcat.txt" | grep -q '"info":"android"'
echo "Android smoke test passed"
