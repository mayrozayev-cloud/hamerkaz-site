# Winter edit of the owner's real wall-unit cleaning clip, with the current
# offer: 149 ₪ per unit when ordering 2 units or more.
# Usage: python3 build_winter149_video.py <raw_clip.mp4> <out_dir>
# Produces 9:16 (stories/reels) and 4:5 (feed) versions.
import os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE
TMP = os.path.join(OUT, 'tmp-winter149'); os.makedirs(TMP, exist_ok=True)
F900 = os.path.expanduser('~/.claude/skills/hebrew-video-ads/fonts/heebo-900-merged.ttf')
NAVY = (10, 42, 98); YEL = (255, 206, 60); WARM = (214, 84, 28); WHITE = (255, 255, 255)

CUES = [
    (0.0, 3.2, 'מדליקים חימום?\nרגע לפני, תנקו את המזגן', WARM, WHITE),
    (3.2, 7.0, 'כל הקיץ הוא אסף אבק ולכלוך', NAVY, WHITE),
    (7.0, 11.0, 'בחורף החלונות סגורים\nואתם נושמים את זה', NAVY, WHITE),
    (11.0, 15.7, 'הטבת חורף: 149 ₪ ליחידה\nבהזמנת 2 מזגנים ומעלה', NAVY, YEL),
]
END_SECONDS = 3.0
FORMATS = {
    # name: (W, H, crop_y on the 1080x1920 source, banner_y, end card)
    '9x16': (1080, 1920, 0, 150, os.path.join(HERE, 'wall149-heat-9x16.jpg')),
    '4x5': (1080, 1350, 285, 60, os.path.join(HERE, 'wall149-heat-4x5.jpg')),
}

def font(s): return ImageFont.truetype(F900, s, layout_engine=ImageFont.Layout.RAQM)

def banner(text, path, W, H, y, bg, fg, size=68):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); f = font(size)
    lines = text.split('\n'); lh = int(size * 1.25)
    ws = [d.textlength(l, font=f, direction='rtl') for l in lines]
    bw = int(max(ws)) + 90; bh = lh * len(lines) + 56; x0 = (W - bw) // 2
    d.rounded_rectangle((x0, y, x0 + bw, y + bh), radius=34, fill=bg + (238,))
    for i, l in enumerate(lines):
        d.text(((W - ws[i]) / 2, y + 24 + i * lh), l, font=f, fill=fg, direction='rtl')
    im.save(path)

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr[-1500:]

for tag, (W, H, cy, by, card) in FORMATS.items():
    end = os.path.join(TMP, f'end-{tag}.mp4')
    run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-t', str(END_SECONDS), '-i', card,
         '-f', 'lavfi', '-t', str(END_SECONDS), '-i', 'anullsrc=r=44100:cl=stereo',
         '-vf', f'scale={W}:{H},fps=30,format=yuv420p,fade=t=in:d=0.25',
         '-c:v', 'libx264', '-crf', '20', '-c:a', 'aac', '-shortest', end])
    inputs = ['-i', RAW]
    chain = f'[0:v]fps=30,scale=1080:1920,setsar=1,crop={W}:{H}:0:{cy}[b0]'; last = 'b0'
    for i, (s, e, t, bg, fg) in enumerate(CUES):
        p = os.path.join(TMP, f'{tag}-{i}.png'); banner(t, p, W, H, by, bg, fg); inputs += ['-i', p]
        chain += f";[{last}][{i+1}:v]overlay=0:0:enable='between(t,{s},{e})'[b{i+1}]"; last = f'b{i+1}'
    body = os.path.join(TMP, f'body-{tag}.mp4')
    run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', chain, '-map', f'[{last}]', '-map', '0:a',
         '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p',
         '-c:a', 'aac', '-ar', '44100', '-ac', '2', body])
    out = os.path.join(OUT, f'wall149-winter-video-{tag}.mp4')
    run(['ffmpeg', '-v', 'error', '-y', '-i', body, '-i', end, '-filter_complex',
         '[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]', '-map', '[v]', '-map', '[a]',
         '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p',
         '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out])
    print(out)
