// Scene templates. Each one adapts to 9:16, 4:5 and 1:1 through useLayout().
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { EASE_OUT, Flash, KineticText, SceneShell, TitleBar, useBrand, useLayout, useSpring } from "./kit";
import type { BeforeAfterScene, BenefitsScene, Clip, CtaScene, FootageScene, HookScene, PriceScene, SplitScene } from "./types";

/** Footage (video or still) with camera motion: slow push, lateral pan, or punch-in cut at mid-point. */
export const Media: React.FC<{ clip: Clip; motion?: "push" | "pan" | "punch"; dim?: number }> = ({ clip, motion = "push", dim = 0 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const p = frame / durationInFrames;
  let scale = 1.04 + 0.12 * p;
  let x = 0;
  if (motion === "pan") { scale = 1.16; x = interpolate(p, [0, 1], [40, -40]); }
  if (motion === "punch") scale = frame < durationInFrames / 2 ? 1.04 + 0.04 * p : 1.32 + 0.06 * p;
  const z = clip.zoom ?? 1;
  const style: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover", transformOrigin: `50% ${(clip.originY ?? 0.5) * 100}%`, transform: `translateX(${x}px) scale(${scale * z})` };
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {clip.image ? <Img src={staticFile(clip.src)} style={style} /> : <OffthreadVideo src={staticFile(clip.src)} trimBefore={Math.round(clip.from * fps)} muted style={style} />}
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(0,0,0,${0.45 + dim}) 0%, rgba(0,0,0,${dim}) 32%, rgba(0,0,0,${dim}) 62%, rgba(0,0,0,${0.55 + dim}) 100%)` }} />
      {motion === "punch" ? <Flash at={Math.round(durationInFrames / 2)} /> : null}
    </AbsoluteFill>
  );
};

export const Hook: React.FC<{ s: HookScene; highlights: string[] }> = ({ s, highlights }) => {
  const brand = useBrand();
  const L = useLayout();
  const frame = useCurrentFrame();
  const glow = interpolate(frame, [0, 40], [0.2, 0.65], { extrapolateRight: "clamp" });
  const warm = s.tone !== "cool";
  return (
    <SceneShell inFrames={4}>
      {s.footage ? <Media clip={s.footage} motion="push" dim={0.25} /> : (
        <AbsoluteFill style={{ background: `radial-gradient(90% 60% at 50% 42%, ${warm ? brand.colors.warm : brand.colors.accent}${Math.round(glow * 255).toString(16).padStart(2, "0")} 0%, ${brand.colors.deep} 72%)` }} />
      )}
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: `0 ${L.side}px` }}>
        <KineticText text={s.headline} size={(L.tall ? 128 : 112) * L.u} highlight={highlights} delay={2} />
        {s.sub ? <div style={{ height: 34 * L.u }} /> : null}
        {s.sub ? <KineticText text={s.sub} size={(L.tall ? 60 : 54) * L.u} weight={800} color={brand.colors.highlight} delay={14} stagger={2} /> : null}
      </AbsoluteFill>
    </SceneShell>
  );
};

export const Footage: React.FC<{ s: FootageScene }> = ({ s }) => (
  <SceneShell>
    <Media clip={s.clip} motion={s.motion} />
    {s.title ? <TitleBar text={s.title} /> : null}
  </SceneShell>
);

export const Split: React.FC<{ s: SplitScene }> = ({ s }) => {
  const a = useSpring(2, 16);
  const b = useSpring(8, 16);
  const L = useLayout();
  return (
    <SceneShell bg="#000">
      <AbsoluteFill style={{ clipPath: `inset(0 0 ${50 + (1 - a) * 50}% 0)` }}><Media clip={s.a} motion="pan" /></AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `inset(${50 + (1 - b) * 50}% 0 0 0)` }}><Media clip={s.b} motion="push" /></AbsoluteFill>
      <div style={{ position: "absolute", top: L.h / 2 - 4 * L.u, left: 0, right: 0, height: 8 * L.u, background: "#fff", transform: `scaleX(${b})` }} />
      {s.title ? <TitleBar text={s.title} /> : null}
    </SceneShell>
  );
};

export const BeforeAfter: React.FC<{ s: BeforeAfterScene }> = ({ s }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const brand = useBrand();
  const L = useLayout();
  const p = interpolate(frame, [durationInFrames * 0.25, durationInFrames * 0.75], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_OUT });
  const tag = (t: string, side: "left" | "right", bg: string) => (
    <div style={{ position: "absolute", bottom: L.bottom, [side]: L.side, fontFamily: brand.font.family, fontWeight: 900, fontSize: 52 * L.u, color: "#fff", background: bg, padding: `${10 * L.u}px ${30 * L.u}px`, borderRadius: 30 * L.u }}>{t}</div>
  );
  return (
    <SceneShell bg="#000">
      <Media clip={{ src: s.before, from: 0, image: true }} motion="push" />
      <AbsoluteFill style={{ clipPath: `inset(0 0 0 ${100 - p * 100}%)` }}><Media clip={{ src: s.after, from: 0, image: true }} motion="push" /></AbsoluteFill>
      <div style={{ position: "absolute", top: 0, bottom: 0, left: `${100 - p * 100}%`, width: 8 * L.u, background: "#fff", boxShadow: "0 0 30px rgba(255,255,255,.8)" }} />
      {tag("לפני", "right", "#c0392b")}
      {tag("אחרי", "left", brand.colors.accent)}
      {s.title ? <TitleBar text={s.title} /> : null}
    </SceneShell>
  );
};

export const Benefits: React.FC<{ s: BenefitsScene }> = ({ s }) => {
  const brand = useBrand();
  const L = useLayout();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const per = Math.max(6, Math.floor((durationInFrames * 0.55) / s.items.length));
  return (
    <SceneShell>
      {s.footage ? <Media clip={s.footage} motion="pan" dim={0.45} /> : <AbsoluteFill style={{ background: `linear-gradient(180deg, ${brand.colors.primary}, ${brand.colors.deep})` }} />}
      <TitleBar text={s.title} />
      <AbsoluteFill style={{ justifyContent: "center", padding: `${L.top + 170 * L.u}px ${L.side}px ${L.bottom}px` }}>
        {s.items.map((t, i) => {
          const d = 8 + i * per;
          const p = interpolate(frame, [d, d + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_OUT });
          return (
            <div key={t} dir="rtl" style={{ display: "flex", alignItems: "center", gap: 26 * L.u, margin: `${12 * L.u}px 0`, background: "rgba(255,255,255,.96)", borderRadius: 34 * L.u, padding: `${22 * L.u}px ${30 * L.u}px`, opacity: p, transform: `translateX(${(1 - p) * 140 * L.u}px) scale(${0.9 + p * 0.1})`, boxShadow: "0 20px 50px -24px rgba(0,0,0,.6)" }}>
              <div style={{ flex: "none", width: 70 * L.u, height: 70 * L.u, borderRadius: 35 * L.u, background: brand.colors.accent, color: brand.colors.accentInk, display: "grid", placeItems: "center", fontSize: 44 * L.u, fontWeight: 900, transform: `scale(${0.4 + p * 0.6}) rotate(${(1 - p) * -90}deg)` }}>✓</div>
              <div style={{ fontFamily: brand.font.family, fontWeight: 800, fontSize: 54 * L.u, color: brand.colors.deep, lineHeight: 1.15 }}>{t}</div>
            </div>
          );
        })}
      </AbsoluteFill>
    </SceneShell>
  );
};

export const Price: React.FC<{ s: PriceScene }> = ({ s }) => {
  const brand = useBrand();
  const L = useLayout();
  const frame = useCurrentFrame();
  const card = useSpring(4, 12);
  const count = interpolate(frame, [10, 30], [Math.round(s.amount * 0.35), s.amount], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_OUT });
  const burst = interpolate(frame, [30, 44], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_OUT });
  const land = useSpring(30, 9, 220);
  const cardW = L.w - L.side * 2;
  return (
    <SceneShell>
      <AbsoluteFill style={{ background: `radial-gradient(110% 70% at 50% 45%, #12408a 0%, ${brand.colors.primary} 45%, ${brand.colors.deep} 100%)` }} />
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const r = (180 + burst * 380) * L.u;
        return <div key={i} style={{ position: "absolute", left: L.w / 2 + Math.cos(a) * r - 10 * L.u, top: L.h / 2 + Math.sin(a) * r - 10 * L.u, width: 20 * L.u, height: 20 * L.u, borderRadius: 10 * L.u, background: i % 2 ? brand.colors.highlight : brand.colors.accent, opacity: (1 - burst) * (burst > 0 ? 1 : 0) }} />;
      })}
      <TitleBar text={s.title} delay={0} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <div dir="rtl" style={{ width: cardW, background: "#fff", borderRadius: 60 * L.u, padding: `${40 * L.u}px ${30 * L.u}px ${44 * L.u}px`, textAlign: "center", transform: `translateY(${(1 - card) * 500 * L.u}px) scale(${0.9 + card * 0.1})`, opacity: card, boxShadow: "0 50px 100px -30px rgba(0,0,0,.65)", fontFamily: brand.font.family, color: brand.colors.deep }}>
          {s.from ? <div style={{ fontWeight: 800, fontSize: 54 * L.u }}>{s.from}</div> : null}
          <div style={{ direction: "ltr", fontWeight: 900, fontSize: (L.tall ? 250 : 210) * L.u, lineHeight: 1, transform: `scale(${0.85 + 0.15 * land})` }}>
            {Math.round(count)}<span style={{ fontSize: (L.tall ? 120 : 100) * L.u, marginLeft: 8 * L.u }}>{s.currency}</span>
          </div>
          <div style={{ fontWeight: 800, fontSize: 62 * L.u }}>{s.unit}</div>
          {s.note ? <div style={{ marginTop: 22 * L.u, display: "inline-block", background: brand.colors.highlight, color: brand.colors.deep, fontWeight: 900, fontSize: 46 * L.u, padding: `${12 * L.u}px ${40 * L.u}px`, borderRadius: 40 * L.u, transform: `scale(${land})` }}>{s.note}</div> : null}
        </div>
      </AbsoluteFill>
    </SceneShell>
  );
};

