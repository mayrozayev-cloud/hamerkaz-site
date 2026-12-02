import { Composition } from "remotion";
import { AcPromo } from "./AcPromo";
import { AdVideo, calculateAdMetadata } from "./AdVideo";
import { AcShot3D } from "./three/AcShot3D";
import type { AdProps } from "./lib/types";
import sample from "./sample-props.json";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* The ad factory composition. scripts/produce.mjs passes real props; sample-props.json is for Studio preview. */}
      <Composition id="AdVideo" component={AdVideo} defaultProps={sample as unknown as AdProps} calculateMetadata={calculateAdMetadata} durationInFrames={750} fps={30} width={1080} height={1920} />
      <Composition id="AcShot3D" component={AcShot3D} durationInFrames={6 * 30} fps={30} width={1080} height={1920} />
      <Composition id="AcPromo" component={AcPromo} durationInFrames={12 * 30} fps={30} width={1080} height={1920} />
    </>
  );
};
