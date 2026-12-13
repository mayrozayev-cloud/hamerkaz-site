"""Replace 'התקנה' wording on user-supplied ads with cleaning wording. Nothing else changed."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os
ROOT = os.path.dirname(os.path.abspath(__file__))
F800 = os.path.expanduser('~/.claude/skills/hebrew-video-ads/fonts/heebo-800-merged.ttf')
F900 = os.path.expanduser('~/.claude/skills/hebrew-video-ads/fonts/heebo-900-merged.ttf')

def erase(im, box, right_x=None):
    """Fill box row by row, interpolating between the pixels just outside its left and right edges."""
    x0, y0, x1, y1 = box
    px = im.load()
    for y in range(y0, y1):
        l = px[x0 - 3, y]; r = px[right_x or x1 + 3, y]
        for x in range(x0, x1):
            t = (x - x0) / (x1 - x0)
            px[x, y] = tuple(int(l[i] * (1 - t) + r[i] * t) for i in range(3))
    patch = im.crop(box).filter(ImageFilter.GaussianBlur(2))
    im.paste(patch, box[:2])

def write(im, xy, s, path, size, fill, anchor):
    f = ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)
    ImageDraw.Draw(im).text(xy, s, font=f, fill=fill, anchor=anchor, direction='rtl', language='he')

def job(src, out, edits):
    im = Image.open(os.path.join(ROOT, 'src', src)).convert('RGB')
    for box, lines, *opt in edits:
        erase(im, box, *opt)
        for (xy, s, path, size, fill, anchor) in lines:
            write(im, xy, s, path, size, fill, anchor)
    im.save(os.path.join(ROOT, out), quality=93)

NAVY = (16, 34, 78); BLACK = (20, 20, 24)
# ad1: "התקנה מהירה" -> "ניקוי מהיר"
job('ad1.png', 'ad1-fixed.jpg', [((340, 1008, 585, 1054),
    [((462, 1031), 'ניקוי מהיר', F900, 36, NAVY, 'mm')])])
# ad2: "התקנה / מקצועית" -> "ניקוי / מקצועי"
job('ad2.png', 'ad2-fixed.jpg', [((1084, 938, 1229, 1022),
    [((1226, 961), 'ניקוי', F900, 37, BLACK, 'rm'), ((1226, 999), 'מקצועי', F900, 37, BLACK, 'rm')], 1268)])
# ad3: "התקנה וניקוי מקצועי" -> "ניקוי וחיטוי מקצועי"
job('ad3.png', 'ad3-fixed.jpg', [((808, 928, 1062, 966),
    [((1058, 947), 'ניקוי וחיטוי מקצועי', F800, 30, NAVY, 'rm')])])
