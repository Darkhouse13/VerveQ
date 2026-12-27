/**
 * The homepage's server-rendered block. It sits BELOW the React cold-entry
 * landing (which keeps its own hero and H1), so crawlers and scrolling humans
 * get real text and real links into every game and content section.
 */
import { faqLd, faqSection, linkGrid, ORIGIN } from "../lib.mjs";
import { HOME_CARD } from "../entries.mjs";

export function buildHome(ctx) {
  const faqs = [
    { q: "Is VerveQ free?", a: "Yes. Every game is free to play in your browser, and you can start without an account." },
    { q: "What football games can I play?", a: '<a href="/games/forgotten-club/">Forgotten Club</a>, where the rarest right answer wins, <a href="/games/whos-older/">Who\'s Older?</a>, <a href="/games/missing-letters/">Missing Letters</a>, a <a href="/games/football-top-10/">football top 10 quiz</a>, a <a href="/games/daily-football-quiz/">daily football quiz</a>, <a href="/games/career-path/">guess the footballer by career path</a>, a <a href="/games/football-grid/">football grid</a>, <a href="/games/higher-or-lower/">higher or lower</a>, a <a href="/games/football-survival/">footballer initials quiz</a>, a <a href="/games/60-second-football-quiz/">60-second quiz</a> and a <a href="/games/football-duels/">football quiz with friends</a> in live rooms.' },
    { q: "Do I need to download an app?", a: "No. VerveQ runs in the browser on any phone or computer. You can add it to your home screen if you want it one tap away." },
  ];
  const latest = ctx.recentQuizDays[0];
  return {
    path: "/",
    // The React landing above already carries the brand; a second header would stack.
    hideHeader: true,
    title: "Football Trivia & Quiz Games — Play Free | VerveQ",
    description:
      "Free daily football games: Forgotten Club, Who's Older, Missing Letters, guess the footballer and a daily quiz. Play in your browser, no sign-up.",
    ogTitle: HOME_CARD.ogTitle,
    ogDescription: HOME_CARD.ogDescription,
    ogImage: HOME_CARD.image,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "VerveQ",
        url: `${ORIGIN}/`,
        inLanguage: "en",
      },
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "VerveQ",
        url: `${ORIGIN}/`,
        logo: `${ORIGIN}/pwa-512x512.png`,
        sameAs: ["https://www.instagram.com/playverveq/"],
      },
      faqLd(faqs),
    ],
    // #root is empty until the bundle runs; hold a screen for the landing so
    // this block doesn't paint first and then jump down (layout shift).
    extraHead: `<style>#root:empty{min-height:100vh}</style>`,
    body: `<h2>Free football quiz games</h2>
<p class="seo-lede">VerveQ is a set of free football trivia games for people who actually watch the matches. Name the club nobody remembers, tap the older of two players, name a footballer from his career path, fill a 3×3 football grid, call higher or lower on real league stats, and take the same ten-question daily quiz as everyone else in the world. No download, and no account needed to start.</p>
${/* A tap on a game opens the game, not its article page: someone on the
    homepage came to play. The article pages keep their homepage links in the
    FAQ answer below, which names them all. */ ""}${linkGrid([
  { href: "/forgotten-club?ref=home_forgotten", label: "Forgotten Club", note: "Name a club he played for, the rarest scores most" },
  { href: "/whos-older?ref=home_older", label: "Who's Older?", note: "Two footballers, tap the older one" },
  { href: "/missing-letters?ref=home_letters", label: "Missing Letters", note: "Fill the gaps, name the footballer" },
  { href: "/top-10?ref=home_top10", label: "Top 10", note: "One list a day, name all ten" },
  { href: "/career-path?ref=home_career", label: "Guess the footballer", note: "Name the player from his clubs, unlimited" },
  { href: "/daily?ref=home_daily", label: "Daily football quiz", note: "10 questions, same for everyone, once a day" },
  { href: "/verve-grid?ref=home_grid", label: "Football grid", note: "Club × country tic-tac-toe, unlimited" },
  { href: "/higher-lower?ref=home_hol", label: "Higher or lower", note: "Real league stats, one wrong call ends it" },
  { href: "/daily-survival?ref=home_survival", label: "Footballer initials quiz", note: "Two initials, name any player" },
  { href: "/blitz?ref=home_blitz", label: "60-second football quiz", note: "Beat the clock" },
  { href: "/arena?ref=home_duels", label: "Football quiz with friends", note: "Open a room, same questions live" },
], { spa: true })}
<h2>Football quiz questions and answers</h2>
<p>Every daily quiz is published with its answers once it closes${latest ? `. The latest is the <a href="/football-quiz/${latest.date}/">${latest.label} quiz</a>` : ""}. Browse by topic:</p>
${linkGrid(ctx.topicPages.slice(0, 9).map((t) => ({ href: t.page.path, label: `${t.topic.name} quiz`, note: `${t.count} questions with answers` })))}
<h2>Football grid answers</h2>
<p>Who played for both clubs? Players and their years for the most common grid cells.</p>
${linkGrid(ctx.topPairPages.slice(0, 9).map((p) => ({ href: p.path, label: p.linkLabel, note: p.note })))}
<p><a href="/who-played-for/">All grid answers →</a> · <a href="/career-path-quiz/">Career path quizzes by club →</a></p>
${faqSection(faqs)}`,
  };
}
