# Graphic ads for the wall-unit (split AC) cleaning campaign. Pure graphics, no stock photos.
# Run: python3 assets/ads/wall/build_wall.py  -> writes PNGs next to this file.
import os, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
F900 = '/tmp/claude-0/ads/heebo-900-merged.ttf'
F800 = '/tmp/claude-0/ads/heebo-800-merged.ttf'
LOGO = os.path.join(HERE, '..', '..', 'brand', 'logo-transparent.png')

NAVY = (10, 42, 98); NAVY2 = (6, 26, 64); TURQ = (44, 195, 181); INK = (6, 47, 44)
WHITE = (255, 255, 255); ICE = (226, 240, 250); WARM = (255, 122, 47); YEL = (255, 206, 60)
VAT_NOTE = 'המחיר כולל מע״מ'   # confirm with owner before publishing

def font(p, s): return ImageFont.truetype(p, s, layout_engine=ImageFont.Layout.RAQM)

def ctext(d, W, y, t, size, fill, fp=F900):
    f = font(fp, size); w = d.textlength(t, font=f, direction='rtl')
    d.text(((W - w) / 2, y), t, font=f, fill=fill, direction='rtl'); return w

def gradient(W, H, top, bottom):
    im = Image.new('RGB', (W, H), top); px = im.load()
    for y in range(H):
        k = y / (H - 1); c = tuple(int(top[i] + (bottom[i] - top[i]) * k) for i in range(3))
        for x in range(W): px[x, y] = c
    return im

def wall_unit(W, cx, cy, scale=1.0, mode='dust'):
    """Return an RGBA layer with a stylised wall AC and airflow (dust grey or warm)."""
    L = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
    w, h = int(700 * scale), int(200 * scale); x0, y0 = cx - w // 2, cy - h // 2
    sh = Image.new('RGBA', L.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle((x0 + 10, y0 + 24, x0 + w + 10, y0 + h + 24), radius=int(46 * scale), fill=(0, 0, 0, 110))
    L.alpha_composite(sh.filter(ImageFilter.GaussianBlur(22)))
    d.rounded_rectangle((x0, y0, x0 + w, y0 + h), radius=int(46 * scale), fill=(250, 252, 255, 255))
    d.rounded_rectangle((x0, y0 + h - int(62 * scale), x0 + w, y0 + h), radius=int(46 * scale), fill=(222, 230, 240, 255))
    d.rectangle((x0, y0 + h - int(62 * scale), x0 + w, y0 + h - int(40 * scale)), fill=(222, 230, 240, 255))
    d.rounded_rectangle((x0 + int(60 * scale), y0 + h - int(40 * scale), x0 + w - int(60 * scale), y0 + h - int(18 * scale)), radius=10, fill=(40, 52, 70, 255))
    for i in range(6):
        yy = y0 + h - int(36 * scale) + i * int(3 * scale)
        d.line((x0 + int(70 * scale), yy, x0 + w - int(70 * scale), yy), fill=(70, 84, 104, 255), width=1)
    d.ellipse((x0 + w - int(70 * scale), y0 + int(40 * scale), x0 + w - int(56 * scale), y0 + int(54 * scale)), fill=TURQ + (255,) if mode == 'dust' else WARM + (255,))
    rnd = random.Random(7)
    top = y0 + h
    if mode == 'dust':
        for i in range(260):
            t = rnd.random(); spread = 60 + t * 520
            x = cx + (rnd.random() - 0.5) * spread * 1.6; y = top + 20 + t * 520
            r = rnd.uniform(2.5, 7.5) * (1.1 - t * 0.5); a = int(210 * (1 - t) + 30)
            g = rnd.randint(95, 150)
            d.ellipse((x - r, y - r, x + r, y + r), fill=(g, g - 6, g - 14, a))
    else:
        for k in range(5):
            pts = []
            for s in range(60):
                t = s / 59; y = top + 30 + t * 430
                x = cx + (k - 2) * 120 * (0.6 + t) + math.sin(t * 7 + k) * 26
                pts.append((x, y))
            col = WARM if k % 2 == 0 else YEL
            for j in range(len(pts) - 1):
                a = int(230 * (1 - j / len(pts)))
                d.line((pts[j], pts[j + 1]), fill=col + (a,), width=10)
    return L

def logo_badge(im, x, y, w=210):
    lg = Image.open(LOGO).convert('RGBA'); lg = lg.resize((w, int(lg.height * w / lg.width)))
    pad = 18; card = Image.new('RGBA', (lg.width + pad * 2, lg.height + pad * 2), (255, 255, 255, 255))
    m = Image.new('L', card.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, card.width, card.height), 28, fill=255)
    card.paste(lg, (pad, pad), lg); im.paste(card, (x, y), m)