export const Cta: React.FC<{ s: CtaScene }> = ({ s }) => {
  const brand = useBrand();
  const L = useLayout();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logo = useSpring(2, 12);
  const title = useSpring(8, 14);
  const btn = useSpring(16, 11);
  const pulse = frame > 26 ? 1 + 0.05 * Math.max(0, Math.sin(((frame - 26) / fps) * Math.PI * 2.4)) : 1;
  const shine = interpolate(frame % 45, [0, 20], [-60, 160], { extrapolateRight: "clamp" });
  return (
    <SceneShell outFrames={1}>
      <AbsoluteFill style={{ background: `radial-gradient(120% 70% at 50% 28%, #12408a 0%, ${brand.colors.primary} 45%, ${brand.colors.deep} 100%)` }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 50 * L.u, padding: `${L.top}px ${L.side}px ${L.bottom}px` }}>
        <Img src={staticFile(brand.logo)} style={{ width: (L.tall ? 230 : 190) * L.u, padding: 22 * L.u, borderRadius: 40 * L.u, background: "#fff", transform: `translateY(${(1 - logo) * -140}px) scale(${logo})` }} />
        <div dir="rtl" style={{ fontFamily: brand.font.family, fontWeight: 900, fontSize: (L.tall ? 96 : 84) * L.u, lineHeight: 1.1, color: "#fff", textAlign: "center", opacity: title, transform: `translateY(${(1 - title) * 60}px)` }}>{s.title}</div>
        <div dir="rtl" style={{ position: "relative", overflow: "hidden", fontFamily: brand.font.family, fontWeight: 900, fontSize: 66 * L.u, color: brand.colors.accentInk, background: brand.colors.accent, padding: `${30 * L.u}px ${80 * L.u}px`, borderRadius: 100 * L.u, whiteSpace: "nowrap", transform: `translateY(${(1 - btn) * 260}px) scale(${btn * pulse})`, boxShadow: `0 0 ${40 * L.u}px ${brand.colors.accent}88` }}>
          {s.button}
          <div style={{ position: "absolute", top: 0, bottom: 0, left: `${shine}%`, width: "30%", background: "linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent)", transform: "skewX(-20deg)" }} />
        </div>
        {s.footer ? <div dir="rtl" style={{ fontFamily: brand.font.family, fontWeight: 800, fontSize: 40 * L.u, color: "#bcd2ec", opacity: interpolate(frame, [24, 36], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>{s.footer}</div> : null}
      </AbsoluteFill>
    </SceneShell>
  );
};
