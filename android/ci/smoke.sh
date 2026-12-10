#!/bin/sh
# Walks through Yard on an Android emulator and takes screenshots.
PKG=com.yardbrowser.android.test
ACT=$PKG/com.yardbrowser.android.MainActivity
mkdir -p shots

shot() { adb exec-out screencap -p > "shots/$1.png"; echo "shot $1"; }

# Taps the on-screen control whose label (content-desc or text) is $1.
tap() {
  for try in 1 2 3; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb shell cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null
    B=$(tr '>' '\n' < /tmp/ui.xml | grep -E "(content-desc|text)=\"$1\"" | head -1 | grep -o 'bounds="[^"]*"' | head -1)
    if [ -n "$B" ]; then
      set -- $(echo "$B" | sed 's/[^0-9]/ /g')
      X=$(( ($1 + $3) / 2 )); Y=$(( ($2 + $4) / 2 ))
      adb shell input tap $X $Y
      echo "tapped at $X,$Y"
      return 0
    fi
    sleep 2
  done
  echo "couldn't find '$1' on screen"
  return 1
}

adb install -r out/Yard-Android-test-x86_64.apk
# A fresh emulator's launcher sometimes says it isn't responding; let it settle.
sleep 20
tap "Wait" || true
adb shell am start -W -n $ACT
sleep 30
tap "Wait" || true
sleep 2
shot 01-start-page
adb shell input swipe 540 1800 540 600 400
sleep 4
shot 02-start-page-news
adb shell input swipe 540 600 540 1800 300
sleep 2

tap "Search or type an address"
sleep 2
adb shell input text "example.com"
sleep 3
shot 03-typing-address
adb shell input keyevent 66
sleep 15
shot 04-website

tap "Menu"
sleep 3
shot 05-menu
tap "Settings"
sleep 3
shot 06-settings
adb shell input swipe 540 1800 540 500 400
sleep 2
shot 07-settings-lower
adb shell input keyevent KEYCODE_BACK
sleep 2

tap "Tabs"
sleep 3
shot 08-tabs
adb shell input keyevent KEYCODE_BACK
sleep 2

# A link opened from another app gets its own tab.
adb shell am start -W -a android.intent.action.VIEW -d https://www.wikipedia.org/ $PKG
sleep 20
shot 09-link-from-another-app
adb shell input keyevent KEYCODE_BACK
sleep 3
adb shell am start -W -n $ACT
sleep 4
shot 10-back-in-yard

# A site that doesn't exist shows Yard's own message.
adb shell am start -W -a android.intent.action.VIEW -d https://no-such-site.yardbrowser.invalid/ $PKG
sleep 12
shot 12-site-not-found
adb shell input keyevent KEYCODE_BACK
sleep 3
adb shell am start -W -n $ACT
sleep 4

tap "Menu"
sleep 2
tap "Private tab"
sleep 4
shot 11-private-tab

adb logcat -d > /tmp/logcat.txt
grep -E "yardbrowser|AndroidRuntime|FATAL|GeckoSession|GeckoRuntime|E Gecko" /tmp/logcat.txt | tail -1500 > shots/logcat-yard.txt
grep -B2 -A30 "FATAL EXCEPTION" /tmp/logcat.txt | head -200 > shots/crashes.txt
adb shell pidof $PKG > shots/pid.txt || echo "Yard is not running (it may have crashed)" > shots/pid.txt
echo "--- running? ---"; cat shots/pid.txt
echo "--- crashes ---"; cat shots/crashes.txt
