import type { ResultAction } from "./ResultActions";

/** Nobody sends a zero to a friend: then another go is the first button, and sending it comes after. */
export const firstThing = (score: number, share: ResultAction, again: ResultAction) =>
  score > 0 ? { primary: share, secondary: [again] } : { primary: again, secondary: [share] };
