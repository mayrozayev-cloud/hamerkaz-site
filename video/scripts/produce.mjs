#!/usr/bin/env node
// Ad factory: brief → (voice-over) → render every variant × length × format → loudness → QA report.
// Usage: NODE_USE_ENV_PROXY=1 node scripts/produce.mjs briefs/<brief>.json [--variants a,b] [--lengths 15,25,30] [--formats 9x16,4x5,1x1] [--no-vo]
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { FORMATS, LENGTHS, buildProps, planScenes } from "./plan.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const PUB = path.join(ROOT, "public");
const CHROME = "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i > -1 ? args[i + 1] : d; };
const flag = (k) => args.includes(`--${k}`);
const briefPath = args.find((a) => a.endsWith(".json"));
if (!briefPath) { console.error("usage: produce.mjs briefs/x.json [--variants] [--lengths] [--formats] [--no-vo]"); process.exit(1); }
const brief = JSON.parse(fs.readFileSync(briefPath, "utf8"));
const variants = brief.variants.filter((v) => !opt("variants") || opt("variants").split(",").includes(v.id));
const lengths = opt("lengths") ? opt("lengths").split(",").map(Number) : LENGTHS;
const formats = opt("formats") ? opt("formats").split(",") : Object.keys(FORMATS);
const OUT = path.join(ROOT, "out", brief.name);
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const probe = (f, a) => execFileSync("ffprobe", ["-v", "error", ...a, f], { encoding: "utf8" }).trim();

