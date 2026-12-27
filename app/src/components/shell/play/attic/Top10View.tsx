/** Top 10 in 3D: ten flaps on the board under the cat's paws. Name one and its flap turns over. */
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useIn3d } from "@/lib/attic";
import { moveTo, useStage } from "./stage";
import { Typing } from "./Typing";

export interface Top10Row {
  /** "1", or nothing for a list in order of years. */
  place: string | null;
  /** Up on the board: named, or shown at the end. */
  name: string | null;
  clue: string;
  /** The clue for a narrow row. */
  short: string;
  found: boolean;
}

export interface Top10ViewProps {
  /** The list on screen; a new one deals a new board. */
  listKey: string;
  rows: ReadonlyArray<Top10Row>;
  /** "Premier League 2015/16" */
  tag: string;
  ask: string;
  missesLeft: number;
  missesTotal: number;
  misses: ReadonlyArray<string>;
  note: string;
  /** The note answers what was typed; else it is the rule, or nothing. */
  say: boolean;
  /** Said for every answer, also the ones the board shows. */
  aloud: string;
  /** Names to tap instead of typing one again. */
  options: ReadonlyArray<string>;
  shake: boolean;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onOption: (name: string) => void;
  onGiveUp: () => void;
  busy: boolean;
  sending: boolean;
  inputRef: RefObject<HTMLInputElement>;
  /** The game is over and all ten are up. */
  told: { won: boolean; line: string } | null;
  onResult: () => void;
}

/** Shorter rows (px) than this cannot be read. */
const MIN_ROW = 32;
/** ...and two lines need this much. */
const LOW_ROW = 44;
/** Two clubs in a season, or a clue too long for the narrowest row. */
const twoLines = (clue: string) => clue.includes(" / ") || clue.length > 22;
/** The board's width, and its height at k = 1, in the scene's own measure. */
const BOARD_W = 10;
const BOARD_H = 4.05;

