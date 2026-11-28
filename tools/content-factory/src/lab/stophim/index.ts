// STOP ON HIM — its own Remotion root (lab/stophim-render.mjs bundles THIS file).
import React from "react";
import { Composition, registerRoot } from "remotion";
import { StopHim, STOPHIM_TOTAL } from "./StopHim";

const StopHimRoot: React.FC = () =>
  React.createElement(Composition, { id: "LabStopHim", component: StopHim, durationInFrames: STOPHIM_TOTAL, fps: 30, width: 1080, height: 1920 });

registerRoot(StopHimRoot);
