/** Blitz in 3D: the red hand sweeps the alarm clock once; a miss knocks it three seconds on. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { QuestionImage } from "@/components/QuestionImage";
import { ImageZoomModal } from "@/components/ImageZoomModal";
import { cn } from "@/lib/utils";
import type { AnswerState } from "../answerState";
import { Choices } from "./Choices";
import { fitText, moveTo, useStage, whole } from "./stage";

const WINDOW_S = 60;
const HURRY_S = 10;

export interface BlitzViewProps {
  questionKey: string;
  question: string;
  options: ReadonlyArray<string>;
  states: ReadonlyArray<AnswerState>;
  disabled: boolean;
  told: { correct: boolean } | null;
  /** The server's end of the run: the only clock there is. */
  endTimeMs: number;
  penalty: boolean;
  image?: { url: string; alt: string; zoomed: boolean; onZoom: (open: boolean) => void };
  onPick: (idx: number) => void;
  onExpired: () => void;
}

export function BlitzView(p: BlitzViewProps) {
  const { t } = useTranslation("play");
  const clock = useRef<HTMLElement>(null);
  const card = useRef<HTMLParagraphElement>(null);
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((p.endTimeMs - Date.now()) / 1000)));
  const stage = useStage({
    place(m) {
      if (m.clock && clock.current) moveTo(clock.current, m.clock.x - 50, m.clock.y - 20);
    },
    show: (m) => m.show && { box: m.show },
  });
  const s = () => stage.current;
  const { endTimeMs, onExpired } = p;
  const expired = useRef(onExpired);
  expired.current = onExpired;
  useEffect(() => {
    const tick = () => {
      const ms = Math.max(0, endTimeMs - Date.now());
      setLeft(Math.ceil(ms / 1000));
      s()?.world()?.left(ms / 1000 / WINDOW_S, 1 / WINDOW_S);
      if (ms > 0) return;
      window.clearInterval(id);
      s()?.tell("end");
      expired.current();
    };
    const id = window.setInterval(tick, 100);
    tick();
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endTimeMs]);
  const n = useRef(0);
  useEffect(() => {
    s()?.tell("deal", { i: n.current++ });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new question, nothing else, deals
  }, [p.questionKey]);
  useLayoutEffect(() => {
    if (card.current) fitText(card.current, window.matchMedia("(min-width: 1000px) and (min-height: 600px)").matches ? 25 : 20, 14);
  }, [p.questionKey]);
  const isTold = p.told !== null;
  useEffect(() => {
    if (p.told) s()?.tell("reveal", { correct: p.told.correct });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTold]);
  return (
    <>
      <b
        ref={clock}
        className={cn("at-bsec at-big", left <= HURRY_S && "at-hot", p.penalty && "at-hit")}
        role="timer"
        aria-label={t("ambient.seconds", { seconds: left })}
      >
        {left}
      </b>
      <div className="at-deck">
        {p.image && (
          <button type="button" className="at-shot at-pic" onClick={() => p.image?.onZoom(true)} aria-label={p.image.alt}>
            <QuestionImage imageUrl={p.image.url} alt={p.image.alt} boxClassName="h-full" />
          </button>
        )}
        <p ref={card} className="at-card" data-pad="plate" data-c="cream">
          <span>{whole(p.question)}</span>
        </p>
        <Choices options={p.options} states={p.states} disabled={p.disabled} onPick={p.onPick} stage={stage} />
      </div>
      {p.image?.zoomed && <ImageZoomModal imageUrl={p.image.url} open onClose={() => p.image?.onZoom(false)} />}
    </>
  );
}
