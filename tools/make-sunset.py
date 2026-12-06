#!/usr/bin/env python3
"""Generates src/ui/sunset.svg: an original Caribbean sunset scene used as the new-tab background."""
import math
import random

random.seed(11)
W, H = 1600, 900
HORIZON = 575
SUN = (1020, HORIZON - 22)


def f(n):
    return f"{n:.1f}"


def palm(base, ctrl, crown, scale, color, fronds=None):
    """Return SVG path data for a curved trunk plus a crown of drooping fronds."""
    out = []
    # trunk: polygon along a quadratic curve, tapering towards the crown
    left, right = [], []
    steps = 24
    for i in range(steps + 1):
        t = i / steps
        x = (1 - t) ** 2 * base[0] + 2 * (1 - t) * t * ctrl[0] + t ** 2 * crown[0]
        y = (1 - t) ** 2 * base[1] + 2 * (1 - t) * t * ctrl[1] + t ** 2 * crown[1]
        dx = 2 * (1 - t) * (ctrl[0] - base[0]) + 2 * t * (crown[0] - ctrl[0])
        dy = 2 * (1 - t) * (ctrl[1] - base[1]) + 2 * t * (crown[1] - ctrl[1])
        n = math.hypot(dx, dy) or 1
        nx, ny = -dy / n, dx / n
        w = (26 - 17 * t) * scale / 2
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    pts = left + right[::-1]
    out.append("M" + " L".join(f"{f(x)} {f(y)}" for x, y in pts) + "Z")

    angles = fronds or [-172, -148, -124, -100, -76, -52, -28, -6, 16, 168]
    cx, cy = crown
    for a in angles:
        a = math.radians(a + random.uniform(-7, 7))
        length = scale * random.uniform(190, 250)
        dx, dy = math.cos(a), math.sin(a)
        tip = (cx + length * dx, cy + length * dy * 0.55 + length * 0.42)
        mid = (cx + 0.55 * length * dx, cy + 0.55 * length * dy - 0.2 * length)
        chord = (tip[0] - cx, tip[1] - cy)
        n = math.hypot(*chord) or 1
        nx, ny = -chord[1] / n, chord[0] / n
        if ny > 0:
            nx, ny = -nx, -ny
        wd = scale * random.uniform(15, 21)
        up = (mid[0] + nx * wd, mid[1] + ny * wd)
        low = (mid[0] - nx * wd * 0.35, mid[1] - ny * wd * 0.35)
        out.append(
            f"M{f(cx)} {f(cy)} Q{f(up[0])} {f(up[1])} {f(tip[0])} {f(tip[1])} "
            f"Q{f(low[0])} {f(low[1])} {f(cx)} {f(cy)}Z"
        )
        # a second, thinner leaf for a fuller, feathered look
        wd2 = wd * 0.45
        up2 = (mid[0] + nx * wd2 * 2.2, mid[1] + ny * wd2 * 2.2 + 8 * scale)
        out.append(
            f"M{f(cx)} {f(cy)} Q{f(up2[0])} {f(up2[1])} {f(tip[0] * 0.98 + cx * 0.02)} {f(tip[1] + 10 * scale)} "
            f"Q{f(low[0])} {f(low[1] + 6 * scale)} {f(cx)} {f(cy)}Z"
        )
    return f'<path d="{" ".join(out)}" fill="{color}"/>'


parts = []
parts.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">')
parts.append(f"""<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#120d36"/>
    <stop offset="0.28" stop-color="#34195e"/>
    <stop offset="0.5" stop-color="#8e2d6c"/>
    <stop offset="0.68" stop-color="#e0502f"/>
    <stop offset="0.84" stop-color="#ff9a3c"/>
    <stop offset="1" stop-color="#ffd27a"/>
  </linearGradient>
  <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f59a3e"/>
    <stop offset="0.18" stop-color="#c04a58"/>
    <stop offset="0.5" stop-color="#4a2565"/>
    <stop offset="1" stop-color="#100b29"/>
  </linearGradient>
  <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#fff1c4" stop-opacity="0.95"/>
    <stop offset="0.22" stop-color="#ffc872" stop-opacity="0.7"/>
    <stop offset="0.6" stop-color="#ff8a45" stop-opacity="0.22"/>
    <stop offset="1" stop-color="#ff6a3a" stop-opacity="0"/>
  </radialGradient>
  <filter id="b14" filterUnits="userSpaceOnUse" x="-200" y="-200" width="2000" height="1300"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="b5" filterUnits="userSpaceOnUse" x="-200" y="-200" width="2000" height="1300"><feGaussianBlur stdDeviation="4"/></filter>
</defs>""")

