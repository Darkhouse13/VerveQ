/**
 * The phone's Back button asks what the arrow asks.
 *
 * A game whose exit has a question ("Quit this run?") lays a second history
 * entry over its own. Back takes that one off first: we put it back and ask.
 * Once nothing needs asking any more (the run is over), one Back goes all the
 * way, as if the extra entry had never been there.
 */
type State = { idx?: number; asks?: true } | null;

let ask: (() => void) | null = null;
/** We are standing on our own extra entry. */
let onTop = false;
let idx: number | undefined;
let listening = false;

function lay() {
  const here = window.history.state as State;
  if (!here?.asks) window.history.pushState({ ...here, asks: true }, "");
  idx = here?.idx;
  onTop = true;
}

function popped(event: PopStateEvent) {
  const now = event.state as State;
  if (now?.asks) {
    onTop = true;
    idx = now.idx;
    return;
  }
  if (!onTop) return;
  onTop = false;
  // Somewhere else altogether: not our entry being taken off.
  if (now?.idx !== idx) return;
  if (ask) {
    const question = ask;
    lay();
    question();
  } else {
    window.history.back();
  }
}

/** Ask `question` on Back until the returned function is called. */
export function askOnBack(question: () => void): () => void {
  if (!listening) {
    window.addEventListener("popstate", popped);
    listening = true;
  }
  ask = question;
  lay();
  return () => {
    if (ask === question) ask = null;
  };
}
