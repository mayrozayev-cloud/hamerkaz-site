# Winter-angle edits of the owner's real wall-unit cleaning videos:
# timed top banners (winter benefits) + the branded price end card.
# Inputs: raw clips copied to SRC, end card PNG from build_wall.py.
import os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.getcwd()  # outputs + end card (wall-price-story.png) are read/written here
SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/wallvid'
TMP = os.path.join(SRC, 'tmp'); os.makedirs(TMP, exist_ok=True)
F900 = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fonts', 'heebo-900-merged.ttf')
NAVY = (10, 42, 98); YEL = (255, 206, 60); WARM = (214, 84, 28); WHITE = (255, 255, 255)

def font(s): return ImageFont.truetype(F900, s, layout_engine=ImageFont.Layout.RAQM)

def banner(text, path, bg=NAVY, fg=WHITE, size=70, y=150):
    im = Image.new('RGBA', (1080, 1920), (0, 0, 0, 0)); d = ImageDraw.Draw(im); f = font(size)
    lines = text.split('\n'); lh = int(size * 1.25)
    ws = [d.textlength(l, font=f, direction='rtl') for l in lines]
    W = int(max(ws)) + 90; H = lh * len(lines) + 56; x0 = (1080 - W) // 2
    d.rounded_rectangle((x0, y, x0 + W, y + H), radius=34, fill=bg + (238,))
    for i, l in enumerate(lines):
        d.text(((1080 - ws[i]) / 2, y + 24 + i * lh), l, font=f, fill=fg, direction='rtl')
    im.save(path)

EDITS = {
    # name: (source clip, [(start, end, text, bg, fg)])
    'winter-heat': ('v2.mp4', [
        (0.0, 3.2, 'מדליקים חימום?\nרגע לפני, תבדקו את המזגן', WARM, WHITE),
        (3.2, 7.0, 'כל הקיץ הוא אסף אבק ולכלוך', NAVY, WHITE),
        (7.0, 11.0, 'בחורף החלונות סגורים\nואתם נושמים את זה', NAVY, WHITE),
        (11.0, 15.7, 'ניקוי + חיטוי יסודי', NAVY, YEL),
    ]),
    'winter-noqueue': ('v1.mp4', [
        (0.0, 3.2, 'בקיץ מחכים שבועות לטכנאי', NAVY, WHITE),
        (3.2, 7.0, 'עכשיו? מועד כבר השבוע', WARM, WHITE),
        (7.0, 11.0, 'בלי ריח מעופש בהדלקה', NAVY, WHITE),
        (11.0, 15.7, 'ומוכנים לקיץ מראש', NAVY, YEL),
    ]),
}

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr[-1500:]

end = os.path.join(TMP, 'end.mp4')
run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-t', '2.8', '-i', os.path.join(HERE, 'wall-price-story.png'),
     '-f', 'lavfi', '-t', '2.8', '-i', 'anullsrc=r=44100:cl=stereo',
     '-vf', 'fps=30,format=yuv420p,fade=t=in:d=0.25', '-c:v', 'libx264', '-crf', '20', '-c:a', 'aac', '-shortest', end])

for name, (clip, cues) in EDITS.items():
    inputs = ['-i', os.path.join(SRC, clip)]; chain = '[0:v]fps=30,scale=1080:1920,setsar=1[b0]'; last = 'b0'
    for i, (s, e, t, bg, fg) in enumerate(cues):
        p = os.path.join(TMP, f'{name}-{i}.png'); banner(t, p, bg, fg); inputs += ['-i', p]
        chain += f';[{last}][{i+1}:v]overlay=0:0:enable=\'between(t,{s},{e})\'[b{i+1}]'; last = f'b{i+1}'
    body = os.path.join(TMP, f'{name}-body.mp4')
    run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', chain, '-map', f'[{last}]', '-map', '0:a',
         '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '44100', '-ac', '2', body])
    out = os.path.join(HERE, f'wall-video-{name}.mp4')
    run(['ffmpeg', '-v', 'error', '-y', '-i', body, '-i', end, '-filter_complex',
         '[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]', '-map', '[v]', '-map', '[a]',
         '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k',
         '-movflags', '+faststart', out])
    print(out)
