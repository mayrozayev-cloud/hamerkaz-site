import { Composition } from "remotion";
import { AcPromo } from "./AcPromo";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="AcPromo"
      component={AcPromo}
      durationInFrames={12 * 30}
      fps={30}
      width={1080}
      height={1920}
    />
  );
};
