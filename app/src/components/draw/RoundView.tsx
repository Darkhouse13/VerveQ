/**
 * One opponent: five of the six play, each jumps as his points go up on the
 * board, and then the choice that is the game. Keep the points, or play on.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Flame, Snowflake } from "lucide-react";
import { useTranslation } from "react-i18next";
import { fixtureMultFor, squadSynergies } from "@/lib/drawEngine";
import type { DrawRules, DrawRunView } from "@/lib/drawApi/types";
import { around, moveTo, useStage } from "@/components/shell/play/attic/stage";
import { bestBench, bonusRules, inTen, winChance, type Hints } from "./chance";
import { useDrawT } from "./drawI18n";
import { Opponents } from "./Opponents";
import { bustKeepValue } from "./projection";
import { bonusShort, opponentName, ruleLine, shortName, times } from "./words";

/** The scene's own beats (games2.js, `draw`): a jump per player, then the total. */
const JUMP_MS = 360;
const TOTAL_MS = 1100;

export interface RoundViewProps {
  view: DrawRunView;
  rules: DrawRules;
  locked: boolean;
  /** 0 shows the outcome at once (tests). */
  revealMs: number;
  onBench: (squadIndex: number) => void;
  onBank: () => void;
  onPush: () => void;
  onContinue: () => void;
  /** The rounds whose outcome has been shown: nothing around the pitch may tell it sooner. */
  onTold?: (rounds: number) => void;
}

