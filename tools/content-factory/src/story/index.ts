// STORY lane entry point — its own Remotion root (like src/lab/index.ts) so
// the lane never touches the shared src/Root.tsx. story/render.mjs bundles
// this file, not src/index.ts.
import { registerRoot } from "remotion";
import { StoryRoot } from "./Root";

registerRoot(StoryRoot);
