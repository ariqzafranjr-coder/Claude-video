#!/usr/bin/env python3
"""Full-screen cards (1920x1080 PNG) for the roleplay video: title, scene cards,
the on-screen props the script asks for, and the end card.

Usage: python3 tools/cards.py OUT_DIR
"""
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx  # noqa: E402

W, H = 1920, 1080
FONT_DIR = "/usr/share/fonts/opentype/inter"
BG_TOP, BG_BOTTOM = (15, 23, 42), (30, 41, 59)        # slate 900 -> 800
TEXT, MUTED, FAINT = (248, 250, 252), (203, 213, 225), (148, 163, 184)
ACCENT = (56, 189, 248)                                 # sky 400
SPEAKER_COLORS = {"Ariq": (20, 184, 166), "Danish": (59, 130, 246),
                  "Emma": (168, 85, 247), "Nadiah": (249, 115, 22)}
ROLES = {"Ariq": "HR Manager", "Danish": "Department Manager",
         "Emma": "Employee A · Reporting Executive", "Nadiah": "Employee B · Junior Executive"}


def font(weight, size):
    name = {"bold": "Inter-Bold.otf", "semi": "Inter-SemiBold.otf", "medium": "Inter-Medium.otf",
            "regular": "Inter-Regular.otf", "display": "InterDisplay-Bold.otf"}[weight]
    return ImageFont.truetype(os.path.join(FONT_DIR, name), size)


def base(accent=ACCENT):
    col = Image.new("RGB", (1, H))
    for y in range(H):
        t = y / (H - 1)
        col.putpixel((0, y), tuple(int(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3)))
    img = col.resize((W, H))
    # soft accent glow, top-right
    glow = Image.new("RGB", (W, H), (0, 0, 0))
    ImageDraw.Draw(glow).ellipse((1300, -500, 2400, 500), fill=tuple(int(a * 0.35) for a in accent))
    img = ImageChops.add(img, glow.filter(ImageFilter.GaussianBlur(220)))
    d = ImageDraw.Draw(img)
    d.text((120, 84), "BRIGHTWAVE SERVICES", font=font("semi", 26), fill=FAINT)
    d.text((W - 120, 84), "HRM668 · ROLE-PLAY", font=font("semi", 26), fill=FAINT, anchor="ra")
    d.rectangle((120, 128, 220, 134), fill=accent)
    return img, d


