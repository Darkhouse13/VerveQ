/** Missing Letters in 3D: a split-flap board under the cat's paws, solid keys under your thumbs. */
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Keys } from "../keyboard/Keys";
import { useIn3d } from "@/lib/attic";
import { boardLines } from "./boardLines";
import { StillBoard } from "./StillBoard";
import { moveTo, useStage } from "./stage";

export interface LettersViewProps {
  /** The board on screen; a new one deals a new name. */
  boardKey: string;
  round: number;
  /** The name's letters, `null` where one is missing. */
  tiles: ReadonlyArray<string | null>;
  blanks: ReadonlyArray<number>;
  tier: string;
  nation: string;
  /** The rule, over the first board; what is left, on a second try. */
  hint?: string;
  again?: boolean;
  typed: ReadonlyArray<string | null>;
  cursor: number;
  nudge: boolean;
  told: { name: string; blanks: ReadonlyArray<number>; guess: ReadonlyArray<string | null>; correct: boolean; verdict: string; few: string | null } | null;
  busy: boolean;
  onLetter: (letter: string) => void;
  onDelete: () => void;
  onCursor: (slot: number) => void;
  onCheck: () => void;
  onGiveUp: () => void;
  onSkip: () => void;
}

export function LettersView(p: LettersViewProps) {
  const { t } = useTranslation("play");
  const in3d = useIn3d();
  const slots = useRef<HTMLDivElement>(null);
  const stage = useStage({
    place(m) {
      for (const el of slots.current?.children ?? []) {
        const b = el as HTMLElement;
        const r = m[`s${b.dataset.s}`];
        if (!r) continue;
        const w = Math.max(r.w, 30);
        const h = Math.max(r.h, 44);
        moveTo(b, r.x - w / 2, r.y - h / 2);
        b.style.width = `${w}px`;
        b.style.height = `${h}px`;
      }
    },
    show: (m) => m.board && { box: m.board, above: m.cat },
  });
  const s = () => stage.current;
  const { boardKey, told, typed, cursor, nudge } = p;
  const complete = typed.length > 0 && typed.every((c) => c !== null);
  // The board as dealt: the reveal must not deal it again.
  const dealt = useMemo(() => ({ tiles: p.tiles, blanks: p.blanks }), [boardKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    s()?.tell("deal", { i: p.round, tiles: [...dealt.tiles], blanks: [...dealt.blanks] });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new board, nothing else, deals
  }, [boardKey]);
  const isTold = told !== null;
  useEffect(() => {
    if (!isTold && typed.length === dealt.blanks.length) s()?.tell("type", { typed: [...typed], cursor });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed, cursor, isTold]);
  useEffect(() => {
    if (nudge) s()?.tell("nudge");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nudge]);
  useEffect(() => {
    if (told) s()?.tell("reveal", { name: told.name.toUpperCase(), blanks: [...told.blanks], guess: [...told.guess], correct: told.correct });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTold]);
  const press = useCallback((key: Element | null) => stage.current?.press(key), [stage]);

  const blank = (slot: number) => (
    <button
      key={`${boardKey}-${slot}`}
      type="button"
      data-s={slot}
      data-at={slot === cursor ? "" : undefined}
      aria-label={[t("missingLetters.blankLabel", { n: slot + 1 }), typed[slot]].filter(Boolean).join(": ")}
      onClick={() => p.onCursor(slot)}
      data-testid="missing-letters-blank"
    >
      {in3d ? null : typed[slot]}
    </button>
  );
  return (
    <>
      {isTold && <div className="at-skip" onClick={p.onSkip} />}
      <p className="sr-only" aria-live="polite" data-testid="missing-letters-aloud">
        {!isTold &&
          p.tiles.map((c, i) => c ?? (p.blanks.includes(i) ? t("missingLetters.blank") : "")).join(" ")}
      </p>
      {in3d ? (
        <div ref={slots} className="at-slots" data-testid="missing-letters-board">
          {!isTold && p.blanks.map((_, slot) => blank(slot))}
        </div>
      ) : (
        <StillBoard
          testId="missing-letters-board"
          rows={boardLines(told ? [...told.name.toUpperCase()] : p.tiles).map((line) =>
            line.map(({ char, index }) => {
              const slot = (told?.blanks ?? p.blanks).indexOf(index);
              if (slot < 0) return { char };
              if (!told) return { char, tap: blank(slot) };
              return { char, tone: told.guess[slot] === char ? "right" : "wrong" };
            }),
          )}
        />
      )}
      <div className="at-deck at-keys">
        {p.hint && !isTold && (
          <p className="at-hint" data-again={p.again || undefined} aria-live="polite" data-testid="missing-letters-one-try">
            {p.hint}
          </p>
        )}
        <p className="at-ask">
          <em data-testid="missing-letters-tier">{p.tier}</em>
          <span>{t("missingLetters.clue")}</span>
          <em data-testid="missing-letters-clue">{p.nation}</em>
        </p>
        <Keys testId="missing-letters" onLetter={p.onLetter} onDelete={p.onDelete} disabled={p.busy} onPress={press} />
        <div className="at-two">
          <button type="button" className="at-go at-s" data-pad="key" data-c="slate" disabled={p.busy} onClick={p.onGiveUp} data-testid="missing-letters-give-up">
            {t("missingLetters.giveUp")}
          </button>
          <button
            type="button"
            className="at-go at-s"
            data-pad="key"
            data-c="lime"
            data-off={complete ? undefined : ""}
            aria-disabled={!complete || undefined}
            disabled={p.busy}
            onClick={p.onCheck}
            data-testid="missing-letters-check"
          >
            {t("missingLetters.check")}
          </button>
        </div>
      </div>
      <div className="at-live" aria-live="polite">
        {told && (
          <div className="at-pv" data-ok={told.correct}>
            <b className="at-big">{told.verdict}</b>
            <span className="at-paper">
              <i data-testid="missing-letters-answer">{told.name}</i>
              {told.few && <i data-testid="missing-letters-few">{told.few}</i>}
            </span>
          </div>
        )}
      </div>
    </>
  );
}
