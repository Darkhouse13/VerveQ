/**
 * In front of every 3D game: the attic loads before the game starts, so no
 * clock runs and no question waits behind a loading bar. Someone arriving from
 * a reel must be playing within seconds: when the connection says it would
 * take longer, this visit is played flat at once and the attic keeps loading
 * for the next screen. A phone that cannot show it goes flat for good.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AtticFlat, attic, slowConnection, useAtticProgress, useAtticStatus } from "@/lib/attic";
import "./attic.css";

/** The player may always go on without it. */
const OFFER_FLAT_MS = 1500;
/** Long enough to know the connection's speed. */
const JUDGE_MS = 1300;
/** The longest anyone waits for the 3D. */
const PATIENCE_MS = 7000;

export function AtticGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation("play");
  const status = useAtticStatus();
  const progress = useAtticProgress();
  const [offer, setOffer] = useState(false);
  const [flat, setFlat] = useState(false);
  const waiting = !flat && (status === "idle" || status === "loading");
  useEffect(() => {
    if (!waiting) return;
    if (slowConnection()) {
      attic.giveUp();
      return;
    }
    void attic.load();
    const since = performance.now();
    const judge = window.setInterval(() => {
      const waited = performance.now() - since;
      if (waited >= JUDGE_MS && waited + attic.eta() > PATIENCE_MS) setFlat(true);
    }, 250);
    const id = window.setTimeout(() => setOffer(true), OFFER_FLAT_MS);
    return () => {
      window.clearInterval(judge);
      window.clearTimeout(id);
    };
  }, [waiting]);
  if (!waiting) return <AtticFlat.Provider value={flat}>{children}</AtticFlat.Provider>;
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
          <button type="button" className="at-plain" onClick={() => setFlat(true)} data-testid="attic-flat">
            {t("forgottenClub.goFlat")}
          </button>
        )}
      </div>
    </div>
  );
}
