#!/bin/sh
# Walks through Yard on an Android emulator and takes screenshots.
PKG=com.yardbrowser.android.test
ACT=$PKG/com.yardbrowser.android.MainActivity
mkdir -p shots

shot() { adb exec-out screencap -p > "shots/$1.png"; echo "shot $1"; }
back() { adb shell input keyevent KEYCODE_BACK; sleep 2; }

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

adb shell cmd uimode night no
# The emulator's own apps sometimes stop responding; don't let their messages cover Yard.
adb shell settings put global hide_error_dialogs 1
adb install -r out/Yard-Android-test-x86_64.apk
# A fresh emulator's launcher sometimes says it isn't responding; let it settle.
sleep 20
tap "Wait" || true
adb shell am start -W -n $ACT
sleep 30
tap "Wait" || true
sleep 2
shot 01-home
tap "Go to all local news"
sleep 3
shot 01b-more-news
adb shell input swipe 540 500 540 1900 300
sleep 2
adb shell input swipe 540 1800 540 500 400
sleep 4
shot 02-home-lower
adb shell input swipe 540 500 540 1800 300
sleep 2

# Yard Search: a sum, then an address.
tap "Search or type an address"
sleep 3
shot 03-search-empty
adb shell input text "yout"
sleep 5
shot 03b-search-yout
adb shell input keyevent KEYCODE_DEL KEYCODE_DEL KEYCODE_DEL KEYCODE_DEL
adb shell input text "12x8"
sleep 3
shot 04-search-sum
back; back
tap "Search or type an address"
sleep 2
adb shell input text "example.com"
sleep 3
shot 05-search-address
adb shell input keyevent 66
sleep 15
shot 06-website

# Menu › Screenshot saves a picture with the phone's other screenshots.
tap "Menu"
sleep 3
shot 06b-website-menu
tap "Screenshot" || { adb shell input swipe 540 2000 540 1200 300; sleep 2; tap "Screenshot"; }
sleep 3
shot 06c-screenshot-saved
adb shell ls -la /sdcard/Pictures/Screenshots > shots/screenshot-files.txt 2>&1
sleep 5

# The Y on a page shows that page's actions.
tap "Yard Search"
sleep 3
shot 07-search-on-page
back; back

tap "Menu"
sleep 3
shot 08-menu
tap "Settings"
sleep 3
shot 09-settings
adb shell input swipe 540 1800 540 500 400
sleep 2
shot 10-settings-lower
back

tap "Tabs"
sleep 3
shot 11-tabs
back

# A link opened from another app gets its own tab.
adb shell am start -W -a android.intent.action.VIEW -d https://www.wikipedia.org/ $PKG
sleep 20
shot 12-link-from-another-app
# Scrolling down the page tucks the bars away; scrolling up brings them back.
adb shell input swipe 540 1700 540 700 500
sleep 2
shot 12b-scrolled-down
adb shell input swipe 540 900 540 1500 400
sleep 2
shot 12c-scrolled-up
back
adb shell am start -W -n $ACT
sleep 4

# A site's own bottom bar (YouTube, Instagram, shops) stays at the bottom of the
# page, with Yard's address bar showing, hidden, and after following a link.
(cd "$(dirname "$0")/www" && python3 -m http.server 8099 >/dev/null 2>&1 &)
adb reverse tcp:8099 tcp:8099
adb shell am start -W -a android.intent.action.VIEW -d http://localhost:8099/ $PKG
sleep 8
shot 12d-bottom-bar-shown
adb shell input swipe 540 1700 540 700 500
sleep 3
shot 12e-bottom-bar-hidden
adb shell input tap 540 1000
sleep 5
shot 12f-bottom-bar-next-page
adb shell input swipe 540 1700 540 700 500
sleep 3
shot 12g-bottom-bar-next-hidden
adb shell input swipe 540 900 540 1500 400
sleep 3
shot 12h-bottom-bar-back
back
adb shell am start -W -n $ACT
sleep 4

