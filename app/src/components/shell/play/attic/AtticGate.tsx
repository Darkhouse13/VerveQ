/**
 * In front of every 3D game: the attic loads before the game starts, so no
 * clock runs and no question waits behind a loading bar. A phone that cannot
 * show it, or a player who will not wait, goes straight to the flat screens.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { attic, slowConnection, useAtticProgress, useAtticStatus } from "@/lib/attic";
import "./attic.css";

/** Long enough for a good connection; then the choice is the player's. */
const OFFER_FLAT_MS = 4000;

export function AtticGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation("play");
  const status = useAtticStatus();
  const progress = useAtticProgress();
  const [offer, setOffer] = useState(false);
  const waiting = status === "idle" || status === "loading";
  useEffect(() => {
    if (!waiting) return;
    if (slowConnection()) attic.giveUp();
    else void attic.load();
    const id = window.setTimeout(() => setOffer(true), OFFER_FLAT_MS);
    return () => window.clearTimeout(id);
  }, [waiting]);
  if (!waiting) return <>{children}</>;
  return (
    <div className="at-load" data-testid="attic-loading">
      <p className="at-big">VerveQ</p>
      <div
        className="at-bar"
        role="progressbar"
        aria-label={t("forgottenClub.loading")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>
      <div className="at-load-more">
        {offer && (
          <button type="button" className="at-plain" onClick={attic.giveUp} data-testid="attic-flat">
            {t("forgottenClub.goFlat")}
          </button>
        )}
      </div>
    </div>
  );
}
