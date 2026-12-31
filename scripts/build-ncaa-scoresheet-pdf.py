"""Builds public/downloads/ncaa-water-polo-scoresheet.pdf: one landscape Letter page.

Run with `python3 scripts/build-ncaa-scoresheet-pdf.py` (needs reportlab) after changing the layout.
The classic NCAA official scoresheet layout, also used for high school games: White roster on the left,
Dark roster on the right, notation keys, a four group running log, results and referee lines.
Every name, mark, time and score cell stays blank: never print names or game data on this sheet.
"""
from pathlib import Path
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

OUT = Path(__file__).resolve().parent.parent / "public" / "downloads" / "ncaa-water-polo-scoresheet.pdf"
CAPS = ["1", "1A"] + [str(n) for n in range(2, 21)]
PERIODS = ["1ST", "2ND", "3RD", "4TH", "OT 1", "OT 2", "OT 3"]
LOG_HEAD = ["TIME", "CAP#", "TEAM", "REMARKS", "W-D"]
RESULT_ROWS = ["1ST", "2ND", "3RD", "4TH", "OT1", "OT2", "OT3", "Total"]
SHADE = (0.91, 0.90, 0.87)

W, H = letter[1], letter[0]  # landscape Letter, 792 x 612
M = 18

c = canvas.Canvas(str(OUT), pagesize=(W, H))
c.setTitle("NCAA and High School Water Polo Scoresheet")
c.setAuthor("FluxPolo")
c.setSubject("Blank landscape NCAA style water polo scoresheet with White and Dark rosters, a running log, results and referee lines")
c.setLineWidth(0.5)
c.setStrokeColorRGB(0, 0, 0)
c.setFillColorRGB(0, 0, 0)


def text_in(x, y, w, h, text, size=6, bold=False, align="center", pad=2):
    c.setFillColorRGB(0, 0, 0)
    c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
    ty = y - h / 2 - size * 0.35
    if align == "left":
        c.drawString(x + pad, ty, text)
    elif align == "right":
        c.drawRightString(x + w - pad, ty, text)
    else:
        c.drawCentredString(x + w / 2, ty, text)


def box(x, y, w, h, text="", size=6, bold=False, shade=False, align="center"):
    """Box whose top left corner is (x, y)."""
    if shade:
        c.setFillColorRGB(*SHADE)
        c.rect(x, y - h, w, h, stroke=0, fill=1)
    c.setStrokeColorRGB(0, 0, 0)
    c.rect(x, y - h, w, h, stroke=1, fill=0)
    c.setFillColorRGB(0, 0, 0)
    if text:
        text_in(x, y, w, h, text, size=size, bold=bold, align=align)


def stacked(x, y, w, h, lines, size=5.2, bold=True):
    c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
    c.setFillColorRGB(0, 0, 0)
    step = size + 0.6
    total = step * len(lines)
    top = y - (h - total) / 2 - size * 0.8
    for i, line in enumerate(lines):
        c.drawCentredString(x + w / 2, top - i * step, line)


def field(x, y, label, line_to, size=6.5, bold=True):
    """A label followed by a writing line that ends at line_to. y is the baseline."""
    c.setFillColorRGB(0, 0, 0)
    c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
    c.drawString(x, y, label)
    start = x + c.stringWidth(label, "Helvetica-Bold" if bold else "Helvetica", size) + 3
    c.setLineWidth(0.5)
    c.line(start, y - 1.5, line_to, y - 1.5)
    return start


# ---------------------------------------------------------------- header
top = H - M
c.setFont("Helvetica-Bold", 11)
c.drawCentredString(W / 2, top - 10, "NCAA Water Polo Scoresheet")
field(M, top - 9, "DATE", M + 80)
field(M + 90, top - 9, "Start Time:", M + 178)
field(M + 188, top - 9, "Finish Time:", M + 282)
field(W - M - 250, top - 9, "LOCATION", W - M - 92)
field(W - M - 80, top - 9, "GAME #", W - M)

ROSTER_W = 366
GAP = W - 2 * M - 2 * ROSTER_W
LX = M
RX = M + ROSTER_W + GAP

