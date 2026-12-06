"""Generates src/ui/dusk.svg: a calm Caribbean dusk (hills over water), 1920x1080."""
import math, random
random.seed(7)
W, H = 1920, 1080
HORIZON = 742

def ridge(base, amp, waves, seed):
    rnd = random.Random(seed)
    phases = [rnd.uniform(0, 6.28) for _ in waves]
    pts = []
    for x in range(0, W + 1, 12):
        y = base
        for (freq, a), ph in zip(waves, phases):
            y -= a * amp * (0.5 + 0.5 * math.sin(x / W * freq * 6.283 + ph))
        pts.append((x, y))
    d = f"M0 {H} L" + " L".join(f"{x} {y:.1f}" for x, y in pts) + f" L{W} {H} Z"
    return d

layers = [
    # base, amp, waves, colour, opacity
    (HORIZON - 18, 120, [(1.3, 0.9), (3.1, 0.35), (7, 0.12)], "#5A4655", 0.55, 11),
    (HORIZON - 4, 85, [(1.9, 0.8), (4.3, 0.3), (9, 0.1)], "#352C3D", 0.85, 23),
    (HORIZON + 4, 55, [(2.6, 0.7), (5.9, 0.28), (12, 0.08)], "#1C1B29", 1, 37),
]
hills = "\n".join(
    f'  <path d="{ridge(b, a, w, s)}" fill="{c}" fill-opacity="{o}"/>' for b, a, w, c, o, s in layers
)
# Thin horizontal light streaks on the water
streaks = []
rnd = random.Random(3)
for i in range(46):
    y = HORIZON + 10 + (i ** 1.45) * 1.25
    if y > H: break
    spread = 40 + (y - HORIZON) * 0.55
    cx = 1290 + rnd.uniform(-10, 10)
    w = rnd.uniform(0.35, 1.0) * spread
    x = cx - w / 2 + rnd.uniform(-spread * 0.25, spread * 0.25)
    op = max(0.04, 0.5 - (y - HORIZON) / 700) * rnd.uniform(0.5, 1)
    streaks.append(f'  <rect x="{x:.0f}" y="{y:.0f}" width="{w:.0f}" height="{1.6 + (y - HORIZON) / 160:.1f}" rx="1" fill="#F0D8AC" fill-opacity="{op:.2f}"/>')

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0E1220"/>
      <stop offset="0.3" stop-color="#1C2236"/>
      <stop offset="0.52" stop-color="#4A3E55"/>
      <stop offset="0.64" stop-color="#946E66"/>
      <stop offset="0.7" stop-color="#C89A70"/>
    </linearGradient>
    <radialGradient id="glow" cx="1290" cy="{HORIZON - 140}" r="620" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#F6E2BC" stop-opacity="0.75"/>
      <stop offset="0.35" stop-color="#D9B77C" stop-opacity="0.25"/>
      <stop offset="1" stop-color="#D9B77C" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7A6066"/>
      <stop offset="0.3" stop-color="#2C2A3B"/>
      <stop offset="1" stop-color="#0B0E16"/>
    </linearGradient>
    <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0B0E16" stop-opacity="0"/>
      <stop offset="1" stop-color="#0B0E16" stop-opacity="0.35"/>
    </linearGradient>
  </defs>
  <rect width="{W}" height="{H}" fill="url(#sky)"/>
  <rect width="{W}" height="{H}" fill="url(#glow)"/>
  <circle cx="1290" cy="{HORIZON - 150}" r="62" fill="#F3DEB6" fill-opacity="0.92"/>
{hills}
  <rect y="{HORIZON}" width="{W}" height="{H - HORIZON}" fill="url(#sea)"/>
{chr(10).join(streaks)}
  <rect width="{W}" height="{H}" fill="url(#haze)"/>
</svg>
'''
open("src/ui/dusk.svg", "w").write(svg)
print(len(svg))