def wrap(d, text, f, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= width:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def text_block(d, xy, text, f, fill, width, spacing=1.25):
    x, y = xy
    for line in wrap(d, text, f, width):
        d.text((x, y), line, font=f, fill=fill)
        y += int(f.size * spacing)
    return y


def title_card(out):
    img, d = base()
    d.text((120, 300), "Unequal Workload and", font=font("display", 104), fill=TEXT)
    d.text((120, 420), "Lack of Teamwork", font=font("display", 104), fill=TEXT)
    d.text((124, 570), "A four-person online role-play  ·  BrightWave Services (a fictional company)",
           font=font("medium", 34), fill=MUTED)
    y = 700
    for i, (name, role) in enumerate(ROLES.items()):
        x = 120 + (i % 2) * 760
        yy = y + (i // 2) * 92
        d.rounded_rectangle((x, yy, x + 14, yy + 60), radius=7, fill=SPEAKER_COLORS[name])
        d.text((x + 36, yy - 2), name, font=font("bold", 36), fill=TEXT)
        d.text((x + 36, yy + 40), role, font=font("regular", 24), fill=FAINT)
    img.save(out)


SCENES = [
    ("Scene 1", "The disagreement begins", "Monday, 2:00 p.m.  ·  Online Team Update",
     "Establishing the workload and support problems."),
    ("Scene 2", "HR sets the ground rules", "Later that afternoon  ·  Ariq from HR joins",
     "A structured discussion begins."),
    ("Scene 3", "Positions, interests and facts", "What do you want? Why does it matter?",
     "Each person explains their needs, and the help request is checked."),
    ("Scene 4", "Strategy 1 — Compromising", "Each side gives up part of its preferred outcome.",
     "A temporary plan for the client deadline."),
    ("Scene 5", "Strategy 2 — Collaborating", "Solve the causes so everyone's main needs are met.",
     "Workload, support and training improvements."),
    ("Scene 6", "Agreement and follow-up", "Confirming actions and deadlines",
     "Then a review meeting one week later."),
]


def scene_card(out, num, title, kicker, desc, accent=ACCENT):
    img, d = base(accent)
    d.text((120, 330), num.upper(), font=font("semi", 40), fill=accent)
    y = text_block(d, (116, 392), title, font("display", 100), TEXT, 1680, 1.12)
    d.text((120, y + 40), kicker, font=font("medium", 42), fill=MUTED)
    d.text((120, y + 112), desc, font=font("regular", 32), fill=FAINT)
    img.save(out)


def message_card(out):
    img, d = base(SPEAKER_COLORS["Nadiah"])
    d.text((120, 200), "Nadiah shares her screen", font=font("display", 64), fill=TEXT)
    d.text((124, 290), "A fictional message and draft, shown so everyone can check the facts.",
           font=font("regular", 30), fill=FAINT)
    # chat window
    x0, y0, x1, y1 = 120, 380, 1100, 900
    d.rounded_rectangle((x0, y0, x1, y1), radius=28, fill=(248, 250, 252))
    d.rounded_rectangle((x0, y0, x1, y0 + 84), radius=28, fill=(226, 232, 240))
    d.rectangle((x0, y0 + 56, x1, y0 + 84), fill=(226, 232, 240))
    d.text((x0 + 40, y0 + 24), "Team chat  ·  Danish", font=font("semi", 30), fill=(30, 41, 59))
    d.ellipse((x0 + 40, y0 + 130, x0 + 110, y0 + 200), fill=SPEAKER_COLORS["Nadiah"])
    d.text((x0 + 75, y0 + 165), "N", font=font("bold", 34), fill=TEXT, anchor="mm")
    d.text((x0 + 135, y0 + 130), "Nadiah", font=font("bold", 30), fill=(15, 23, 42))
    d.text((x0 + 270, y0 + 134), "Monday, 10:15 a.m.", font=font("regular", 24), fill=(100, 116, 139))
    bx0, by0 = x0 + 135, y0 + 180
    d.rounded_rectangle((bx0, by0, x1 - 50, by0 + 190), radius=22, fill=(255, 237, 213))
    text_block(d, (bx0 + 30, by0 + 26), "Which template should I use? Could someone explain the chart links?",
               font("medium", 36), (67, 20, 7), x1 - 50 - bx0 - 60, 1.3)
    d.text((bx0, by0 + 220), "Seen · no reply", font=font("regular", 24), fill=(148, 163, 184))
    # draft panel
    px0, py0, px1, py1 = 1180, 380, 1800, 900
    d.rounded_rectangle((px0, py0, px1, py1), radius=28, fill=(30, 41, 59), outline=(71, 85, 105), width=2)
    d.text((px0 + 40, py0 + 34), "Draft slides", font=font("bold", 34), fill=TEXT)
    items = [("Main points", True), ("Company template", False), ("Linked charts", False)]
    for k, (label, done) in enumerate(items):
        yy = py0 + 120 + k * 86
        color = (34, 197, 94) if done else (148, 163, 184)
        d.rounded_rectangle((px0 + 40, yy, px0 + 84, yy + 44), radius=10, outline=color, width=4,
                            fill=(20, 83, 45) if done else None)
        if done:
            d.line((px0 + 50, yy + 22, px0 + 60, yy + 33, px0 + 76, yy + 12), fill=(187, 247, 208), width=5)
        d.text((px0 + 110, yy + 2), label, font=font("medium", 32), fill=TEXT if done else FAINT)
    d.text((px0 + 40, py1 - 70), "Needs help: template & charts", font=font("semi", 26),
           fill=SPEAKER_COLORS["Nadiah"])
    img.save(out)


def board_card(out):
    img, d = base((34, 197, 94))
    d.text((120, 200), "Shared task board", font=font("display", 72), fill=TEXT)
    d.text((124, 300), "Every task shows who owns it, when it is due, how long it takes and what support it needs.",
           font=font("regular", 30), fill=FAINT)
    cols = ["Task", "Owner", "Deadline", "Est. time", "Support needed"]
    widths = [520, 280, 280, 260, 340]
    x, y = 120, 400
    d.rounded_rectangle((x, y, x + sum(widths), y + 560), radius=24, fill=(30, 41, 59),
                        outline=(71, 85, 105), width=2)
    cx = x
    for c, w in zip(cols, widths):
        d.text((cx + 32, y + 32), c, font=font("semi", 32), fill=(134, 239, 172))
        cx += w
    for r in range(4):
        yy = y + 110 + r * 112
        d.line((x + 24, yy, x + sum(widths) - 24, yy), fill=(71, 85, 105), width=2)
        cx = x
        for w in widths:
            d.rounded_rectangle((cx + 32, yy + 36, cx + w - 40, yy + 72), radius=10, fill=(51, 65, 85))
            cx += w
    img.save(out)


ACTION_PLAN = [
    ("Today", "Danish sends the approved example, creates the task board and confirms the revised priorities."),
    ("Tuesday, 9:00–9:20 a.m.", "Emma explains the chart links; Nadiah prepares questions and completes the slides herself."),
    ("Tuesday, 11:00 / noon / 3:00", "Nadiah submits the draft; Danish reviews it; Danish sends the final client package."),
    ("Wednesday", "Emma completes the internal tracker; Danish gives Nadiah thirty minutes of template training."),
    ("Next Monday, 2:00 p.m.", "Ariq leads the review of deadlines, extra tasks and support requests. Weekly workload reviews continue."),
]


def plan_card(out):
    img, d = base(SPEAKER_COLORS["Ariq"])
    d.text((120, 190), "Action plan", font=font("display", 72), fill=TEXT)
    d.text((124, 290), "Shared by Ariq (HR) and agreed by the team", font=font("regular", 30), fill=FAINT)
    y = 380
    for when, what in ACTION_PLAN:
        d.rounded_rectangle((120, y + 6, 132, y + 66), radius=6, fill=SPEAKER_COLORS["Ariq"])
        d.text((160, y), when, font=font("bold", 32), fill=(153, 246, 228))
        y2 = text_block(d, (720, y + 2), what, font("regular", 32), TEXT, 1080, 1.28)
        y = max(y + 76, y2 + 30)
    img.save(out)


def week_card(out):
    img, d = base((250, 204, 21))
    d.text((W // 2, 440), "ONE WEEK LATER", font=font("semi", 44), fill=(250, 204, 21), anchor="mm")
    d.text((W // 2, 540), "Review Meeting", font=font("display", 120), fill=TEXT, anchor="mm")
    d.text((W // 2, 650), "Next Monday, 2:00 p.m.", font=font("medium", 40), fill=MUTED, anchor="mm")
    img.save(out)


def end_card(out):
    img, d = base()
    for k, (t, c) in enumerate([("Clear roles.", SPEAKER_COLORS["Ariq"]),
                                ("Fair workloads.", SPEAKER_COLORS["Emma"]),
                                ("Early support.", SPEAKER_COLORS["Nadiah"])]):
        d.text((120, 260 + k * 140), t, font=font("display", 116), fill=TEXT)
        d.rectangle((120, 260 + k * 140 + 126, 220, 260 + k * 140 + 132), fill=c)
    x = 120
    for name, role in ROLES.items():
        d.text((x, 800), name, font=font("bold", 34), fill=TEXT)
        d.text((x, 848), role.split(" · ")[0], font=font("regular", 24), fill=FAINT)
        x += 420
    d.text((120, 950), "BrightWave Services is fictional. All messages and plans shown are fictional props.",
           font=font("regular", 24), fill=FAINT)
    img.save(out)


def ease_out(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def the_end(out_dir, seconds=4.5, fps=30):
    """'The End' animation as a PNG sequence: letters rise in one by one, a line in the
    four cast colours grows underneath, a thank-you fades in, then everything fades out."""
    os.makedirs(out_dir, exist_ok=True)
    bg, _ = base()
    # drop the header text from the backdrop: a clean background for the finale
    col = Image.new("RGB", (1, H))
    for y in range(H):
        t = y / (H - 1)
        col.putpixel((0, y), tuple(int(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3)))
    clean = col.resize((W, H))
    title_f, sub_f = font("display", 200), font("medium", 44)
    text = "The End"
    widths = [title_f.getlength(c) for c in text]
    total = title_f.getlength(text)
    x0, base_y = (W - total) / 2, 400
    colors = list(SPEAKER_COLORS.values())
    n = int(seconds * fps)
    for k in range(n):
        t = k / fps
        # background: slow drifting glow
        glow = Image.new("RGB", (W, H), (0, 0, 0))
        gx = 1200 + 300 * (t / seconds)
        ImageDraw.Draw(glow).ellipse((gx, -450, gx + 1100, 550), fill=(20, 66, 87))
        frame = ImageChops.add(clean, glow.filter(ImageFilter.GaussianBlur(200)))
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        # letters, staggered
        x = x0
        for i, c in enumerate(text):
            p = ease_out((t - 0.15 - i * 0.07) / 0.6)
            if p > 0:
                d.text((x, base_y + 40 * (1 - p)), c, font=title_f, fill=(248, 250, 252, int(255 * p)))
            x += title_f.getlength(c) if c != " " else widths[i]
        # colour line grows from the centre
        p = ease_out((t - 1.0) / 0.7)
        if p > 0:
            half = 300 * p
            seg = 2 * half / 4
            for i, c in enumerate(colors):
                d.rectangle((W / 2 - half + i * seg, base_y + 262, W / 2 - half + (i + 1) * seg, base_y + 272),
                            fill=c + (255,))
        # thank-you line
        p = ease_out((t - 1.6) / 0.6)
        if p > 0:
            d.text((W / 2, base_y + 340 + 20 * (1 - p)), "Thank you for watching", font=sub_f,
                   fill=(203, 213, 225, int(255 * p)), anchor="ma")
        # slow push-in for life
        z = 1.0 + 0.03 * (t / seconds)
        lw, lh = int(W * z), int(H * z)
        layer = layer.resize((lw, lh), Image.LANCZOS).crop(((lw - W) // 2, (lh - H) // 2,
                                                            (lw - W) // 2 + W, (lh - H) // 2 + H))
        frame = frame.convert("RGBA")
        frame.alpha_composite(layer)
        frame = frame.convert("RGB")
        # fade in from black, fade out to black
        a = min(1.0, t / 0.4, (seconds - t) / 0.8)
        if a < 1:
            frame = Image.blend(Image.new("RGB", (W, H)), frame, max(0.0, a))
        frame.save(os.path.join(out_dir, f"{k:04d}.png"))


def _layer():
    return Image.new("RGBA", (W, H), (0, 0, 0, 0))


def _light_sweep():
    """A soft diagonal band of light, drawn once and slid across the card."""
    band = Image.new("L", (520, H), 0)
    ImageDraw.Draw(band).rectangle((200, 0, 320, H), fill=255)
    band = band.filter(ImageFilter.GaussianBlur(70)).rotate(-14, expand=False)
    light = Image.new("RGBA", (520, H), (255, 255, 255, 0))
    light.putalpha(band.point(lambda v: int(v * 0.16)))
    return light


def _fade(frame, a):
    if a >= 1:
        return frame
    return Image.blend(Image.new("RGB", (W, H)), frame, max(0.0, a))


def scene_anim(out_dir, idx, num, title, kicker, desc, accent, seconds=3.5, fps=30, total=6):
    """Animated scene introduction (PNG sequence): the accent bar wipes in, 'SCENE N' slides
    in, the title rises into place line by line, the tagline and description follow, a big
    faint scene number drifts behind, a light sweep crosses as the title lands, and a
    progress bar shows which of the six scenes this is."""
    os.makedirs(out_dir, exist_ok=True)
    bg, _ = base(accent)
    # the static backdrop without the accent bar (it is animated here)
    d0 = ImageDraw.Draw(bg)
    d0.rectangle((120, 128, 220, 134), fill=BG_TOP)
    big_f, kick_f = font("display", 560), font("semi", 40)
    title_f, sub_f, desc_f = font("display", 100), font("medium", 42), font("regular", 32)
    lines = wrap(d0, title, title_f, 1680)
    sweep = _light_sweep()
    n = int(seconds * fps)
    for k in range(n):
        t = k / fps
        frame = bg.copy().convert("RGBA")
        # big faint number, drifting in from the right
        p = ease_out(t / 1.2)
        L = _layer()
        ImageDraw.Draw(L).text((W - 90 + 90 * (1 - p) - 12 * t, 150), f"{idx:02d}", font=big_f,
                               fill=(255, 255, 255, int(16 * p)), anchor="ra")
        frame.alpha_composite(L)
        L = _layer()
        d = ImageDraw.Draw(L)
        # accent bar wipe under the header
        p = ease_out((t - 0.05) / 0.45)
        if p > 0:
            d.rectangle((120, 128, 120 + int(100 * p), 134), fill=accent + (255,))
        # SCENE N slides in from the left
        p = ease_out((t - 0.15) / 0.45)
        if p > 0:
            d.text((120 - 60 * (1 - p), 330), num.upper(), font=kick_f, fill=accent + (int(255 * p),))
        # title lines rise in, staggered
        y = 392
        for i, line in enumerate(lines):
            p = ease_out((t - 0.3 - 0.09 * i) / 0.55)
            if p > 0:
                d.text((116, y + 50 * (1 - p)), line, font=title_f, fill=(248, 250, 252, int(255 * p)))
            y += int(title_f.size * 1.12)
        p = ease_out((t - 0.75) / 0.5)
        if p > 0:
            d.text((120, y + 40 + 20 * (1 - p)), kicker, font=sub_f, fill=MUTED + (int(255 * p),))
        p = ease_out((t - 0.95) / 0.5)
        if p > 0:
            d.text((120, y + 112 + 20 * (1 - p)), desc, font=desc_f, fill=FAINT + (int(255 * p),))
        # progress: which of the six scenes
        p = ease_out((t - 0.5) / 0.5)
        if p > 0:
            d.text((120, 868), f"SCENE {idx} OF {total}", font=font("semi", 22), fill=FAINT + (int(255 * p),))
            for j in range(total):
                x0 = 120 + j * 196
                if j + 1 < idx:
                    d.rounded_rectangle((x0, 910, x0 + 180, 920), radius=5, fill=(148, 163, 184, int(170 * p)))
                elif j + 1 == idx:
                    d.rounded_rectangle((x0, 910, x0 + 180, 920), radius=5, fill=(71, 85, 105, int(255 * p)))
                    q = ease_out((t - 0.7) / 0.6)
                    if q > 0:
                        d.rounded_rectangle((x0, 910, x0 + max(10, int(180 * q)), 920), radius=5,
                                            fill=accent + (255,))
                else:
                    d.rounded_rectangle((x0, 910, x0 + 180, 920), radius=5, fill=(51, 65, 85, int(255 * p)))
        frame.alpha_composite(L)
        # light sweep as the title lands
        p = (t - 0.55) / 0.8
        if 0 < p < 1:
            frame.alpha_composite(sweep, (int(-520 + (W + 520) * ease_out(p)), 0))
        a = min(1.0, t / 0.25, (seconds - t) / 0.35)
        _fade(frame.convert("RGB"), a).save(os.path.join(out_dir, f"{k:04d}.png"))


def week_anim(out_dir, seconds=3.5, fps=30):
    """'One week later' transition: the kicker and title rise in while a ring sweeps
    round like a clock hand."""
    os.makedirs(out_dir, exist_ok=True)
    gold = (250, 204, 21)
    bg, _ = base(gold)
    kick_f, title_f, sub_f = font("semi", 44), font("display", 120), font("medium", 40)
    sweep = _light_sweep()
    n = int(seconds * fps)
    for k in range(n):
        t = k / fps
        frame = bg.copy().convert("RGBA")
        L = _layer()
        d = ImageDraw.Draw(L)
        # clock ring behind the text
        p = ease_out(t / 1.4)
        cx, cy, r = W // 2, 540, 500
        d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 255, 255, int(22 * min(1, t / 0.4))), width=4)
        if p > 0:
            d.arc((cx - r, cy - r, cx + r, cy + r), -90, -90 + 360 * p, fill=gold + (150,), width=6)
        p = ease_out((t - 0.15) / 0.45)
        if p > 0:
            d.text((cx, 440 + 20 * (1 - p)), "ONE WEEK LATER", font=kick_f, fill=gold + (int(255 * p),), anchor="mm")
        p = ease_out((t - 0.3) / 0.55)
        if p > 0:
            d.text((cx, 540 + 40 * (1 - p)), "Review Meeting", font=title_f,
                   fill=(248, 250, 252, int(255 * p)), anchor="mm")
        p = ease_out((t - 0.75) / 0.5)
        if p > 0:
            d.text((cx, 650 + 20 * (1 - p)), "Next Monday, 2:00 p.m.", font=sub_f,
                   fill=MUTED + (int(255 * p),), anchor="mm")
        frame.alpha_composite(L)
        p = (t - 0.55) / 0.8
        if 0 < p < 1:
            frame.alpha_composite(sweep, (int(-520 + (W + 520) * ease_out(p)), 0))
        a = min(1.0, t / 0.25, (seconds - t) / 0.35)
        _fade(frame.convert("RGB"), a).save(os.path.join(out_dir, f"{k:04d}.png"))


BOARD_ROWS = [   # from the action plan the team agrees in Scenes 4-6
    ("Client report", "Emma", "Tue, 3:00 p.m.", "Done", "None"),
    ("Chart-link session", "Emma", "Tue, 9:00 a.m.", "20 min", "Nadiah's questions"),
    ("Six-slide draft", "Nadiah", "Tue, 11:00 a.m.", "To estimate", "Example + chart help"),
    ("Review and send", "Danish", "Tue, 12:00 / 3:00", "To estimate", "None"),
    ("Internal tracker", "Emma", "Wednesday", "To estimate", "None"),
    ("Template training", "Danish", "Wednesday", "30 min", "For Nadiah"),
]
BOARD_ROW_TIMES = [0.9 + 0.45 * i for i in range(len(BOARD_ROWS))]


def board_anim(out_dir, seconds=7.0, fps=30):
    """The shared task board filling in: the board appears, then each task slides in
    with its owner, deadline, estimated time and the support it needs."""
    os.makedirs(out_dir, exist_ok=True)
    green = (34, 197, 94)
    bg, _ = base(green)
    cols = ["Task", "Owner", "Deadline", "Est. time", "Support needed"]
    widths = [440, 250, 300, 260, 430]
    x0, y0, row_h = 120, 380, 86
    head_f, cell_f = font("semi", 30), font("medium", 28)
    sweep = _light_sweep()
    n = int(seconds * fps)
    for k in range(n):
        t = k / fps
        frame = bg.copy().convert("RGBA")
        L = _layer()
        d = ImageDraw.Draw(L)
        p = ease_out(t / 0.6)
        d.text((120, 190 + 30 * (1 - p)), "Shared task board", font=font("display", 72),
               fill=(248, 250, 252, int(255 * p)))
        p2 = ease_out((t - 0.2) / 0.6)
        if p2 > 0:
            d.text((124, 290), "Every task shows who owns it, when it is due, how long it takes and what support it needs.",
                   font=font("regular", 30), fill=FAINT + (int(255 * p2),))
        # board frame and header
        if p > 0:
            d.rounded_rectangle((x0, y0, x0 + sum(widths), y0 + 96 + row_h * len(BOARD_ROWS) + 16), radius=24,
                                fill=(30, 41, 59, int(235 * p)), outline=(71, 85, 105, int(255 * p)), width=2)
            cx = x0
            for c, w in zip(cols, widths):
                d.text((cx + 30, y0 + 30), c, font=head_f, fill=(134, 239, 172, int(255 * p)))
                cx += w
        for r, (row, rt) in enumerate(zip(BOARD_ROWS, BOARD_ROW_TIMES)):
            q = ease_out((t - rt) / 0.4)
            yy = y0 + 96 + r * row_h
            d.line((x0 + 24, yy, x0 + sum(widths) - 24, yy), fill=(71, 85, 105, int(255 * p)), width=2)
            if q <= 0:
                continue
            # brief highlight behind the row as it lands
            h = max(0.0, 1 - abs(t - rt - 0.25) / 0.3)
            if h > 0:
                d.rounded_rectangle((x0 + 12, yy + 8, x0 + sum(widths) - 12, yy + row_h - 8), radius=12,
                                    fill=(30 + int(10 * h), 41 + int(45 * h), 59 + int(10 * h), 255))
            dx = int(-40 * (1 - q))
            a = int(255 * q)
            cx = x0
            for c, (val, w) in enumerate(zip(row, widths)):
                tx, ty = cx + 30 + dx, yy + 26
                if c == 1:   # owner, with their colour
                    d.ellipse((tx, ty + 6, tx + 18, ty + 24), fill=SPEAKER_COLORS[val] + (a,))
                    d.text((tx + 30, ty), val, font=cell_f, fill=TEXT + (a,))
                elif c == 3 and val == "Done":
                    d.text((tx, ty), "Done", font=font("semi", 28), fill=(134, 239, 172, a))
                elif val in ("To estimate", "None"):
                    d.text((tx, ty), val, font=font("regular", 28), fill=FAINT + (a,))
                else:
                    d.text((tx, ty), val, font=cell_f if c else font("semi", 28), fill=TEXT + (a,))
                cx += w
        frame.alpha_composite(L)
        p3 = (t - BOARD_ROW_TIMES[-1] - 0.5) / 0.8
        if 0 < p3 < 1:
            frame.alpha_composite(sweep, (int(-520 + (W + 520) * ease_out(p3)), 0))
        a = min(1.0, t / 0.25, (seconds - t) / 0.35)
        _fade(frame.convert("RGB"), a).save(os.path.join(out_dir, f"{k:04d}.png"))


if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    title_card(f"{out}/title.png")
    accents = [ACCENT, SPEAKER_COLORS["Ariq"], (250, 204, 21), (59, 130, 246), (34, 197, 94),
               SPEAKER_COLORS["Ariq"]]
    for k, s in enumerate(SCENES, 1):
        scene_card(f"{out}/scene{k}.png", *s, accent=accents[k - 1])
        scene_anim(f"{out}/scene{k}_anim", k, *s, accent=accents[k - 1])
        sfx.write_wav(f"{out}/scene{k}_anim/sfx.wav", sfx.scene_intro(k, 3.5))
    message_card(f"{out}/message.png")
    board_card(f"{out}/board.png")
    board_anim(f"{out}/board_anim")
    sfx.write_wav(f"{out}/board_anim/sfx.wav", sfx.board(7.0, BOARD_ROW_TIMES))
    plan_card(f"{out}/plan.png")
    week_card(f"{out}/week.png")
    week_anim(f"{out}/week_anim")
    sfx.write_wav(f"{out}/week_anim/sfx.wav", sfx.scene_intro(7, 3.5))
    end_card(f"{out}/end.png")
    the_end(f"{out}/the_end")
    print("cards written to", out)
