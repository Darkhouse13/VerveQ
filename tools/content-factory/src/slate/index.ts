// SLATE lane entry point — its own Remotion root so the lane never touches the
// shared src/Root.tsx. slate/render.mjs bundles this file, not src/index.ts.
import { registerRoot } from "remotion";
import { SlateRoot } from "./Root";

registerRoot(SlateRoot);
