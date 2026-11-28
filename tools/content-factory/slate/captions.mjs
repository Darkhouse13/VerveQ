// SLATE lane captions — one comment ask leads (answerable in one number, one
// letter or one name), the live-now fact second where there is one, then one
// tagged link. No second CTA. The grid reel lands on VerveGrid itself; the
// two WEEKEND reels keep the weekend26 campaign tag so the /weekend funnel
// reads them alongside the dilemma editions (utm_content = the slug).
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(dir, "..");
const GF = JSON.parse(readFileSync(path.join(ROOT, "src", "slate", "grid", "facts.json"), "utf8"));
const DB = JSON.parse(readFileSync(path.join(ROOT, "src", "slate", "derby", "facts.json"), "utf8"));
const PR = JSON.parse(readFileSync(path.join(ROOT, "src", "slate", "price", "facts.json"), "utf8"));

const DEST = {
  "slate-grid": (source, content) => `https://verveq.com/v2/verve-grid?sport=football&utm_source=${source}&utm_medium=social&utm_campaign=slate26&utm_content=${content}`,
  "slate-derby": (source, content) => `https://verveq.com/weekend?utm_source=${source}&utm_medium=social&utm_campaign=weekend26&utm_content=${content}`,
  "slate-price": (source, content) => `https://verveq.com/weekend?utm_source=${source}&utm_medium=social&utm_campaign=weekend26&utm_content=${content}`,
};

const linkBlock = (slug) => {
  const url = DEST[slug];
  return [
    "",
    "LINKS — paste per platform, never post untagged:",
    `  TikTok (bio only; captions aren't clickable): ${url("tiktok", "bio")}`,
    `  IG story sticker / bio: ${url("instagram", slug)}`,
    `  YouTube description: ${url("youtube", slug)}`,
    `  X (if cross-posted): ${url("x", slug)}`,
  ].join("\n");
};

const DAYNAME = { SUN: "Sunday", MON: "Monday", TUE: "Tuesday", WED: "Wednesday", THU: "Thursday", FRI: "Friday", SAT: "Saturday" };
const money = (x) => x.toFixed(1);

const CAPTIONS = {
  "slate-grid": () =>
    [
      `One full grid. ${GF.rows.join(", ").replace(/, ([^,]*)$/, " and $1")} down the side — ${GF.cols.join(", ").replace(/, ([^,]*)$/, " and $1")} across. Nine guesses, no repeats, no Googling.`,
      "",
      "Your score out of 9 in the comments — any player who fits counts, not just ours. Name the square that beat you.",
      "",
      `We went 9/9 for ${GF.totalPoints} points. The rare one is last.`,
      "",
      "#footballgrid #footballquiz #premierleague #bundesliga #laliga #seriea",
    ].join("\n"),
  "slate-derby": () => {
    const A = DB.sides.A;
    const B = DB.sides.B;
    const day = DAYNAME[DB.derby.day];
    return [
      `Same nine players. Different four. ${A.four.map((r) => r.show).join(", ")} — or ${B.four.map((r) => r.show).join(", ")}. Both squads cost exactly ${money(DB.budget)}. Both are legal. The two fours play each other on ${day}.`,
      "",
      "A or B in the comments. No right answer — and no, you can't have both.",
      "",
      `THE WEEKEND is live for GW${DB.gw}. Your favorite club gets four shirts instead of three, in every squad, forever — you set it once and it never changes. Build yours free → link in bio. First of these locks ${DAYNAME[["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][new Date(DB.firstLock.kickoffAt).getUTCDay()]]}.`,
      "",
      "#manchesterderby #mufc #mcfc #fantasyfootball #premierleague",
    ].join("\n");
  },
  "slate-price": () => {
    const top = PR.rounds.filter((r) => r.price === PR.ceiling).map((r) => r.show);
    const floor = PR.rounds.find((r) => r.tag === "THE FLOOR");
    return [
      `Eight players. Eight prices. The board runs ${money(PR.floor)} to ${money(PR.ceiling)} — ${top.join(" and ")} share the top, ${floor.show} sits on the floor at ${money(floor.price)}.`,
      "",
      "Which price is wrong? One name in the comments — and the number he should be.",
      "",
      "Every price is the live WEEKEND board's. Argue with it for real → link in bio.",
      "",
      "#fantasyfootball #footballquiz #premierleague #laliga #bundesliga",
    ].join("\n");
  },
};

export const buildSlateCaption = (slug) => {
  const body = CAPTIONS[slug];
  if (!body) throw new Error(`no caption for ${slug}`);
  return `${body()}\n${linkBlock(slug)}\n`;
};