def price_card(im, d, W, y, accent=YEL):
    cw, ch = 840, 300; x0 = (W - cw) // 2
    d.rounded_rectangle((x0, y, x0 + cw, y + ch), radius=46, fill=WHITE)
    ctext(d, W, y + 24, 'החל מ-', 50, NAVY, F800)
    f = font(F900, 150); t = '169'; tw = d.textlength(t, font=f)
    fs = font(F800, 84); sh = '₪'; sw = d.textlength(sh, font=fs)
    f2 = font(F800, 60); u = 'למזגן'; uw = d.textlength(u, font=f2, direction='rtl')
    total = sw + 8 + tw + 28 + uw; sx = (W - total) / 2
    d.text((sx + uw + 28, y + 108), sh, font=fs, fill=NAVY)
    d.text((sx + uw + 28 + sw + 8, y + 58), t, font=f, fill=NAVY)
    d.text((sx, y + 132), u, font=f2, fill=NAVY, direction='rtl')
    d.rounded_rectangle((x0 + 120, y + ch - 66, x0 + cw - 120, y + ch - 14), radius=26, fill=accent)
    ctext(d, W, y + ch - 62, 'בהזמנת 2 מזגנים ומעלה', 36, NAVY2, F900)

def cta(d, W, y, text='שלחו הודעה בוואטסאפ'):
    f = font(F900, 56); w = d.textlength(text, font=f, direction='rtl')
    d.rounded_rectangle(((W - w) / 2 - 60, y, (W + w) / 2 + 60, y + 112), radius=56, fill=TURQ)
    d.text(((W - w) / 2, y + 20), text, font=f, fill=INK, direction='rtl')

def bullets(d, W, y, items, size=44, color=WHITE):
    for i, t in enumerate(items):
        ctext(d, W, y + i * (size + 22), '✓  ' + t if False else t, size, color, F800)

def footer(d, W, H):
    ctext(d, W, H - 92, 'מקריית גת עד חדרה, כולל ירושלים · ' + VAT_NOTE, 30, (186, 210, 236), F800)

def make(kind, W, H):
    tall = H > 1500
    if kind == 'heat':
        im = gradient(W, H, (52, 20, 10), (12, 22, 52)).convert('RGBA')
    else:
        im = gradient(W, H, NAVY, NAVY2).convert('RGBA')
    d = ImageDraw.Draw(im)
    y = 170 if tall else 95
    logo_badge(im, (W - 168) // 2, 40 if tall else 26, 132)
    if kind == 'heat':
        ctext(d, W, y + (170 if tall else 150), 'מדליקים חימום במזגן?', 82, WHITE)
        ctext(d, W, y + (275 if tall else 250), 'רגע לפני, תבדקו מה יוצא ממנו', 52, YEL, F800)
        ux, uy = W // 2, y + (520 if tall else 440)
        im.alpha_composite(wall_unit(W, ux, uy, 0.95, 'dust').crop((0, 0, W, H)) if W == H else wall_unit(max(W, H), ux, uy, 0.95, 'dust').crop((0, 0, W, H)))
        d = ImageDraw.Draw(im)
        py = H - (720 if tall else 560)
        ctext(d, W, py - 90, 'ניקוי וחיטוי יסודי למזגנים עיליים', 46, WHITE, F800)
        price_card(im, d, W, py)
    elif kind == 'price':
        ctext(d, W, y + (170 if tall else 150), 'ניקוי מזגנים עיליים', 86, WHITE)
        ctext(d, W, y + (280 if tall else 255), 'ניקוי + חיטוי · מחיר סגור מראש', 48, TURQ, F800)
        py = y + (420 if tall else 370)
        price_card(im, d, W, py, YEL)
        ux, uy = W // 2, py + (560 if tall else 460)
        im.alpha_composite(wall_unit(max(W, H), ux, uy, 0.85, 'dust').crop((0, 0, W, H)))
        d = ImageDraw.Draw(im)
    else:  # question
        ctext(d, W, y + (190 if tall else 160), 'מתי ניקיתם את', 84, WHITE)
        ctext(d, W, y + (295 if tall else 262), 'המזגן לאחרונה?', 96, YEL)
        ux, uy = W // 2, y + (580 if tall else 505)
        im.alpha_composite(wall_unit(max(W, H), ux, uy, 0.9, 'dust').crop((0, 0, W, H)))
        d = ImageDraw.Draw(im)
        py = H - (720 if tall else 560)
        ctext(d, W, py - 90, 'אם התשובה היא "לא זוכר", הגיע הזמן', 44, WHITE, F800)
        price_card(im, d, W, py)
    cta(d, W, H - (300 if tall else 250))
    footer(d, W, H)
    return im.convert('RGB')

if __name__ == '__main__':
    for kind in ('heat', 'price', 'question'):
        for (W, H, tag) in ((1080, 1350, 'feed'), (1080, 1920, 'story')):
            p = os.path.join(HERE, f'wall-{kind}-{tag}.png'); make(kind, W, H).save(p, optimize=True); print(p)
