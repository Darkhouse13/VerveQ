/** Arena in 3D: everyone in the room stands on a box on the pitch, and the right answers jump. */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { QuestionImage } from "@/components/QuestionImage";
import type { AnswerState } from "../answerState";
import { Choices } from "./Choices";
import { fitText, moveTo, useStage, useStageRef, whole } from "./stage";
import { Verdict } from "./Verdict";

/** The pitch holds five: the room's limit (convex/lib arena capacity). */
const BOXES = 5;
/** High enough on the screen to be seen over the sheet. */
const ROOM_LIFT = 0.31;
/** On a phone held sideways the podium has the left of the screen to itself (attic.css). */
const isSideways = () => window.matchMedia("(max-height: 500px) and (orientation: landscape)").matches;
/** Shirt colours: each their own, or their team's. */
const TEAM_BIB: Record<string, number> = { A: 0, B: 1 };

export interface ArenaFigure {
  id: string;
  name: string;
  isMe: boolean;
  team?: string | null;
  /** Under the name. During a question: the score from before it. */
  detail: string;
  /** Their phone is off the room: `detail` says so. */
  away?: boolean;
}

const boxes = (players: ReadonlyArray<ArenaFigure>) =>
  players.slice(0, BOXES).map((p, i) => ({ bib: (p.team && TEAM_BIB[p.team]) ?? i }));
const roomKey = (players: ReadonlyArray<ArenaFigure>) => players.map((p) => `${p.id}${p.team ?? ""}`).join("|");

/** Lobby, countdown, break and final: the room on the pitch, behind the sheet. */
export function ArenaScene({ players, ranks }: { players: ReadonlyArray<ArenaFigure>; ranks?: ReadonlyArray<number> }) {
  const inScene = useStageRef() !== null;
  return inScene ? <Room players={players} ranks={ranks} /> : null;
}

function Room({ players, ranks }: { players: ReadonlyArray<ArenaFigure>; ranks?: ReadonlyArray<number> }) {
  const final = ranks != null;
  const stage = useStage({ lift: () => (final && isSideways() ? 0 : ROOM_LIFT) });
  useEffect(() => {
    stage.current?.tell("deal", { i: -1, in: {}, at: {}, players: boxes(players) });
    if (ranks) stage.current?.tell("final", { players: boxes(players).map((b, i) => ({ ...b, rank: ranks[i] })) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- someone came, left or changed team
  }, [roomKey(players), final]);
  // The podium needs more of the screen than a lobby does.
  return <span hidden data-arena={final ? "final" : "room"} />;
}

export interface ArenaViewProps {
  questionKey: string;
  number: number;
  total: number;
  players: ReadonlyArray<ArenaFigure>;
  /** The question; `null` when it is only a picture to name. */
  question: string | null;
  eyebrow?: string;
  image?: { url: string; alt: string };
  /** The clock while the question is open. */
  timer: ReactNode;
  options: ReadonlyArray<string>;
  states: ReadonlyArray<AnswerState>;
  /** Who picked each option, once everyone may know. */
  picks?: ReadonlyArray<string>;
  /** A question answered by typing. */
  typing?: ReactNode;
  disabled: boolean;
  onPick: (idx: number) => void;
  note: string;
  /** I have answered: my figure hops. */
  locked: boolean;
  /** Per player, once the answer is out. */
  right: ReadonlyArray<boolean> | null;
  verdict: { correct: boolean; verdict: string; lines: string[] } | null;
}

export function ArenaView(p: ArenaViewProps) {
  const names = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLParagraphElement>(null);
  const stage = useStage({
    show: (m) => m.show && { box: m.show, under: 40 },
    place(m) {
      [...(names.current?.children ?? [])].forEach((el, i) => {
        const r = m[`p${i}`];
        if (!r) return;
        const e = el as HTMLElement;
        const next = m[`p${i + 1}`] ?? m[`p${i - 1}`];
        const gap = next ? Math.abs(next.x - r.x) : 110;
        if (p.players.length === 2) {
          // Two names that stand close lean away from each other, so both can be read whole.
          const w = Math.max(gap - 6, 104);
          e.style.width = `${w.toFixed(0)}px`;
          moveTo(e, i === 0 ? r.x + gap / 2 - 3 - w : r.x - gap / 2 + 3, r.y);
          return;
        }
        const w = Math.min(110, gap - 4);
        e.style.width = `${w.toFixed(0)}px`;
        moveTo(e, r.x - w / 2, r.y);
      });
    },
  });
  const s = () => stage.current;
  useEffect(() => {
    s()?.tell("deal", { i: p.number, n: p.total, in: {}, at: {}, players: boxes(p.players) });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new question or a changed room
  }, [p.questionKey, roomKey(p.players)]);
  useEffect(() => {
    if (p.locked) s()?.tell("in", { who: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.locked]);
  const isTold = p.right !== null;
  useEffect(() => {
    if (p.right) s()?.tell("reveal", { right: p.right.map(Number) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTold]);
  useLayoutEffect(() => {
    if (card.current) fitText(card.current, window.matchMedia("(min-width: 1000px) and (min-height: 600px)").matches ? 25 : 20, 13);
  }, [p.questionKey]);
  return (
    <>
      <div ref={names} className="at-names" data-testid="arena-players">
        {p.players.slice(0, BOXES).map((x) => (
          <div key={x.id} className={x.isMe ? "at-nm at-me" : "at-nm"}>
            <b>{x.name}</b>
            <span>{x.detail}</span>
          </div>
        ))}
      </div>
      <div className="at-deck">
        {p.timer}
        {p.image && (
          <div className="at-pic">
            <QuestionImage imageUrl={p.image.url} alt={p.image.alt} boxClassName="h-full" />
          </div>
        )}
        {p.question && (
          <p ref={card} className="at-card" data-pad="plate" data-c="cream">
            <span>
              {p.eyebrow && <small>{p.eyebrow}</small>}
              {whole(p.question)}
            </span>
          </p>
        )}
        {p.typing ?? <Choices options={p.options} states={p.states} under={p.picks} disabled={p.disabled} onPick={p.onPick} stage={stage} />}
        <p className="at-note" aria-live="polite">
          {p.note}
        </p>
      </div>
      <Verdict told={p.verdict} testId="arena-verdict" />
    </>
  );
}
