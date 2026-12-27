/**
 * The DAILY GAMES' retention loop — the result-card pieces that give a player
 * a reason (streak), a reminder (email) and a rival (challenge) to come back
 * tomorrow. Shared by Who's Older? (the default), Missing Letters and Forgotten
 * Club via the `game` prop, which picks the copy namespace, test ids and analytics events.
 * Server rules: convex/lib/whosOlderRetention.ts + convex/lib/dailyGames.ts.
 *
 * Since VerveQ ONE P2.2 these sit on the shared ResultScreen
 * (components/shell/play/result): the streak is a quiet line under the hero,
 * the reminder one link in the bottom line, and nothing here is lime — the
 * screen's one lime button is Share.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useUtcMidnightCountdown } from "@/hooks/useUtcMidnightCountdown";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useTranslation } from "react-i18next";
import { BellRing, Flame, Mail, Swords } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { cn } from "@/lib/utils";
import type { DailyGame } from "../../../../../convex/lib/dailyGames";
import { api } from "../../../../../convex/_generated/api";

export type { DailyGame };
/** Forgotten Club and Top 10 launched after the email reminder ended (2026-11-27): they have no reminder copy. */
type ReminderGame = Exclude<DailyGame, "forgotten" | "top10">;

/** Per game: i18n namespace key, test-id prefix and analytics event names. */
const GAME_UI = {
  forgotten: { ns: "forgottenClub", tid: "forgotten-club" },
  top10: { ns: "top10", tid: "top-10" },
  older: {
    ns: "whosOlder",
    tid: "whos-older",
    events: {
      reminderShown: "whos_older_reminder_shown",
      reminderSubscribed: "whos_older_reminder_subscribed",
      reminderTurnedOff: "whos_older_reminder_turned_off",
    },
  },
  letters: {
    ns: "missingLetters",
    tid: "missing-letters",
    events: {
      reminderShown: "missing_letters_reminder_shown",
      reminderSubscribed: "missing_letters_reminder_subscribed",
      reminderTurnedOff: "missing_letters_reminder_turned_off",
    },
  },
} as const;

type Run = {
  playedToday: boolean;
  current: number;
  best: number;
  rest: number;
  rested: number;
  wonBack: boolean;
  winBack: { days: number; dateKey: string } | null;
};

/** The days of a run are shown seven at a time: every seventh earns a rest day. */
const WEEK = 7;

/**
 * The run under the result hero: which day it is, seven marks filling up, what
 * keeps it going tomorrow and how many missed days it can take. One run for
 * every daily game (convex/lib/dailyGames.ts dailyRun). A run lost by a single
 * day is offered back here, in place of the usual line.
 */
export function StreakBlock({ run, tomorrow, game = "older" }: { run: Run; /** The count in the game's own line about tomorrow, or that line itself. */ tomorrow?: number | string | null; game?: DailyGame }) {
  const { t } = useTranslation("play");
  const { tid } = GAME_UI[game];
  // Hours and minutes: seconds ticking under a result pull the eye off it.
  const [h, m] = useUtcMidnightCountdown().split(":");
  const time = `${h} h ${m} min`;
  const filled = ((run.current - 1) % WEEK) + 1;
  return (
    <div data-testid={`${tid}-streak`} className="flex flex-col items-center gap-1.5 py-1 text-center">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <p className="inline-flex items-center gap-1.5 font-heading font-bold text-title-sm">
          <Flame size={20} strokeWidth={2.5} className="text-mode-accent" aria-hidden="true" />
          {t("run.day", { count: run.current })}
          {run.best > run.current && (
            <span className="font-body text-body-sm font-normal text-muted-foreground">{t("run.best", { count: run.best })}</span>
          )}
        </p>
        <span className="flex gap-1.5" aria-hidden="true">
          {Array.from({ length: WEEK }, (_, i) => (
            <i key={i} className={cn("h-3 w-3 rounded-full border-2 border-mode-accent", i < filled && "bg-mode-accent")} />
          ))}
        </span>
      </div>
      {run.winBack ? (
        <WinBackLink run={run.winBack} from={game} />
      ) : (
        <p className="text-balance text-body-sm text-muted-foreground">
          {run.wonBack && `${t("run.back")} `}
          {run.playedToday ? t("run.next", { next: run.current + 1 }) : t("run.today", { next: run.current + 1 })}{" "}
          {/* On the first day there is nothing to rest from yet, and the next game must fit on the screen. */}
          {run.wonBack || (run.current === 1 && run.playedToday && run.rested === 0)
            ? null
            : run.rested > 0
            ? t("run.rested", { count: run.rested })
            : run.rest > 0
              ? t("run.rest", { count: run.rest })
              : t("run.noRest", { day: (Math.floor(run.current / WEEK) + 1) * WEEK })}
        </p>
      )}
      {run.playedToday && tomorrow != null && (
        <p className="text-balance text-body-sm font-bold" data-testid={`${tid}-tomorrow`}>
          {typeof tomorrow === "string" ? tomorrow : t(`run.tomorrow.${game}`, { count: tomorrow })} {t("run.in", { time })}
        </p>
      )}
    </div>
  );
}