parts.append(f'<rect width="{W}" height="{HORIZON}" fill="url(#sky)"/>')
parts.append(f'<circle cx="{SUN[0]}" cy="{SUN[1]}" r="470" fill="url(#glow)"/>')
parts.append(f'<circle cx="{SUN[0]}" cy="{SUN[1]}" r="60" fill="#fff4d2"/>')

# clouds: dark upper bands, warm lit lower bands
clouds = []
for _ in range(9):
    clouds.append((random.uniform(80, 1500), random.uniform(120, 330), random.uniform(140, 330), random.uniform(10, 24), "#2a1452", 0.55))
for _ in range(8):
    clouds.append((random.uniform(500, 1500), random.uniform(330, 480), random.uniform(160, 360), random.uniform(8, 19), "#ff6f4f", 0.55))
for _ in range(7):
    clouds.append((random.uniform(760, 1300), random.uniform(430, 530), random.uniform(120, 300), random.uniform(5, 11), "#ffc27a", 0.6))
parts.append('<g filter="url(#b14)">')
for x, y, rx, ry, c, o in clouds:
    parts.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(rx)}" ry="{f(ry)}" fill="{c}" opacity="{o}"/>')
parts.append("</g>")

# distant islands
parts.append(f'<path d="M90 {HORIZON} Q170 {HORIZON-48} 250 {HORIZON-30} T390 {HORIZON-40} Q460 {HORIZON-62} 540 {HORIZON}Z" fill="#2b1645" opacity="0.92"/>')
parts.append(f'<path d="M1240 {HORIZON} Q1320 {HORIZON-26} 1400 {HORIZON-14} T1600 {HORIZON-8} L1600 {HORIZON}Z" fill="#2b1645" opacity="0.9"/>')

# sea
parts.append(f'<rect y="{HORIZON}" width="{W}" height="{H-HORIZON}" fill="url(#sea)"/>')

# sun reflection and ripples
parts.append('<g filter="url(#b5)">')
for k in range(28):
    y = HORIZON + 8 + k * 11.5
    w = 36 + k * 15 + random.uniform(-10, 10)
    o = max(0.05, 0.8 - k * 0.028)
    parts.append(f'<rect x="{f(SUN[0]-w/2)}" y="{f(y)}" width="{f(w)}" height="{f(3 + k*0.12)}" rx="2" fill="#ffd9a0" opacity="{o:.2f}"/>')
parts.append("</g>")
for _ in range(70):
    y = random.uniform(HORIZON + 6, H - 40)
    w = random.uniform(30, 130) * (0.5 + (y - HORIZON) / 330)
    x = random.uniform(300, 1500)
    o = random.uniform(0.04, 0.16)
    parts.append(f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="2" rx="1" fill="#ffd0a0" opacity="{o:.2f}"/>')

# foreground rocks (bottom left) and palms
parts.append(f'<path d="M0 {H} L0 700 Q70 664 150 694 Q220 648 310 704 Q390 690 440 762 Q510 806 570 {H}Z" fill="#0a0916"/>')
parts.append(f'<path d="M1180 {H} Q1260 840 1340 850 Q1440 830 1500 868 Q1560 856 1600 {H}Z" fill="#0b0a1a"/>')
parts.append(palm((330, 740), (390, 560), (470, 360), 0.72, "#150d29"))
parts.append(palm((40, 720), (60, 520), (150, 400), 0.7, "#0e0a1f"))
parts.append(palm((150, 740), (230, 520), (330, 230), 1.0, "#0a0916", [-176, -150, -126, -102, -78, -54, -30, -8, 14, 166]))
parts.append("</svg>")

with open("src/ui/sunset.svg", "w") as fh:
    fh.write("\n".join(parts))
print("wrote src/ui/sunset.svg")
