/**
 * What a signed-out visitor sees at a bare `/`: the home page itself
 * (components/shell/home), with the games one tap away and nothing asked for.
 * Every game on it is playable with no account.
 *
 * Reached ONLY from `EntryRoute` when the account state is logged out: the
 * signed-in path and the auth deep links (`?mode=`, `?from=`, `?next=`) never
 * render this screen.
 */
import { useCallback, useRef } from "react";
import { useMutation } from "convex/react";
import { HomeFront } from "@/components/shell/home/HomeFront";
import { StaticSeoSlot } from "@/components/seo/StaticSeoSlot";
import { getOrCreateColdSessionToken, readColdSource } from "@/lib/coldSession";
import { api } from "../../../convex/_generated/api";

export default function ColdEntryScreen() {
  // "A cold visitor tapped Play here": counted under the name it has had since
  // the page opened with a taste round, so before and after stay comparable
  // (funnel.coldEntryMetrics). Best effort: it never holds up a game.
  const record = useMutation(api.funnel.recordTasteRoundEvent);
  const counted = useRef(false);
  const played = useCallback(() => {
    if (counted.current) return;
    counted.current = true;
    const source = readColdSource();
    void record({
      sessionToken: getOrCreateColdSessionToken(),
      stage: "started",
      ...(source ? { source } : {}),
    }).catch(() => {});
  }, [record]);

  // The server-rendered links to games, quizzes and answers follow below the page's own content.
  return <HomeFront account={{ kind: "out" }} onPlay={played} foot={<StaticSeoSlot className="mt-6 w-full" />} />;
}
