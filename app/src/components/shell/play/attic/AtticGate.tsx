/**
 * In front of every 3D game: the attic is made ready for it before it starts, so no
 * clock runs and no question waits behind a loading bar. Someone arriving from
 * a reel must be playing within seconds: when the connection says it would
 * take longer, this visit is played flat at once and the attic keeps loading
 * for the next screen. A phone that cannot show it goes flat for good.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { AtticGame } from "@/attic/world.js";
import { AtticFlat, attic, slowConnection, useAtticHas, useAtticProgress, useAtticStatus } from "@/lib/attic";
import { OFFER_FLAT_MS, whenTooLong } from "@/lib/atticWait";
import "./attic.css";

export function AtticGate({ game, children }: { game: AtticGame; children: ReactNode }) {
  const { t } = useTranslation("play");
  const status = useAtticStatus();
  const here = useAtticHas(game);
  const progress = useAtticProgress();
  const [offer, setOffer] = useState(false);
  const [flat, setFlat] = useState(false);
  const waiting = !flat && status !== "off" && !here;
  useEffect(() => {
    if (!waiting) return;
    if (slowConnection()) {
      attic.giveUp();
      return;
    }
    void attic.load(game);
    const stop = whenTooLong(() => setFlat(true));
    const id = window.setTimeout(() => setOffer(true), OFFER_FLAT_MS);
    return () => {
      stop();
      window.clearTimeout(id);
    };
  }, [waiting, game]);
  // Played flat while the 3D is still on its way: it must not take the phone's time from the game.
  const meanwhile = flat && status !== "off" && !here;
  useEffect(() => {
    if (!meanwhile) return;
    attic.playFlat();
    return () => attic.goOn();
  }, [meanwhile]);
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
