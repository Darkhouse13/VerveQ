import React from "react";
import { Composition } from "remotion";
import { Story, storyDuration, type StoryProps } from "./Story";
import vardy from "./stories/riddle-vardy.json";
import vardyVo from "./stories/riddle-vardy.vo.json";
import vardyP from "./stories/riddle-vardy.patches.json";
import messi from "./stories/riddle-messi.json";
import messiVo from "./stories/riddle-messi.vo.json";
import messiP from "./stories/riddle-messi.patches.json";
import modric from "./stories/riddle-modric.json";
import modricVo from "./stories/riddle-modric.vo.json";
import modricP from "./stories/riddle-modric.patches.json";
import drogba from "./stories/riddle-drogba.json";
import drogbaVo from "./stories/riddle-drogba.vo.json";
import drogbaP from "./stories/riddle-drogba.patches.json";

// v3 (2026-10-11): the stories. The v2 quiz-show riddles (Riddle.tsx) were rejected by the owner and are no longer
// registered.
const base = { fps: 30, width: 1080, height: 1920 } as const;
const EDS: [string, StoryProps][] = [
  ["StoryVardy", { story: vardy as StoryProps["story"], vo: vardyVo, patches: vardyP }],
  ["StoryMessi", { story: messi as StoryProps["story"], vo: messiVo, patches: messiP }],
  ["StoryModric", { story: modric as StoryProps["story"], vo: modricVo, patches: modricP }],
  ["StoryDrogba", { story: drogba as StoryProps["story"], vo: drogbaVo, patches: drogbaP }],
];

export const RiddleRoot: React.FC = () => (
  <>
    {EDS.map(([id, props]) => (
      <Composition key={id} id={id} component={Story} durationInFrames={storyDuration(props.vo)} defaultProps={props} {...base} />
    ))}
  </>
);
