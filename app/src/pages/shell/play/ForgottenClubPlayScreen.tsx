/**
 * FORGOTTEN CLUB: five footballers a day, thirty seconds each, name a club
 * each one played for. The club nobody remembers is worth 5, the one everybody
 * knows 1. Played in a 3D attic stadium: an old toy who lost his paint
 * remembers the shirt, comes alive and scores; no answer, and the cat takes
 * the ball.
 *
 * Server-authoritative (convex/forgottenClub.ts), clock included. This screen
 * is only told who the next player is when his clock starts, and which clubs
 * he had when it is over. It never loses an answer or time to the connection:
 * a guess is sent with the time it was given and repeated until it lands (the
 * server takes a late one in, within limits), and a reload comes back to the
 * same question with what was typed.
 *
 * The scene behind is a Stage (components/shell/play/forgottenClub/stage.ts):
 * the 3D world, or a flat drawing where that cannot run. The end of the day is
 * the other dailies' (streak, standing, share as a challenge link, next today).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/ui/BrandMark";
import { ThemeScope } from "@/components/ui/theme-scope";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { nextTodayTarget } from "@/components/shell/play/result/nextToday";
import { ChallengeBanner } from "@/components/shell/play/whosOlder/WhosOlderRetention";
import { AskView, type Feedback } from "@/components/shell/play/forgottenClub/AskView";
import { EndView } from "@/components/shell/play/forgottenClub/EndView";
import { useRankName } from "@/components/shell/play/forgottenClub/useRankName";
import { HitView, type HitStep } from "@/components/shell/play/forgottenClub/HitView";
import { Shelf } from "@/components/shell/play/forgottenClub/Paint";
import { PropButton } from "@/components/shell/play/forgottenClub/PropButton";
import { StageHost } from "@/components/shell/play/forgottenClub/stageHost";
import { createFlatStage } from "@/components/shell/play/forgottenClub/stage";
import { sticker } from "@/components/shell/play/forgottenClub/shirt";
import { renderPhotoCard } from "@/components/shell/play/forgottenClub/shareImage";
import {
  keepDraft,
  keepSent,
  readDraft,
  readSent,
  rememberSound,
  soundWanted,
  type Sent,
} from "@/components/shell/play/forgottenClub/keep";
import type { Player, Reveal, SessionView } from "@/components/shell/play/forgottenClub/types";
import { SHARE_UI } from "@/lib/dailyShare";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { getShareBaseUrl } from "@/lib/shareBase";
import { track } from "@/lib/analytics";
import { markGameUp } from "@/lib/gameUp";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useStreakLinkClaim } from "@/hooks/useStreakLinkClaim";
import { useAuth } from "@/contexts/AuthContext";
import { attic, slowConnection } from "@/lib/attic";
import { OFFER_FLAT_MS, whenTooLong } from "@/lib/atticWait";
import { abandonRun, completeRun, noteQuestionAnswered, resumeRun, startRun } from "@/lib/gameAnalytics";
import { FORGOTTEN_ROUNDS, QUESTION_MS } from "../../../../convex/lib/forgottenClub";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import "@/components/shell/play/forgottenClub/forgottenClub.css";

type Phase = "boot" | "failed" | "home" | "ask" | "hit" | "end";
type SoundModule = typeof import("@/attic/sound.js");
type Hit = { reveal: Reveal; index: number; late: boolean; lit: boolean };

/** A reply slower than this gets a line saying the answer is safe. */
const SLOW_MS = 2500;
/** When a server that has not answered yet is mentioned. */
const WAITING_MS = 6000;
/** Waits between tries for the answer given as the clock ran out. */
const RETRY_MS = [800, 1600, 3200, 6400];
/** How long the stamp stands alone before the stickers: a 5 is savoured. */
const STAMP_MS = { five: 2600, other: 1100 } as const;
const WIDE = "(min-aspect-ratio: 1/1) and (min-width: 900px)";

