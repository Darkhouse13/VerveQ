/** The five opponents in order, over the scene: what each one rewards, and how the team looks against it. */
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Card, Fixture } from "@/lib/drawEngine";
import type { DrawRules } from "@/lib/drawApi/types";
import { projectBestFive } from "./bookValue";
import { bonusRules } from "./chance";
import { useDrawT } from "./drawI18n";
import { opponentName, ruleLine } from "./words";

/** The rows alone: also on the page that explains the game. */
export function OpponentRows({ fixtures, beaten, team, rules }: { fixtures: ReadonlyArray<Fixture>; beaten: number; team?: ReadonlyArray<Card>; rules?: DrawRules }) {
  const t = useDrawT();
  const { i18n } = useTranslation();
  return (
    <ol className="dr-opps" data-testid="draw-opponents">
      {fixtures.map((f, i) => {
        const worth = team && team.length > 0 && rules ? projectBestFive([...team], f, bonusRules(rules)) : null;
        return (
          <li key={f.index} data-beaten={i < beaten ? "" : undefined} data-next={i === beaten ? "" : undefined} data-testid={`draw-opponent-${i}`}>
            <i aria-hidden="true">{i < beaten ? <Check strokeWidth={4} /> : i + 1}</i>
            <span>
              <b>{opponentName(f, t)}</b>
              {ruleLine(f, t, i18n?.language)}
              {worth !== null && i >= beaten && <em>{t("opponents.worth", { n: Math.round(worth) })}</em>}
            </span>
            <strong>
              <small>{t("opponents.beat")}</small>
              {f.threshold}
            </strong>
          </li>
        );
      })}
    </ol>
  );
}

export function Opponents(p: { fixtures: ReadonlyArray<Fixture>; beaten: number; team: ReadonlyArray<Card>; rules: DrawRules; onClose: () => void }) {
  const t = useDrawT();
  return (
    <div className="dr-over" role="dialog" aria-modal="true" aria-label={t("opponents.title")} onKeyDown={(e) => e.key === "Escape" && p.onClose()} data-testid="draw-opponents-panel">
      <h2 className="at-hq">{t("opponents.title")}</h2>
      <div className="dr-scroll">
        <OpponentRows fixtures={p.fixtures} beaten={p.beaten} team={p.team} rules={p.rules} />
        <p>{t("opponents.help")}</p>
      </div>
      <button type="button" className="at-go at-s" data-pad="key" data-c="slate" autoFocus onClick={p.onClose} data-testid="draw-opponents-close">
        {t("opponents.close")}
      </button>
    </div>
  );
}
