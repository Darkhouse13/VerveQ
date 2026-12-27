/**
 * The home page: a shelf of today's games over the 3D attic. Picking one flies
 * the camera to its place and puts its Play button under the thumb. More
 * games, a room with friends, the coffee and the account are one tap or one
 * short scroll away. The page works from the first paint; the 3D arrives
 * behind it (useFrontRoom).
 *
 * Presentational: every result shown is the server's, handed in by the screen.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as Swipe, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, ChevronRight, Coffee, Flame, LayoutGrid, Menu, Settings, User, Volume2, VolumeX } from "lucide-react";
import { InstallPrompt } from "@/components/InstallPrompt";
import { BrandMark } from "@/components/ui/BrandMark";
import { CloseButton } from "@/components/ui/icon-button";
import { SUPPORTED_LANGUAGES, LANGUAGE_AUTONYMS } from "@/i18n";
import { reducedMotion, toggleAtticSound, useAtticSound } from "@/lib/attic";
import { INSTAGRAM_URL } from "@/lib/dailyShare";
import { chooseLanguage } from "@/lib/languagePref";
import { notify } from "@/lib/notify";
import { usePrefetchGame } from "@/hooks/usePrefetchGame";
import { prefetchShellTabs } from "@/lib/shellPrefetch";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { FOR_ANSWERS } from "@/lib/cameForAnswers";
import { cn } from "@/lib/utils";
import { CatFace } from "./CatFace";
import { ARENA, CLUB_NAME, GAME_PICTURE, GAME_TEST_ID, MOON, MORE, SHELF, stopFor, winner, type GameToday } from "./frontGames";
import { useFrontRoom } from "./useFrontRoom";
import how1 from "./img/how1.webp";
import how2 from "./img/how2.webp";
import how3 from "./img/how3.webp";
import stillTall from "./img/front-tall.webp";
import stillWide from "./img/front-wide.webp";
import "./front.css";

const COFFEE_URL = "https://buymeacoffee.com/verveq";
const X_URL = "https://x.com/playverveq";
const SUPPORT_EMAIL = "support@verveq.com";
/** Every old /compete link lands on the page with this hash: straight to More games. */
const MORE_HASH = "#more";
/** The top bar, kept clear when the page jumps to a section. */
const BAR = 56;

export type FrontAccount =
  | { kind: "loading" | "out" | "guest" }
  | { kind: "named"; name: string; streak: number; full: boolean };

export interface HomeFrontProps {
  account: FrontAccount;
  /** Today's rounds by game key; a game the server has not spoken about is absent. */
  today?: Partial<Record<string, GameToday>>;
  /** Names that differ today (a themed daily). */
  names?: Partial<Record<string, string>>;
  /** The sport the daily quiz is played in. */
  dailySport?: string;
  /** The streak every daily game feeds; absent until the server has said. */
  run?: { current: number; playedToday: boolean; winBack: { days: number; dateKey: string } | null };
  /** Leaving for a game. */
  onPlay?: (key: string) => void;
  /** Below everything else. */
  foot?: ReactNode;
}

/** "5", "07": until the dailies change at midnight UTC. */
function untilReset(): { h: number; m: string } {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const min = Math.ceil((next - now.getTime()) / 60_000);
  return { h: Math.floor(min / 60), m: String(min % 60).padStart(2, "0") };
}

/** How far down the page was when it was left. */
let leftAt = 0;

