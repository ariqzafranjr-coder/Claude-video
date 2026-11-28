#!/usr/bin/env python3
"""Full-screen cards (1920x1080 PNG) for the roleplay video: title, scene cards,
the on-screen props the script asks for, and the end card.

Usage: python3 tools/cards.py OUT_DIR
"""
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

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


if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    title_card(f"{out}/title.png")
    accents = [ACCENT, SPEAKER_COLORS["Ariq"], (250, 204, 21), (59, 130, 246), (34, 197, 94),
               SPEAKER_COLORS["Ariq"]]
    for k, s in enumerate(SCENES, 1):
        scene_card(f"{out}/scene{k}.png", *s, accent=accents[k - 1])
    message_card(f"{out}/message.png")
    board_card(f"{out}/board.png")
    plan_card(f"{out}/plan.png")
    week_card(f"{out}/week.png")
    end_card(f"{out}/end.png")
    the_end(f"{out}/the_end")
    print("cards written to", out)