team_y = top - 25
for x, color in ((LX, "WHITE"), (RX, "DARK")):
    field(x, team_y, "TEAM", x + 222, size=7)
    c.setFont("Helvetica-Bold", 7)
    c.drawString(x + 236, team_y, "Cap Color")
    c.setFont("Helvetica-Bold", 8)
    c.drawString(x + 276, team_y, color)

# ---------------------------------------------------------------- rosters
# CAP, NAME, ATT, 7 periods, 3 personal foul boxes, NOTE, CAP
COLS = [15, 124, 18] + [17] * 7 + [13] * 3 + [36] + [15]
assert abs(sum(COLS) - ROSTER_W) < 0.01, sum(COLS)
HEAD1 = 11
HEAD2 = 12
ROW = 12.4
roster_top = team_y - 6


def roster(x):
    xs = [x]
    for w in COLS:
        xs.append(xs[-1] + w)
    hh = HEAD1 + HEAD2
    # CAP columns on both sides span both header rows, letters stacked.
    for i in (0, 14):
        box(xs[i], roster_top, COLS[i], hh, shade=True)
        stacked(xs[i], roster_top, COLS[i], hh, ["C", "A", "P"])
    box(xs[1], roster_top, COLS[1], hh, "NAME", size=6.5, bold=True, shade=True)
    box(xs[2], roster_top, COLS[2], hh, "ATT", size=6, bold=True, shade=True)
    box(xs[3], roster_top, sum(COLS[3:10]), HEAD1, "GOALS BY PERIOD", size=6, bold=True, shade=True)
    for k, p in enumerate(PERIODS):
        i = 3 + k
        box(xs[i], roster_top - HEAD1, COLS[i], HEAD2, shade=True)
        if p.startswith("OT"):
            stacked(xs[i], roster_top - HEAD1, COLS[i], HEAD2, p.split(" "), size=5)
        else:
            text_in(xs[i], roster_top - HEAD1, COLS[i], HEAD2, p, size=5.4, bold=True)
    box(xs[10], roster_top, sum(COLS[10:13]), HEAD1, shade=True)
    stacked(xs[10], roster_top, sum(COLS[10:13]), HEAD1, ["PERSONAL", "FOULS"], size=4.8)
    for i in (10, 11, 12):
        box(xs[i], roster_top - HEAD1, COLS[i], HEAD2, shade=True)
    box(xs[13], roster_top, COLS[13], hh, "NOTE", size=6, bold=True, shade=True)

    y = roster_top - hh
    for cap in CAPS:
        for i, w in enumerate(COLS):
            box(xs[i], y, w, ROW, cap if i in (0, 14) else "", size=6.2, bold=i in (0, 14))
        y -= ROW
        if cap == "1A":
            # Dashed rule under the goalie rows, as on the official sheet.
            c.setDash(2, 2)
            c.setLineWidth(0.7)
            c.line(x, y, x + ROSTER_W, y)
            c.setDash()
            c.setLineWidth(0.5)
    return xs, y


lxs, roster_bottom = roster(LX)
rxs, _ = roster(RX)

# ---------------------------------------------------------------- sprint, timeouts, notation
sub_top = roster_bottom
SPR = 9.5
# SPRINT boxes sit under the goals by period columns.
for xs in (lxs, rxs):
    c.setFont("Helvetica-Bold", 5.6)
    c.drawRightString(xs[3] - 3, sub_top - SPR + 2.6, "SPRINT")
    for i in range(3, 10):
        box(xs[i], sub_top, COLS[i], SPR)
y2 = sub_top - SPR
for xs in (lxs, rxs):
    c.setFont("Helvetica-Bold", 5.6)
    c.drawRightString(xs[3] - 3, y2 - SPR + 2.6, "TIMEOUTS")
    for k in range(3):
        box(xs[3] + k * 34, y2, 34, SPR)
    box(xs[3] + 3 * 34, y2, 30, SPR, shade=True)
y3 = y2 - SPR
for xs in (lxs, rxs):
    c.setFont("Helvetica-Bold", 5.6)
    c.drawRightString(xs[3] - 3, y3 - SPR + 2.6, "30 SEC TO")
    for k in range(2):
        box(xs[3] + k * 34, y3, 34, SPR)
