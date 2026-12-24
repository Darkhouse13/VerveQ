/** Who's Older in 3D: half the screen is each player, so a thumb cannot miss. */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { carry, useStage } from "./stage";

type Side = "a" | "b";
const SIDES = ["a", "b"] as const;

export interface OlderViewProps {
  /** The pair on screen; a new number deals a new pair. */
  round: number;
  names: Record<Side, string>;
  tier: string;
  prompt: string;
  picked: Side | null;
  told: {
    older: Side;
    correct: boolean;
    guess: Side | "timeout";
    dates: Record<Side, string>;
    verdict: string;
    gap: string;
  } | null;
  busy: boolean;
  onTap: (side: Side) => void;
}

/** The longest word decides how large a name can be. */
const longest = (name: string) => Math.max(...name.split(/ |(?<=-)/).map((w) => w.length));

export function OlderView({ round, names, tier, prompt, picked, told, busy, onTap }: OlderViewProps) {
  const plates = useRef<Record<Side, HTMLElement | null>>({ a: null, b: null });
  const stage = useStage({
    place(m) {
      for (const [s, mark] of [["a", m.footA], ["b", m.footB]] as const) {
        const plate = plates.current[s];
        if (!plate || !mark) continue;
        plate.parentElement!.style.setProperty("--foot", `${mark.y.toFixed(0)}px`);
        carry(plate, 0, mark.y);
      }
    },
    lift: () => (stage.current?.wide() ? 0.03 : 0.1),
    low: (m) => m.footA && m.footA.y + ((stage.current?.root.clientHeight ?? 800) < 480 ? 78 : 176),
  });
  const s = () => stage.current;
  useEffect(() => {
    s()?.tell("deal", { i: round });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new pair, nothing else, deals
  }, [round]);
  useEffect(() => {
    if (picked) s()?.tell("pick", { side: picked });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);
  const isTold = told !== null;
  useEffect(() => {
    if (!told) return;
    s()?.tell("reveal", { older: told.older, correct: told.correct, side: told.guess });
    s()?.touch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTold]);
  return (
    <>
      <p className="at-ask at-top">
        <em>{tier}</em>
        <span>{prompt}</span>
      </p>
      <div className="at-pair">
        {SIDES.map((side) => (
          <button
            key={side}
            type="button"
            className={cn("at-toy", side === "a" ? "at-a" : "at-b")}
            style={{ "--n": longest(names[side]) } as React.CSSProperties}
            disabled={busy}
            onPointerDown={() => s()?.press(plates.current[side])}
            onClick={() => onTap(side)}
            data-testid={`whos-older-card-${side}`}
          >
            <b
              ref={(el) => {
                plates.current[side] = el;
              }}
              data-pad="plate"
              data-c={side === "a" ? "blue" : "pink"}
              data-lit={told && told.guess === side ? (told.correct ? "right" : "wrong") : undefined}
              data-off={told && told.guess !== side && told.older !== side ? "" : undefined}
            >
              {names[side]}
            </b>
            <span>{told?.dates[side]}</span>
          </button>
        ))}
      </div>
      <div className="at-live" aria-live="polite">
        {told && (
          <div className="at-pv" data-ok={told.correct}>
            <b className="at-big">{told.verdict}</b>
            <span className="at-paper">{told.gap}</span>
          </div>
        )}
      </div>
    </>
  );
}
