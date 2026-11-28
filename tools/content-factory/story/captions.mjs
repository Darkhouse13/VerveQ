// STORY lane captions — the argument leads (unfalsifiable, H1: opinion asks
// out-comment knowledge asks ~3×), then the one-line receipt, then one tagged
// link. No product pitch: standalone promo is retired; the payoff frame is
// the ask. Links carry utm_campaign=story26 and a per-edition utm_content.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const FACTS = JSON.parse(readFileSync(path.join(dir, "..", "src", "story", "zlatan", "facts.json"), "utf8"));

const UTM = (source, content) => `https://verveq.com/v2/career-path?utm_source=${source}&utm_medium=social&utm_campaign=story26&utm_content=${content}`;

const linkBlock = (slug) =>
  [
    "",
    "LINKS — paste per platform, never post untagged:",
    `  TikTok (bio only; captions aren't clickable): ${UTM("tiktok", "bio")}`,
    `  IG story sticker / bio: ${UTM("instagram", slug)}`,
    `  YouTube description: ${UTM("youtube", slug)}`,
    `  X (if cross-posted): ${UTM("x", slug)}`,
  ].join("\n");

const CAPTIONS = {
  "story-zlatan": () => {
    const T = FACTS.totals;
    return [
      "Best player never to win the Champions League — or the reason he never did?",
      "",
      `${T.titles} league titles. ${T.countries.length} countries. ${T.championsLeague} Champions Leagues. Pick a side in the comments — and if you say he's the reason, name the season.`,
      "",
      "#football #zlatan #ibrahimovic #championsleague #seriea #psg #acmilan",
    ].join("\n");
  },
};

export const buildStoryCaption = (slug) => {
  const body = CAPTIONS[slug];
  if (!body) throw new Error(`no caption for ${slug}`);
  return `${body()}\n${linkBlock(slug)}\n`;
};