/** "Your 6-day run is one game away": yesterday's Who's Older or Missing Letters, whichever the player is in. */
export function WinBackLink({ run, from }: { run: { days: number; dateKey: string }; from: DailyGame }) {
  const { t } = useTranslation("play");
  const route = from === "letters" ? SHELL_ROUTES.missingLettersPlay : SHELL_ROUTES.whosOlderPlay;
  return (
    <a
      href={`${route}?day=${run.dateKey}`}
      data-testid="run-win-back"
      onClick={() => track("run_win_back_clicked", { days: run.days, from })}
      className="inline-flex min-h-11 items-center px-2 text-body-sm font-bold underline underline-offset-4"
    >
      {t("run.winBack", { count: run.days })}
    </a>
  );
}

type ReminderState = { state: "none" | "pending" | "on"; email: string | null };

function errorCode(err: unknown): string | null {
  if (err instanceof ConvexError && typeof err.data === "object" && err.data && "code" in err.data) {
    return String((err.data as { code: unknown }).code);
  }
  return null;
}

/**
 * `collapsed` (the result screens since RETURN_LOOP, 2026-10-16): with no
 * reminder yet the form starts as one quiet link, and `*_reminder_shown`
 * fires only once that link is opened into the form. Pending / on are one
 * line of status text.
 */
export function ReminderCard({
  reminder,
  game = "older",
  collapsed = false,
}: {
  reminder: ReminderState;
  game?: ReminderGame;
  collapsed?: boolean;
}) {
  const { t } = useTranslation("play");
  const { ns, tid, events } = GAME_UI[game];
  // Who's Older's calls stay exactly as they were: no `game` means "older".
  const gameArg = game === "older" ? {} : { game };
  const subscribe = useMutation(api.whosOlderReminders.subscribe);
  const turnOff = useMutation(api.whosOlderReminders.unsubscribeMine);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(!collapsed);

  const shown = useRef(false);
  useEffect(() => {
    if (shown.current || reminder.state !== "none" || !expanded) return;
    shown.current = true;
    track(events.reminderShown);
  }, [reminder.state, events, expanded]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await subscribe({ email, timeZone, ...gameArg });
      track(events.reminderSubscribed, { state: res.state });
    } catch (err) {
      const code = errorCode(err);
      setError(
        code === "invalid_email"
          ? t(`${ns}.reminderInvalid`)
          : code === "rate_limited"
            ? t(`${ns}.reminderRateLimited`)
            : t(`${ns}.reminderFailed`),
      );
    } finally {
      setBusy(false);
    }
  };

  if (reminder.state === "pending" || reminder.state === "on") {
    return (
      <p
        data-testid={`${tid}-reminder-${reminder.state}`}
        className="inline-flex flex-wrap items-center justify-center gap-x-2 text-center text-body-sm text-muted-foreground"
      >
        {reminder.state === "on" ? (
          <BellRing size={16} className="shrink-0" aria-hidden="true" />
        ) : (
          <Mail size={16} className="shrink-0" aria-hidden="true" />
        )}
        <span>
          {reminder.state === "on"
            ? t(`${ns}.reminderOn`, { email: reminder.email })
            : t(`${ns}.reminderPending`, { email: reminder.email })}
        </span>
        {reminder.state === "on" && (
          <Button
            variant="ghost"
            size="sm"
            className="px-2 font-body font-normal text-muted-foreground underline underline-offset-4"
            onClick={() => {
              void turnOff(gameArg);
              track(events.reminderTurnedOff);
            }}
          >
            {t(`${ns}.reminderOff`)}
          </Button>
        )}
      </p>
    );
  }

  if (!expanded) {
    return (
      <Button
        variant="ghost"
        size="sm"
        data-testid={`${tid}-reminder-expand`}
        onClick={() => setExpanded(true)}
        className="px-2 font-body font-normal text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        <Mail size={16} className="shrink-0" aria-hidden="true" />
        {t("dailyShare.reminderCollapsed")}
      </Button>
    );
  }

  return (
    <Card elevation="flat" className="w-full basis-full text-left" data-testid={`${tid}-reminder-form`}>
      <form onSubmit={submit}>
        <p className="font-heading font-bold text-title-sm">{t(`${ns}.reminderTitle`)}</p>
        <p className="mt-1 text-body-sm text-muted-foreground">{t(`${ns}.reminderBody`)}</p>
        <div className="mt-3 flex gap-2">
          <Input
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t(`${ns}.reminderPlaceholder`)}
            aria-label={t(`${ns}.reminderPlaceholder`)}
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="secondary" disabled={!email} loading={busy}>
            {t(`${ns}.reminderCta`)}
          </Button>
        </div>
        {error && <p className="mt-2 text-body-sm font-bold text-verdict-wrong">{error}</p>}
        <p className="mt-2 text-meta text-muted-foreground">{t(`${ns}.reminderPrivacy`)}</p>
      </form>
    </Card>
  );
}

