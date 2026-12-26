/** Survival in 3D: two letters on the board, three bulbs for lives, and the cat counting on you to miss. */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useIn3d } from "@/lib/attic";
import { boardLines } from "./boardLines";
import { StillBoard } from "./StillBoard";
import { useStage } from "./stage";
import { Typing } from "./Typing";
import { Verdict } from "./Verdict";

export interface SurvivalViewProps {
  /** The served round itself: a new object is a new round. */
  challenge: { initials: string } | null;
  round: number;
  lives: number;
  pot: string;
  /** The best-known answer as far as the help has opened it; `null` before any help. */
  masked: string | null;
  note: string;
  /** The note is a message or a clue, not the standing hint: it shows on the shortest screens too. */
  say: boolean;
  close: boolean;
  guess: string;
  onGuessChange: (value: string) => void;
  onGuess: () => void;
  busy: boolean;
  sending: boolean;
  help: { label: string; off: boolean; onPress: () => void };
  skip: { label: string; off: boolean; onPress: () => void };
  /** Only where the points are at stake. */
  cashOut?: { label: string; off: boolean; onPress: () => void };
  told: { correct: boolean; name: string; verdict: string; lines: string[] } | null;
}

export function SurvivalView(p: SurvivalViewProps) {
  const { t } = useTranslation("play");
  const input = useRef<HTMLInputElement>(null);
  const in3d = useIn3d();
  const stage = useStage({ show: (m) => m.show && { box: m.show, above: m.cat } });
  const s = () => stage.current;
  const lives = useRef(p.lives);
  useEffect(() => {
    if (!p.challenge) return;
    lives.current = p.lives;
    s()?.tell("deal", { i: p.round, initials: p.challenge.initials, lives: p.lives });
    if (p.masked) s()?.tell("help", { name: p.masked.toUpperCase() });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new round, nothing else, deals
  }, [p.challenge]);
  const isTold = p.told !== null;
  useEffect(() => {
    if (p.masked && !isTold) s()?.tell("help", { name: p.masked.toUpperCase() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.masked]);
  useEffect(() => {
    if (!p.told) return;
    input.current?.blur();
    lives.current = p.lives;
    s()?.tell("reveal", { correct: p.told.correct, name: p.told.name.toUpperCase(), lives: p.lives });
    if (!p.told.correct) s()?.tell("lose");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTold]);
  // A life lost without an answer (the player left the tab).
  useEffect(() => {
    if (p.lives < lives.current && !isTold) s()?.tell("lose", { lives: p.lives });
    lives.current = p.lives;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.lives]);
  const key = (k: { label: string; off: boolean; onPress: () => void }, testId: string) => (
    <button
      type="button"
      className="at-go at-s"
      data-pad="key"
      data-c="slate"
      data-off={k.off ? "" : undefined}
      disabled={k.off}
      onPointerDown={(e) => e.preventDefault()}
      onClick={k.onPress}
      data-testid={testId}
    >
      {k.label}
    </button>
  );
  return (
    <>
      <p className="sr-only">{p.challenge?.initials.split("").join(" ")}</p>
      {!in3d && p.challenge && (
        <StillBoard
          rows={[
            [...p.challenge.initials].map((char) => ({ char, tone: "head" as const })),
            ...(p.masked ? boardLines([...p.masked.toUpperCase()].map((c) => (/[\p{L} '-]/u.test(c) ? c : null))) : []),
          ]}
        />
      )}
      <div className="at-deck">
        <p className="at-ask">
          <span>{t("survival.whoHasInitials")}</span>
          <em>{p.pot}</em>
        </p>
        <p className="at-note" data-say={p.say ? "" : undefined} aria-live="polite" data-testid="survival-note">
          {/* The clues arrive as "Nationality: France | Position: Midfield": each stays whole on its line. */}
          {p.note !== "" && p.note.split(" | ").map((clue, i) => (
            <span key={i}>{i > 0 ? ` ${clue}` : clue}</span>
          ))}
        </p>
        <Typing
          value={p.guess}
          onChange={p.onGuessChange}
          onSubmit={p.onGuess}
          label={t("attic.typeName")}
          go={p.sending ? t("survival.checking") : t("careerPath.guess")}
          busy={p.busy}
          shake={p.close}
          inputRef={input}
          inputTestId="survival-input"
          goTestId="survival-guess"
          testId="survival"
        />
        <div className="at-three">
          {key(p.help, "survival-help")}
          {key(p.skip, "survival-skip")}
          {p.cashOut && key(p.cashOut, "survival-cash-out")}
        </div>
      </div>
      <Verdict told={p.told} testId="survival-verdict" />
    </>
  );
}
