/** Picking the team: three toys on their boxes, one goes with you. Six times. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { countryName } from "@/lib/countryName";
import { fixtureMultFor, largestChain, squadSynergies, SYNERGY_FAMILIES } from "@/lib/drawEngine";
import type { Card } from "@/lib/drawEngine";
import type { DrawRules, DrawRunView } from "@/lib/drawApi/types";
import { useStage } from "@/components/shell/play/attic/stage";
import { around } from "@/components/shell/play/attic/stage";
import { bonusRules } from "./chance";
import { useDrawT, type DrawT } from "./drawI18n";
import { Opponents } from "./Opponents";
import { ageName, bonusLine, clubName, formatMult, opponentName, sharedName, shortName } from "./words";

const PAINT = ["blue", "pink", "orange"] as const;

/** What the players picked so far already give, or nearly give. */
function bonusSoFar(cards: ReadonlyArray<Card>, rules: DrawRules, t: DrawT, language?: string): string | null {
  const given = squadSynergies([...cards], bonusRules(rules));
  if (given.length > 0) return given.map((s) => bonusLine(s, cards, t, language)).join(" · ");
  const first = rules.synergyTable.findIndex((m) => m > 1);
  for (const family of SYNERGY_FAMILIES) {
    const { tag, chain } = largestChain([...cards], family);
    if (first > 0 && chain === first - 1 && chain > 1) {
      return t("bonus.almost", { n: chain, what: sharedName(family, tag, cards, t, language), mult: formatMult(rules.synergyTable[first]) });
    }
  }
  return null;
}

export function DraftView({ view, rules, locked, onPick }: { view: DrawRunView; rules: DrawRules; locked: boolean; onPick: (offer: number) => void }) {
  const t = useDrawT();
  const { i18n } = useTranslation();
  const language = i18n?.language;
  const offers = view.currentRow ?? [];
  const [on, setOn] = useState<number | null>(null);
  const [list, setList] = useState(false);
  const stage = useStage({ show: (m) => m.show && { box: list ? m.show : m.show, above: m.board && around(m.board, m.board) } });
  const s = () => stage.current;
  useEffect(() => {
    setOn(null);
    s()?.tell("deal", { i: view.rowIndex, need: view.fixtures[0]?.threshold ?? 0, no: view.rowIndex * 3 + 2 });
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new row, nothing else, deals
  }, [view.rowIndex]);
  const him = on === null ? null : (offers[on] ?? null);
  const same = (card: Card, has: (c: Card) => boolean) => view.squad.filter((c) => c.id !== card.id && has(c)).length;
  const pick = () => {
    if (on === null || locked) return;
    s()?.tell("pick", { who: on });
    onPick(on);
  };
  if (list) return <Opponents fixtures={view.fixtures} beaten={0} team={view.squad} rules={rules} onClose={() => setList(false)} />;

  const good = him ? view.fixtures.filter((f) => fixtureMultFor(him, f) > 1).map((f) => opponentName(f, t)) : [];
  const bad = him ? view.fixtures.filter((f) => fixtureMultFor(him, f) < 1).map((f) => opponentName(f, t)) : [];
  const bonus = bonusSoFar(him ? [...view.squad, him] : view.squad, rules, t, language);
  return (
    <>
      <p className="at-ask at-two2">
        <span data-testid="draw-pick-count">{t("team.ask", { n: view.rowIndex + 1, total: rules.rows })}</span>
      </p>
      <div className="at-deck" data-testid="draw-draft-stage">
        <div className="dr-three" role="group" aria-label={t("team.ask", { n: view.rowIndex + 1, total: rules.rows })}>
          {offers.map((card, i) => {
            const line = (text: string, n: number) => (
              <span key={text} data-n={n > 0 ? "" : undefined}>
                {text}
                {n > 0 && <b>{n + 1}</b>}
              </span>
            );
            return (
              <button
                key={`${view.rowIndex}-${card.id}`}
                type="button"
                className="dr-card"
                data-pad="key"
                data-c={PAINT[i % PAINT.length]}
                data-lit={on === i ? "on" : undefined}
                data-off={on !== null && on !== i ? "" : undefined}
                aria-pressed={on === i}
                aria-label={`${card.name}, ${card.rating}`}
                disabled={locked}
                onClick={() => {
                  setOn(i);
                  s()?.tell("on", { on: i });
                }}
                data-testid={`draw-offer-${i}`}
              >
                <strong>{card.rating}</strong>
                <b className="dr-name" style={{ "--len": Math.max(...shortName(card.name).split(/[\s-]/).map((w) => w.length)) } as React.CSSProperties}>
                  {shortName(card.name)}
                </b>
                <small>
                  <span>{t(`position.${card.position}`)}</span>
                  {line(countryName(card.nation, language), same(card, (c) => c.nation === card.nation))}
                  {line(ageName(card.eraIndex, t), same(card, (c) => c.era === card.era))}
                  {card.clubs.map((tag) => line(clubName(tag), same(card, (c) => c.clubs.includes(tag))))}
                </small>
              </button>
            );
          })}
        </div>
        <p className="dr-tell" aria-live="polite" data-testid="draw-tell">
          {him ? (
            <>
              {good.length > 0 && <span>{t("team.strong", { names: good.join(", ") })}</span>}
              {bad.length > 0 && <span>{t("team.weak", { names: bad.join(", ") })}</span>}
              {bonus && <b>{bonus}</b>}
              {!good.length && !bad.length && !bonus && <span>{t("team.even")}</span>}
            </>
          ) : view.squad.length > 0 ? (
            <>
              <span>{t("team.yours", { names: view.squad.map((c) => shortName(c.name)).join(", ") })}</span>
              {bonus && <b>{bonus}</b>}
            </>
          ) : (
            <span>{t("team.none")}</span>
          )}
        </p>
        <div className="at-two">
          <button type="button" className="at-go at-s" data-pad="key" data-c="slate" onClick={() => setList(true)} data-testid="draw-opponents-open">
            {t("opponents.title")}
          </button>
          <button
            type="button"
            className="at-go at-s dr-cut"
            data-pad="key"
            data-c="lime"
            data-off={him ? undefined : ""}
            aria-disabled={!him || undefined}
            disabled={locked}
            onClick={pick}
            data-testid="draw-confirm-pick"
          >
            {him ? t("team.pick", { name: shortName(him.name) }) : t("team.choose")}
          </button>
        </div>
      </div>
    </>
  );
}
