/**
 * The finish: tap to skip while the scene plays, the stamp when it lands, then
 * every club he wore as a row of stickers with what each was worth.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Paint } from "./Paint";
import { PropButton } from "./PropButton";
import type { Reveal } from "./types";

export type HitStep = "scene" | "stamp" | "sheet";

/** Tilts, in a fixed order so the stickers never move between renders. */
const TILT = [-1.4, 0.7, 0, 1.4, -0.7];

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
  const rowRef = useRef<HTMLUListElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (step !== "sheet") return;
    onSheet(sheetRef.current?.offsetHeight ?? 0);
    const you = rowRef.current?.querySelector<HTMLElement>(".fc-you");
    if (you && rowRef.current) rowRef.current.scrollLeft = you.offsetLeft - rowRef.current.clientWidth / 2 + 46;
  }, [step, onSheet]);
  useEffect(() => {
    if (step === "sheet") nextRef.current?.focus({ preventScroll: true });
  }, [step]);

  const lead = late
    ? t("forgottenClub.late")
    : reveal.pts === 5
      ? t("forgottenClub.leadFive")
      : reveal.pts > 0
        ? t("forgottenClub.leadSome", { name: reveal.last })
        : t("forgottenClub.leadNone", { name: reveal.last });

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
          <p className="fc-lead">{lead}</p>
          <ul className="fc-row" ref={rowRef}>
            {reveal.clubs.map((c, i) => (
              <li
                key={c.id}
                className={cn("fc-sticker fc-paper", c.id === reveal.club?.id && "fc-you")}
                style={{
                  ["--fc-tilt" as string]: `${TILT[(i * 2) % TILT.length]}deg`,
                  ["--fc-w" as string]: Math.max(...(c.short ?? c.name).split(/\s/).map((w) => w.length)),
                }}
              >
                <Paint className="fc-pic block" canvas={stickerOf(c.id)} />
                <span lang="en">{c.short ?? c.name}</span>
                <b aria-hidden="true">{c.pts}</b>
                <span className="sr-only">{t("forgottenClub.points", { count: c.pts })}</span>
              </li>
            ))}
          </ul>
          <PropButton ref={nextRef} className="fc-wide" onClick={onNext} aria-disabled={busy} data-testid="forgotten-club-next">
            {last ? t("forgottenClub.takePhoto") : t("forgottenClub.next")}
          </PropButton>
        </div>
      )}
    </main>
  );
}