# A downloaded file can be deleted from the phone in Yard.
adb shell am start -W -a android.intent.action.VIEW -d http://localhost:8099/yard-test.bin $PKG
sleep 8
adb shell ls /sdcard/Download > shots/download-before.txt 2>&1
adb shell am start -W -n $ACT
sleep 3
tap "Menu"
sleep 3
tap "Downloads" || { adb shell input swipe 540 2000 540 1200 300; sleep 2; tap "Downloads"; }
sleep 3
shot 12i-downloads
tap "Remove"
sleep 2
shot 12j-delete-download
tap "Delete file"
sleep 3
adb shell ls /sdcard/Download > shots/download-after.txt 2>&1
back
adb shell am start -W -n $ACT
sleep 4

# A site that doesn't exist shows Yard's own message.
adb shell am start -W -a android.intent.action.VIEW -d https://no-such-site.yardbrowser.invalid/ $PKG
sleep 12
shot 13-site-not-found
back
adb shell am start -W -n $ACT
sleep 4

# Private space (with a phone PIN set, so private tabs can lock).
adb shell locksettings set-pin 1234
tap "Menu"
sleep 2
tap "Private tab"
sleep 5
shot 14-private
tap "Start a private search"
sleep 3
shot 15-private-search
back; back
tap "Tabs"
sleep 3
shot 16-private-tabs
back
tap "Return to normal browsing"
sleep 5

# Leaving private tabs locked them: the tabs screen shows a lock, and the PIN opens them.
tap "Tabs"
sleep 3
tap "Private · 1"
sleep 3
shot 16b-private-locked
tap "Unlock private tabs"
sleep 3
shot 16c-unlock-prompt
adb shell input text 1234
adb shell input keyevent 66
sleep 4
shot 16d-private-unlocked
back
adb shell locksettings clear --old 1234
sleep 2

# Dark mode (Yard follows the phone by default).
adb shell cmd uimode night yes
sleep 6
shot 17-dark-home
tap "Search or type an address"
sleep 3
adb shell input text "weather"
sleep 4
shot 18-dark-search
back; back
tap "Tabs"
sleep 3
shot 19-dark-tabs
back
adb shell cmd uimode night no

adb logcat -d > /tmp/logcat.txt
grep -E "yardbrowser|AndroidRuntime|FATAL|GeckoSession|GeckoRuntime|E Gecko" /tmp/logcat.txt | tail -1500 > shots/logcat-yard.txt
grep -B2 -A30 "FATAL EXCEPTION" /tmp/logcat.txt | head -200 > shots/crashes.txt
grep -iE "ANR in|not responding" /tmp/logcat.txt | head -20 > shots/anr.txt
adb shell pidof $PKG > shots/pid.txt || echo "Yard is not running (it may have crashed)" > shots/pid.txt
echo "--- running? ---"; cat shots/pid.txt
echo "--- crashes ---"; cat shots/crashes.txt
echo "--- not responding ---"; cat shots/anr.txt
echo "--- screenshot ---"; cat shots/screenshot-files.txt
# A crash or a missing screenshot fails the build.
if grep -A3 "FATAL EXCEPTION" /tmp/logcat.txt | grep -q "Process: $PKG"; then echo "Yard crashed"; exit 1; fi
grep -q "Yard screenshot" shots/screenshot-files.txt || { echo "Menu > Screenshot saved nothing"; exit 1; }
python3 -c "import PIL" 2>/dev/null || pip install -q --break-system-packages pillow
python3 "$(dirname "$0")/bottom-bar.py" shots/12d-*.png shots/12e-*.png shots/12f-*.png shots/12g-*.png shots/12h-*.png || { echo "A site's bottom bar is in the wrong place"; exit 1; }
echo "--- downloads ---"; cat shots/download-before.txt; echo "(after)"; cat shots/download-after.txt
grep -q yard-test shots/download-before.txt || { echo "The download was not saved"; exit 1; }
if grep -q yard-test shots/download-after.txt; then echo "Delete file left the file on the phone"; exit 1; fi
