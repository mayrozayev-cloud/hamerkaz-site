import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, CalculateMetadataFunction, Sequence, staticFile, useVideoConfig } from "remotion";
import { BrandCtx } from "./lib/kit";
import { AudioMix, Captions, LogoBug, ProgressBar } from "./lib/overlays";
import { BeforeAfter, Benefits, Cta, Footage, Hook, Price, Split } from "./lib/scenes";
import type { AdProps, Scene } from "./lib/types";

export const sceneStarts = (scenes: Scene[], fps: number) => {
  const starts: number[] = [];
  let acc = 0;
  scenes.forEach((s) => { starts.push(acc); acc += Math.round(s.duration * fps); });
  return { starts, total: acc };
};

export const calculateAdMetadata: CalculateMetadataFunction<AdProps> = async ({ props }) => {
  await Promise.all(props.brand.font.files.map((f) => loadFont({ family: props.brand.font.family, url: staticFile(f.file), weight: f.weight })));
  return { width: props.width, height: props.height, fps: props.fps, durationInFrames: sceneStarts(props.scenes, props.fps).total };
};

const renderScene = (s: Scene, highlights: string[]) => {
  switch (s.kind) {
    case "hook": return <Hook s={s} highlights={highlights} />;
    case "footage": return <Footage s={s} />;
    case "split": return <Split s={s} />;
    case "beforeAfter": return <BeforeAfter s={s} />;
    case "benefits": return <Benefits s={s} />;
    case "price": return <Price s={s} />;
    case "cta": return <Cta s={s} />;
  }
};

export const AdVideo: React.FC<AdProps> = (p) => {
  const { fps } = useVideoConfig();
  const { starts, total } = sceneStarts(p.scenes, fps);
  const capRanges: [number, number][] = p.scenes.map((s, i): [number, number] => (s.captions ? [starts[i] / fps, (starts[i] + Math.round(s.duration * fps)) / fps] : [0, 0]));
  const ctaStart = starts[p.scenes.findIndex((s) => s.kind === "cta")] ?? total;
  return (
    <BrandCtx.Provider value={p.brand}>
      <AbsoluteFill style={{ backgroundColor: p.brand.colors.deep }}>
        {p.scenes.map((s, i) => (
          <Sequence key={s.id} name={`${i + 1}. ${s.kind}`} from={starts[i]} durationInFrames={Math.round(s.duration * fps)}>
            {renderScene(s, p.highlights)}
          </Sequence>
        ))}
        <Captions words={p.words} highlights={p.highlights} activeRanges={capRanges} />
        <LogoBug hideFrom={ctaStart} />
        <ProgressBar />
        <AudioMix scenes={p.scenes} starts={starts} vo={p.vo} music={p.music} musicVolume={p.musicVolume} />
      </AbsoluteFill>
    </BrandCtx.Provider>
  );
};
