import React from "react";
import { Composition } from "remotion";
import TIMING from "./timing.json";
import { SurvivalReel, SURVIVAL_TOTAL } from "./SurvivalReel";
import { HigherLowerReel, HIGHER_LOWER_TOTAL } from "./HigherLowerReel";
import { GridCellReel, GRID_CELL_TOTAL } from "./GridCellReel";

const base = { fps: TIMING.fps, width: 1080, height: 1920 } as const;

export const PlayalongRoot: React.FC = () => (
  <>
    <Composition id="PlayalongSurvival" component={SurvivalReel} durationInFrames={SURVIVAL_TOTAL} {...base} />
    <Composition id="PlayalongHigherLower" component={HigherLowerReel} durationInFrames={HIGHER_LOWER_TOTAL} {...base} />
    <Composition id="PlayalongGridCell" component={GridCellReel} durationInFrames={GRID_CELL_TOTAL} {...base} />
  </>
);
