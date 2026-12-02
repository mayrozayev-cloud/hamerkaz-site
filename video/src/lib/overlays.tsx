// Global overlays: dynamic RTL captions synced to word timings, progress bar, logo bug, audio mix.
import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand, useLayout } from "./kit";
import type { Scene, Word } from "./types";

/** Word-level captions in pages of ≤4 words. Active word grows and lights up; keywords pop in the highlight colour. */
export const Captions: React.FC<{ words: Word[]; highlights: string[]; activeRanges: [number, number][] }> = ({ words, highlights, activeRanges }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();
  const L = useLayout();
  const t = frame / fps;
  if (!activeRanges.some(([a, b]) => t >= a && t < b)) return null;
  // group into pages: break on punctuation or every 4 words
  const pages: Word[][] = [];
  let cur: Word[] = [];
  words.forEach((w) => { cur.push(w); if (cur.length === 4 || /[.!?,]$/.test(w.text)) { pages.push(cur); cur = []; } });
  if (cur.length) pages.push(cur);
  const page = pages.find((p) => t >= p[0].start - 0.05 && t < p[p.length - 1].end + 0.25);
  if (!page) return null;
  const pageIn = spring({ frame: frame - Math.round(page[0].start * fps), fps, config: { damping: 16, stiffness: 200 } });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: L.bottom + (L.tall ? 120 : 40) * L.u, pointerEvents: "none" }}>
      <div dir="rtl" lang="he" style={{ maxWidth: L.w - L.side * 2, display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", columnGap: "0.5em", rowGap: "0.08em", fontFamily: brand.font.family, fontWeight: 900, fontSize: (L.tall ? 78 : 66) * L.u, lineHeight: 1.18, transform: `scale(${0.9 + pageIn * 0.1})`, opacity: pageIn }}>
        {page.map((w, i) => {
          const active = t >= w.start && t < w.end + 0.08;
          const said = t >= w.start;
          const key = highlights.some((h) => w.text.replace(/[?!.,״"]/g, "").includes(h));
          const pop = spring({ frame: frame - Math.round(w.start * fps), fps, config: { damping: 10, stiffness: 260 } });
          const color = key && said ? brand.colors.highlight : "#fff";
          return (
            <span key={i} style={{ display: "inline-block", color, opacity: said ? 1 : 0.55, transform: `scale(${active ? 1 + 0.06 * pop : 1}) translateY(${active ? -6 * pop * L.u : 0}px)`, WebkitTextStroke: `${6 * L.u}px ${brand.colors.deep}`, paintOrder: "stroke fill", textShadow: "0 8px 24px rgba(0,0,0,.55)", background: key && active ? `${brand.colors.deep}cc` : "transparent", borderRadius: 18 * L.u, padding: key && active ? `0 ${12 * L.u}px` : 0 }}>
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const ProgressBar: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const brand = useBrand();
  const L = useLayout();
  return <div style={{ position: "absolute", left: 0, top: 0, height: 8 * L.u, width: `${(frame / durationInFrames) * 100}%`, background: brand.colors.accent, boxShadow: `0 0 12px ${brand.colors.accent}` }} />;
};

export const LogoBug: React.FC<{ hideFrom: number }> = ({ hideFrom }) => {
  const frame = useCurrentFrame();
  const brand = useBrand();
  const L = useLayout();
  const o = interpolate(frame, [20, 30, hideFrom - 8, hideFrom], [0, 0.95, 0.95, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <Img src={staticFile(brand.logo)} style={{ position: "absolute", top: 30 * L.u, left: 30 * L.u, width: 110 * L.u, padding: 12 * L.u, borderRadius: 22 * L.u, background: "rgba(255,255,255,.92)", opacity: o }} />;
};

/** Music bed (ducked under narration), narration, and per-scene SFX cues. */
export const AudioMix: React.FC<{ scenes: Scene[]; starts: number[]; vo?: { src: string; at: number }[]; music?: string; musicVolume?: number }> = ({ scenes, starts, vo, music, musicVolume = 0.32 }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const bedLevel = vo && vo.length ? musicVolume * 0.45 : musicVolume;
  return (
    <>
      {music ? <Audio src={staticFile(music)} volume={(f) => interpolate(f, [0, 10, durationInFrames - 20, durationInFrames], [0, bedLevel, bedLevel, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} /> : null}
      {(vo ?? []).map((c, k) => <Sequence key={`vo${k}`} from={Math.round(c.at * fps)}><Audio src={staticFile(c.src)} volume={1} /></Sequence>)}
      {scenes.map((s, i) => {
        const cues: { src: string; at: number; vol: number }[] = [];
        if (i > 0) cues.push({ src: "sfx/whoosh.wav", at: starts[i] - 4, vol: 0.55 });
        if (s.kind === "price") cues.push({ src: "sfx/riser.wav", at: starts[i] - 30, vol: 0.4 }, { src: "sfx/impact.wav", at: starts[i] + 30, vol: 0.8 });
        if (s.kind === "benefits") s.items.forEach((_, k) => cues.push({ src: "sfx/click.wav", at: starts[i] + 8 + k * Math.max(6, Math.floor((s.duration * fps * 0.55) / s.items.length)), vol: 0.6 }));
        if (s.kind === "cta") cues.push({ src: "sfx/impact.wav", at: starts[i] + 2, vol: 0.55 }, { src: "sfx/sparkle.wav", at: starts[i] + 16, vol: 0.5 });
        if (s.kind === "hook") cues.push({ src: "sfx/impact.wav", at: starts[i] + 1, vol: 0.5 });
        if (s.sfxIn) cues.push({ src: s.sfxIn, at: starts[i] + 3, vol: 0.5 });
        return cues.filter((c) => c.at >= 0).map((c, k) => (
          <Sequence key={`${i}-${k}`} from={c.at}><Audio src={staticFile(c.src)} volume={c.vol} /></Sequence>
        ));
      })}
    </>
  );
};
