/**
 * One matchday ticket: the player, the clock on the stub, and a blank for the
 * club. The form is on screen from the tap that asked for the player, before
 * the player has arrived: a phone only opens its keyboard inside that tap.
 */
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { PropButton } from "./PropButton";
import type { Player } from "./types";

export type Feedback =
  | { kind: "none" }
  | { kind: "wrong"; name: string }
  | { kind: "unknown"; suggest: { id: string; name: string } | null }
  | { kind: "pick"; options: Array<{ id: string; name: string }> }
  | { kind: "limit" }
  | { kind: "slow" }
  | { kind: "failed" };

/** Seconds a screen reader is told about; the visible clock shows them all. */
const SPOKEN = new Set([20, 10, 5]);
const HOT_S = 8;

/** Letters on the longer line when a name is set on at most two lines ("van der" / "Vaart"). */
function longestLine(name: string): number {
  const words = name.replace(/-/g, "- ").split(/\s+/);
  const cuts = words.map((_, i) => Math.max(words.slice(0, i).join(" ").length, words.slice(i).join(" ").length));
  return Math.max(Math.min(...cuts), ...words.map((w) => w.length));
}

export function AskView({
  player,
  deadline,
  inputRef,
  text,
  onText,
  onShoot,
  onPick,
  onSkip,
  feedback,
  bad,
  busy,
}: {
  player: Player | null;
  /** performance.now() at which the clock reads 0. */
  deadline: number | null;
  inputRef: RefObject<HTMLInputElement>;
  text: string;
  onText: (text: string) => void;
  onShoot: () => void;
  onPick: (clubId: string) => void;
  onSkip: () => void;
  feedback: Feedback;
  /** Bumped by every miss: replays the shake. */
  bad: number;
  busy: boolean;
}) {
  const { t } = useTranslation("play");
  const [seconds, setSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (deadline === null) {
      setSeconds(null);
      return;
    }
    const read = () => setSeconds(Math.ceil(Math.max(0, deadline - performance.now()) / 1000));
    read();
    const id = window.setInterval(read, 100);
    return () => window.clearInterval(id);
  }, [deadline]);

  // Deal the ticket in with each new player, again without remounting it.
  const ticketRef = useRef<HTMLDivElement>(null);
  const name = player ? `${player.first} ${player.last}` : null;
  useLayoutEffect(() => {
    const el = ticketRef.current;
    if (!el) return;
    el.classList.remove("fc-dealt");
    if (name === null) return;
    void el.offsetWidth;
    el.classList.add("fc-dealt");
  }, [name]);

  // Restart the shake without remounting the input (that would drop the keyboard).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.classList.remove("fc-bad");
    if (!bad) return;
    void el.offsetWidth;
    el.classList.add("fc-bad");
  }, [bad, inputRef]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) onShoot();
    else inputRef.current?.focus();
  };

  const message =
    feedback.kind === "wrong"
      ? t("forgottenClub.wrong", { club: feedback.name })
      : feedback.kind === "unknown"
        ? feedback.suggest
          ? t("forgottenClub.didYouMean")
          : t("forgottenClub.unknown")
        : feedback.kind === "pick"
          ? t("forgottenClub.which")
          : feedback.kind === "none"
            ? ""
            : feedback.kind === "limit"
              ? t("forgottenClub.limit")
              : feedback.kind === "slow"
                ? t("forgottenClub.slow")
                : t("forgottenClub.failed");
  const slips =
    feedback.kind === "pick" ? feedback.options : feedback.kind === "unknown" && feedback.suggest ? [feedback.suggest] : [];
  const longest = player ? longestLine(player.last) : 8;

  return (
    <main className="fc-view" data-testid="forgotten-club-ask">
      <div ref={ticketRef} className="fc-ticket">
        <div className="fc-who fc-paper" style={{ ["--fc-n" as string]: longest }}>
          {player && (
            <h1>
              {player.first && <span className="fc-first block">{player.first} </span>}
              <span className="fc-big fc-last block" data-testid="forgotten-club-player">{player.last}</span>
            </h1>
          )}
        </div>
        <div className="fc-stub fc-paper">
          <span role="timer" aria-hidden="true" className={seconds !== null && seconds <= HOT_S ? "fc-big fc-clock fc-hot" : "fc-big fc-clock"} data-testid="forgotten-club-clock">
            {seconds ?? ""}
          </span>
          <span className="sr-only" aria-live="assertive">
            {seconds !== null && SPOKEN.has(seconds) ? t("forgottenClub.secondsLeft", { count: seconds }) : ""}
          </span>
        </div>
        <form className="fc-paper" onSubmit={submit} noValidate>
          <input
            ref={inputRef}
            className="fc-answer"
            data-testid="forgotten-club-answer"
            aria-label={t("forgottenClub.askLabel")}
            placeholder={t("forgottenClub.placeholder")}
            value={text}
            onChange={(e) => {
              e.currentTarget.classList.remove("fc-bad");
              onText(e.target.value);
            }}
            maxLength={80}
            autoComplete="off"
            autoCapitalize="words"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
          />
          <PropButton type="submit" aria-disabled={busy || !player} data-testid="forgotten-club-shoot">
            {t("forgottenClub.shoot")}
          </PropButton>
        </form>
        <div className="fc-under">
          <div>
            <p className="fc-feedback" aria-live="polite" data-testid="forgotten-club-feedback">{message}</p>
            <PropButton look="plain" onClick={onSkip} disabled={!player} data-testid="forgotten-club-skip">
              {t("forgottenClub.skip")}
            </PropButton>
          </div>
          {slips.length > 0 && (
            <div className="fc-slips" data-testid="forgotten-club-slips">
              {slips.map((o) => (
                <PropButton key={o.id} look="slip" className="fc-paper" onClick={() => onPick(o.id)}>
                  {o.name}
                </PropButton>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
