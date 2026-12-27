/**
 * Link-preview cards for the SPA entry paths people actually share
 * (VerveQ ONE P2.4).
 *
 * The games are client-rendered routes, so a link
 * preview (Instagram, WhatsApp, X, iMessage) only ever sees the HTML nginx
 * returns. seo/build.mjs writes one `entry/<id>.html` per card below — the app
 * shell with this card's og:/twitter: tags — and deploy/nginx.conf's
 * `$spa_shell` map serves it for each listed path. Everything else still gets
 * app-shell.html (the default card).
 *
 * The pictures are committed (scripts/renderOgCards.mjs). Their file names carry a
 * version directory (og/v3/) because preview caches key on the image URL:
 * re-rendering in place would keep serving the old picture for weeks. Bump the
 * directory when a card's artwork changes.
 */
export const OG_VERSION = "v3";

/** The default card: the homepage, the app shell and every unlisted route. */
export const HOME_CARD = {
  id: "home",
  image: `/og/${OG_VERSION}/home.jpg`,
  ogTitle: "VerveQ — daily football games. Can you beat it?",
  ogDescription: "Forgotten Club, Who's Older, Missing Letters and more. Free, no sign-up.",
  imageAlt: "VerveQ — daily football games. Can you beat it?",
};

/** What stands in front of every 3D game but Forgotten Club (App.tsx). */
const GATE = "src/components/shell/play/attic/AtticGate.tsx";

/**
 * `screens`: the lazy modules App.tsx shows on this address. The build checks
 * that none of them brings the 3D engine along (build.mjs, checkFirstLoad).
 */
export const ENTRY_CARDS = [
  {
    id: "older",
    screens: ["src/pages/shell/play/WhosOlderPlayScreen.tsx", GATE],
    paths: ["/older", "/whos-older"],
    image: `/og/${OG_VERSION}/older.jpg`,
    ogTitle: "Who's older? — VerveQ",
    ogDescription: "Who's older? Ten football pairs a day. Can you beat it?",
    imageAlt: "Who's older? Ten football pairs a day. Can you beat it?",
  },
  {
    id: "letters",
    screens: ["src/pages/shell/play/MissingLettersPlayScreen.tsx", GATE],
    paths: ["/letters", "/missing-letters"],
    image: `/og/${OG_VERSION}/letters.jpg`,
    ogTitle: "Missing Letters — VerveQ",
    ogDescription: "Name the footballer from the gaps. Ten names a day. Can you beat it?",
    imageAlt: "Missing Letters: name the footballer from the gaps. Ten names a day.",
  },
  {
    id: "forgotten",
    screens: ["src/pages/shell/play/ForgottenClubPlayScreen.tsx"],
    paths: ["/forgotten", "/forgotten-club"],
    image: `/og/${OG_VERSION}/forgotten.jpg`,
    ogTitle: "Forgotten Club — VerveQ",
    ogDescription: "Name a club he played for. The one nobody remembers scores most. Five players a day.",
    imageAlt: "Forgotten Club: name the club nobody remembers. Five players a day.",
  },
  {
    id: "top10",
    screens: ["src/pages/shell/play/Top10PlayScreen.tsx", GATE],
    paths: ["/top10", "/top-10"],
    image: `/og/${OG_VERSION}/top10.jpg`,
    ogTitle: "Top 10 — VerveQ",
    ogDescription: "One football list a day. Name the ten. Three wrong names end it. Can you beat it?",
    imageAlt: "Top 10: one football list a day, name the ten.",
  },
  {
    id: "career",
    screens: ["src/pages/shell/play/CareerPathPlayScreen.tsx", GATE],
    paths: ["/career-path"],
    image: `/og/${OG_VERSION}/career.jpg`,
    ogTitle: "Career Path — VerveQ",
    ogDescription: "Every club he played for, in order. Who is he? Can you beat it?",
    imageAlt: "Career Path: name the footballer from his clubs.",
  },
  {
    id: "daily",
    screens: ["src/pages/shell/play/DailyQuizPlayScreen.tsx", GATE],
    paths: ["/daily", "/daily-quiz"],
    image: `/og/${OG_VERSION}/daily.jpg`,
    ogTitle: "Daily Quiz — VerveQ",
    ogDescription: "Ten football questions a day, the same for everyone. Can you beat it?",
    imageAlt: "Daily Quiz: ten football questions a day, the same for everyone.",
  },
  {
    id: "survival",
    screens: ["src/pages/shell/play/SurvivalPlayScreen.tsx", GATE],
    paths: ["/daily-survival"],
    image: `/og/${OG_VERSION}/survival.jpg`,
    ogTitle: "Daily Survival — VerveQ",
    ogDescription: "Two initials. Name a footballer who fits. Three lives. Can you beat it?",
    imageAlt: "Daily Survival: name a footballer from his initials. Three lives.",
  },
  {
    id: "blitz",
    screens: ["src/pages/shell/play/BlitzPlayScreen.tsx", GATE],
    paths: ["/blitz"],
    image: `/og/${OG_VERSION}/blitz.jpg`,
    ogTitle: "Blitz — VerveQ",
    ogDescription: "Sixty seconds. As many football questions as you can answer. Can you beat it?",
    imageAlt: "Blitz: as many football questions as you can answer in sixty seconds.",
  },
  {
    id: "higher",
    screens: ["src/pages/shell/play/HigherLowerPlayScreen.tsx", GATE],
    paths: ["/higher-lower", "/higherlower"],
    image: `/og/${OG_VERSION}/higher.jpg`,
    ogTitle: "Higher or Lower — VerveQ",
    ogDescription: "Two football numbers. Is the next one higher or lower? Can you beat it?",
    imageAlt: "Higher or Lower: is the next football number higher or lower?",
  },
  {
    id: "grid",
    screens: ["src/pages/shell/play/VerveGridPlayScreen.tsx", GATE],
    paths: ["/verve-grid", "/vervegrid"],
    image: `/og/${OG_VERSION}/grid.jpg`,
    ogTitle: "VerveGrid — VerveQ",
    ogDescription: "Nine boxes. Name a footballer who fits both sides of each. Can you beat it?",
    imageAlt: "VerveGrid: nine boxes, name a footballer who fits both sides.",
  },
  {
    id: "arena",
    paths: ["/arena"],
    image: `/og/${OG_VERSION}/arena.jpg`,
    ogTitle: "Arena — VerveQ",
    ogDescription: "Football questions with your friends, all at the same time. Who wins?",
    imageAlt: "Arena: football questions with your friends, at the same time.",
  },
  {
    id: "weekend",
    paths: ["/weekend"],
    image: `/og/${OG_VERSION}/weekend.jpg`,
    ogTitle: "The Weekend has ended — VerveQ",
    ogDescription: "The Weekend has ended. The daily games are still here.",
    imageAlt: "The Weekend has ended.",
  },
  {
    id: "draw",
    paths: ["/draw"],
    image: `/og/${OG_VERSION}/draw.jpg`,
    ogTitle: "The Draw — VerveQ",
    ogDescription: "One board a day. Draft six players, run the gauntlet. Can you beat it?",
    imageAlt: "The Draw: one board a day. Draft six players, run the gauntlet.",
  },
];
