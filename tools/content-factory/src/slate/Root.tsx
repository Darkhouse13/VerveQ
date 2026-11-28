import React from "react";
import { Composition } from "remotion";
import GRID from "./grid.json";
import { GridFull, GRIDFULL_TOTAL } from "./grid/GridFull";
import { Derby, DERBY_TOTAL } from "./derby/Derby";
import { PriceCheck, PRICE_TOTAL } from "./price/PriceCheck";

const base = { fps: GRID.fps, width: 1080, height: 1920 } as const;

export const SlateRoot: React.FC = () => (
  <>
    <Composition id="SlateGridFull" component={GridFull} durationInFrames={GRIDFULL_TOTAL} {...base} />
    <Composition id="SlateDerby" component={Derby} durationInFrames={DERBY_TOTAL} {...base} />
    <Composition id="SlatePriceCheck" component={PriceCheck} durationInFrames={PRICE_TOTAL} {...base} />
  </>
);
