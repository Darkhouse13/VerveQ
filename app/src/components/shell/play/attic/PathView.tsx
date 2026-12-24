/** Career Path in 3D: his clubs are scarves on a washing line; the answer walks out in his last shirt. */
import { useEffect, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { AtticKit } from "@/attic/world.js";
import { clubsForDisplay, clubName, type CareerPathClub } from "../../../../../convex/lib/careerPathClubs";
import { brandColor } from "@/lib/brandTokens";
import { clubKit } from "./clubKit";
import { inkOn, isPale, useStage } from "./stage";
import { Typing } from "./Typing";
import { Verdict } from "./Verdict";

const UNKNOWN = "#8c8276";
const CREAM = brandColor("cream");
const INK = brandColor("ink");
/** More scarves than this hang closer together, and in two columns over a phone's keyboard. */
const LONG = 7;

/** The last shirt he wore that we know the colours of. */
function lastShirt(clubs: CareerPathClub[]): AtticKit {
  for (let i = clubs.length - 1; i >= 0; i--) {
    const kit = clubKit(clubName(clubs[i]));
    if (kit) return kit;
  }
  return { p: "plain", a: UNKNOWN, b: CREAM, s: CREAM, k: UNKNOWN };
}

export interface PathViewProps {
  /** The path on screen; a new one hangs a new line. */
  pathKey: string;
  clubs: CareerPathClub[];
  tier: string;
  /** Beside the tier: what to do, or the clock. */
  lead: ReactNode;
  guessesLeft: number;
  guessesTotal: number;
  wrong: number;
  missed: ReadonlyArray<string>;
  note: string;
  close: boolean;
  guess: string;
  onGuessChange: (value: string) => void;
  onGuess: () => void;
  busy: boolean;
  sending: boolean;
  inputRef: RefObject<HTMLInputElement>;
  onSkip?: () => void;
  told: { correct: boolean; verdict: string; lines: string[] } | null;
}

export function PathView(p: PathViewProps) {
  const { t } = useTranslation("play");
  const stage = useStage({});
  const s = () => stage.current;
  const rows = clubsForDisplay(p.clubs);
  useEffect(() => {
    s()?.tell("deal", { i: 0 });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new path, nothing else, deals
  }, [p.pathKey]);
  const isTold = p.told !== null;
  useEffect(() => {
    if (!p.told) return;
    p.inputRef.current?.blur();
    s()?.tell("reveal", { correct: p.told.correct, kit: lastShirt(p.clubs) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTold]);
  useEffect(() => {
    if (p.wrong > 0 && !isTold) s()?.tell("nope");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.wrong]);
  return (
    <>
      <ol
        key={p.pathKey}
        className={rows.length > LONG ? "at-line at-long" : "at-line"}
        style={{ "--rows": rows.length, "--half": Math.ceil(rows.length / 2) } as React.CSSProperties}
        aria-label={t("careerPath.clubsHeading")}
        data-testid="career-path-clubs"
      >
        {rows.map((row, i) => {
          if (row.kind === "gap") {
            return (
              <li key="gap" className="at-gap">
                {t("careerPath.moreClubs", { count: row.hidden })}
              </li>
            );
          }
          const kit = clubKit(row.name);
          const a = kit?.a ?? UNKNOWN;
          const b = kit?.b ?? CREAM;
          return (
            <li
              key={row.position}
              data-pad="scarf"
              data-c={a}
              // Two pale colours would hang as one white cloth.
              data-c2={isPale(a) && isPale(b) ? INK : b}
              data-roll=""
              data-wait={i * 90}
              data-ink={inkOn(a)}
              // Room for the whole name: a cut club is a lost clue.
              style={{ "--len": row.name.length + (row.loan ? 7 : 0) } as React.CSSProperties}
            >
              <i>{row.position}</i>
              <span>{row.name}</span>
              {row.loan && <em>{t("careerPath.loan")}</em>}
            </li>
          );
        })}
      </ol>
      <div className="at-deck">
        <div className="at-row2">
          <p className="at-ask">
            <em>{p.tier}</em>
          </p>
          {p.lead}
          <span className="at-left" role="img" aria-label={t("careerPath.guessMeta", { wrong: p.wrong, max: p.guessesTotal })}>
            {Array.from({ length: p.guessesTotal }, (_, i) => (
              <i key={i} className={i < p.guessesLeft ? undefined : "at-gone"} />
            ))}
          </span>
        </div>
        <p className="at-note" aria-live="polite" data-testid="career-path-verdict-slot">
          {p.note}
          {p.missed.map((name, i) => (
            <s key={i}>{name}</s>
          ))}
        </p>
        <Typing
          value={p.guess}
          onChange={p.onGuessChange}
          onSubmit={p.onGuess}
          label={t("attic.typeName")}
          go={p.sending ? t("careerPath.checking") : t("careerPath.guess")}
          busy={p.busy}
          shake={p.close}
          inputRef={p.inputRef}
          inputTestId="career-path-input"
          goTestId="career-path-guess"
        />
        {p.onSkip && (
          <button type="button" className="at-plain at-sk" onClick={p.onSkip} disabled={p.busy} data-testid="career-path-skip">
            {t("careerPath.skip")}
          </button>
        )}
      </div>
      <Verdict told={p.told} testId="career-path-reveal" />
    </>
  );
}