export function RoundView({ view, rules, locked, revealMs, onBench, onBank, onPush, onContinue, onTold }: RoundViewProps) {
  const t = useDrawT();
  const { i18n } = useTranslation();
  const language = i18n?.language;
  const names = useRef<HTMLDivElement>(null);
  const points = useRef<HTMLDivElement>(null);
  const [list, setList] = useState(false);
  // Rounds already told: a game reopened after one does not tell it again.
  const [seen, setSeen] = useState(view.rounds.length);
  const last = view.rounds[view.rounds.length - 1] ?? null;
  const choosing = view.phase === "bench" && view.rounds.length === seen;
  const playing = view.rounds.length > seen;
  const at = choosing || !last ? view.fixtureIndex : last.fixtureIndex;
  const fixture = view.fixtures[at];
  const hintsFor = useCallback((index: number): Hints => view.hints?.find((h) => h.fixtureIndex === index)?.byCard ?? null, [view.hints]);

  // The five on the pitch by place, and who sits out. A man who comes in takes the place of the one who goes.
  const weakest = useMemo(() => {
    let low = 0;
    view.squad.forEach((c, i) => {
      const mine = c.rating * fixtureMultFor(c, view.fixtures[view.fixtureIndex]);
      const his = view.squad[low].rating * fixtureMultFor(view.squad[low], view.fixtures[view.fixtureIndex]);
      if (mine < his) low = i;
    });
    return low;
  }, [view.squad, view.fixtures, view.fixtureIndex]);
  const line = (out: number) => view.squad.map((_, i) => i).filter((i) => i !== out);
  const [out, setOut] = useState(() => (choosing || !last ? weakest : view.squad.findIndex((c) => c.id === last.benchedCardId)));
  const [five, setFive] = useState(() => line(out));

  const stage = useStage({
    show: (m) => m.show && { box: m.show, under: 34, above: m.board && around(m.board, m.board) },
    place(m) {
      const gap = m.p0 && m.p1 ? m.p1.x - m.p0.x : 60;
      // Neighbours stand on two lines, so a name may run into the room beside it.
      for (const [box, key, w] of [[names.current, "p", gap * 1.9], [points.current, "h", 64]] as const) {
        [...(box?.children ?? [])].forEach((el, i) => {
          const r = m[`${key}${i}`];
          if (!r) return;
          const e = el as HTMLElement;
          e.style.width = `${w.toFixed(0)}px`;
          moveTo(e, r.x - w / 2, r.y + (key === "h" ? -12 : i % 2 ? -4 : 9));
        });
      }
    },
  });
  const s = () => stage.current;
  const bibs = (l: ReadonlyArray<number>) => l.map((who, i) => ({ bib: i, no: who + 2 }));

  useEffect(() => {
    if (!choosing) return;
    const next = line(weakest);
    setOut(weakest);
    setFive(next);
    s()?.tell("deal", { i: at, need: fixture.threshold });
    s()?.tell("field", { need: fixture.threshold, five: bibs(next) });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new opponent, nothing else, sets up the pitch
  }, [view.fixtureIndex, choosing]);
  // Reopened between two opponents: the five that played stand there.
  useEffect(() => {
    if (choosing || playing) return;
    s()?.tell("deal", { i: at, need: fixture.threshold });
    s()?.tell("field", { need: fixture.threshold, five: bibs(five) });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const done = useCallback(() => {
    setSeen(view.rounds.length);
    onTold?.(view.rounds.length);
    window.requestAnimationFrame(() => stage.current?.fit());
  }, [view.rounds.length, stage, onTold]);
  useEffect(() => {
    if (!playing || !last) return;
    const pts = five.map((i) => last.cards.find((c) => c.cardId === view.squad[i].id)?.contribution ?? 0);
    s()?.tell("play", { pts, need: last.threshold, total: last.score, cleared: last.cleared });
    if (revealMs === 0 || s()?.calm()) {
      done();
      return;
    }
    const id = window.setTimeout(done, pts.length * JUMP_MS + TOTAL_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one round, told once
  }, [playing]);

  const bench = (i: number) => {
    if (!choosing || locked || i === out) return;
    const who = five.indexOf(i);
    const next = five.map((x) => (x === i ? out : x));
    setFive(next);
    setOut(i);
    s()?.tell("swap", { who, five: bibs(next) });
  };

  if (list) return <Opponents fixtures={view.fixtures} beaten={view.rounds.filter((r) => r.cleared).length} team={view.squad} rules={rules} onClose={() => setList(false)} />;

  const hints = hintsFor(at);
  const team = five.map((i) => view.squad[i]);
  const bonuses = choosing ? squadSynergies(team, bonusRules(rules)) : (last?.synergies ?? []);
  const bonus = bonuses.map((b) => bonusShort(b, view.squad, t, language)).join(" · ");
  const chance = (p: number) => {
    const n = inTen(p);
    return n === 10 ? t("chance.sure") : n === 0 ? t("chance.none") : t("chance.n", { n });
  };
  const next = view.phase === "decision" ? view.fixtures[at + 1] : null;
  const best = next ? bestBench(view.squad, next, rules, hintsFor(at + 1)) : null;
  const whole = (n: number) => Math.round(n).toLocaleString(language ?? "en");

  const opponent = (
    <p className="at-ask at-two2" data-testid="draw-opponent">
      <span>{t("round.opponent", { n: at + 1, total: rules.fixtureCount, name: opponentName(fixture, t) })}</span>
      <em>{ruleLine(fixture, t, language)}</em>
    </p>
  );
  const tags = (
    <>
      <div ref={names} className="at-names" aria-hidden="true">
        {five.map((i, place) => (
          <div key={place} className="at-nm">
            <b>{shortName(view.squad[i].name)}</b>
          </div>
        ))}
      </div>
      <div ref={points} className="at-names" aria-hidden="true">
        {playing &&
          last &&
          five.map((i, place) => (
            <div key={place} className="dr-pts at-big" style={{ animationDelay: `${place * JUMP_MS}ms` }}>
              +{Math.round(last.cards.find((c) => c.cardId === view.squad[i].id)?.contribution ?? 0)}
            </div>
          ))}
      </div>
    </>
  );

  if (choosing || playing) {
    return (
      <>
        {opponent}
        {tags}
        {playing && <div className="at-skip" onClick={done} data-testid="draw-skip" />}
        <div className="at-deck" data-testid="draw-round-stage" data-revealing={playing ? "" : undefined}>
          <p className="at-hq">{t("round.who")}</p>
          <div className="dr-six" role="radiogroup" aria-label={t("round.who")}>
            {view.squad.map((card, i) => {
              const hint = hints?.[card.id];
              const mult = fixtureMultFor(card, fixture);
              const sign = hint === "HOT" ? t("round.hot") : hint === "COLD" ? t("round.cold") : "";
              return (
                <button
                  key={card.id}
                  type="button"
                  role="radio"
                  aria-checked={out === i}
                  aria-label={[card.name, card.rating, mult !== 1 && times(mult), sign, out === i && t("round.out")].filter(Boolean).join(", ")}
                  className="dr-man"
                  data-pad="key"
                  data-c={out === i ? "slate" : "paper"}
                  disabled={locked || playing}
                  onClick={() => bench(i)}
                  data-testid={`draw-squad-chip-${i}`}
                >
                  <b>{shortName(card.name)}</b>
                  <span>
                    {out === i ? (
                      t("round.out")
                    ) : (
                      <>
                        {card.rating}
                        {mult !== 1 && <i data-up={mult > 1 ? "" : undefined}>{times(mult)}</i>}
                      </>
                    )}
                    {hint === "HOT" && <Flame aria-hidden="true" data-testid={`draw-hot-${i}`} />}
                    {hint === "COLD" && <Snowflake aria-hidden="true" data-testid={`draw-cold-${i}`} />}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="dr-tell" aria-live="polite" data-testid="draw-chance">
            <b>{t("round.need", { n: fixture.threshold, chance: chance(winChance(team, fixture, rules, hints)) })}</b>
            {bonus && <span>{bonus}</span>}
            {hints && at === 0 && <span className="dr-nice">{t("round.signs", { n: Math.round((rules.hintReliability ?? 0) * 10) })}</span>}
          </p>
          <div className="at-two">
            <button type="button" className="at-go at-s" data-pad="key" data-c="slate" disabled={playing} onClick={() => setList(true)} data-testid="draw-opponents-open">
              {t("opponents.title")}
            </button>
            <button type="button" className="at-go at-s" data-pad="key" data-c="lime" disabled={locked || playing} onClick={() => onBench(out)} data-testid="draw-confirm-bench">
              {t("round.play")}
            </button>
          </div>
        </div>
      </>
    );
  }

  const beat = last?.cleared ?? false;
  return (
    <>
      {opponent}
      {tags}
      <div className="at-deck" data-testid="draw-round-stage">
        <div aria-live="polite" className="dr-end" data-testid="draw-verdict" data-ok={beat}>
          <h2 className="at-hq">{t(beat ? "round.won" : "round.lost", { name: opponentName(fixture, t) })}</h2>
          {last && (
            <p>
              {t("round.score", { score: whole(last.score), need: whole(last.threshold) })}
              {bonus && <span className="block">{bonus}</span>}
            </p>
          )}
        </div>
        {next && best ? (
          <>
            <div className="at-card dr-next" data-pad="plate" data-c="cream" data-testid="draw-next">
              <p>
                <b>{t("round.next", { name: opponentName(next, t), n: next.threshold })}</b>
                <small>{ruleLine(next, t, language)}</small>
                <b data-testid="draw-next-chance">{t("round.best", { chance: chance(best.chance) })}</b>
                <small>{t("round.risk", { n: whole(bustKeepValue(view.cumulative, rules)) })}</small>
              </p>
            </div>
            <div className="at-pairb">
              <button type="button" className="at-go" data-pad="key" data-c="paper" disabled={locked} onClick={onBank} data-testid="draw-bank">
                {t("round.keep", { n: whole(view.cumulative) })}
              </button>
              <button type="button" className="at-go" data-pad="key" data-c="paper" disabled={locked} onClick={onPush} data-testid="draw-push">
                {t("round.on")}
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="at-go" data-pad="key" data-c="lime" disabled={locked} onClick={onContinue} data-testid="draw-continue">
            {t("round.result")}
          </button>
        )}
      </div>
    </>
  );
}