// ---------- ElevenLabs (key is injected by the network proxy as xi-api-key; never stored here) ----------
const EL = "https://api.elevenlabs.io/v1";
async function elevenAvailable() {
  if (flag("no-vo") || !brief.voice?.id) return false;
  try { const r = await fetch(`${EL}/user`, { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY || "proxy-injected" } }); return r.ok; } catch { return false; }
}
async function tts(text) {
  const v = brief.voice;
  const key = crypto.createHash("sha1").update(JSON.stringify([text, v])).digest("hex").slice(0, 16);
  const mp3 = path.join(PUB, "vo", `${key}.mp3`), js = path.join(PUB, "vo", `${key}.json`);
  if (!fs.existsSync(mp3)) {
    const r = await fetch(`${EL}/text-to-speech/${v.id}/with-timestamps?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "content-type": "application/json", "xi-api-key": process.env.ELEVENLABS_API_KEY || "proxy-injected" },
      body: JSON.stringify({ text, model_id: v.model, language_code: "he", voice_settings: { stability: v.stability, similarity_boost: v.similarity, style: v.style } }),
    });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    fs.writeFileSync(mp3, Buffer.from(j.audio_base64, "base64"));
    fs.writeFileSync(js, JSON.stringify(j.alignment ?? j.normalized_alignment));
  }
  const al = JSON.parse(fs.readFileSync(js, "utf8"));
  // characters → words (split on whitespace)
  const words = []; let cur = null;
  al.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) { if (cur) { words.push(cur); cur = null; } return; }
    if (!cur) cur = { text: "", start: al.character_start_times_seconds[i], end: 0 };
    cur.text += ch; cur.end = al.character_end_times_seconds[i];
  });
  if (cur) words.push(cur);
  const dur = parseFloat(probe(mp3, ["-show_entries", "format=duration", "-of", "csv=p=0"]));
  return { src: path.relative(PUB, mp3), words, dur };
}

// ---------- QA ----------
function qa(file, expect) {
  const issues = [];
  const [w, h, fpsStr] = probe(file, ["-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "csv=p=0"]).split(",");
  const dur = parseFloat(probe(file, ["-show_entries", "format=duration", "-of", "csv=p=0"]));
  const hasAudio = probe(file, ["-select_streams", "a", "-show_entries", "stream=codec_name", "-of", "csv=p=0"]).length > 0;
  if (+w !== expect.w || +h !== expect.h) issues.push(`size ${w}x${h} ≠ ${expect.w}x${expect.h}`);
  if (Math.abs(dur - expect.dur) > 0.15) issues.push(`duration ${dur.toFixed(2)}s ≠ ${expect.dur}s`);
  if (!hasAudio) issues.push("no audio track");
  const loud = execFileSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).toString();
  const ebur = execFileSync("bash", ["-c", `ffmpeg -hide_banner -nostats -i "${file}" -af ebur128=peak=true -f null - 2>&1 | tail -14`], { encoding: "utf8" });
  const I = parseFloat((ebur.match(/I:\s+(-?[\d.]+) LUFS/) || [])[1]);
  const TP = parseFloat((ebur.match(/Peak:\s+(-?[\d.]+) dBFS/) || [])[1]);
  if (!(I > -17 && I < -11)) issues.push(`loudness ${I} LUFS outside −17…−11`);
  if (TP > -0.9) issues.push(`true peak ${TP} dBFS > −1`);
  const black = execFileSync("bash", ["-c", `ffmpeg -hide_banner -nostats -i "${file}" -vf blackdetect=d=0.25:pix_th=0.06 -an -f null - 2>&1 | grep -c black_start || true`], { encoding: "utf8" }).trim();
  if (+black > 0) issues.push(`${black} black segment(s) ≥0.25s`);
  void loud;
  // contact sheet
  const sheet = file.replace(/\.mp4$/, ".sheet.jpg");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-vf", `fps=6/${dur},scale=260:-1,tile=6x1:padding=6:color=white`, "-frames:v", "1", sheet]);
  return { file: path.relative(ROOT, file), w: +w, h: +h, fps: fpsStr, dur: +dur.toFixed(2), lufs: I, truePeak: TP, issues, sheet: path.relative(ROOT, sheet) };
}

function loudnorm(file) {
  const tmp = file.replace(/\.mp4$/, ".tmp.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "44100", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", tmp]);
  fs.renameSync(tmp, file);
}

// ---------- main ----------
const t0 = Date.now();
log(`brief ${brief.name}: ${variants.length} variants × ${lengths.length} lengths × ${formats.length} formats = ${variants.length * lengths.length * formats.length} videos`);
const useVo = await elevenAvailable();
log(useVo ? "voice-over: ElevenLabs ON" : "voice-over: OFF (no ElevenLabs access or voice id) → captions-led cut, estimated caption timing");
log("bundling…");
const serveUrl = await bundle({ entryPoint: path.join(ROOT, "src/index.ts"), publicDir: PUB });
const results = [];
for (const v of variants) {
  for (const len of lengths) {
    let scenes = planScenes(brief, v, len), words, vo = [];
    if (useVo) {
      words = []; let t = 0;
      for (const s of scenes) {
        if (s.vo) {
          const a = await tts(s.vo);
          if (a.dur + 0.3 > s.duration) { log(`  ! ${v.id}/${len}s ${s.id}: narration ${a.dur.toFixed(2)}s > scene ${s.duration}s → scene extended`); s.duration = +(a.dur + 0.35).toFixed(2); }
          vo.push({ src: a.src, at: +(t + 0.12).toFixed(2) });
          if (s.captions) a.words.forEach((w) => words.push({ text: w.text, start: +(t + 0.12 + w.start).toFixed(3), end: +(t + 0.12 + w.end).toFixed(3) }));
        }
        t += s.duration;
      }
    }
    for (const f of formats) {
      const props = buildProps(brief, v, len, f, { scenes, words, vo: useVo ? vo : undefined });
      const file = path.join(OUT, v.id, `${brief.name}_${v.id}_${len}s_${f}.mp4`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const comp = await selectComposition({ serveUrl, id: "AdVideo", inputProps: props, browserExecutable: CHROME });
      const r0 = Date.now();
      await renderMedia({ composition: comp, serveUrl, codec: "h264", crf: 18, imageFormat: "jpeg", jpegQuality: 92, audioCodec: "aac", outputLocation: file, inputProps: props, browserExecutable: CHROME, concurrency: 4 });
      loudnorm(file);
      const q = qa(file, { w: props.width, h: props.height, dur: scenes.reduce((a, s) => a + s.duration, 0) });
      results.push({ variant: v.id, length: len, format: f, renderSec: +((Date.now() - r0) / 1000).toFixed(1), ...q });
      log(`  ${q.issues.length ? "✗" : "✓"} ${path.basename(file)}  ${q.dur}s  ${q.lufs} LUFS  ${((Date.now() - r0) / 1000).toFixed(0)}s${q.issues.length ? "  → " + q.issues.join("; ") : ""}`);
    }
  }
}
const report = { brief: brief.name, voiceOver: useVo, minutes: +((Date.now() - t0) / 60000).toFixed(1), results };
fs.writeFileSync(path.join(OUT, "qa-report.json"), JSON.stringify(report, null, 2));
const ok = results.filter((r) => !r.issues.length).length;
log(`done: ${ok}/${results.length} passed QA in ${report.minutes} min → ${path.relative(ROOT, OUT)}/qa-report.json`);
process.exit(ok === results.length ? 0 : 2);
