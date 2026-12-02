// Render a GSAP-animated HTML page to MP4, frame by frame (deterministic, no dropped frames).
// The page must define a PAUSED GSAP timeline on window.tl (its duration sets the video length).
// Usage: node render_html_video.mjs page.html out.mp4 [--w 1080 --h 1920 --fps 30 --audio track.mp3]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // preinstalled globally (CJS resolution)
import { spawn } from 'node:child_process';
import path from 'node:path';

const args = process.argv.slice(2);
const [input, output] = args;
const opt = (k, d) => { const i = args.indexOf('--' + k); return i > -1 ? args[i + 1] : d; };
const W = +opt('w', 1080), H = +opt('h', 1920), FPS = +opt('fps', 30), AUDIO = opt('audio', null);
if (!input || !output) { console.error('usage: render_html_video.mjs page.html out.mp4 [--w --h --fps --audio]'); process.exit(1); }

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await page.goto('file://' + path.resolve(input));
await page.evaluate(() => document.fonts.ready);
for (let i = 0; i < 50 && !(await page.evaluate(() => !!(window.tl && window.tl.duration))); i++) await new Promise((r) => setTimeout(r, 100));
const dur = await page.evaluate(() => { window.tl.pause(0); return window.tl.duration(); });
const frames = Math.round(dur * FPS);

const ff = ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-'];
if (AUDIO) ff.push('-i', AUDIO, '-shortest', '-c:a', 'aac', '-b:a', '128k');
ff.push('-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output);
const enc = spawn('ffmpeg', ff, { stdio: ['pipe', 'inherit', 'inherit'] });

for (let f = 0; f < frames; f++) {
  await page.evaluate((t) => { window.tl.seek(t, false); }, f / FPS);
  const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
  if (!enc.stdin.write(buf)) await new Promise((r) => enc.stdin.once('drain', r));
}
enc.stdin.end();
await new Promise((r, j) => enc.on('close', (c) => (c === 0 ? r() : j(new Error('ffmpeg exit ' + c)))));
await browser.close();
console.log(`${output}  ${frames} frames, ${dur.toFixed(2)}s @${FPS}fps ${W}x${H}`);
