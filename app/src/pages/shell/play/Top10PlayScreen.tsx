/**
 * TOP 10 on the v2 shell: one football list a day, the same for everyone. Name
 * the ten in any order: a right one turns up on its row, a name that is not on
 * the list is a miss, and the third miss ends it. The day is out of ten.
 *
 * Only a real miss costs anything. A slip, half a name or somebody we do not
 * know gets a word back, with the names we think were meant to tap. All ten are
 * on the board at the end, and stay until the player goes on to the result.
 *
 * After the day's list there is always another ("endless"). The end is the
 * other dailies': streak, next game, and a challenge link (`/top10?c=<id>`).
 * Every decision is the server's (convex/top10.ts): a row reaches this page
 * without its name until it is named or the game is over.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslation } from "react-i18next";
import { CalendarDays, Check, ListOrdered, Share2, Star, X } from "lucide-react";
import { notify } from "@/lib/notify";
import { dayName } from "@/lib/dayName";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PlayStage } from "@/components/shell/play/PlayStage";
import { Top10View } from "@/components/shell/play/attic/Top10View";
import { StageScore } from "@/components/shell/play/StageParts";
import { ResultDetails, ResultScreen } from "@/components/shell/play/result/ResultScreen";
import { HeroPill, ResultHero } from "@/components/shell/play/result/ResultHero";
import { NextTodayCard, ResultActions } from "@/components/shell/play/result/ResultActions";
import { NextLists } from "@/components/shell/play/top10/NextLists";
import { useNextToday } from "@/components/shell/play/result/useNextToday";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { getShareBaseUrl } from "@/lib/shareBase";
import { track } from "@/lib/analytics";
import { useEndAsk } from "@/lib/endAsk";
import { ChallengeBanner, ChallengeResults, HeadToHead, StreakBlock } from "@/components/shell/play/whosOlder/WhosOlderRetention";
import { FollowLink, ShareSheet, StoryLink, StreakHandoff, type ShareHandle } from "@/components/shell/play/whosOlder/DailyShare";
import { InstallPrompt } from "@/components/InstallPrompt";
import { cameThroughHandoff } from "@/lib/openInBrowser";
import { breaksOf, isInstagramInAppBrowser, isInstagramVisitor, visibleStandingPct } from "@/lib/dailyShare";
import { useStreakLinkClaim } from "@/hooks/useStreakLinkClaim";
import { useAuth } from "@/contexts/AuthContext";
import { abandonRun, completeRun, noteQuestionAnswered, resumeRun, startRun, type GameMode } from "@/lib/gameAnalytics";
import { top10About, top10Ask, top10BoardName, top10Clue, top10ShortClue, top10Tag } from "@/lib/top10Words";
import { cn } from "@/lib/utils";
import { api } from "../../../../convex/_generated/api";

type Started = FunctionReturnType<typeof api.top10.startDaily>;
type SessionView = Started["session"];
type Verdict = NonNullable<FunctionReturnType<typeof api.top10.guess>["verdict"]>;

const THEME = "theme-ink";
const MISSES = 3;
/** Every run a player starts, by what it is to the statistics. */
const MODE: Record<SessionView["kind"], GameMode> = {
  daily: "top-10",
  endless: "top-10-endless",
  challenge: "top-10-challenge",
};

/** "h:mm" until the next UTC midnight, when the next list goes live. */
function nextEditionCountdown(): string {
  const now = new Date();
  const ms = Math.max(0, Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime());
  return `${Math.floor(ms / 3_600_000)}:${String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, "0")}`;
}

