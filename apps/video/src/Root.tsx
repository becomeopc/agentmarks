import type React from "react";
import { Composition } from "remotion";
import { AgentMarksHero } from "./compositions/AgentMarksHero";
import { AgentMarksVertical } from "./compositions/AgentMarksVertical";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="AgentMarksHero"
        component={AgentMarksHero}
        durationInFrames={1080}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="AgentMarksVertical"
        component={AgentMarksVertical}
        durationInFrames={1020}
        fps={30}
        width={1080}
        height={1920}
      />
    </>
  );
};