keys_top = y3 - SPR - 3

KEY_L = [
    ("b", "Notation for goals:"),
    ("n", "Above: I (natural goal)"),
    ("n", "E (extra man goal)"),
    ("n", "P (penalty goal)"),
    ("n", "Below in REMARKS: G (natural goal), G-P (penalty goal), G-E (extra man goal)"),
]
KEY_R = [
    ("b", "Notation for fouls:"),
    ("n", "Above: E1 (exclusion in 1st period)"),
    ("n", "P1 (penalty foul in 1st period)"),
    ("n", "Below in REMARKS: E (exclusion foul), P (penalty foul),"),
    ("n", "E-game misconduct, E-game brutality, E-MAM"),
]
for x, lines in ((LX, KEY_L), (RX, KEY_R)):
    for i, (kind, line) in enumerate(lines):
        c.setFont("Helvetica-Bold" if kind == "b" else "Helvetica", 5.8)
        c.drawString(x, keys_top - 6 - i * 7.2, line)
keys_bottom = keys_top - 6 - 4 * 7.2 - 4

# ---------------------------------------------------------------- running log, results, referees
LOG_GROUPS = 4
LOG_GAP = 5
GROUP_W = (W - 2 * M - LOG_GAP * (LOG_GROUPS - 1)) / LOG_GROUPS
LOG_FRACTIONS = [0.19, 0.14, 0.15, 0.36, 0.16]
LOG_HEAD_H = 10
log_top = keys_bottom
avail = log_top - (M + 6)
LOG_ROWS = 15
LH = (avail - LOG_HEAD_H) / LOG_ROWS
SHORT_ROWS = 6  # the fourth group stops early to leave room for results and referees


def log_group(g, rows):
    x = M + g * (GROUP_W + LOG_GAP)
    widths = [GROUP_W * f for f in LOG_FRACTIONS]
    cx = x
    for w, t in zip(widths, LOG_HEAD):
        box(cx, log_top, w, LOG_HEAD_H, t, size=5.4, bold=True, shade=True)
        cx += w
    y = log_top - LOG_HEAD_H
    for _ in range(rows):
        cx = x
        for w in widths:
            box(cx, y, w, LH)
            cx += w
        y -= LH
    return x, y


for g in range(3):
    log_group(g, LOG_ROWS)
gx, short_bottom = log_group(3, SHORT_ROWS)

# Results and referees under the short fourth group.
area_top = short_bottom - 5
area_bottom = log_top - LOG_HEAD_H - LOG_ROWS * LH
res_w = 92
res_cols = [40, 26, 26]
rh = (area_top - area_bottom) / (len(RESULT_ROWS) + 1)
cx = gx
for w, t in zip(res_cols, ["RESULTS", "W", "D"]):
    box(cx, area_top, w, rh, t, size=5.4, bold=True, shade=True)
    cx += w
for r, name in enumerate(RESULT_ROWS):
    y = area_top - rh * (r + 1)
    cx = gx
    for i, w in enumerate(res_cols):
        box(cx, y, w, rh, name if i == 0 else "", size=5.4, bold=name == "Total", align="left" if i == 0 else "center")
        cx += w

ref_x = gx + res_w + 12
ref_end = W - M
ref_lines = ["Referee 1 Name (Print)", "Referee 1 Signature", "Referee 2 Name (Print)", "Referee 2 Signature"]
slot = (area_top - area_bottom) / len(ref_lines)
for i, label in enumerate(ref_lines):
    base = area_top - slot * i - 8
    c.setFillColorRGB(0, 0, 0)
    c.setFont("Helvetica", 5.8)
    c.drawString(ref_x, base, label)
    c.line(ref_x, base - 3, ref_end, base - 3)

c.setFont("Helvetica", 6.5)
c.setFillColorRGB(0.4, 0.4, 0.4)
c.drawCentredString(W / 2, 8, "fluxpolo.com")

assert area_bottom >= M - 2, area_bottom
c.showPage()
c.save()
print(f"wrote {OUT} (log row {LH:.1f}pt, results row {rh:.1f}pt, bottom {area_bottom:.1f}pt)")
