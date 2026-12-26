/** Over the grid, like the search: the clubs a player can ask for, on plates in their colours. */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { clubsFor, type GridClub } from "@/lib/gridClub";
import { clubKit } from "./clubKit";
import { inkOn } from "./stage";

export function ClubPicker({ club, onPick, onClose }: { club: GridClub | null; onPick: (club: GridClub | null) => void; onClose: () => void }) {
  const { t } = useTranslation("play");
  const now = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    now.current?.focus({ preventScroll: true });
    now.current?.scrollIntoView?.({ block: "nearest" });
  }, []);
  return (
    <div className="at-find at-pick" role="dialog" aria-modal="true" aria-labelledby="grid-club-title" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <h2 id="grid-club-title" className="at-fw">{t("grid.clubTitle")}</h2>
      <ul className="at-clubs" data-testid="grid-clubs">
        {[null, ...clubsFor(navigator.language)].map((c) => {
          const colour = c ? (clubKit(c)?.a ?? null) : null;
          return (
            <li key={c ?? ""}>
              <button
                type="button"
                ref={c === club ? now : undefined}
                aria-pressed={c === club}
                data-ink={colour ? inkOn(colour) : "dark"}
                style={colour ? { background: colour } : undefined}
                onClick={() => onPick(c)}
              >
                {c ?? t("grid.clubAny")}
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="at-go at-s" data-pad="key" data-c="slate" onClick={onClose} data-testid="grid-clubs-close">
        {t("grid.close")}
      </button>
    </div>
  );
}