type ChallengeSummary = {
  challengeId: string;
  edition: number;
  score: number;
  total: number;
  results: Array<{ name: string | null; score: number; total: number; beatYou: boolean; tie: boolean }>;
};

export function ChallengeResults({ challenges, game = "older" }: { challenges: ChallengeSummary[]; game?: DailyGame }) {
  const { t } = useTranslation("play");
  const { ns, tid } = GAME_UI[game];
  if (challenges.length === 0) return null;
  return (
    <Card elevation="flat" padding="sm" data-testid={`${tid}-challenge-results`}>
      <p className="inline-flex items-center gap-2 font-heading font-bold text-body-sm">
        <Swords size={16} className="text-mode-accent" aria-hidden="true" /> {t(`${ns}.challengeResultsTitle`)}
      </p>
      <ul className="mt-2 space-y-1.5">
        {challenges.flatMap((c) =>
          c.results.map((r, i) => (
            <li key={`${c.challengeId}-${i}`} className="flex items-center justify-between gap-2 text-body-sm">
              <span className="min-w-0 truncate">
                <span className="mr-1.5 font-mono text-eyebrow text-muted-foreground">#{c.edition}</span>
                <span className="font-bold">{r.name ?? t(`${ns}.aFriend`)}</span>{" "}
                {r.score}/{r.total}
              </span>
              <Badge tone={r.tie ? "neutral" : r.beatYou ? "wrong" : "right"} className="shrink-0">
                {r.tie ? t(`${ns}.challengeTieShort`) : r.beatYou ? t(`${ns}.challengeBeatYou`) : t(`${ns}.challengeYouWon`)}
              </Badge>
            </li>
          )),
        )}
      </ul>
    </Card>
  );
}

export type ChallengeInfo = {
  fromName: string | null;
  edition: number;
  score: number;
  total: number;
};

export function ChallengeBanner({ challenge, game = "older" }: { challenge: ChallengeInfo; game?: DailyGame }) {
  const { t } = useTranslation("play");
  const { ns, tid } = GAME_UI[game];
  return (
    <div
      data-testid={`${tid}-challenge-banner`}
      className="mb-2 shrink-0 rounded-lg bg-card px-3 py-1.5 text-center text-body-sm font-bold neo-border"
    >
      <Swords size={14} className="-mt-0.5 mr-1.5 inline text-mode-accent" aria-hidden="true" />
      {t(`${ns}.challengeBanner`, {
        name: challenge.fromName ?? t(`${ns}.aFriend`),
        score: challenge.score,
        total: challenge.total,
        n: challenge.edition,
      })}
    </div>
  );
}

export function HeadToHead({
  challenge,
  myScore,
  verdict,
  game = "older",
}: {
  challenge: ChallengeInfo;
  myScore: number;
  verdict: "won" | "lost" | "tie";
  game?: DailyGame;
}) {
  const { t } = useTranslation("play");
  const { ns, tid } = GAME_UI[game];
  const name = challenge.fromName ?? t(verdict === "lost" ? `${ns}.aFriend` : `${ns}.aFriendMid`);
  return (
    <Card
      elevation="lifted"
      data-testid={`${tid}-head-to-head`}
      className={cn(
        "text-center",
        verdict === "won" && "!border-verdict-right",
        verdict === "lost" && "!border-verdict-wrong",
      )}
    >
      <p className="font-heading font-bold text-title">
        {verdict === "won"
          ? t(`${ns}.challengeWon`, { name })
          : verdict === "lost"
            ? t(`${ns}.challengeLost`, { name })
            : t(`${ns}.challengeTie`, { name })}
      </p>
      <p className="mt-2 font-mono font-bold text-display tabular-nums">
        {myScore} <span className="text-muted-foreground">–</span> {challenge.score}
      </p>
      <p className="mt-1 font-mono text-eyebrow uppercase text-muted-foreground">
        {t(`${ns}.you`)} · {name}
      </p>
    </Card>
  );
}