export default function Top10PlayScreen() {
  const { t, i18n } = useTranslation("play");
  const navigate = useNavigate();
  const { accountState } = useAuth();
  const [searchParams] = useSearchParams();
  const challengeParam = searchParams.get("c");
  // `?day=2026-12-29`: that date's list, played late.
  const dayParam = searchParams.get("day");
  const endlessParam = searchParams.get("mode") === "endless";

  const startDailyMut = useMutation(api.top10.startDaily);
  const startEndlessMut = useMutation(api.top10.startEndless);
  const startChallengeMut = useMutation(api.top10.startChallenge);
  const startPastMut = useMutation(api.top10.startPast);
  const createChallengeMut = useMutation(api.top10.createChallenge);
  const recordChallengeMut = useMutation(api.top10.recordChallengeResult);
  const guessMut = useMutation(api.top10.guess);
  const giveUpMut = useMutation(api.top10.giveUp);
  // Reactive: the result's standing, streak and friends' scores update live.
  const today = useQuery(api.top10.getToday, {});
  const challengeInfo = useQuery(api.top10.getChallenge, challengeParam ? { challengeId: challengeParam } : "skip");
  // A challenge only frames the game for a friend; the sender's own link is just their daily.
  const challenge = challengeInfo && !challengeInfo.own ? challengeInfo : null;
  const [challengeVerdict, setChallengeVerdict] = useState<"won" | "lost" | "tie" | null>(null);

  const [view, setView] = useState<SessionView | null>(null);
  const [status, setStatus] = useState<"loading" | "failed" | "ready">("loading");
  /** The game that ended here, its ten still on the board. */
  const [showing, setShowing] = useState<string | null>(null);
  /** On the day's result: the lists to choose from are open. */
  const [choosing, setChoosing] = useState(false);
  const [text, setText] = useState("");
  const [said, setSaid] = useState<Verdict | null>(null);
  const [flash, setFlash] = useState<"right" | "wrong" | null>(null);
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  const accountStateRef = useRef(accountState);
  accountStateRef.current = accountState;

  const streakLinkSettled = useStreakLinkClaim("top10");

  /** A run on the screen, new or picked up again. A finished one opens at its result. */
  const open = useCallback((res: Started, startTrigger?: "user_action") => {
    const { sessionId, kind, step } = res.session;
    if (res.created) startRun(sessionId, MODE[kind], { accountState: accountStateRef.current, ...(startTrigger ? { startTrigger } : {}) });
    else if (res.session.status === "active") resumeRun(sessionId, MODE[kind], step);
    setView(res.session);
    setShowing(null);
    setChoosing(false);
    setText("");
    setSaid(null);
    setStatus("ready");
  }, []);

  const loadDaily = useCallback(async () => {
    setStatus("loading");
    try {
      open(await startDailyMut({}));
    } catch (err) {
      console.error("Top 10 failed to start:", err);
      setStatus("failed");
    }
  }, [startDailyMut, open]);

  /** A past date's list: a challenge's, or the one `?day=` names. Not one that exists: today's. */
  const loadPast = useCallback(
    async (start: () => Promise<Started>) => {
      setStatus("loading");
      try {
        open(await start());
      } catch (err) {
        console.error("A past list failed to start:", err);
        if (dayParam) notify.info(t("result.noSuchDay"));
        await loadDaily();
      }
    },
    [open, loadDaily, dayParam, t],
  );

  /** Another list: the one he chose, else one he left half-way or a new one. */
  const startAnother = useCallback(async (listId?: string) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    try {
      open(await startEndlessMut(listId ? { listId } : {}), "user_action");
      return true;
    } catch (err) {
      console.error("Another list failed to start:", err);
      notify.error(t("top10.startFailedMessage"));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [startEndlessMut, open, t]);

  // One start per arrival. A challenge link waits for its challenge: a past date
  // plays the sender's list, anything else plays today's.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current) return;
    if (challengeParam && challengeInfo === undefined) return;
    if (!streakLinkSettled) return;
    autoStarted.current = true;
    if (challengeInfo) track("top_10_challenge_opened", { is_today: challengeInfo.isToday, own: challengeInfo.own });
    if (challenge && !challenge.isToday) void loadPast(() => startChallengeMut({ challengeId: challenge.challengeId }));
    else if (dayParam && !challengeParam) void loadPast(() => startPastMut({ dateKey: dayParam }));
    // "Play unlimited" on the search pages: straight to another list, the day's if it won't start.
    else if (endlessParam && !challengeParam) void startAnother().then((ok) => (ok ? undefined : loadDaily()));
    else void loadDaily();
  }, [challengeParam, challengeInfo, challenge, dayParam, endlessParam, startAnother, loadPast, startChallengeMut, startPastMut, loadDaily, streakLinkSettled]);

  // File a finished run of the challenge's date against it: the server reads the score from the session.
  const filedChallenge = useRef(false);
  useEffect(() => {
    if (!challenge || !view || filedChallenge.current) return;
    if (challenge.myResult) {
      setChallengeVerdict(challenge.myResult.verdict);
      return;
    }
    if (view.kind === "endless" || view.status !== "completed" || view.dateKey !== challenge.dateKey) return;
    filedChallenge.current = true;
    void recordChallengeMut({ challengeId: challenge.challengeId, sessionId: view.sessionId })
      .then((res) => {
        if (!res.verdict) return;
        setChallengeVerdict(res.verdict);
        if (res.recorded) track("top_10_challenge_finished", { verdict: res.verdict, is_today: challenge.isToday });
      })
      .catch((err) => console.error("Challenge result failed:", err));
  }, [challenge, view, recordChallengeMut]);

  const liveSessionRef = useRef<string | null>(null);
  liveSessionRef.current = view?.status === "active" ? view.sessionId : null;
  useEffect(() => () => abandonRun(liveSessionRef.current), []);

  /** What the server said the game is now. The end keeps the board up. */
  const take = useCallback((next: SessionView) => {
    setView(next);
    if (next.status !== "completed") return;
    setShowing(next.sessionId);
    setText("");
    completeRun(next.sessionId, { score: next.score, result: next.score === next.totalRounds ? "win" : "loss" });
  }, []);

  const guess = useCallback(
    async (name: string) => {
      if (!view || view.status !== "active" || inFlight.current || !name.trim()) return;
      inFlight.current = true;
      setBusy(true);
      try {
        const res = await guessMut({ sessionId: view.sessionId, step: view.step, text: name });
        const kind = res.verdict?.kind;
        if (kind === "right" || kind === "miss") {
          noteQuestionAnswered(view.sessionId);
          setFlash(kind === "right" ? "right" : "wrong");
        } else if (kind) track("top_10_name_asked", { kind });
        // A slip stays on the line to be put right; anything else makes room for the next name.
        if (kind === "close" || kind === "first" || kind === "both") {
          setText(name);
          setShake(true);
        } else setText("");
        setSaid(res.verdict);
        take(res.session);
      } catch (err) {
        console.error("Top 10 guess failed:", err);
        notify.error(t("top10.guessFailed"));
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [view, guessMut, take, t],
  );

  const giveUp = useCallback(async () => {
    if (!view || view.status !== "active" || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      take((await giveUpMut({ sessionId: view.sessionId })).session);
      setSaid(null);
    } catch (err) {
      console.error("Top 10 could not be ended:", err);
      notify.error(t("top10.guessFailed"));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [view, giveUpMut, take, t]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 450);
    return () => window.clearTimeout(id);
  }, [flash]);
  useEffect(() => {
    if (!shake) return;
    const id = window.setTimeout(() => setShake(false), 450);
    return () => window.clearTimeout(id);
  }, [shake]);

  // Sharing a finished daily is the challenge: the link plays the same list. The share sheet asks for it once.
  const shareRef = useRef<ShareHandle>(null);
  const makeShareLink = async (daily: SessionView) => {
    try {
      const { challengeId } = await createChallengeMut({ sessionId: daily.sessionId });
      return `${getShareBaseUrl()}/top10?c=${challengeId}&ref=top_10_challenge`;
    } catch (err) {
      console.error("Challenge link failed:", err);
      return `${getShareBaseUrl()}/top10?ref=top_10_share`;
    }
  };

  const exit = () => navigate(SHELL_ROUTES.home);
  const next = useNextToday("top10");

  const finished = view?.status === "completed" && showing !== view.sessionId;
  const late = view != null && today != null && (view.kind === "challenge" || view.dateKey !== today.dateKey);
  const ask = useEndAsk({
    ready: finished && view?.kind !== "endless" && today != null && (late || !!today.streak?.playedToday),
    streak: !!today?.streak?.playedToday,
    past: late,
    more: next.kind === "game",
    game: "top10",
    day: today?.streak?.current ?? null,
  });

  if (status !== "ready" || !view) {
    return (
      <PlayStage reserve={status === "loading"} mode="top-10" theme={THEME} title={t("top10.title")} onExit={exit} exitLabel={t("top10.quit")}>
        <div className="flex flex-col items-center justify-center py-12">
          {status === "failed" ? (
            <Card elevation="lifted" padding="lg" className="w-full text-center">
              <p className="font-heading font-bold text-title">{t("top10.startFailedTitle")}</p>
              <p className="mt-3 text-body-sm text-muted-foreground">{t("top10.startFailedMessage")}</p>
              <Button variant="primary" size="lg" block className="mt-6" onClick={loadDaily}>
                {t("top10.tryAgain")}
              </Button>
            </Card>
          ) : (
            <p className="font-heading font-bold text-title-sm animate-pulse motion-reduce:animate-none">{t("top10.loading")}</p>
          )}
        </div>
      </PlayStage>
    );
  }

  const isDaily = view.kind !== "endless";
  // A past date is not today's result: no streak, no standing, and it points at today.
  const isPast = view.kind === "challenge" || (view.kind === "daily" && today != null && view.dateKey !== today.dateKey);
  const challengeHere = challenge && view.dateKey === challenge.dateKey && isDaily ? challenge : null;
  /** Another day's list says which day it is. */
  const day = isDaily && isPast ? t("result.pastSubtitle", { n: view.edition, date: dayName(view.dateKey, i18n?.language) }) : undefined;
  const subtitle =
    day && !challengeParam
      ? day
      : isPast && challengeParam
        ? t("top10.challengeSubtitle", { n: view.edition })
        : isDaily
          ? t("top10.dailySubtitle", { n: view.edition })
          : t("top10.moreSubtitle");
  const total = view.totalRounds;

  /** The ten, and every name that was not one of them. */
  const answers = (
    <ResultDetails summary={top10About(t, view.list)}>
      <ol data-testid="top-10-answers">
        {view.rows.map((r, i) => (
          <li key={i} className="flex items-center gap-3 border-b border-border/15 py-2 text-body-sm last:border-b-0">
            <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-ink", r.found ? "bg-verdict-right" : "bg-verdict-wrong")}>
              {r.found ? <Check size={14} strokeWidth={3.5} /> : <X size={14} strokeWidth={3.5} />}
            </span>
            <span className="min-w-0 flex-1">
              {r.place !== null && <span className="mr-1.5 font-mono text-muted-foreground">{r.place}</span>}
              <span className="font-heading font-bold">{r.name}</span>
            </span>
            <span className="shrink-0 text-right text-meta text-muted-foreground">{top10Clue(t, view.list, r)}</span>
          </li>
        ))}
      </ol>
      {view.misses.length > 0 && (
        <p className="mt-3 text-body-sm" data-testid="top-10-misses">
          {t("top10.missed", { names: view.misses.join(", ") })}
        </p>
      )}
      <p className="mt-2 text-meta text-muted-foreground">{t("top10.sources")}</p>
    </ResultDetails>
  );

  const toToday = {
    label: today?.daily?.status === "completed" ? t("top10.backToDaily") : t("top10.playToday", { n: today?.edition ?? "" }),
    icon: <CalendarDays size={18} aria-hidden="true" />,
    onClick: loadDaily,
    testId: "top-10-play-today",
  };
  const another = {
    label: t("top10.another"),
    icon: <ListOrdered size={18} aria-hidden="true" />,
    onClick: () => setChoosing(true),
    testId: "top-10-another",
  };
  const lists = <NextLists onPick={(id) => void startAnother(id)} busy={busy} intoView={choosing} />;

  if (finished) {
    const squares = view.rows.map((r) => r.found);
    const hero = (children?: React.ReactNode) => (
      <ResultHero
        eyebrow={isDaily ? t("top10.editionLabel", { n: view.edition }) : top10Tag(t, view.list)}
        score={view.score}
        total={total}
        squares={squares}
        breaks={breaksOf("top10")}
        squaresLabel={t("result.squares", { score: view.score, total })}
      >
        {children}
      </ResultHero>
    );
    if (!isDaily) {
      return (
        <PlayStage mode="top-10" theme={THEME} title={t("top10.title")} subtitle={subtitle} onExit={exit} exitLabel={t("top10.home")}>
          <ResultScreen
            testId="top-10-more-result"
            nameAsk
            hero={hero()}
            actions={
              <>
                {lists}
                <ResultActions primary={toToday} asked />
              </>
            }
            details={answers}
          />
        </PlayStage>
      );
    }
    const standingPct = isPast ? null : visibleStandingPct(today?.standing);
    const streak = !isPast && today?.streak?.playedToday ? today.streak : null;
    // Yesterday's list, played late, brought the run back: say so.
    const run = streak ?? (isPast && today?.streak?.wonBack ? today.streak : null);
    return (
      <PlayStage mode="top-10" theme={THEME} title={t("top10.title")} subtitle={subtitle} onExit={exit} exitLabel={t("top10.home")}>
        <ResultScreen
          testId="top-10-result"
          nameAsk
          top={challengeHere && challengeVerdict ? <HeadToHead game="top10" challenge={challengeHere} myScore={view.score} verdict={challengeVerdict} /> : undefined}
          hero={hero(
            standingPct != null && today?.standing && (
              <HeroPill testId="top-10-standing">{t("top10.standing", { pct: standingPct, count: today.standing.finishers })}</HeroPill>
            ),
          )}
          status={
            run ? (
              <StreakBlock
                game="top10"
                run={run}
                tomorrow={today?.tomorrow ? t("top10.tomorrow", { list: top10Tag(t, today.tomorrow), kind: t(`top10.kind.${today.tomorrow.type}`) }) : null}
              />
            ) : !isPast ? (
              <p className="text-center text-body-sm text-muted-foreground">{t("top10.nextIn", { time: nextEditionCountdown() })}</p>
            ) : undefined
          }
          actions={
            <>
              {ask === "handoff" && streak && <StreakHandoff game="top10" streak={streak.current} lead />}
              <ResultActions
                asked={ask === "handoff"}
                primary={
                  isPast
                    ? toToday
                    : {
                        label: t("dailyShare.challengeCta"),
                        icon: <Share2 size={18} aria-hidden="true" />,
                        onClick: () => {
                          if (ask !== "handoff") track("end_primary_tapped", { game: "top10", kind: "challenge" });
                          track("top_10_share_pressed", { edition: view.edition, score: view.score });
                          shareRef.current?.share();
                        },
                        testId: "top-10-challenge-share",
                      }
                }
                next={
                  isPast ? undefined : (
                    <NextTodayCard
                      target={next}
                      testId="top-10-next-today"
                      onFollow={() => track("daily_next_today_clicked", { from: "top10", to: next.kind === "game" ? next.game : "home" })}
                    />
                  )
                }
                secondary={isPast || choosing ? [] : [another]}
                note={choosing ? lists : undefined}
              />
            </>
          }
          details={
            <>
              {streak && ask !== "handoff" && isInstagramInAppBrowser() && <StreakHandoff game="top10" streak={streak.current} />}
              {streak && !isInstagramInAppBrowser() && cameThroughHandoff() && <InstallPrompt placement="result" />}
              {!isPast && today?.challenges && <ChallengeResults game="top10" challenges={today.challenges} />}
              {answers}
            </>
          }
          footer={
            <>
              {!isPast && <StoryLink game="top10" onOpen={() => shareRef.current?.open()} />}
              {!isPast && isInstagramVisitor() && <FollowLink game="top10" />}
            </>
          }
        />
        {!isPast && (
          <ShareSheet
            ref={shareRef}
            game="top10"
            makeLink={() => makeShareLink(view)}
            result={{
              edition: view.edition,
              score: view.score,
              total,
              history: view.rows.map((r) => ({ correct: r.found })),
              standingPct,
              streak: streak?.current ?? null,
            }}
          />
        )}
      </PlayStage>
    );
  }

  // ── The list ──
  const over = view.status === "completed";
  const options = said && "options" in said ? said.options : [];
  const rowName = said && "row" in said ? view.rows[said.row]?.name : null;
  /** Why nothing turned over. A right name says so on the board. */
  const why = !said
    ? null
    : said.kind === "right"
      ? null
      : said.kind === "which"
        ? t("top10.note.which")
        : said.kind === "unknown"
          ? t(options.length ? "top10.note.like" : "top10.note.unknown", { name: said.said })
          : t(`top10.note.${said.kind}`, { name: rowName ?? said.said });
  const told = over
    ? {
        won: view.score === total,
        line: view.score === total ? t("top10.told.all") : view.gaveUp ? t("top10.told.gaveUp", { count: view.score }) : t("top10.told.out", { count: view.score }),
      }
    : null;
  const aloud = told?.line ?? (said?.kind === "right" ? t("top10.found", { name: rowName ?? said.said, count: view.score }) : (why ?? ""));

  return (
    <PlayStage
      atticState={over ? "told" : "ask"}
      atticView={
        <>
          {challengeHere && (
            <div className="at-banner">
              <ChallengeBanner game="top10" challenge={challengeHere} />
            </div>
          )}
          <Top10View
            listKey={view.sessionId}
            rows={view.rows.map((r) => ({ place: r.place === null ? null : String(r.place), name: top10BoardName(r), clue: top10Clue(t, view.list, r), short: top10ShortClue(t, view.list, r), found: r.found }))}
            tag={top10Tag(t, view.list)}
            ask={top10Ask(t, view.list)}
            missesLeft={view.missesLeft}
            missesTotal={MISSES}
            misses={view.misses}
            note={why ?? (view.misses.length === 0 ? t("top10.rule") : "")}
            say={why !== null}
            aloud={aloud}
            options={options}
            shake={shake}
            value={text}
            onChange={(v) => {
              setText(v);
              // A new name is on its way: what was said about the last one is done with.
              if (said) setSaid(null);
            }}
            onSubmit={() => void guess(text)}
            onOption={(name) => void guess(name)}
            onGiveUp={() => void giveUp()}
            busy={busy}
            sending={busy}
            inputRef={input}
            told={told}
            onResult={() => setShowing(null)}
          />
        </>
      }
      mode="top-10"
      theme={THEME}
      title={t("top10.title")}
      subtitle={subtitle}
      day={isDaily ? day : t("top10.moreSubtitle")}
      onExit={exit}
      exitLabel={t("top10.quit")}
      flash={flash}
      score={
        <StageScore
          icon={<Star size={16} strokeWidth={3} />}
          value={view.score}
          detail={`/${total}`}
          label={t("result.squares", { score: view.score, total })}
        />
      }
    >
      {null}
    </PlayStage>
  );
}