export function Top10View(p: Top10ViewProps) {
  const { t } = useTranslation("play");
  const in3d = useIn3d();
  const board = useRef<HTMLOListElement>(null);
  const tall = useRef(0);
  const stage = useStage({
    // As tall as the room allows, with some of it left for the cat.
    show(m) {
      const room = stage.current?.room();
      const world = stage.current?.world();
      if (!room || !world || !m.board || !room.w) return undefined;
      const h = Math.max(Math.min(MIN_ROW * 5 + 14, room.h), Math.min(room.h * 0.82, room.w * 0.95));
      const k = Math.min(2.7, Math.max(0.6, ((h / room.w) * BOARD_W) / BOARD_H));
      // Rows too low for two lines keep the name alone.
      board.current?.toggleAttribute("data-low", h / 5 < LOW_ROW);
      if (Math.abs(k - tall.current) > 0.02) {
        tall.current = k;
        world.tell("size", { k });
        m = world.marks(0, 1) ?? m;
      }
      return { box: m.board!, above: room.h > h * 1.15 ? m.cat : undefined };
    },
    place(m) {
      const rows = board.current?.children;
      if (!rows) return;
      for (let i = 0; i < rows.length; i++) {
        const r = m[`r${i}`];
        const el = rows[i] as HTMLElement;
        if (!r) continue;
        moveTo(el, r.x - r.w / 2, r.y - r.h / 2);
        const w = `${r.w.toFixed(1)}px`;
        const h = `${r.h.toFixed(1)}px`;
        if (el.style.width !== w) el.style.width = w;
        if (el.style.height !== h) {
          el.style.height = h;
          el.style.setProperty("--rh", r.h.toFixed(1));
        }
      }
    },
  });
  const s = () => stage.current;

  const { listKey, rows, told } = p;
  const wasUp = useRef<number[]>([]);
  useEffect(() => {
    wasUp.current = rows.flatMap((r, i) => (r.found ? [i] : []));
    s()?.tell("deal", { up: [...wasUp.current] });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new list, nothing else, deals
  }, [listKey]);
  const count = rows.filter((r) => r.found).length;
  useEffect(() => {
    rows.forEach((r, i) => {
      if (!r.found || wasUp.current.includes(i)) return;
      wasUp.current = [...wasUp.current, i];
      s()?.tell("right", { row: i });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  const missed = useRef(p.misses.length);
  useEffect(() => {
    if (p.misses.length > missed.current) s()?.tell("nope");
    missed.current = p.misses.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.misses.length]);
  const isTold = told !== null;
  useEffect(() => {
    if (!told) return;
    p.inputRef.current?.blur();
    s()?.tell("reveal", { won: told.won });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTold]);

  // Behind the result the board is a small one again.
  useEffect(() => {
    const ref = stage;
    return () => ref.current?.tell("size", { k: 1 });
  }, [stage]);

  // Ending the game takes two taps: the key stands next to the ones he types on.
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const id = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(id);
  }, [sure]);
  useEffect(() => setSure(false), [listKey, p.value]);

  return (
    <>
      <ol ref={board} key={listKey} className="at-ten" data-flat={in3d ? undefined : ""} aria-label={`${p.tag}. ${p.ask}`} data-testid="top-10-board">
        {rows.map((r, i) => (
          <li
            key={i}
            data-up={r.found ? "" : undefined}
            data-late={!r.found && r.name ? "" : undefined}
            style={{ "--i": i, "--len": Math.max(8, (r.name?.length ?? 0) + 1) } as CSSProperties}
            data-testid="top-10-row"
          >
            {r.place && <i>{r.place}</i>}
            <span>
              {r.name && <b>{r.name}</b>}
              <small data-two={twoLines(r.short) ? "" : undefined} style={{ "--len": twoLines(r.short) ? Math.max(...r.short.split(/ \/ | · (?!.* \/ )/).map((x) => x.length)) + 2 : r.short.length } as CSSProperties}>
                {r.short === r.clue ? (
                  r.clue
                ) : (
                  <>
                    <span className="at-long">{r.clue}</span>
                    <span className="at-short">{r.short}</span>
                  </>
                )}
              </small>
            </span>
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite" data-testid="top-10-aloud">
        {p.aloud}
      </p>
      {told ? (
        <div className="at-deck">
          <p className="at-ask">
            <span data-testid="top-10-told">{told.line}</span>
          </p>
          <button type="button" className="at-go" data-pad="key" data-c="lime" onClick={p.onResult} data-testid="top-10-see-result">
            {t("top10.seeResult")}
          </button>
        </div>
      ) : (
        <div className="at-deck">
          <div className="at-row2">
            <p className="at-ask">
              <em style={{ "--len": p.tag.length } as CSSProperties} data-testid="top-10-tag">{p.tag}</em>
            </p>
            <span className="at-left" role="img" aria-label={t("top10.missesLeft", { count: p.missesLeft })} data-testid="top-10-lives" data-left={p.missesLeft}>
              {Array.from({ length: p.missesTotal }, (_, i) => (
                <i key={i} className={i < p.missesLeft ? undefined : "at-gone"} />
              ))}
            </span>
          </div>
          <p className="at-tenask" data-testid="top-10-ask">
            {p.ask}
          </p>
          <p key={`${p.note}${p.misses.length}`} className="at-note" data-say={p.say ? "" : undefined} data-testid="top-10-note">
            {p.note || p.misses.map((name, i) => <s key={i}>{name}</s>)}
          </p>
          <Typing
            value={p.value}
            onChange={p.onChange}
            onSubmit={p.onSubmit}
            label={t("attic.typeName")}
            go={p.sending ? t("careerPath.checking") : t("careerPath.guess")}
            busy={p.busy}
            shake={p.shake}
            inputRef={p.inputRef}
            inputTestId="top-10-input"
            goTestId="top-10-guess"
            testId="top-10"
          />
          <div className="at-ways">
            {p.options.length > 0 ? (
              p.options.map((name) => (
                <button key={name} type="button" className="at-plain" onPointerDown={(e) => e.preventDefault()} onClick={() => p.onOption(name)} disabled={p.busy} data-testid="top-10-option">
                  {name}
                </button>
              ))
            ) : (
              <button
                type="button"
                className="at-plain at-sk"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => (sure ? p.onGiveUp() : setSure(true))}
                disabled={p.busy}
                data-testid="top-10-give-up"
              >
                {sure ? t("top10.giveUpSure") : t("top10.giveUp")}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
