/**
 * The finish: tap to skip while the scene plays, the stamp when it lands, then
 * how rare the answer was: the club's sticker, a scale of five, and how many
 * players say the same. His other clubs are counted, never named.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Paint } from "./Paint";
import { PropButton } from "./PropButton";
import type { Reveal } from "./types";

export type HitStep = "scene" | "stamp" | "sheet";

export function HitView({
  reveal,
  step,
  late,
  last,
  busy,
  stickerOf,
  onSkip,
  onNext,
  onSheet,
}: {
  reveal: Reveal;
  step: HitStep;
  /** The answer arrived after the connection was gone too long. */
  late: boolean;
  last: boolean;
  busy: boolean;
  stickerOf: (clubId: string) => HTMLCanvasElement | null;
  onSkip: () => void;
  onNext: () => void;
  /** The sheet's height, once it is up: the scene moves clear of it. */
  onSheet: (height: number) => void;
}) {
  const { t } = useTranslation("play");
  const word = [
    t("forgottenClub.word.0"),
    t("forgottenClub.word.1"),
    t("forgottenClub.word.2"),
    t("forgottenClub.word.3"),
    t("forgottenClub.word.4"),
    t("forgottenClub.word.5"),
  ][reveal.pts];
  const longest = Math.min(16, word.length);
  const sheetRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (step !== "sheet") return;
    onSheet(sheetRef.current?.offsetHeight ?? 0);
  }, [step, onSheet]);
  useEffect(() => {
    if (step === "sheet") nextRef.current?.focus({ preventScroll: true });
  }, [step]);

  const { club, share, others } = reveal;
  const longestWord = club ? Math.max(...(club.short ?? club.name).split(/\s/).map((w) => w.length)) : 0;

  return (
    <main className="fc-view" data-testid="forgotten-club-hit" data-step={step}>
      {step === "scene" && (
        <PropButton look="layer" onClick={onSkip} data-testid="forgotten-club-skip-scene">
          {t("forgottenClub.tapToSkip")}
        </PropButton>
      )}
      <div aria-live="polite">
        {step !== "scene" && (
          <div
            className={cn("fc-stamp", step === "sheet" && "fc-up")}
            data-p={reveal.pts}
            data-testid="forgotten-club-verdict"
            style={{ ["--fc-n" as string]: longest, ["--fc-c" as string]: word.length }}
          >
            <h1 className="fc-big fc-word">{word}</h1>
            {reveal.club && (
              <p className="fc-points fc-paper">
                <b className="fc-big fc-plus">+{reveal.pts}</b>
                <span>{reveal.fixed ? t("forgottenClub.fixed", { club: reveal.club.name }) : reveal.club.name}</span>
              </p>
            )}
          </div>
        )}
      </div>
      {step === "sheet" && (
        <div className="fc-dock fc-sheet" ref={sheetRef} data-testid="forgotten-club-sheet">
          {club ? (
            <div className="fc-yours">
              <div className="fc-sticker fc-paper fc-you" style={{ ["--fc-tilt" as string]: "-1.4deg", ["--fc-w" as string]: longestWord }}>
                <Paint className="fc-pic block" canvas={stickerOf(club.id)} />
                <span lang="en">{club.short ?? club.name}</span>
              </div>
              <div className="fc-rare">
                <div className="fc-scale" role="img" aria-label={t("forgottenClub.rarity", { n: reveal.pts })} data-testid="forgotten-club-scale" data-p={reveal.pts}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <i key={n} className={cn(n <= reveal.pts && "fc-on")} />
                  ))}
                  <span>{t("forgottenClub.common")}</span>
                  <span>{t("forgottenClub.rare")}</span>
                </div>
                <p className="fc-lead" data-testid="forgotten-club-share">
                  {share !== null ? t("forgottenClub.share", { pct: share, club: club.short ?? club.name }) : t("forgottenClub.shareSoon")}
                </p>
                {others > 0 && <p className="fc-small">{t("forgottenClub.others", { count: others })}</p>}
              </div>
            </div>
          ) : (
            <p className="fc-lead">
              {late ? t("forgottenClub.late") : t("forgottenClub.leadNone", { name: reveal.last, count: others })}
            </p>
          )}
          <PropButton ref={nextRef} className="fc-wide" onClick={onNext} aria-disabled={busy} data-testid="forgotten-club-next">
            {last ? t("forgottenClub.takePhoto") : t("forgottenClub.next")}
          </PropButton>
        </div>
      )}
    </main>
  );
}
