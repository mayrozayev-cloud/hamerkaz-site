// Turns a brief into AdProps for one variant × length × format.
// Story arc for every cut: hook (0–3s) → problem → process/proof → benefits → offer → CTA.

export const FORMATS = { "9x16": [1080, 1920], "4x5": [1080, 1350], "1x1": [1080, 1080] };
export const LENGTHS = [15, 25, 30];

/** Scene templates per length. Durations sum exactly to the length. */
const TEMPLATES = {
  15: [["hook", 2.6], ["problem", 3.2], ["process", 3.2], ["price", 3.0], ["cta", 3.0]],
  25: [["hook", 3.0], ["problem", 3.6], ["process", 3.8], ["proof", 3.6], ["benefits", 4.6], ["price", 3.6], ["cta", 2.8]],
  30: [["hook", 3.0], ["problem", 3.8], ["process", 3.8], ["process2", 3.4], ["proof", 3.8], ["benefits", 5.0], ["price", 3.8], ["cta", 3.4]],
};

export function planScenes(brief, variant, length) {
  const F = brief.footage, L = variant.lines;
  const out = [];
  for (const [role, dur] of TEMPLATES[length]) {
    const id = `${role}`;
    switch (role) {
      case "hook": out.push({ id, kind: "hook", duration: dur, headline: variant.hook.headline, sub: variant.hook.sub, tone: "warm" }); break;
      case "problem": out.push({ id, kind: "footage", duration: dur, clip: F.problem, motion: "push", captions: true, vo: L.problem }); break;
      case "process": out.push({ id, kind: "footage", duration: dur, clip: F.wash, motion: "punch", captions: true, vo: L.process, sfxIn: "sfx/spray.wav" }); break;
      case "process2": out.push({ id, kind: "footage", duration: dur, clip: F.open, motion: "pan", captions: true }); break;
      case "proof":
        if (brief.beforeAfter) out.push({ id, kind: "beforeAfter", duration: dur, before: brief.beforeAfter.before, after: brief.beforeAfter.after, captions: true, vo: L.proof });
        else out.push({ id, kind: "split", duration: dur, a: F.filter, b: F.spray, captions: true, vo: L.proof, sfxIn: "sfx/sparkle.wav" });
        break;
      case "benefits": out.push({ id, kind: "benefits", duration: dur, title: "למה אצלנו", items: brief.benefits.slice(0, length >= 30 ? 4 : 3), footage: F.talk, vo: L.benefits }); break;
      case "price": out.push({ id, kind: "price", duration: dur, title: brief.offer.title, from: brief.offer.from, amount: brief.offer.amount, currency: brief.offer.currency, unit: brief.offer.unit, note: brief.offer.note, vo: L.price }); break;
      case "cta": out.push({ id, kind: "cta", duration: dur, title: brief.cta.title, button: brief.cta.button, footer: brief.area, vo: L.cta }); break;
    }
  }
  // 15s cut: fold the hook line into captions of the first footage scene only (keeps it tight)
  return out;
}

/** Caption words without narration: spread each scene's line across the scene, weighted by word length. */
export function estimateWords(scenes) {
  const words = [];
  let t = 0;
  for (const s of scenes) {
    if (s.captions && s.vo) {
      const toks = s.vo.split(/\s+/).filter(Boolean);
      const a = t + 0.25, b = t + s.duration - 0.35;
      const weights = toks.map((w) => 0.35 + w.length * 0.09);
      const sum = weights.reduce((x, y) => x + y, 0);
      let c = a;
      toks.forEach((w, i) => { const d = ((b - a) * weights[i]) / sum; words.push({ text: w, start: +c.toFixed(3), end: +(c + d * 0.92).toFixed(3) }); c += d; });
    }
    t += s.duration;
  }
  return words;
}

export function buildProps(brief, variant, length, format, extra = {}) {
  const [width, height] = FORMATS[format];
  const scenes = extra.scenes ?? planScenes(brief, variant, length);
  return {
    brand: brief.brand, width, height, fps: 30, scenes,
    highlights: brief.highlights,
    words: extra.words ?? estimateWords(scenes),
    vo: extra.vo ?? [],
    music: brief.music, musicVolume: extra.vo?.length ? 0.32 : 0.42,
  };
}
