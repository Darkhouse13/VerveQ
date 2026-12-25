/** Daily Quiz in 3D: the question is on the old TV, the answers are the keys under it. */
import { useEffect, useLayoutEffect, useRef } from "react";
import { QuestionImage } from "@/components/QuestionImage";
import { ImageZoomModal } from "@/components/ImageZoomModal";
import type { AnswerState } from "../answerState";
import { Choices } from "./Choices";
import { fitText, moveTo, useStage, whole } from "./stage";

export interface QuizViewProps {
  /** The question on screen; a new one changes the channel. */
  questionKey: string;
  round: number;
  question: string;
  options: ReadonlyArray<string>;
  states: ReadonlyArray<AnswerState>;
  disabled: boolean;
  told: { correct: boolean; answer: string; why?: string | null } | null;
  image?: { url: string; alt: string; zoomed: boolean; onZoom: (open: boolean) => void };
  onPick: (idx: number) => void;
}

export function QuizView(p: QuizViewProps) {
  const tv = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLParagraphElement>(null);
  const box = useRef<[number, number] | null>(null);
  const refit = useRef(true);
  const stage = useStage({
    place(m) {
      const r = m.screen;
      const el = tv.current;
      if (!r || !el) return;
      const w = Math.round(r.w * 0.86);
      const h = Math.round(r.h * 0.84);
      // The camera breathes: the words follow it, but are only measured again when the screen really changes size.
      if (!box.current || Math.abs(w - box.current[0]) > 4 || Math.abs(h - box.current[1]) > 4) {
        box.current = [w, h];
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        refit.current = true;
      }
      if (refit.current && words.current) {
        refit.current = false;
        fitText(words.current, Math.max(24, Math.min(46, Math.round(w * 0.108))), 11);
      }
      moveTo(el, r.x - box.current[0] / 2, r.y - box.current[1] / 2);
    },
    // The screen with the wood around it.
    show: (m) => m.screen && { box: { ...m.screen, w: m.screen.w * 1.13, h: m.screen.h * 1.15 } },
  });
  const s = () => stage.current;
  useLayoutEffect(() => {
    refit.current = true;
  });
  // Without 3D there is no television to follow: the words take the room above the answers.
  useLayoutEffect(() => {
    const el = tv.current;
    if (!el || s()?.world()) return;
    const fit = () => words.current && fitText(words.current, Math.max(20, Math.min(34, Math.round(el.offsetWidth * 0.075))), 11);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [p.questionKey, p.told]); // eslint-disable-line react-hooks/exhaustive-deps -- `s` reads a ref
  useEffect(() => {
    s()?.tell("deal", { i: p.round });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new question, nothing else, deals
  }, [p.questionKey]);
  const isTold = p.told !== null;
  useEffect(() => {
    if (p.told) s()?.tell("reveal", { correct: p.told.correct });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTold]);
  const picture = p.image && !p.told ? p.image : null;
  return (
    <>
      <div ref={tv} className="at-tv" aria-live="polite">
        {picture ? (
          <button type="button" className="at-shot" onClick={() => picture.onZoom(true)} aria-label={picture.alt}>
            <QuestionImage imageUrl={picture.url} alt={picture.alt} boxClassName="h-full" />
          </button>
        ) : (
          <p ref={words} className="at-tq">
            {p.told ? (
              <>
                <b>{p.told.answer}</b>
                {p.told.why && (
                  <>
                    <br />
                    {whole(p.told.why)}
                  </>
                )}
              </>
            ) : (
              whole(p.question)
            )}
          </p>
        )}
      </div>
      <div className="at-deck">
        {p.image && (
          <p className="at-card" data-pad="plate" data-c="cream">
            {whole(p.question)}
          </p>
        )}
        <Choices options={p.options} states={p.states} disabled={p.disabled} onPick={p.onPick} stage={stage} />
      </div>
      {p.image?.zoomed && <ImageZoomModal imageUrl={p.image.url} open onClose={() => p.image?.onZoom(false)} />}
    </>
  );
}