export function HomeFront({ account, today = {}, names = {}, dailySport = "football", run, onPlay, foot }: HomeFrontProps) {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const { t, i18n } = useTranslation("shell");
  const frame = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const road = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const rest = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const [down, setDown] = useState(false);
  const [code, setCode] = useState("");
  const [reset, setReset] = useState(untilReset);
  const soundOn = useAtticSound();

  const nameOf = (key: string) => names[key] ?? t(`modes.${key}.name`);
  const [reading, setReading] = useState(false);
  const target = (key: string, to: (sport: string) => string) => to(key === "daily" ? dailySport : "football");

  // ── You against the cat, today ──
  const tally = useMemo(() => {
    const results = SHELF.map((g) => winner(today[g.key]));
    return { you: results.filter((r) => r === "you").length, cat: results.filter((r) => r === "cat").length };
  }, [today]);
  const played = SHELF.some((g) => today[g.key]?.state === "done");
  // Today's games are the shelf and Daily Survival; then Career Path, where there is always another player.
  const survival = MORE.find((g) => g.key === "dailySurvival")!;
  const left = [...SHELF, survival].filter((g) => today[g.key]?.state !== "done");
  const next = left[0] ?? MORE.find((g) => g.key === "careerPath")!;

  const on = useFrontRoom({
    room,
    card,
    stop: down ? MOON : stopFor(at),
    board: played ? `${tally.you}:${tally.cat}` : "MIAOW",
  });

  // ── The page around it ──
  useEffect(() => {
    prefetchShellTabs();
    const id = window.setInterval(() => setReset(untilReset()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const toGames = (smooth: boolean) => {
    const r = road.current;
    if (r && rest.current) r.scrollTo?.({ top: rest.current.offsetTop - BAR, behavior: smooth && !reducedMotion() ? "smooth" : "auto" });
  };
  useEffect(() => {
    if (hash === MORE_HASH) toGames(false);
  }, [hash]);
  // Back to this page: where it was left, not the top.
  const cameBack = useNavigationType() === "POP";
  useLayoutEffect(() => {
    if (cameBack && leftAt > 0) road.current?.scrollTo?.({ top: leftAt });
    else leftAt = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on arrival only
  }, []);
  // A phone's keyboard (the room code) covers the page in some browsers and shrinks it in others: the tabs make way either way.
  useEffect(() => {
    const vv = window.visualViewport;
    const el = frame.current;
    if (!vv || !el) return;
    let width = 0;
    let tallest = 0;
    let was = false;
    const fit = () => {
      if (window.innerWidth !== width) tallest = 0;
      width = window.innerWidth;
      tallest = Math.max(tallest, window.innerHeight);
      const typing = document.activeElement instanceof HTMLInputElement;
      const kb = typing && vv.scale <= 1.05 && tallest - vv.height > 120;
      el.classList.toggle("hf-kb", kb);
      el.style.height = kb ? `${Math.round(vv.height)}px` : "";
      el.style.top = kb ? `${vv.offsetTop}px` : "";
      if (kb && !was) document.activeElement?.scrollIntoView?.({ block: "center" });
      was = kb;
    };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
    };
  }, []);

  const pick = (n: number) => {
    setAt(n);
    road.current?.scrollTo?.({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
  };
  const play = (key: string, to: string) => {
    onPlay?.(key);
    if (today[key]?.state === "done") navigate(to, { state: FOR_ANSWERS });
    else navigate(to);
  };
  // The phone's Back closes the menu, not the page: opening it is a step of its own.
  const openMenu = () => {
    menu.current?.showModal();
    window.history.pushState({ ...window.history.state, menu: true }, "");
  };
  const closeMenu = () => {
    if (window.history.state?.menu) window.history.back();
    else menu.current?.close();
  };
  useEffect(() => {
    const back = () => menu.current?.close();
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  /** From the menu to a page: in the menu's place, so Back from there is home. */
  const fromMenu = (to: string) => navigate(to, { replace: window.history.state?.menu === true });
  // A sideways swipe over the room goes to the next game.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = (e: Swipe) => {
    const from = swipe.current;
    swipe.current = null;
    if (!from) return;
    const dx = e.clientX - from.x;
    const n = SHELF.length + 1;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.clientY - from.y) * 1.6) pick((at + (dx < 0 ? 1 : n - 1)) % n);
  };

  // ── The card: the picked game, or the cat ──
  const game = at > 0 ? SHELF[at - 1] : null;
  const state = game ? today[game.key] : undefined;
  const won = winner(state);
  const goal = game ?? (played ? next : SHELF[0]);
  usePrefetchGame(target(goal.key, goal.to));
  // A run lost by one day: yesterday's Who's Older, the quickest game, brings it back.
  const back = !game && !played ? run?.winBack : null;
  const title = game
    ? nameOf(game.key)
    : played
      ? t("front.tally", { you: tally.you, cat: tally.cat })
      : t("front.title");
  const line = game
    ? state?.state === "done"
      ? null
      : t(`front.games.${game.key}.line`)
    : played
      ? left.length > 0
        ? t("front.left", { count: left.length })
        : t("front.allDone")
      : back
        ? t("front.winBack", { days: back.days })
        : run && run.current > 0
          ? t("front.run", { next: run.current + 1 })
          : t("front.line");
  const go = game
    ? state?.state === "done"
      ? t("front.answers")
      : state?.state === "active"
        ? t("front.resume")
        : t(`front.games.${game.key}.go`)
    : played
      ? t("front.playNamed", { name: nameOf(next.key) })
      : back
        ? t("front.winBackGo")
        : t("front.play");

  const join = (e: FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!c) {
      document.getElementById("hf-code")?.focus();
      notify.error(t("front.codeFirst"));
    }
    else navigate(SHELL_ROUTES.arenaPlay(encodeURIComponent(c)));
  };
  const accountPath = `${SHELL_ROUTES.account}?next=${encodeURIComponent(SHELL_ROUTES.play)}`;
  const savePath = account.kind === "named" ? `${SHELL_ROUTES.upgrade}?next=${encodeURIComponent(SHELL_ROUTES.play)}` : accountPath;
  const openAccount = () => navigate(account.kind === "named" ? SHELL_ROUTES.profile : accountPath);
  const full = account.kind === "named" && account.full;

  const coffee = (testId?: string) => (
    <a className="hf-line hf-coffee" href={COFFEE_URL} target="_blank" rel="noreferrer noopener" data-testid={testId}>
      <Coffee aria-hidden />
      <span>
        <b>{t("front.coffee")}</b>
        {t("front.coffeeWhy")}
      </span>
    </a>
  );

  return (
    <div ref={frame} className="hf" data-down={down} data-3d={on}>
      <div ref={room} className="hf-room" aria-hidden="true">
        <picture className="hf-still">
          <source media="(min-aspect-ratio: 1/1)" srcSet={stillWide} />
          <img src={stillTall} alt="" />
        </picture>
      </div>

      <header className="hf-head">
        <BrandMark variant="mark" size="md" />
        {/* Where the name does not fit beside the buttons it wraps out of sight as a whole, never half. */}
        <div className="hf-club">
          <i />
          <b className="hf-big">
            {CLUB_NAME[0]} <span>{CLUB_NAME[1]}</span>
          </b>
        </div>
        <a className="hf-pill hf-cup" href={COFFEE_URL} target="_blank" rel="noreferrer noopener">
          <Coffee aria-hidden />
          {t("front.coffee")}
        </a>
        {account.kind === "out" ? (
          <button type="button" className="hf-pill hf-in" onClick={() => navigate("/?mode=signin")}>
            {t("auth.signIn")}
          </button>
        ) : account.kind === "guest" ? (
          <button type="button" className="hf-pill hf-in" onClick={openAccount} data-testid="home-guest-chip">
            {t("home.guestChip")}
          </button>
        ) : account.kind === "named" ? (
          <button type="button" className="hf-pill hf-in hf-me" aria-label={account.name} onClick={openAccount}>
            <span>{account.name}</span>
            {account.streak > 0 && (
              <i title={t("home.stats.streak")}>
                <Flame aria-hidden />
                {account.streak}
              </i>
            )}
          </button>
        ) : (
          <span className="hf-in" />
        )}
        <button
          type="button"
          className="hf-round"
          aria-label={t("front.menu")}
          aria-haspopup="dialog"
          onClick={openMenu}
          data-testid="home-menu"
        >
          <Menu aria-hidden />
        </button>
        <button type="button" className="hf-round" aria-label={t("front.sound")} aria-pressed={soundOn} onClick={toggleAtticSound}>
          {soundOn ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
        </button>
      </header>

      <main
        ref={road}
        className="hf-road"
        onScroll={(e) => {
          leftAt = e.currentTarget.scrollTop;
          setDown(e.currentTarget.scrollTop > e.currentTarget.clientHeight * 0.45);
        }}
      >
        <section className="hf-top" aria-labelledby="home-today">
          <div
            className="hf-scene"
            onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
            onPointerUp={swiped}
            onPointerCancel={() => (swipe.current = null)}
          />
          <div ref={card} className="hf-pick" key={at} aria-live="polite" data-testid="home-pick">
            <h1 className="hf-big">{title}</h1>
            {line && <p>{line}</p>}
            {game && state?.state === "done" && (
              <p className="hf-res">
                {won ? t(`front.result.${won}`, { score: state.score, total: state.total }) : t("front.result.played")}
              </p>
            )}
            <button
              type="button"
              className={cn("hf-go", state?.state === "done" && "hf-quiet")}
              onClick={() => (back ? play("whosOlder", `${SHELL_ROUTES.whosOlderPlay}?day=${back.dateKey}`) : play(goal.key, target(goal.key, goal.to)))}
              data-testid="home-play"
            >
              {go}
            </button>
          </div>
          <div className="hf-shelf">
            <div className="hf-row">
              <h2 id="home-today">{t("front.today")}</h2>
              <span>{t("front.reset", reset)}</span>
            </div>
            <div className="hf-tiles">
              {SHELF.map((g, i) => {
                const w = winner(today[g.key]);
                const done = today[g.key]?.state === "done";
                return (
                  <button
                    key={g.key}
                    type="button"
                    aria-pressed={at === i + 1}
                    onClick={() => pick(at === i + 1 ? 0 : i + 1)}
                    data-testid={GAME_TEST_ID[g.key]}
                  >
                    <i>
                      <img src={GAME_PICTURE[g.key]} alt="" width={120} height={120} />
                      {done && (
                        <em title={w ? t(`front.result.${w}`, { score: today[g.key]?.score, total: today[g.key]?.total }) : t("front.result.played")}>
                          {w === "cat" ? <CatFace /> : <Check aria-hidden strokeWidth={4} />}
                        </em>
                      )}
                    </i>
                    <span>{nameOf(g.key)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section ref={rest} className="hf-rest">
          <div className="hf-wrap">
            <div className="hf-col">
              <h2 className="hf-big" id="home-more">
                {t("home.more.eyebrow")}
              </h2>
              <div className="hf-grid" data-testid="home-more-games">
                {MORE.map((g) => (
                  <button key={g.key} type="button" onClick={() => play(g.key, target(g.key, g.to))} data-testid={GAME_TEST_ID[g.key]}>
                    <img src={GAME_PICTURE[g.key]} alt="" loading="lazy" width={120} height={120} />
                    <span>
                      <b>{nameOf(g.key)}</b>
                      {today[g.key]?.state === "done"
                        ? t("front.answers")
                        : today[g.key]?.state === "active"
                          ? t("front.resume")
                          : t(`modes.${g.key}.desc`)}
                    </span>
                  </button>
                ))}
              </div>
              <div className="hf-arena" data-testid="home-friends-card">
                <img src={GAME_PICTURE[ARENA.key]} alt="" loading="lazy" width={120} height={120} />
                <div>
                  <b>{t("front.friends")}</b>
                  <p>{t("front.friendsLine")}</p>
                  <form onSubmit={join}>
                    <button type="button" className="hf-go hf-s" onClick={() => navigate(SHELL_ROUTES.arena)} data-testid="home-friends-room">
                      {t("front.openRoom")}
                    </button>
                    <input
                      id="hf-code"
                      aria-label={t("front.code")}
                      placeholder={t("front.code")}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      autoComplete="off"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="go"
                      maxLength={8}
                    />
                    <button className="hf-go hf-s hf-quiet">{t("front.join")}</button>
                  </form>
                </div>
              </div>
            </div>
            <div className="hf-col">
              <h2 className="hf-big">{t("front.how.title")}</h2>
              <ol className="hf-how">
                {[how1, how2, how3].map((src, i) => (
                  <li key={src}>
                    <img src={src} alt="" loading="lazy" width={240} height={320} />
                    <b>{t(`front.how.${i}.bold`)}</b>
                    {t(`front.how.${i}.rest`)}
                  </li>
                ))}
              </ol>
              {!full && account.kind !== "loading" && (
                <button type="button" className="hf-line" onClick={() => navigate(savePath)} data-testid="home-save">
                  <span>
                    <b>{t("front.save")}</b>
                    {t("front.saveLine")}
                  </span>
                  <ChevronRight aria-hidden />
                </button>
              )}
              {coffee("home-coffee")}
            </div>
          </div>
          {foot && (
            <>
              {/* Seven phone screens of reading: folded there, open on a computer. */}
              <button type="button" className="hf-line hf-about" aria-expanded={reading} aria-controls="hf-text" onClick={() => setReading(!reading)} data-testid="home-about">
                <span>
                  <b>{t("front.about")}</b>
                </span>
                <ChevronDown aria-hidden />
              </button>
              <div id="hf-text" className="hf-text" data-open={reading}>
                {foot}
              </div>
            </>
          )}
          <footer className="hf-foot">
            <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer noopener">
              Instagram
            </a>
            <a href={X_URL} target="_blank" rel="noreferrer noopener">
              X
            </a>
            <a href={`mailto:${SUPPORT_EMAIL}`}>{t("front.contact")}</a>
            <Link to="/privacy">{t("front.privacy")}</Link>
            <Link to="/terms">{t("front.terms")}</Link>
          </footer>
        </section>
      </main>

      <InstallPrompt />
      <nav className="hf-tabs" aria-label={t("front.nav")}>
        <button type="button" aria-current={down ? undefined : "page"} onClick={() => pick(0)}>
          <CatFace />
          {t("nav.play")}
        </button>
        <button type="button" aria-current={down ? "page" : undefined} onClick={() => toGames(true)} data-testid="home-more-toggle">
          <LayoutGrid aria-hidden />
          {t("nav.games")}
        </button>
        <button type="button" onClick={() => navigate(SHELL_ROUTES.profile)}>
          <User aria-hidden />
          {t("nav.profile")}
        </button>
      </nav>

      <dialog
        ref={menu}
        className="hf-menu"
        aria-label={t("front.menu")}
        onClick={(e) => e.target === e.currentTarget && closeMenu()}
        onCancel={(e) => {
          e.preventDefault();
          closeMenu();
        }}
      >
        <div>
          <div className="hf-row">
            <h2 className="hf-big">{t("front.menu")}</h2>
            <CloseButton className="hf-round" aria-label={t("front.close")} onClick={closeMenu} />
          </div>
          <button type="button" className="hf-line" onClick={() => fromMenu(account.kind === "named" ? SHELL_ROUTES.profile : accountPath)}>
            <User aria-hidden />
            <span>
              <b>{account.kind === "named" ? account.name : t("front.signInOrMake")}</b>
              {account.kind === "named" ? t("front.yourProfile") : t("front.freeNote")}
            </span>
          </button>
          <button type="button" className="hf-line" onClick={() => fromMenu(SHELL_ROUTES.settings)}>
            <Settings aria-hidden />
            <span>
              <b>{t("front.settings")}</b>
            </span>
          </button>
          {coffee()}
          <div className="hf-seg" role="group" aria-label={t("profile.language")}>
            {SUPPORTED_LANGUAGES.map((l) => (
              <button key={l} type="button" aria-pressed={(i18n.resolvedLanguage ?? i18n.language) === l} onClick={() => void chooseLanguage(l)}>
                {LANGUAGE_AUTONYMS[l]}
              </button>
            ))}
          </div>
        </div>
      </dialog>
    </div>
  );
}
