/** Missing Letters in 3D: a split-flap board under the cat's paws, solid keys under your thumbs. */
import { useEffect, useMemo, useRef } from "react";
import { Delete } from "lucide-react";
import { useTranslation } from "react-i18next";
import { moveTo, useStage } from "./stage";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

export interface LettersViewProps {
  /** The board on screen; a new one deals a new name. */
  boardKey: string;
  round: number;
  /** The name's letters, `null` where one is missing. */
  tiles: ReadonlyArray<string | null>;
  blanks: ReadonlyArray<number>;
  tier: string;
  nation: string;
  /** Said once, over the first board. */
  hint?: string;
  typed: ReadonlyArray<string | null>;
  cursor: number;
  nudge: boolean;
  told: { name: string; blanks: ReadonlyArray<number>; guess: ReadonlyArray<string | null>; correct: boolean; verdict: string } | null;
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
  const slots = useRef<HTMLDivElement>(null);
  const keys = useRef<HTMLDivElement>(null);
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
  // A real keyboard presses the same solid keys.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (/^[a-z]$/i.test(e.key) && !e.metaKey && !e.ctrlKey) s()?.press(keys.current?.querySelector(`[data-k="${e.key.toUpperCase()}"]`) ?? null);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const act = (k: string) => (k === "<" ? p.onDelete() : p.onLetter(k));
  const keyOf = (e: React.SyntheticEvent) => (e.target as Element).closest<HTMLButtonElement>("button[data-k]:not([disabled])")?.dataset.k;
  return (
    <>
      {isTold && <div className="at-skip" onClick={p.onSkip} />}
      <div ref={slots} className="at-slots" data-testid="missing-letters-board">
        {!isTold &&
          p.blanks.map((_, slot) => (
            <button
              key={`${boardKey}-${slot}`}
              type="button"
              data-s={slot}
              aria-label={t("missingLetters.blankLabel", { n: slot + 1 })}
              onClick={() => p.onCursor(slot)}
              data-testid="missing-letters-blank"
            />
          ))}
      </div>
      <div className="at-deck at-keys">
        {p.hint && !isTold && (
          <p className="at-hint" data-testid="missing-letters-one-try">
            {p.hint}
          </p>
        )}
        <p className="at-ask">
          <em data-testid="missing-letters-tier">{p.tier}</em>
          <span>{t("missingLetters.clue")}</span>
          <em data-testid="missing-letters-clue">{p.nation}</em>
        </p>
        {/* A key acts the moment it is touched, not when the finger leaves it. */}
        <div
          ref={keys}
          className="at-keysbox"
          data-testid="missing-letters-keyboard"
          onPointerDown={(e) => {
            const k = keyOf(e);
            if (k && e.isPrimary) {
              e.preventDefault();
              act(k);
            }
          }}
          onClick={(e) => {
            const k = keyOf(e);
            if (k && e.detail === 0) act(k);
          }}
        >
          {ROWS.map((row, i) => (
            <div key={row} className="at-kr">
              {[...row].map((k) => (
                <button key={k} type="button" className="at-key" data-k={k} data-pad="key" data-c="paper" disabled={p.busy} data-testid={`missing-letters-key-${k}`}>
                  {k}
                </button>
              ))}
              {i === 2 && (
                <button
                  type="button"
                  className="at-key at-del"
                  data-k="<"
                  data-pad="key"
                  data-c="tan"
                  disabled={p.busy}
                  aria-label={t("missingLetters.backspace")}
                  data-testid="missing-letters-backspace"
                >
                  <Delete aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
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
            <span className="at-paper" data-testid="missing-letters-answer">
              {told.name}
            </span>
          </div>
        )}
      </div>
    </>
  );
}
