import { loadFont } from "@remotion/fonts";
import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

// Heebo merged Hebrew+Latin (OFL) so digits, ₪ and ? render in one font.
const fonts = Promise.all([
  loadFont({ family: "Heebo", url: staticFile("heebo-900-merged.ttf"), weight: "900" }),
  loadFont({ family: "Heebo", url: staticFile("heebo-800-merged.ttf"), weight: "800" }),
]);
void fonts;

const NAVY = "#0a2a62";
const DEEP = "#061a40";
const TURQ = "#2cc3b5";
const INK = "#062f2c";
const YEL = "#ffd166";
const ease = Easing.bezier(0.16, 1, 0.3, 1);

const base: React.CSSProperties = { fontFamily: "Heebo", direction: "rtl", color: "#fff" };

// Word-by-word rise (words, not letters, so Hebrew stays intact).
const Words: React.FC<{ text: string; start: number; size: number; color?: string; weight?: number }> = ({ text, start, size, color = "#fff", weight = 900 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div dir="rtl" style={{ ...base, fontSize: size, fontWeight: weight, color, lineHeight: 1.1, textAlign: "center" }}>
      {text.split(" ").map((w, i) => {
        const s = spring({ frame: frame - start - i * 3, fps, config: { damping: 14, stiffness: 140 } });
        return (
          <span key={i} style={{ display: "inline-block", margin: "0 0.12em", opacity: s, transform: `translateY(${(1 - s) * 60}px) scale(${0.85 + s * 0.15})` }}>
            {w}
          </span>
        );
      })}
    </div>
  );
};

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const glow = interpolate(frame, [0, 3 * fps], [0.25, 0.6], { extrapolateRight: "clamp" });
  const out = interpolate(frame, [2.6 * fps, 3 * fps], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: `radial-gradient(90% 60% at 50% 40%, rgba(214,84,28,${glow}) 0%, ${DEEP} 70%)`, justifyContent: "center", alignItems: "center", opacity: out, padding: "0 90px" }}>
      <Words text="מדליקים חימום?" start={6} size={130} />
      <div style={{ height: 40 }} />
      <Words text="רגע לפני, תבדקו מה יוצא מהמזגן" start={22} size={64} color={YEL} weight={800} />
    </AbsoluteFill>
  );
};

const Footage: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const zoom = interpolate(frame, [0, durationInFrames], [1.0, 1.12]);
  const fadeIn = interpolate(frame, [0, 0.3 * fps], [0, 1], { extrapolateRight: "clamp" });
  const banner = spring({ frame: frame - 6, fps, config: { damping: 16 } });
  return (
    <AbsoluteFill style={{ opacity: fadeIn, backgroundColor: "#000" }}>
      <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
        <OffthreadVideo src={staticFile("job3.mp4")} trimBefore={15.5 * fps} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,0) 35%)" }} />
      <div dir="rtl" style={{ ...base, position: "absolute", top: 150, left: 80, right: 80, textAlign: "center", fontSize: 76, fontWeight: 900, lineHeight: 1.12, padding: "26px 30px 32px", borderRadius: 46, background: "rgba(10,42,98,.9)", transform: `translateY(${(1 - banner) * -80}px)`, opacity: banner }}>
        זה מה שיצא מהתעלות
        <br />
        <span style={{ color: YEL }}>של דירה אחת</span>
      </div>
    </AbsoluteFill>
  );
};

const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = (d: number, damping = 13) => spring({ frame: frame - d, fps, config: { damping } });
  const logo = pop(2);
  const title = pop(8);
  const card = pop(16, 12);
  const cta = pop(30, 11);
  const pulse = 1 + 0.05 * Math.max(0, Math.sin(((frame - 40) / fps) * Math.PI * 2.2)) * (frame > 40 ? 1 : 0);
  const items = ["ניקוי וחיטוי יסודי", "עבודה נקייה ומסודרת", "תיעוד לפני ואחרי"];
  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 70% at 50% 25%, #12408a 0%, ${NAVY} 45%, ${DEEP} 100%)` }}>
      <Img src={staticFile("logo.png")} style={{ position: "absolute", top: 170, left: "50%", width: 210, padding: 22, borderRadius: 40, background: "#fff", transform: `translateX(-50%) translateY(${(1 - logo) * -120}px)`, opacity: logo }} />
      <div dir="rtl" style={{ ...base, position: "absolute", top: 480, width: "100%", textAlign: "center", fontSize: 92, fontWeight: 900, lineHeight: 1.1, opacity: title, transform: `translateY(${(1 - title) * 50}px)` }}>
        ניקוי מזגנים ותעלות
        <br />
        <span style={{ color: TURQ }}>מבפנים, באמת</span>
      </div>
      <div dir="rtl" style={{ position: "absolute", top: 790, left: 130, right: 130, background: "#fff", borderRadius: 56, padding: "44px 50px", transform: `translateY(${(1 - card) * 420}px)`, opacity: card, boxShadow: "0 40px 90px -30px rgba(0,0,0,.6)" }}>
        {items.map((t, i) => {
          const s = spring({ frame: frame - 24 - i * 5, fps, config: { damping: 14 } });
          return (
            <div key={t} style={{ ...base, color: NAVY, fontSize: 56, fontWeight: 800, display: "flex", alignItems: "center", gap: 24, padding: "14px 0", opacity: s, transform: `translateX(${(1 - s) * -60}px)` }}>
              <span style={{ width: 62, height: 62, borderRadius: 31, background: TURQ, color: INK, display: "grid", placeItems: "center", fontSize: 40, fontWeight: 900 }}>✓</span>
              {t}
            </div>
          );
        })}
      </div>
      <div dir="rtl" style={{ ...base, position: "absolute", bottom: 270, left: "50%", whiteSpace: "nowrap", background: TURQ, color: INK, fontWeight: 900, fontSize: 66, padding: "30px 80px", borderRadius: 100, transform: `translateX(-50%) translateY(${(1 - cta) * 240}px) scale(${pulse})`, opacity: cta }}>
        קבלו הצעת מחיר בוואטסאפ
      </div>
      <div dir="rtl" style={{ ...base, position: "absolute", bottom: 140, width: "100%", textAlign: "center", fontSize: 40, fontWeight: 800, color: "#bcd2ec", opacity: interpolate(frame, [36, 48], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease }) }}>
        מקריית גת עד חדרה, כולל ירושלים
      </div>
    </AbsoluteFill>
  );
};

export const AcPromo: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: DEEP }}>
      <Sequence name="Hook" durationInFrames={3 * fps}>
        <Hook />
      </Sequence>
      <Sequence name="Footage" from={3 * fps} durationInFrames={4.3 * fps}>
        <Footage />
      </Sequence>
      <Sequence name="End card" from={7.3 * fps} durationInFrames={4.7 * fps}>
        <EndCard />
      </Sequence>
    </AbsoluteFill>
  );
};
