"""Is a website's own bottom bar at the bottom of the page?
Usage: bottom-bar.py screenshot.png [...]  (of the page made by fixed-page.html:
green page, magenta bar at the bottom). Fails if the bar floats or is cut off."""
import sys
from PIL import Image

heights = []
ends = {}
bad = False
for f in sys.argv[1:]:
    im = Image.open(f).convert("RGB")
    x = im.width // 4
    col = [im.getpixel((x, y)) for y in range(im.height)]
    bar = [y for y, (r, g, b) in enumerate(col) if r > 200 and g < 70 and b > 200]
    page = [y for y, (r, g, b) in enumerate(col) if r < 70 and g > 150 and b < 70]
    if not bar or not page:
        print(f, "FAIL: bar or page not on screen"); bad = True; continue
    below = sum(1 for y in page if y > bar[-1])
    heights.append(len(bar))
    ends[f] = bar[-1]
    print(f, "bar", bar[0], "to", bar[-1], "| page showing under it:", below, "px")
    if below > 3: bad = True
if heights and max(heights) - min(heights) > 6:
    print("FAIL: the bar is cut off in one of them", heights); bad = True
# With Yard's bars tucked away the page is taller, so the site's bar sits lower.
shown = [y for f, y in ends.items() if "hidden" not in f]
for f, y in ends.items():
    if "hidden" in f and shown and y <= max(shown) + 10:
        print(f, "FAIL: scrolling did not tuck the bars away"); bad = True
sys.exit(1 if bad else 0)
