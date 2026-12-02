// Reusable motion-graphics kit: entrances, kinetic Hebrew text, scene shell with whip transitions.
import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { Brand } from "./types";

export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_IN = Easing.bezier(0.7, 0, 0.84, 0);

export const BrandCtx = React.createContext<Brand | null>(null);
export const useBrand = () => {
  const b = React.useContext(BrandCtx);
  if (!b) throw new Error("BrandCtx missing");
  return b;
};

/** Layout helper: scales type for the format and gives safe-area insets (Reels/TikTok UI). */
export const useLayout = () => {
  const { width, height } = useVideoConfig();
  const tall = height / width > 1.5; // 9:16
  const square = Math.abs(height - width) < 10;
  return {
    tall,
    square,
    u: width / 1080, // unit scale
    top: tall ? height * 0.115 : height * 0.07,
    bottom: tall ? height * 0.17 : height * 0.08,
    side: width * 0.075,
    h: height,
    w: width,
  };
};

export const useSpring = (delay = 0, damping = 14, stiffness = 140) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, stiffness } });
};

/** Words rise and settle one by one. Word-level (never letter-level) keeps Hebrew intact. */
export const KineticText: React.FC<{
  text: string;
  delay?: number;
  size: number;
  color?: string;
  weight?: number;
  stagger?: number;
  highlight?: string[];
  highlightColor?: string;
  align?: "center" | "right";
}> = ({ text, delay = 0, size, color = "#fff", weight = 900, stagger = 3, highlight = [], highlightColor, align = "center" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brand = useBrand();
  const hl = highlightColor ?? brand.colors.highlight;
  return (
    <div dir="rtl" lang="he" style={{ fontFamily: brand.font.family, fontSize: size, fontWeight: weight, color, lineHeight: 1.08, textAlign: align, letterSpacing: "-0.01em" }}>
      {text.split(" ").map((w, i) => {
        const s = spring({ frame: frame - delay - i * stagger, fps, config: { damping: 13, stiffness: 150 } });
        const isHl = highlight.some((h) => w.replace(/[?!.,״"]/g, "").includes(h));
        return (
          <span key={i} style={{ display: "inline-block", margin: "0 0.11em", opacity: Math.min(1, s * 1.4), color: isHl ? hl : undefined, transform: `translateY(${(1 - s) * size * 0.7}px) scale(${0.8 + s * 0.2}) rotate(${(1 - s) * (i % 2 ? 4 : -4)}deg)` }}>
            {w}
          </span>
        );
      })}
    </div>
  );
};

/** Wraps every scene: zoom-blur in, whip out. Gives the After-Effects style cut. */
export const SceneShell: React.FC<{ children: React.ReactNode; inFrames?: number; outFrames?: number; bg?: string }> = ({ children, inFrames = 9, outFrames = 7, bg }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const inP = interpolate(frame, [0, inFrames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_OUT });
  const outP = interpolate(frame, [durationInFrames - outFrames, durationInFrames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_IN });
  const scale = (1.18 - 0.18 * inP) * (1 + 0.22 * outP);
  const blur = (1 - inP) * 14 + outP * 18;
  const x = outP * -120;
  return (
    <AbsoluteFill style={{ backgroundColor: bg, transform: `translateX(${x}px) scale(${scale})`, filter: `blur(${blur}px)`, opacity: Math.min(1, inP * 1.6) * (1 - outP * 0.4) }}>
      {children}
    </AbsoluteFill>
  );
};

/** Pill label with a slide-down entrance. */
export const TitleBar: React.FC<{ text: string; highlight?: string; delay?: number }> = ({ text, highlight, delay = 4 }) => {
  const s = useSpring(delay, 15);
  const L = useLayout();
  const brand = useBrand();
  return (
    <div dir="rtl" style={{ position: "absolute", top: L.top, left: L.side, right: L.side, display: "flex", justifyContent: "center", transform: `translateY(${(1 - s) * -90 * L.u}px)`, opacity: s }}>
      <div style={{ fontFamily: brand.font.family, fontWeight: 900, fontSize: 70 * L.u, lineHeight: 1.12, color: "#fff", background: `${brand.colors.deep}e6`, padding: `${22 * L.u}px ${36 * L.u}px ${28 * L.u}px`, borderRadius: 44 * L.u, textAlign: "center", boxShadow: "0 24px 60px -20px rgba(0,0,0,.6)" }}>
        {text}
        {highlight ? (<><br /><span style={{ color: brand.colors.highlight }}>{highlight}</span></>) : null}
      </div>
    </div>
  );
};

/** Flash frame used on hard cuts for punch. */
export const Flash: React.FC<{ at?: number }> = ({ at = 0 }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [at, at + 1, at + 5], [0, 0.55, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ backgroundColor: "#fff", opacity: o, pointerEvents: "none" }} />;
};
