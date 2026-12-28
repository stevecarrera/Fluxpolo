"""Builds public/downloads/printable-water-polo-stats-sheet.pdf: one portrait letter page in two halves.

Run with `python3 scripts/build-stats-sheet-pdf.py` (needs reportlab) after changing the sheet layout.
Labels and row counts mirror src/lib/statsSheetContent.ts; keep the two in step.
PLAYER cells stay blank: never print names on this sheet.
"""
from pathlib import Path
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

OUT = Path(__file__).resolve().parent.parent / "public" / "downloads" / "printable-water-polo-stats-sheet.pdf"
FIELD = ["NO", "PLAYER", "GS", "GP", "SH", "STL", "TO", "ED", "BLK"]
FIELD_NUMBERS = [str(n) for n in range(2, 21)]
GOALIE = ["NO", "PLAYER", "GS", "QP", "GA", "SV", "SF", "STL", "TO"]
GOALIE_NUMBERS = ["1", "1A", "1B"]
EXCLUSION = ["#", "TIME", "Q"]
EXCLUSION_ROWS = 8
SCORE = ["TEAM", "1Q", "2Q", "3Q", "4Q", "OT", "TOTAL"]
SCORE_TEAMS = ["Opponent", "Home"]
GOALS = ["TIME", "QTR", "#", "TEAM", "TYPE", "AST", "SCORE"]
GOALS_ROWS = 33
SHADE = (0.91, 0.90, 0.87)
RED = (0.894, 0.212, 0.169)

W, H = letter
M = 28
GAP = 12
LEFT_W = 304
RIGHT_X = M + LEFT_W + GAP
RIGHT_W = W - M - RIGHT_X
ROW = 17.2
LABEL = 13
SPACE = 7

c = canvas.Canvas(str(OUT), pagesize=(W, H))
c.setTitle("Printable Water Polo Stats Sheet")
c.setAuthor("FluxPolo")
c.setSubject("Portrait water polo stats sheet with field stats, goalie stats, exclusions, score by quarter, and a goals log")
c.setLineWidth(0.6)


def cell(x, y, w, h, text="", bold=False, size=8, align="center", shade=False):
    """Draws a box whose top left corner is (x, y), with optional text."""
    if shade:
        c.setFillColorRGB(*SHADE)
        c.rect(x, y - h, w, h, stroke=0, fill=1)
    c.setFillColorRGB(0, 0, 0)
    c.rect(x, y - h, w, h, stroke=1, fill=0)
    if text:
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        ty = y - h / 2 - size * 0.35
        if align == "left":
            c.drawString(x + 4, ty, text)
        else:
            c.drawCentredString(x + w / 2, ty, text)


def label(x, y, text):
    """Section label with the red square. Returns the y below it."""
    c.setFillColorRGB(*RED)
    c.rect(x, y - 9, 5.5, 5.5, stroke=0, fill=1)
    c.setFillColorRGB(0, 0, 0)
    c.setFont("Helvetica-Bold", 8.5)
    c.drawString(x + 10, y - 9.5, text)
    return y - LABEL


def grid(x, y, widths, head, firsts, row_h, first_align="center"):
    """Header row plus body rows. firsts holds the first cell of each row, "" for a blank row."""
    cx = x
    for w, text in zip(widths, head):
        cell(cx, y, w, row_h, text, bold=True, size=7, shade=True)
        cx += w
    y -= row_h
    for first in firsts:
        cx = x
        for i, w in enumerate(widths):
            cell(cx, y, w, row_h, first if i == 0 else "", align=first_align)
            cx += w
        y -= row_h
    return y


def widths(total, fixed, count):
    """fixed leading widths, then count equal columns sharing the rest."""
    return fixed + [(total - sum(fixed)) / count] * count


# Header bar: ______ vs ______ on the left, DATE: and LOCATION: on the right.
top = H - M
base = top - 16
c.setFont("Helvetica-Bold", 11)
c.line(M, base - 2, M + 128, base - 2)
c.drawCentredString(M + 141, base, "vs")
c.line(M + 154, base - 2, M + LEFT_W - 6, base - 2)
c.setFont("Helvetica-Bold", 8)
c.drawString(RIGHT_X, base, "DATE:")
c.line(RIGHT_X + 28, base - 2, RIGHT_X + 92, base - 2)
c.drawString(RIGHT_X + 100, base, "LOCATION:")
c.line(RIGHT_X + 148, base - 2, W - M, base - 2)
c.setLineWidth(1.3)
c.line(M, base - 10, W - M, base - 10)
c.setLineWidth(0.6)
body_top = base - 18

# Left half
y = label(M, body_top, "FIELD STATS")
player_w = widths(LEFT_W, [26, 96], 7)
y = grid(M, y, player_w, FIELD, FIELD_NUMBERS, ROW)
y = label(M, y - SPACE, "GOALIE STATS")
y = grid(M, y, player_w, GOALIE, GOALIE_NUMBERS, ROW)
y = label(M, y - SPACE, "EXCLUSIONS")
log_w = (LEFT_W - GAP) / 2
log_cols = [log_w * 0.27, log_w * 0.46, log_w * 0.27]
grid(M, y, log_cols, EXCLUSION, [""] * EXCLUSION_ROWS, ROW)
y = grid(M + log_w + GAP, y, log_cols, EXCLUSION, [""] * EXCLUSION_ROWS, ROW)
y = label(M, y - SPACE, "SCORE BY QUARTER")
y = grid(M, y, widths(LEFT_W, [84], 6), SCORE, SCORE_TEAMS, ROW, first_align="left")

# Right half: the goals log runs the full height of the left half.
gy = label(RIGHT_X, body_top, "GOALS")
goal_h = (gy - y) / (GOALS_ROWS + 1)
grid(RIGHT_X, gy, [RIGHT_W * f for f in (0.17, 0.12, 0.1, 0.18, 0.14, 0.12, 0.17)], GOALS, [""] * GOALS_ROWS, goal_h)

c.setFont("Helvetica", 7)
c.setFillColorRGB(0.4, 0.4, 0.4)
c.drawCentredString(W / 2, M - 6, "fluxpolo.com")
assert y >= M + 4, f"sheet overflows the page: {y}"

c.showPage()
c.save()
print(f"wrote {OUT} (bottom edge at {y:.1f}pt, goal rows {goal_h:.1f}pt)")
