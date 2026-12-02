// Shared types for the ad system. A brief (briefs/*.json) is expanded by scripts/produce.mjs
// into AdProps for every variant × length × format, then rendered by the AdVideo composition.

export type Brand = {
  name: string;
  logo: string; // path under public/
  colors: { primary: string; deep: string; accent: string; accentInk: string; highlight: string; warm: string };
  font: { family: string; files: { weight: string; file: string }[] };
};

export type Word = { text: string; start: number; end: number }; // seconds, absolute in the video

type Base = { id: string; duration: number; vo?: string; captions?: boolean; sfxIn?: string };

export type HookScene = Base & { kind: "hook"; headline: string; sub?: string; footage?: Clip; tone?: "warm" | "cool" };
export type FootageScene = Base & { kind: "footage"; clip: Clip; title?: string; motion?: "push" | "pan" | "punch" };
export type SplitScene = Base & { kind: "split"; a: Clip; b: Clip; title?: string };
export type BeforeAfterScene = Base & { kind: "beforeAfter"; before: string; after: string; title?: string };
export type BenefitsScene = Base & { kind: "benefits"; title: string; items: string[]; footage?: Clip };
export type PriceScene = Base & { kind: "price"; title: string; from?: string; amount: number; currency: string; unit: string; note?: string };
export type CtaScene = Base & { kind: "cta"; title: string; button: string; footer?: string };
export type Scene = HookScene | FootageScene | SplitScene | BeforeAfterScene | BenefitsScene | PriceScene | CtaScene;

export type Clip = { src: string; from: number; image?: boolean; zoom?: number; originY?: number }; // zoom/originY crop out burned-in subtitles

export type AdProps = {
  brand: Brand;
  width: number;
  height: number;
  fps: number;
  scenes: Scene[];
  highlights: string[]; // words emphasized in captions
  words: Word[]; // caption words (from TTS alignment, or estimated when there is no voice-over)
  vo?: { src: string; at: number }[]; // narration clips under public/, placed at seconds
  music?: string;
  musicVolume?: number;
};
