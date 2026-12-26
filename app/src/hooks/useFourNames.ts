/**
 * "Show 4 names" in Career Path, both modes: the server picks them and holds the
 * answer; from then on there is one tap, for fewer points.
 */
import { useCallback, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { track } from "@/lib/analytics";

export interface FourNames {
  /** The names on screen; null while he is still to be typed. */
  names: ReadonlyArray<string> | null;
  picked: string | null;
  setPicked: (name: string | null) => void;
  /** Asks for them. The new score, or null when it did not work. */
  show: () => Promise<number | null>;
  /** The names a reload finds again. */
  restore: (id: Id<"careerPathSessions">, names: ReadonlyArray<string> | undefined) => void;
  loading: boolean;
}

export function useFourNames(sessionId: Id<"careerPathSessions"> | null, guestToken: string, mode: "classic" | "ladder"): FourNames {
  const showNames = useMutation(api.careerPath.showNames);
  // Kept with their path: on the next one they are gone by themselves.
  const [shown, setShown] = useState<{ id: string; names: ReadonlyArray<string> } | null>(null);
  const [pick, setPick] = useState<{ id: string; name: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const show = useCallback(async () => {
    if (!sessionId) return null;
    setLoading(true);
    try {
      const { names, score } = await showNames({ sessionId, guestToken });
      setShown({ id: sessionId, names });
      track("career_path_names_shown", { mode });
      return score;
    } catch (error) {
      console.error("Four names failed:", error);
      return null;
    } finally {
      setLoading(false);
    }
  }, [sessionId, guestToken, mode, showNames]);
  return {
    names: shown && shown.id === sessionId ? shown.names : null,
    picked: pick && pick.id === sessionId ? pick.name : null,
    setPicked: useCallback((name) => setPick(name && sessionId ? { id: sessionId, name } : null), [sessionId]),
    show,
    restore: useCallback((id, names) => names && setShown({ id, names }), []),
    loading,
  };
}

/** The four as answer states: waiting, then the right one and the miss. */
export function nameStates(names: ReadonlyArray<string>, picked: string | null, answer: string | undefined) {
  return names.map((name) => {
    if (!answer) return picked === name ? ("pending" as const) : ("idle" as const);
    if (name === answer) return "right" as const;
    return name === picked ? ("wrong" as const) : ("dim" as const);
  });
}
