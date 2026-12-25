/** Higher or Lower in 3D: two players on columns as tall as their number. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useIn3d } from "@/lib/attic";
import { carry, useStage } from "./stage";

type Guess = "higher" | "lower";

export interface HighViewProps {
  a: { name: string; value: number };
  b: string;
  stat: string;
  context: string;
  /** The tier control, before the first call only. */
  before?: ReactNode;
  told: { correct: boolean; value: number } | null;
  pending: Guess | null;
  busy: boolean;
  onGuess: (guess: Guess) => void;
}

/** The number has rolled up: only then do the name and the key take their colour. */
const ROLLED_MS = 420;

export function HighView(p: HighViewProps) {
  const { t } = useTranslation("play");
  const in3d = useIn3d();
  const tags = useRef<{ a: HTMLDivElement | null; b: HTMLDivElement | null }>({ a: null, b: null });
  const started = useRef(false);
  const flip = useRef(false);
  const [flipped, setFlipped] = useState(false);
  const [lit, setLit] = useState(false);
  const width = useRef(0);
  const stage = useStage({
    place(m) {
      if (!m.footA || !m.footB) return;
      // As wide as they can be side by side, inside the page's edges.
      const w = Math.min(280, m.footB.x - m.footA.x - 8, 2 * (m.footA.x - 16));
      const resize = Math.abs(w - width.current) > 2;
      for (const [k, mark] of [["a", m.footA], ["b", m.footB]] as const) {
        const el = tags.current[k];
        if (!el) continue;
        if (resize) el.style.width = `${w.toFixed(0)}px`;
        carry(el, mark.x - (resize ? w : width.current) / 2, mark.y);
      }
      if (resize) {
        width.current = w;
        stage.current?.touch();
      }
    },
    show: (m) => m.show && { box: m.show, under: (tags.current.a?.offsetHeight ?? 48) + 4 },
  });
  const s = () => stage.current;
  const pair = `${p.a.name}|${p.a.value}|${p.b}`;
  useEffect(() => {
    const facts = { a: p.a.value, b: p.a.value };
    if (!started.current) {
      started.current = true;
      s()?.tell("deal", { ...facts, flip: false });
    } else {
      flip.current = !flip.current;
      setFlipped(flip.current);
      s()?.tell("next", facts);
    }
    setLit(false);
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new pair, nothing else, deals
  }, [pair]);
  const isTold = p.told !== null;
  useEffect(() => {
    if (!p.told) return;
    s()?.tell("reveal", { correct: p.told.correct, b: p.told.value });
    return s()?.later(() => setLit(true), ROLLED_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTold]);
  const verdict = p.told && lit ? (p.told.correct ? "right" : "wrong") : undefined;
  const key = (guess: Guess) => {
    const Icon = guess === "higher" ? TrendingUp : TrendingDown;
    const mine = p.pending === guess;
    return (
      <button
        type="button"
        className="at-go"
        data-pad="key"
        data-c="paper"
        data-lit={mine ? (verdict ?? "on") : undefined}
        data-off={p.pending && !mine ? "" : undefined}
        disabled={p.busy}
        // The call is made the moment the key is touched.
        onPointerDown={(e) => {
          if (!e.isPrimary || p.busy) return;
          e.preventDefault();
          s()?.press(e.currentTarget);
          p.onGuess(guess);
        }}
        onClick={(e) => {
          if (e.detail === 0) p.onGuess(guess);
        }}
        data-testid={`higher-lower-${guess}`}
      >
        <Icon strokeWidth={3} aria-hidden="true" />
        {t(`higherLower.${guess}`)}
      </button>
    );
  };
  return (
    <>
      <p className="at-ask at-two2">
        <span>{p.stat}</span>
        <em>{p.context}</em>
      </p>
      <div
        ref={(el) => {
          tags.current.a = el;
        }}
        className="at-tag at-a"
        data-pad="plate"
        data-c={flipped ? "pink" : "blue"}
        data-testid="higher-lower-card-a"
      >
        {!in3d && <b className="at-num">{p.a.value}</b>}
        {p.a.name}
      </div>
      <div
        ref={(el) => {
          tags.current.b = el;
        }}
        className="at-tag at-b"
        data-pad="plate"
        data-c={flipped ? "blue" : "pink"}
        data-lit={verdict}
        data-testid="higher-lower-card-b"
      >
        {!in3d && <b className="at-num">{p.told ? p.told.value : "?"}</b>}
        {p.b}
      </div>
      <div className="at-deck">
        {p.before}
        <p className="at-hq" aria-live="polite">
          {p.told ? `${p.b}: ${p.told.value}` : t("higherLower.ask", { value: p.a.value })}
        </p>
        <div className="at-pairb">
          {key("higher")}
          {key("lower")}
        </div>
      </div>
    </>
  );
}
