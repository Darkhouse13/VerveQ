// FIND HIM — its own Remotion root (lab/findhim-render.mjs bundles THIS file),
// so it never touches src/Root.tsx or src/lab/Root.tsx.
import React from "react";
import { Composition, registerRoot } from "remotion";
import { FindHim, FINDHIM_TOTAL } from "./FindHim";

const FindHimRoot: React.FC = () =>
  React.createElement(Composition, { id: "LabFindHim", component: FindHim, durationInFrames: FINDHIM_TOTAL, fps: 30, width: 1080, height: 1920 });

registerRoot(FindHimRoot);
