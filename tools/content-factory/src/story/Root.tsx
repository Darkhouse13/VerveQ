import React from "react";
import { Composition } from "remotion";
import GRID from "./grid.json";
import { Zlatan, ZLATAN_TOTAL } from "./zlatan/Story";

const base = { fps: GRID.fps, width: 1080, height: 1920 } as const;

export const StoryRoot: React.FC = () => (
  <>
    <Composition id="StoryZlatan" component={Zlatan} durationInFrames={ZLATAN_TOTAL} {...base} />
  </>
);