function deferred() {
  const d = { taken: false, resolve: (_: false) => undefined as void, promise: Promise.resolve(false) };
  d.promise = new Promise<boolean>((resolve) => {
    d.resolve = () => {
      d.taken = true;
      resolve(false);
    };
  });
  return d;
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** The drawn pitch only moves up and down. */
const FLAT_LIFT: Record<string, number | undefined> = { title: 0.13, ask: -0.12 };

export default function ForgottenClubPlayScreen() {
  const { t } = useTranslation("play");
  const navigate = useNavigate();
  const { accountState } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const challengeParam = searchParams.get("c");
  // `?day=2026-12-26`: that date's five, played late.
  const dayParam = challengeParam ? null : searchParams.get("day");

  const startDailyMut = useMutation(api.forgottenClub.startDaily);
  const openQuestionMut = useMutation(api.forgottenClub.openQuestion);
  const guessMut = useMutation(api.forgottenClub.guess);
  const giveUpMut = useMutation(api.forgottenClub.giveUp);
  const startChallengeMut = useMutation(api.forgottenClub.startChallenge);
  const startPastMut = useMutation(api.forgottenClub.startPast);
  const createChallengeMut = useMutation(api.forgottenClub.createChallenge);
  const recordChallengeMut = useMutation(api.forgottenClub.recordChallengeResult);

  const streakLinkSettled = useStreakLinkClaim("forgotten");
  const today = useQuery(api.forgottenClub.getToday, streakLinkSettled ? {} : "skip");
  const challengeInfo = useQuery(api.forgottenClub.getChallenge, challengeParam ? { challengeId: challengeParam } : "skip");
  // Opening your own link just plays today's.
  const challenge = challengeInfo && !challengeInfo.own ? challengeInfo : null;
  const pastChallenge = challenge && !challenge.isToday ? challenge : null;
  const missedDay = useQuery(api.forgottenClub.pastDay, dayParam && streakLinkSettled ? { dateKey: dayParam } : "skip");
  /** The older day this visit is about: a friend's, or one that was missed. Null: today's. */
  const past = pastChallenge
    ? {
        edition: pastChallenge.edition,
        started: pastChallenge.myResult !== null,
        start: (open: boolean) => startChallengeMut({ challengeId: pastChallenge.challengeId, open }),
      }
    : missedDay
      ? {
          edition: missedDay.edition,
          started: missedDay.started,
          start: (open: boolean) => startPastMut({ dateKey: missedDay.dateKey, open }),
        }
      : null;

  const [phase, setPhase] = useState<Phase>("boot");
  useEffect(() => {
    if (phase !== "boot" && phase !== "failed") markGameUp();
  }, [phase]);
  const [view, setView] = useState<SessionView | null>(null);
  const [progress, setProgress] = useState(0);
  const [offerFlat, setOfferFlat] = useState(false);
  const [player, setPlayer] = useState<Player | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState<Feedback>({ kind: "none" });
  const [bad, setBad] = useState(0);
  const [busy, setBusy] = useState(false);
  const [hit, setHit] = useState<Hit | null>(null);
  const [step, setStep] = useState<HitStep>("scene");
  const [photo, setPhoto] = useState<string | null>(null);
  const [card, setCard] = useState<Blob | null>(null);
  const [flash, setFlash] = useState(0);
  const [verdict, setVerdict] = useState<"won" | "lost" | "tie" | null>(null);
  const [away, setAway] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const olderToday = useQuery(api.whosOlder.getToday, phase === "end" ? {} : "skip");
  const lettersToday = useQuery(api.missingLetters.getToday, phase === "end" ? {} : "skip");
  const top10Today = useQuery(api.top10.getToday, phase === "end" ? {} : "skip");

  const rootRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hostRef = useRef<StageHost | null>(null);
  const soundRef = useRef<SoundModule | null>(null);
  const timers = useRef<number[]>([]);
  const sending = useRef(false);
  const timeUp = useRef(false);
  const kb = useRef(false);
  /** Seconds into the finish on show at which its verdict lands. */
  const sceneEnd = useRef(0);
  const mounted = useRef(true);
  const accountStateRef = useRef(accountState);
  accountStateRef.current = accountState;
  /** What is on screen now, for callbacks that outlive a render. */
  const now = useRef({ phase, view, player, hit, text, deadline, today, past });
  now.current = { phase, view, player, hit, text, deadline, today, past };

  const calm = useMemo(() => window.matchMedia?.("(prefers-reduced-motion: reduce)"), []);
  const wide = useMemo(() => window.matchMedia?.(WIDE), []);
  // Fixed for the visit: the banner in the stadium is painted once.
  const [lines] = useState(() => [t("forgottenClub.banner.0"), t("forgottenClub.banner.1")]);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);
  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);
  const stage = () => hostRef.current?.stage ?? null;

  // ── Sound: off until asked for, remembered, silent in a hidden tab ──
  const [{ bed, cueScene, play }] = useState(() => ({
    bed: (list: Record<string, number>) => soundRef.current?.bed(list),
    cueScene: (from = 0) => soundRef.current?.cues(hostRef.current?.stage?.cues() ?? [], from),
    play: (name: string, gain?: number) => soundRef.current?.play(name, gain),
  }));
  const soundOnRef = useRef(false);
  /** Must run inside a tap the first time: browsers only start audio there. */
  const switchSound = useCallback((on: boolean) => {
    soundOnRef.current = on;
    setSoundOn(on);
    void soundRef.current?.sound(on).catch((err) => console.warn("Sound failed:", err));
  }, []);
  useEffect(() => {
    let gone = false;
    void import("@/attic/sound.js")
      .then((m) => {
        if (gone) return;
        soundRef.current = m;
        if (soundOnRef.current) void m.sound(true).catch(() => undefined);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      soundRef.current?.hush();
      void soundRef.current?.sound(false);
    };
  }, []);

  // ── The stage ──
  /** Draws the phase on screen again after the stage changed under it. */
  const restage = useCallback(() => {
    const s = hostRef.current?.stage;
    const n = now.current;
    if (!s) return;
    if (n.view) s.score(n.view.score - (n.phase === "hit" && n.hit ? n.hit.reveal.pts : 0));
    if (n.phase === "ask" && n.player && n.view) s.ask(n.view.roundIndex, n.player);
    else if (n.phase === "hit" && n.hit) {
      const { reveal, index, lit } = n.hit;
      sceneEnd.current = reveal.club ? s.shot(index, reveal, reveal.pts, reveal.club) : s.cat(index, reveal, lit);
      s.skip(sceneEnd.current + 0.5);
    } else if (n.phase === "end" && n.view) s.team(n.view.history, n.view.score);
    else s.title();
  }, []);

  const solid = useCallback((keys: HTMLElement | null) => hostRef.current?.stage?.solid(keys) ?? false, []);

  /** Keeps the scene clear of the ticket, the keyboard and the panels. */
  const settleLift = useCallback(() => {
    const root = rootRef.current;
    const s = hostRef.current?.stage;
    const { phase: on, hit: shot } = now.current;
    const what = on === "home" ? "title" : on === "ask" ? "ask" : on === "hit" && shot ? (shot.reveal.club ? "goal" : "cat") : null;
    if (!root || !s || !what) return;
    // By layout, not by sight: the ticket and the panels are still sliding in.
    const edge = (q: string, side: "top" | "bottom") => {
      const e = root.querySelector<HTMLElement>(q);
      if (!e) return null;
      let y = side === "bottom" ? e.offsetHeight : 0;
      for (let o: HTMLElement | null = e; o && o !== root; o = o.offsetParent as HTMLElement | null) y += o.offsetTop;
      return y;
    };
    const h = root.offsetHeight;
    const side = wide?.matches ?? false;
    const head = (edge(".fc-head", "bottom") ?? 0) + 4;
    const room = { top: head, bottom: h - 16, width: root.offsetWidth - 16 };
    if (side) return s.lift(0);
    if (what === "title") room.bottom = (edge(".fc-dock > *", "top") ?? h) - 12;
    else if (what === "ask") {
      room.top = (edge(".fc-under > :first-child", "bottom") ?? edge(".fc-ticket", "bottom") ?? head) + 4;
      room.bottom = (edge(".fc-keys", "top") ?? h) - 8;
    } else {
      const top = edge(".fc-sheet > *", "top");
      if (top === null) return;
      room.bottom = top - (what === "goal" ? 60 : 64);
    }
    s.frame(what, room, h, FLAT_LIFT[what] ?? Math.min(0.25, (h - room.bottom) / h / 2));
  }, [wide]);

  // Once the page holds the new words, and not a moment before.
  useLayoutEffect(() => {
    if (phase !== "home" && phase !== "ask") return;
    settleLift();
    // The words change height when the font arrives, or when the server's part comes in.
    const words = rootRef.current?.querySelector(phase === "home" ? ".fc-dock" : ".fc-ticket");
    if (!words || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(settleLift);
    watch.observe(words);
    return () => watch.disconnect();
  }, [phase, player, settleLift]);

  useEffect(() => {
    mounted.current = true;
    const host = new StageHost(backRef.current!, lines, { progress: setProgress, swapped: () => {
        restage();
        settleLift();
      } });
    hostRef.current = host;
    const root = rootRef.current!;
    const vv = window.visualViewport;
    let width = 0;
    let tallest = 0;
    const fit = () => {
      // Pinch zoom also shrinks the visual viewport; only a keyboard may move the ticket.
      const zoomed = (vv?.scale ?? 1) > 1.05;
      const h = Math.round(zoomed || !vv ? window.innerHeight : vv.height);
      if (window.innerWidth !== width) tallest = 0;
      width = window.innerWidth;
      tallest = Math.max(tallest, window.innerHeight);
      // Most browsers lay the keyboard over the page; some shrink the page instead.
      kb.current = tallest - h > 120 || (width < 480 && h < 480);
      root.style.setProperty("--fc-h", `${h}px`);
      root.style.setProperty("--fc-top", `${zoomed || !vv ? 0 : vv.offsetTop}px`);
      root.classList.toggle("fc-kb", kb.current);
      host.size(window.innerWidth, h);
      settleLift();
    };
    const still = () => host.calm(calm?.matches ?? false);
    fit();
    still();
    window.addEventListener("resize", fit);
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);
    calm?.addEventListener?.("change", still);
    return () => {
      mounted.current = false;
      window.removeEventListener("resize", fit);
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
      calm?.removeEventListener?.("change", still);
      clearTimers();
      host.dispose();
      hostRef.current = null;
    };
  }, [lines, calm, restage, settleLift, clearTimers]);

  // ── Stickers: the club of each answer, painted once while the scene plays ──
  const stickers = useRef(new Map<string, HTMLCanvasElement>());
  const paint = useCallback((slot: string, index: number, reveal: Reveal, clubId: string) => {
    const key = `${slot}:${index}:${clubId}`;
    const have = stickers.current.get(key);
    if (have) return have;
    const club = reveal.club;
    if (club?.id !== clubId) return null;
    let figure: HTMLCanvasElement | null = null;
    try {
      figure = hostRef.current?.stage?.icon(index, club.kit, reveal) ?? null;
    } catch {
      // The context went away under us: the plain shirt is drawn instead.
    }
    const c = sticker(figure, club.kit, reveal.no);
    stickers.current.set(key, c);
    return c;
  }, []);

  const showHome = useCallback(() => {
    clearTimers();
    setPhase("home");
    const s = hostRef.current?.stage;
    s?.after();
    s?.title();
    soundRef.current?.hush();
    bed({ attic_loop: 1, crowd_murmur: 0.5 });
  }, [bed, clearTimers]);

  // ── The end of the day ──
  const rankOf = useRankName(view?.score ?? 0);
  const showEnd = useCallback(
    (done: SessionView) => {
      clearTimers();
      setView(done);
      setPhase("end");
      setPhoto(null);
      setCard(null);
      const s = hostRef.current?.stage;
      if (!s) return;
      s.lift(0);
      const at = s.team(done.history, done.score);
      bed({ attic_loop: 0.6, crowd_murmur: 1 });
      cueScene();
      const snap = async () => {
        play("shutter");
        setFlash((n) => n + 1);
        let shot: string;
        try {
          shot = await s.photo();
          if (!shot.startsWith("data:image/") || shot.length < 2000) throw new Error("empty photo");
        } catch {
          const flat = createFlatStage(document.createElement("canvas"), lines);
          flat.team(done.history, done.score);
          // No picture at all is no reason to hide the result.
          shot = await flat.photo().catch(() => "");
          flat.dispose();
        }
        if (!mounted.current) return;
        later(() => {
          setPhoto(shot);
          s.lift(0.2);
        }, 380);
      };
      later(() => void snap(), calm?.matches ? 0 : at * 1000);
    },
    [bed, calm, clearTimers, cueScene, later, lines, play],
  );

  // The picture to share is ready before the tap that shares it.
  useEffect(() => {
    if (!photo || !view) return;
    let gone = false;
    renderPhotoCard({
      photo,
      eyebrow: t("forgottenClub.editionLabel", { n: view.edition }),
      rank: rankOf,
      score: `${view.score}/${view.maxScore}`,
      cta: t("dailyShare.storyCta"),
      path: SHARE_UI.forgotten.path,
    })
      .then((blob) => !gone && setCard(blob))
      .catch((err) => console.error("Share picture failed:", err));
    return () => {
      gone = true;
    };
  }, [photo, view, rankOf, t]);

  // ── A question ──
  const showQuestion = useCallback(
    (session: SessionView) => {
      const q = session.question;
      if (!q) return;
      clearTimers();
      hostRef.current?.adopt();
      timeUp.current = false;
      setView(session);
      setPlayer(q);
      setText(readDraft(session.sessionId, session.roundIndex));
      setFeedback({ kind: "none" });
      setBad(0);
      setHit(null);
      setDeadline(performance.now() + q.leftMs);
      setPhase("ask");
      const s = hostRef.current?.stage;
      s?.score(session.score);
      s?.ask(session.roundIndex, q);
      bed({ attic_loop: 1, crowd_murmur: 0.8 });
      cueScene();
      inputRef.current?.focus({ preventScroll: true });
    },
    [bed, clearTimers, cueScene],
  );

  const showHit = useCallback(
    (reveal: Reveal, index: number, session: SessionView, { late, lit }: { late: boolean; lit: boolean }) => {
      clearTimers();
      keepDraft(null);
      setView(session);
      setDeadline(null);
      setHit({ reveal, index, late, lit });
      setStep("scene");
      setPhase("hit");
      noteQuestionAnswered(session.sessionId);
      if (session.status === "completed") {
        completeRun(session.sessionId, { score: session.score, result: "win" });
      }
      const s = hostRef.current?.stage;
      // Resumed on the flat stage: fetch the stadium now, for the next player.
      if (s?.flat) void hostRef.current?.load();
      s?.lift(0);
      const end = !s ? 0 : reveal.club ? s.shot(index, reveal, reveal.pts, reveal.club) : s.cat(index, reveal, lit);
      sceneEnd.current = end;
      bed({ attic_loop: 0.7, crowd_murmur: reveal.pts === 5 ? 0 : 0.8 });
      cueScene();
      if (reveal.club) later(() => paint("row", index, reveal, reveal.club!.id), 250);
      if (calm?.matches) land(reveal);
      else later(() => land(reveal), end * 1000);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [calm, clearTimers, later, paint],
  );
  const land = (reveal: Reveal) => {
    setStep("stamp");
    later(() => setStep("sheet"), reveal.pts === 5 ? STAMP_MS.five : STAMP_MS.other);
  };
  const skipScene = () => {
    if (!hit || step !== "scene") return;
    clearTimers();
    // On to the moment after the verdict, in the scene already playing.
    const after = sceneEnd.current + 0.5;
    stage()?.skip(after);
    cueScene(after);
    land(hit.reveal);
  };
  const onSheet = useCallback(
    (height: number) => {
      const root = rootRef.current;
      const s = hostRef.current?.stage;
      if (!root || !s) return;
      root.style.setProperty("--fc-sheet", `${height - 56}px`);
      settleLift();
    },
    [settleLift],
  );

  // ── Arriving, and coming back ──
  const arrive = useCallback(
    (session: SessionView) => {
      if (session.status === "completed") showEnd(session);
      else if (session.question) showQuestion(session);
      else {
        setView(session);
        showHome();
      }
    },
    [showEnd, showHome, showQuestion],
  );

  const fail = useCallback((what: string, err: unknown) => {
    console.error(`Forgotten Club ${what}:`, err);
    if (!mounted.current) return;
    clearTimers();
    sending.current = false;
    setBusy(false);
    setDeadline(null);
    setPhase("failed");
  }, [clearTimers]);

  /** "Play without 3D", tapped on the loading card. */
  const flatChosen = useRef(deferred());

  /** Decides what a visit opens on: a question left open, the result, or the start. */
  const boot = useCallback(async () => {
    const n = now.current;
    const host = hostRef.current;
    if (!host || !n.today) return;
    setPhase("boot");
    setAway(null);
    try {
      let session: SessionView | null = null;
      const sent = readSent();
      if (n.past) {
        // An answer that was on its way when the page went: it still counts.
        if (sent) await guessMut({ ...sent, sessionId: sent.sessionId as Id<"forgottenClubSessions"> }).catch(() => undefined);
        if (n.past.started) session = (await n.past.start(false)).session;
      } else if (n.today.daily?.status === "completed") session = n.today.daily;
      else if (n.today.daily) {
        // An answer that was on its way when the page went: it still counts.
        if (sent && sent.sessionId === n.today.daily.sessionId && sent.roundIndex === n.today.daily.roundIndex) {
          await guessMut({ ...sent, sessionId: n.today.daily.sessionId }).catch(() => undefined);
        }
        session = (await startDailyMut({ open: false })).session;
        const over = session.history[n.today.daily.roundIndex];
        if (over?.end === "timeout") setAway(over.last);
      }
      keepSent(null);
      if (!mounted.current) return;
      if (session?.status === "active") {
        resumeRun(session.sessionId, n.past ? "forgotten-club-challenge" : "forgotten-club", session.roundIndex);
      }
      if (session?.question) {
        // His clock is already running: ask now, in front of the flat stage;
        // the stadium joins at the next player.
        host.flat(false);
        showQuestion(session);
        return;
      }
      if (!host.stage) {
        const t0 = performance.now();
        let why: "loaded" | "failed" | "chosen" | "waited" | "slow" = "slow";
        // Kept off from an earlier visit is the same: this phone is slow, nothing failed.
        if (slowConnection() || attic.status() === "off") attic.giveUp();
        else {
          const offer = window.setTimeout(() => mounted.current && setOfferFlat(true), OFFER_FLAT_MS);
          const arrival = host.load();
          let stop = () => undefined as void;
          why = await Promise.race([
            arrival.then((ok) => (ok ? ("loaded" as const) : ("failed" as const))),
            flatChosen.current.promise.then(() => "chosen" as const),
            new Promise<"waited">((go) => (stop = whenTooLong(() => go("waited")))),
          ]);
          stop();
          window.clearTimeout(offer);
          // Late, it joins on the start screen; after that, with the next player.
          if (why === "waited") {
            void arrival.then((ok) => {
              if (!ok || !mounted.current || now.current.phase !== "home" || !host.adopt()) return;
              restage();
              settleLift();
            });
          }
        }
        if (!mounted.current) return;
        if (!host.stage) {
          if (why === "loaded") host.adopt();
          else host.flat(why !== "waited");
        }
        track("forgotten_club_stage", {
          stage: why === "loaded" ? "3d" : "flat",
          reason: why,
          load_ms: Math.round(performance.now() - t0),
        });
        setOfferFlat(false);
      }
      if (session) arrive(session);
      else {
        setView(null);
        showHome();
      }
    } catch (err) {
      fail("failed to load", err);
    }
  }, [arrive, fail, guessMut, restage, settleLift, showHome, showQuestion, startDailyMut]);

  const goFlat = () => {
    hostRef.current?.flat(true);
    flatChosen.current.resolve(false);
  };

  // One arrival per visit; a re-created closure is not a new one.
  const booted = useRef(false);
  const ready = today !== undefined && (!challengeParam || challengeInfo !== undefined) && (!dayParam || missedDay !== undefined);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (ready) {
      setWaiting(false);
      return;
    }
    const id = window.setTimeout(() => setWaiting(true), WAITING_MS);
    return () => window.clearTimeout(id);
  }, [ready]);
  useEffect(() => {
    // The engine's code comes down while the server answers.
    void import("@/attic/world.js").catch(() => undefined);
  }, []);
  useEffect(() => {
    if (booted.current || !ready || !hostRef.current) return;
    booted.current = true;
    if (challengeInfo) {
      track("forgotten_club_challenge_opened", { is_today: challengeInfo.isToday, own: challengeInfo.own });
    }
    void boot();
  }, [ready, challengeInfo, boot]);

  // ── Playing ──
  /** Shows the empty ticket inside the tap (so the keyboard opens), then deals the player. */
  const deal = async (ask: () => Promise<{ session: SessionView; created?: boolean }>, mode: "forgotten-club" | "forgotten-club-challenge") => {
    if (sending.current) return;
    sending.current = true;
    if (soundWanted() && !soundOnRef.current) switchSound(true);
    play("ui_tap");
    flushSync(() => {
      setBusy(true);
      setPlayer(null);
      setDeadline(null);
      setText("");
      setFeedback({ kind: "none" });
      setPhase("ask");
    });
    inputRef.current?.focus({ preventScroll: true });
    const slow = window.setTimeout(() => setFeedback({ kind: "slow" }), SLOW_MS);
    try {
      const res = await ask();
      if (!mounted.current) return;
      if (res.created) {
        startRun(res.session.sessionId, mode, { accountState: accountStateRef.current, startTrigger: "user_action" });
      }
      arrive(res.session);
    } catch (err) {
      fail("could not deal a player", err);
    } finally {
      window.clearTimeout(slow);
      sending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const start = () =>
    past
      ? deal(() => past.start(true), "forgotten-club-challenge")
      : deal(() => startDailyMut({ open: true }), "forgotten-club");
  const next = () => {
    if (!view || sending.current) return;
    if (view.status === "completed") {
      play("ui_tap");
      showEnd(view);
      return;
    }
    void deal(() => openQuestionMut({ sessionId: view.sessionId, roundIndex: view.roundIndex }), "forgotten-club");
  };

  /** Sends one answer and shows what came of it. Never drops it: see RETRY_MS. */
  const send = async (answer: { text?: string; clubId?: string; final?: boolean } | "skip") => {
    const at = view;
    if (!at || sending.current || now.current.deadline === null) return;
    sending.current = true;
    setBusy(true);
    const index = at.roundIndex;
    const left = now.current.deadline - performance.now();
    const elapsedMs = Math.round(Math.min(QUESTION_MS, Math.max(0, QUESTION_MS - left)));
    const final = answer !== "skip" && answer.final === true;
    const slow = window.setTimeout(() => mounted.current && setFeedback({ kind: "slow" }), SLOW_MS);
    const ids = { sessionId: at.sessionId, roundIndex: index };
    if (answer !== "skip") keepSent({ ...ids, ...answer, elapsedMs } satisfies Sent);
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          const res = answer === "skip" ? await giveUpMut(ids) : await guessMut({ ...ids, ...answer, elapsedMs });
          keepSent(null);
          if (!mounted.current) return;
          if (res.status === "over") {
            showHit(res.reveal, index, res.session, { late: res.late, lit: !final });
            return;
          }
          if (res.status === "pick") setFeedback({ kind: "pick", options: res.options });
          else {
            if (res.status === "wrong") setFeedback({ kind: "wrong", name: res.name });
            else if (res.status === "unknown") setFeedback({ kind: "unknown", suggest: res.suggest });
            else setFeedback({ kind: "limit" });
            setBad((n) => n + 1);
            play("ui_wrong");
            stage()?.nope();
            inputRef.current?.select();
          }
          break;
        } catch (err) {
          if (!mounted.current) return;
          console.error("Forgotten Club answer failed:", err);
          if (!final) {
            setFeedback({ kind: "failed" });
            break;
          }
          if (attempt >= RETRY_MS.length) {
            fail("could not send the answer", err);
            return;
          }
          await wait(RETRY_MS[attempt]);
        }
      }
    } finally {
      window.clearTimeout(slow);
      sending.current = false;
      if (mounted.current) setBusy(false);
    }
    // The clock ran out while that was on its way: what is in the box now is the last word.
    if (timeUp.current) void sendRef.current({ text: now.current.text, final: true });
  };
  const sendRef = useRef(send);
  sendRef.current = send;

  // The clock: the lamp, the ticks, and the answer in the box when it ends.
  useEffect(() => {
    if (phase !== "ask" || deadline === null) return;
    let last = 0;
    const tick = () => {
      const left = Math.max(0, deadline - performance.now());
      hostRef.current?.stage?.left(left / QUESTION_MS, 1000 / QUESTION_MS);
      const s = Math.ceil(left / 1000);
      if (s !== last) {
        last = s;
        if (s) play(s <= 8 ? "tick_fast" : "tick", s <= 8 ? 1 : 0.45);
      }
      if (left > 0 || timeUp.current) return;
      timeUp.current = true;
      if (!sending.current) void sendRef.current({ text: now.current.text, final: true });
    };
    tick();
    const id = window.setInterval(tick, 80);
    return () => window.clearInterval(id);
  }, [phase, deadline, play]);

  // Back from another tab or a locked phone: the server's clock never stopped.
  useEffect(() => {
    const onVisible = () => {
      const on = document.visibilityState === "visible";
      if (soundOnRef.current) void soundRef.current?.sound(on).catch(() => undefined);
      const n = now.current;
      if (!on || n.phase !== "ask" || !n.player || !n.view || sending.current || timeUp.current) return;
      const { sessionId, roundIndex } = n.view;
      openQuestionMut({ sessionId, roundIndex })
        .then(({ session }) => {
          const still = now.current;
          if (!mounted.current || still.phase !== "ask" || sending.current || still.view?.roundIndex !== roundIndex) return;
          const over = session.history[roundIndex];
          if (over) showHit(over, roundIndex, session, { late: false, lit: false });
          else if (session.question) {
            const end = performance.now() + session.question.leftMs;
            setDeadline((d) => (d === null ? d : Math.min(d, end)));
          }
        })
        .catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [openQuestionMut, showHit]);

  const live = useRef<string | null>(null);
  live.current = view?.status === "active" ? view.sessionId : null;
  useEffect(() => () => abandonRun(live.current), []);

  // ── Challenges ──
  // File a finished run of the challenge's date against it (the server reads
  // the score from the session).
  const filed = useRef(false);
  useEffect(() => {
    if (!challenge || !view || filed.current) return;
    if (challenge.myResult) {
      setVerdict(challenge.myResult.verdict);
      return;
    }
    if (view.status !== "completed" || view.dateKey !== challenge.dateKey) return;
    filed.current = true;
    void recordChallengeMut({ challengeId: challenge.challengeId, sessionId: view.sessionId })
      .then((res) => {
        if (!res.verdict) return;
        setVerdict(res.verdict);
        if (res.recorded) track("forgotten_club_challenge_finished", { verdict: res.verdict, is_today: challenge.isToday });
      })
      .catch((err) => console.error("Challenge result failed:", err));
  }, [challenge, view, recordChallengeMut]);

  const makeLink = async () => {
    try {
      const { challengeId } = await createChallengeMut({ sessionId: view!.sessionId as Id<"forgottenClubSessions"> });
      return `${getShareBaseUrl()}/forgotten?c=${challengeId}&ref=forgotten_club_challenge`;
    } catch (err) {
      console.error("Challenge link failed:", err);
      return `${getShareBaseUrl()}/forgotten?ref=forgotten_club_share`;
    }
  };

  // "Play today's five" was already pressed: not a second time on the first page.
  const straightOn = useRef(false);
  const otherDay = Boolean(past);
  const begin = useRef(start);
  begin.current = start;
  useEffect(() => {
    if (phase !== "home" || otherDay || !straightOn.current) return;
    straightOn.current = false;
    void begin.current();
  }, [phase, otherDay]);

  /** From an older day's result to today's five. */
  const playToday = () => {
    straightOn.current = today?.daily == null;
    stickers.current.clear();
    setPhoto(null);
    setView(null);
    if (challengeParam || dayParam) {
      now.current.past = null;
      setSearchParams((p) => {
        p.delete("c");
        p.delete("day");
        return p;
      }, { replace: true });
    }
    void boot();
  };

  const exit = () => navigate(SHELL_ROUTES.home);
  const total = view?.totalRounds ?? FORGOTTEN_ROUNDS;
  // While the finish plays, the shelf does not give the verdict away.
  const shown = view ? view.history.slice(0, phase === "hit" && step === "scene" ? hit?.index : undefined) : [];
  const points = shown.reduce((sum, r) => sum + r.pts, 0);
  const activeEdition = past?.edition ?? today?.edition;

  return (
    <ThemeScope theme="theme-ink">
      <div
        ref={rootRef}
        className={cn("fc theme-ink", phase !== "boot" && phase !== "failed" && "fc-ready")}
        data-testid="forgotten-club"
        data-phase={phase}
      >
        <div ref={backRef} role="img" aria-label={t("forgottenClub.stageAlt")} />

        <header className="fc-head">
          <PropButton
            look="round"
            aria-label={t("forgottenClub.exit")}
            onClick={() => (phase === "ask" && player ? setLeaving(true) : exit())}
            data-testid="forgotten-club-exit"
          >
            <ArrowLeft aria-hidden="true" />
          </PropButton>
          {phase === "ask" || phase === "hit" ? (
            <Shelf
              label={t("forgottenClub.shelf", { answered: shown.length, total, score: points })}
              cells={Array.from({ length: total }, (_, i) => {
                const r = shown[i];
                if (r) return r.club ? paint("shelf", i, r, r.club.id) ?? "next" : "cat";
                return i === shown.length ? "now" : "next";
              })}
            />
          ) : (
            <span className="fc-mark">
              <BrandMark size="sm" />
            </span>
          )}
          <PropButton
            look="round"
            aria-label={t("forgottenClub.sound")}
            aria-pressed={soundOn}
            onClick={() => {
              switchSound(!soundOn);
              rememberSound(!soundOn);
            }}
            data-testid="forgotten-club-sound"
          >
            {soundOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
          </PropButton>
        </header>

        {phase === "home" && (
          <main className="fc-view fc-home" data-testid="forgotten-club-home">
            <h1 className="sr-only">{t("forgottenClub.title")}</h1>
            <div className="fc-dock">
              {challenge && <ChallengeBanner game="forgotten" challenge={challenge} />}
              {away !== null && (
                <p className="fc-small" data-testid="forgotten-club-away">{t("forgottenClub.awayTimeout", { name: away })}</p>
              )}
              <p className="fc-intro">{t("forgottenClub.intro")}</p>
              <PropButton className="fc-wide" onClick={() => void start()} data-testid="forgotten-club-play">
                {view && view.roundIndex > 0
                  ? t("forgottenClub.resume", { n: view.roundIndex + 1, total })
                  : past
                    ? t("forgottenClub.playEdition", { n: past.edition })
                    : t("forgottenClub.play")}
              </PropButton>
              <p className="fc-small">
                {activeEdition ? t("forgottenClub.rules", { n: activeEdition }) : null}
              </p>
            </div>
          </main>
        )}

        {phase === "ask" && (
          <AskView
            player={player}
            deadline={deadline}
            inputRef={inputRef}
            text={text}
            onText={(value) => {
              setText(value);
              if (view) keepDraft({ sessionId: view.sessionId, roundIndex: view.roundIndex, text: value });
              if (!sending.current) setFeedback({ kind: "none" });
            }}
            onShoot={() => void send({ text })}
            onPick={(clubId) => void send({ clubId })}
            onSkip={() => void send("skip")}
            feedback={feedback}
            bad={bad}
            busy={busy}
            solid={solid}
          />
        )}

        {phase === "hit" && hit && (
          <HitView
            key={hit.index}
            reveal={hit.reveal}
            step={step}
            late={hit.late}
            last={view?.status === "completed"}
            busy={busy}
            stickerOf={(clubId) => paint("row", hit.index, hit.reveal, clubId)}
            onSkip={skipScene}
            onNext={next}
            onSheet={onSheet}
          />
        )}

        {phase === "end" && view && photo !== null && (
          <EndView
            view={view}
            photo={photo}
            card={card}
            past={today != null && view.dateKey !== today.dateKey}
            today={today}
            challenge={challenge && view.dateKey === challenge.dateKey ? challenge : null}
            verdict={verdict}
            next={nextTarget(olderToday, lettersToday, top10Today)}
            onNext={() => {
              const target = nextTarget(olderToday, lettersToday, top10Today);
              track("daily_next_today_clicked", { from: "forgotten", to: target.kind === "game" ? target.game : "home" });
            }}
            onPlayToday={playToday}
            onShare={() => track("forgotten_club_share_pressed", { edition: view.edition, score: view.score })}
            makeLink={makeLink}
          />
        )}
        {flash > 0 && phase === "end" && <i key={flash} className="fc-flash" aria-hidden="true" />}

        <div className="fc-load" data-testid="forgotten-club-title" aria-hidden={phase !== "boot" && phase !== "failed"}>
          <p className="fc-big">
            {lines[0]}
            <br />
            {lines[1]}
          </p>
          {phase === "failed" ? (
            <div className="fc-fail" role="alert">
              <p>{t("forgottenClub.failedLoad")}</p>
              <Button variant="primary" size="lg" onClick={() => void boot()} data-testid="forgotten-club-retry">
                {t("forgottenClub.tryAgain")}
              </Button>
            </div>
          ) : (
            <>
              <div
                className="fc-bar"
                role="progressbar"
                aria-label={t("forgottenClub.loading")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
              >
                <i style={{ transform: `scaleX(${progress})` }} />
              </div>
              <div className="fc-load-more">
                {waiting && phase === "boot" && (
                  <p className="fc-small" role="status" data-testid="forgotten-club-waiting">{t("shell:common.noConnection")}</p>
                )}
                {offerFlat && phase === "boot" && (
                  <PropButton look="plain" onClick={goFlat} data-testid="forgotten-club-flat">
                    {t("forgottenClub.goFlat")}
                  </PropButton>
                )}
              </div>
            </>
          )}
        </div>

        <Dialog open={leaving && phase === "ask"} onOpenChange={setLeaving}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("forgottenClub.leave.title")}</DialogTitle>
              <DialogDescription>{t("forgottenClub.leave.body")}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setLeaving(false)}>
                {t("forgottenClub.leave.stay")}
              </Button>
              <Button variant="danger" onClick={exit} data-testid="forgotten-club-leave">
                {t("forgottenClub.leave.confirm")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ThemeScope>
  );
}

type OtherToday = { daily: { status: string } | null } | undefined;
function nextTarget(older: OtherToday, letters: OtherToday, top10: OtherToday) {
  return nextTodayTarget("forgotten", {
    older: older === undefined ? undefined : older.daily?.status === "completed",
    letters: letters === undefined ? undefined : letters.daily?.status === "completed",
    top10: top10 === undefined ? undefined : top10.daily?.status === "completed",
  });
}
