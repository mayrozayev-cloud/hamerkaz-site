"""Sharon test campaign creatives (4:5 and 9:16). Health angle, city names, no dates/VAT/urgency."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os
ROOT = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(ROOT, '..', '..', '..'))
F900 = os.path.expanduser('~/.claude/skills/hebrew-video-ads/fonts/heebo-900-merged.ttf')
F800 = os.path.expanduser('~/.claude/skills/hebrew-video-ads/fonts/heebo-800-merged.ttf')
NAVY = (10, 35, 90); NAVY2 = (6, 22, 62); ACC = (64, 170, 255); WHITE = (255, 255, 255)

def font(p, s): return ImageFont.truetype(p, s, layout_engine=ImageFont.Layout.RAQM)

def text(d, xy, s, f, fill=WHITE, anchor='ma'):
    d.text(xy, s, font=f, fill=fill, anchor=anchor, direction='rtl', language='he')

def cover(img, w, h):
    r = max(w / img.width, h / img.height)
    img = img.resize((int(img.width * r) + 1, int(img.height * r) + 1), Image.LANCZOS)
    l = (img.width - w) // 2; t = (img.height - h) // 2
    return img.crop((l, t, l + w, t + h))

def pill(d, cx, y, s, f, pad=34, h=None, fill=ACC, tc=WHITE):
    tw = d.textlength(s, font=f, direction='rtl', language='he')
    h = h or int(f.size * 1.5)
    d.rounded_rectangle((cx - tw / 2 - pad, y, cx + tw / 2 + pad, y + h), radius=h // 2, fill=fill)
    text(d, (cx, y + h / 2), s, f, fill=tc, anchor='mm')

def build(W, H, name):
    im = Image.new('RGB', (W, H), NAVY)
    # vertical gradient
    g = Image.new('RGB', (1, H))
    for y in range(H):
        t = y / H
        g.putpixel((0, y), tuple(int(NAVY[i] * (1 - t) + NAVY2[i] * t) for i in range(3)))
    im.paste(g.resize((W, H)))
    d = ImageDraw.Draw(im)
    tall = H / W > 1.5
    photo_h = int(H * (0.40 if tall else 0.42))
    top = int(H * 0.125) if tall else 0
    ph = cover(Image.open(os.path.join(REPO, 'public/img/dust-bag.jpg')).convert('RGB'), W, photo_h)
    im.paste(ph, (0, top))
    # fade photo bottom into navy
    fade = Image.new('L', (W, 160))
    for y in range(160): ImageDraw.Draw(fade).line((0, y, W, y), fill=int(255 * y / 160))
    im.paste(Image.new('RGB', (W, 160), NAVY), (0, top + photo_h - 160), fade)
    d = ImageDraw.Draw(im)
    # logo
    logo = Image.open(os.path.join(REPO, 'assets/brand/logo-transparent.png')).convert('RGBA')
    ls = 150 if tall else 130
    logo = logo.resize((ls, int(ls * logo.height / logo.width)), Image.LANCZOS)
    if tall:
        bg = Image.new('RGBA', (ls + 24, logo.height + 24), (255, 255, 255, 240))
        m = Image.new('L', bg.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, *bg.size), 22, fill=255)
        im.paste(bg, (W - ls - 54, 34), m); im.paste(logo, (W - ls - 42, 46), logo)
        d = ImageDraw.Draw(im)
        text(d, (W - ls - 84, 70), 'המרכז למיזוג וחיטוי', font(F900, 50), anchor='ra')
        text(d, (W - ls - 84, 140), 'ניקוי תעלות ומיני מרכזי', font(F800, 36), fill=(190, 215, 255), anchor='ra')
    else:
        bg = Image.new('RGBA', (ls + 24, logo.height + 24), (255, 255, 255, 235))
        m = Image.new('L', bg.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, *bg.size), 22, fill=255)
        im.paste(bg, (W - ls - 54, 30), m); im.paste(logo, (W - ls - 42, 42), logo)
    d = ImageDraw.Draw(im)
    # label on photo
    pill(d, 250, top + photo_h - 230, 'זה מה שיוצא מהתעלות', font(F900, 40), fill=WHITE, tc=NAVY)
    y = top + photo_h - 40
    cx = W // 2
    text(d, (cx, y), 'גרים בשרון?', font(F900, 104)); y += 128
    text(d, (cx, y), 'רעננה · הרצליה · כפר סבא · הוד השרון', font(F800, 40), fill=(190, 215, 255)); y += 66
    text(d, (cx, y), 'בחורף החלונות סגורים, והאבק מהמזגן', font(F800, 44)); y += 58
    text(d, (cx, y), 'נשאר באוויר שאתם והילדים נושמים', font(F800, 44)); y += 86
    # offer cards
    cw, chh, gap = int(W * 0.42), (270 if tall else 250), 36
    for i, (big, unit, lab) in enumerate([('99', '₪ לתעלה', 'ניקוי תעלות מיזוג'), ('299', '₪ ליחידה', 'ניקוי מיני מרכזי')]):
        x0 = cx + gap // 2 if i == 0 else cx - gap // 2 - cw
        d.rounded_rectangle((x0, y, x0 + cw, y + chh), 28, fill=(255, 255, 255))
        text(d, (x0 + cw / 2, y + 20), lab, font(F800, 38), fill=NAVY)
        text(d, (x0 + cw / 2, y + 66), big, font(F900, 110), fill=NAVY)
        text(d, (x0 + cw / 2, y + chh - 62), unit, font(F800, 34), fill=(40, 90, 170))
    y += chh + (50 if tall else 36)
    pill(d, cx, y, 'שלחו הודעה לתיאום', font(F900, 52), pad=60, h=96)
    if tall:
        text(d, (cx, y + 150), 'מגיעים עד הבית · עבודה נקייה ומסודרת', font(F800, 38), fill=(190, 215, 255))
    im.save(os.path.join(ROOT, name), quality=92)

build(1080, 1350, 'sharon-health-4x5.jpg')
build(1080, 1920, 'sharon-health-9x16.jpg')
