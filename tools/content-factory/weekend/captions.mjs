// Captions for THE WEEKEND campaign assets. Every caption ends with the
// campaign's UTM block — the untagged-link funnel hole is a known failure and
// this campaign does not repeat it (CT-1 hard rule): every clickable link is
// tagged, distinct per channel, utm_content distinct per asset. On-screen
// end-cards stay clean "verveq.com"; the tagged links live where links are
// clickable (bio, sticker, description, post).
//
// X copy is NOT here — the X series runs in the confident-take register and
// ships from campaign/x/ as post-ready threads. These captions are for
// TikTok / IG Reels / YouTube Shorts uploads.
// Post-launch reels point at /weekend directly — WKND-FUNNEL (ea66823)
// measured bare `/` as a dead end for reel traffic; the tease-era assets
// above predate that ruling and keep their shipped URLs.
const UTM = (source, content) =>
  `https://verveq.com/?utm_source=${source}&utm_medium=social&utm_campaign=weekend26&utm_content=${content}`;
const UTM_WKND = (source, content) =>
  `https://verveq.com/weekend?utm_source=${source}&utm_medium=social&utm_campaign=weekend26&utm_content=${content}`;
const UTM_BUILDER = (source, content) =>
  `https://verveq.com/weekend?start=budget&utm_source=${source}&utm_medium=social&utm_campaign=weekend26&utm_content=${content}`;

const linkBlock = (slug, toWeekend = false, toBuilder = false) => {
  const u = toBuilder ? UTM_BUILDER : toWeekend ? UTM_WKND : UTM;
  return [
    "",
    "LINKS — paste per platform, never post untagged:",
    `  TikTok (bio only; captions aren't clickable): ${u("tiktok", "bio")}`,
    `  IG story sticker / bio: ${u("instagram", slug)}`,
    `  YouTube description: ${u("youtube", slug)}`,
    `  X (if cross-posted): ${u("x", slug)}`,
  ].join("\n");
};

const CAPTIONS = {
  "wknd-stinger": [
    "Five leagues. One squad. Every weekend.",
    "",
    "THE WEEKEND — a new way to play fantasy football. Fresh draft every week, no season-long grind, and the crowd rates the players — not an algorithm.",
    "",
    "Kicks off with the season — late August. Waitlist open now → link in bio.",
    "",
    "#fantasyfootball #football #premierleague #fpl #fantasydraft",
  ].join("\n"),
  "wknd-manifesto": [
    "We deleted the grind, the transfer math, the chips and the price casino. What's left is the weekend.",
    "",
    "THE WEEKEND: fresh squad every week · five leagues, one squad · the crowd is the referee · the bench is a real role · draft with your crew.",
    "",
    "Late August. Waitlist open now → link in bio.",
    "",
    "#fantasyfootball #football #premierleague #fpl #fantasydraft",
  ].join("\n"),

  // ── CF-WEEKEND reels (post-launch: live product, no waitlist copy).
  // Confident-take register, never sponsor voice; comment ask leads; one CTA
  // line max. Every stat here is FT + double-sourced (REELS_CFWEEKEND.md).
  "wknd-settleit": [
    "Yamal or Mbappé. One name, comments — the group chat couldn't do it.",
    "",
    "The board says 13.0 vs 12.0. Dave brought up Dembélé's Ballon d'Or and got fact-checked. Dave left the group.",
    "",
    "Play it free, no signup → verveq.com/weekend",
    "",
    "#football #yamal #mbappe #ballondor #fantasyfootball",
  ].join("\n"),
  "wknd-referee": [
    "Olise costs more than Mbappé. Kane costs more than Bellingham. The Ballon d'Or holder is priced below a 19-year-old.",
    "",
    "Six price checks. I'm not deciding a single one — worst price on the board goes in the comments, and the crowd is the referee.",
    "",
    "Play free, no signup → verveq.com/weekend",
    "",
    "#football #mbappe #kane #bellingham #fantasyfootball",
  ].join("\n"),
  "wknd-squad": [
    "Mbappé, Yamal, Kane and Olise all fit in one squad — if the other nine shirts cost 4.5 each.",
    "",
    "13 shirts. 91.0. Eight leagues. So one superstar goes. Which? Comments. My final 13 stays withheld. (Gyökeres is 5.5 by the way. Szczęsny is 4.0.)",
    "",
    "Build yours free, no signup → verveq.com/weekend",
    "",
    "#fantasyfootball #football #mbappe #yamal #premierleague",
  ].join("\n"),

  // ── CF-42H paid-boost reel. Conversion register: declarative, zero
  // ad-speak, the deadline said like a fact, ONE CTA line. The caption shows
  // the clean domain (IG captions aren't clickable — standing doctrine
  // above); the tagged link is the BOOST DESTINATION URL, set in the boost
  // flow, utm_source=ig & utm_medium=boost per ticket, campaign/content per
  // CT-1. The block below the rule is operator setup, never caption text.
  "wknd-42h": [
    "36 games. 4 leagues. 13 players on a 91.0 budget — and every player locks at his own kickoff.",
    "",
    "The first of the 36 kicks off Friday. Telstar–Sparta opens the weekend.",
    "",
    "Play free, no signup → verveq.com/weekend",
    "",
    "——— BOOST SETUP — not caption text, do not paste above the line ———",
    "Destination URL (the boost flow's website field; captions aren't clickable):",
    "  https://verveq.com/weekend?utm_source=ig&utm_medium=boost&utm_campaign=weekend26&utm_content=wknd-42h",
    "CTA button: Play Game (fallback: Learn More)",
  ].join("\n"),

  // ── CF-FIVE · GW2 paid-boost reel. Conversion register (the 42h doctrine):
  // declarative, zero ad-speak, ONE CTA line, no hashtags, the deadline said
  // like a fact — day words only, never clock times ("Saturday" = the squad's
  // own first lock, BRUNO, gated per render by five-live.mjs). The caption
  // shows the clean domain (IG captions aren't clickable); the tagged link is
  // the BOOST DESTINATION URL and goes DIRECTLY to the builder —
  // /weekend?start=budget consumes `start` and mints entry=builder for the
  // funnel read (WKND-ENTRY). utm_medium=boost, never social, on a paid
  // placement. The block below the rule is operator setup, never caption text.
  "wknd-five": [
    "Yamal. Mbappé. Haaland. Bellingham. Bruno. All five fit in one 91.0 squad — with exactly 0.0 left.",
    "",
    "13 players, 91.0 budget, and the other eight cost 4.0 each. GW2 is open now; this exact build starts locking Saturday.",
    "",
    "Build your 13 free, no signup → verveq.com/weekend",
    "",
    "——— BOOST SETUP — not caption text, do not paste above the line ———",
    "Destination URL (the boost flow's website field; captions aren't clickable):",
    "  https://verveq.com/weekend?start=budget&utm_source=ig&utm_medium=boost&utm_campaign=weekend26&utm_content=wknd-five",
    "CTA button: Play Game (fallback: Learn More)",
  ].join("\n"),

  // ── DILEMMA-B1 · the-dilemma. The VOTE ASK LEADS — this format's job is
  // comments, and comments/1000 is a co-primary read against the ladder band.
  // Then the live-now urgency, then the one CTA line. THE WITHHOLD LAW APPLIES
  // TO THE CAPTION TOO: neither caption names a side, hints at one, or asks a
  // question with a right answer in it. Every price is the prod board's, gated
  // by weekend/dilemma-live.mjs on each render.
  // DILEMMA-WEEKLY slot #2 (Sat 2026-08-16): POST-AS-BUILT — the video is the
  // paid-vs-organic twin and carries no new variables; the caption is free
  // (ticket law) and carries the live CTA + the deadline line. All three named
  // players lock Sunday (earliest kickoff Sun 14:45 UTC, re-verified per
  // render by dilemma-live.mjs), so Sunday is the day the decision expires —
  // day words only, never a clock time.
  "wknd-dilemma-1": [
    "A or B? Same money either way — pick in the comments before Sunday's lock.",
    "",
    "9.5 buys you Febas of Celta, the most expensive player with a fixture this weekend. Or it buys you Dolberg AND Berghuis, both of them Ajax, both at home. One slot or two. I'm not telling you which — I genuinely don't know.",
    "",
    "Live now — every player locks at his own kickoff, and all three of these kick off Sunday. The pick is open till then.",
    "",
    "Play free, no signup → verveq.com/weekend",
    "",
    "#fantasyfootball #football #laliga #eredivisie #ajax",
  ].join("\n"),
  // DILEMMA-WEEKLY v2 MECHANISM PROOF — never posted. The caption exists so
  // the render pipeline and the v2 gate's caption-lead deadline check run the
  // same path a real edition will; the banner line makes it unpostable by
  // accident. Real v2 editions (slots #5/#7/#10) copy this shape WITHOUT the
  // banner: vote ask + deadline lead, receipts line, one CTA line.
  "wknd-dilemma-smoke": [
    "*** MECHANISM PROOF — NOT FOR POSTING (cached v1 take under d2-q) ***",
    "A or B? Same price, one slot — pick in the comments before Sunday's lock.",
    "",
    "Aubameyang, Deportivo's dearest player, at home to Elche on Monday. Or Budimir, Osasuna's dearest, away at Celta on Sunday. Once the first of them kicks off, the choice is gone.",
    "",
    "Play free, no signup → verveq.com/weekend",
    "",
    "#fantasyfootball #football #laliga #aubameyang #budimir",
  ].join("\n"),
  // DILEMMA edition 3 (GW2) — the marquee trade the GW1 board could not carry.
  // Deadline lead is SATURDAY: the earliest lock among the three named players
  // is De Bruyne at Genoa on Sat (Yamal SUN, Dybala MON), and once the first of
  // them kicks off the trade is no longer available — day words only, never a
  // clock time. Withhold law holds in the caption as everywhere: neither side
  // is named as better, and the "one premium or two names" tension is stated
  // without a lean. Prices gated per render by weekend/dilemma-live.mjs.
  // ── DILEMMA edition 4 (GW2, cast 2026-08-21). THIS ONE IS BUILT TO BE
  // BOOSTED, and both of those words are load-bearing.
  //
  // The shape is edition 2's, beat for beat — same price, same position, one
  // slot each, opposed on venue and lock day — because edition 2 is the only
  // creative on this account with a measured conversion receipt: 202 sessions,
  // 27 squads, 15 username claims for $9.81 ($0.65/claim). Edition 3's
  // one-vs-two shape returned 8 squads and ZERO claims for $17.65, but the
  // honest read is that its landing page explains that, not its casting — see
  // the boost setup note below. Casting is the only thing changed: GW2's full
  // 66-fixture weekend finally allows the edition-2 trade between two players
  // an ad audience has actually heard of.
  //
  // The caption deliberately does NOT claim Haaland and Vinicius are the only
  // two 10.5 attackers on the board. They are, today — but that fact is not in
  // `claim`, so nothing gates it, and a third player repricing to 10.5 would
  // falsify a posted caption. Edition 2's drift-proof line is used instead.
  // The withhold law applies here as everywhere: no side is named as better.
  "wknd-dilemma-4": [
    "Two strikers, 10.5 each, one slot. A or B in the comments.",
    "",
    "Haaland at Manchester City, at home to Bournemouth on Sunday. Or Vinicius at Real Madrid, away at Espanyol on Saturday night. Same price, same position, and the board has nothing else to say about it.",
    "",
    "Live now — every player locks at his own kickoff, so Vinicius goes Saturday and Haaland Sunday. Once the first one starts, the trade stops existing.",
    "",
    "Play free, no signup → verveq.com/weekend",
    "",
    "#fantasyfootball #football #premierleague #laliga #haaland #vinicius",
  ].join("\n"),
  "wknd-dilemma-3": [
    "A or B? Same money either way — pick in the comments before Saturday's lock.",
    "",
    "13.0 buys you Yamal, the most expensive player with a fixture this weekend. Or it buys you De Bruyne AND Dybala, 6.5 each, two clubs and two different lock days. One slot or two. I'm not telling you which — I genuinely don't know.",
    "",
    "Live now — every player locks at his own kickoff, so De Bruyne goes Saturday, Yamal Sunday and Dybala Monday. The pick is open till the first of them starts.",
    "",
    "Play free, no signup → verveq.com/weekend",
    "",
    "#fantasyfootball #football #laliga #seriea #yamal",
  ].join("\n"),
  "wknd-dilemma-2": [
    "Two strikers, 8.0 each, one slot. A or B in the comments.",
    "",
    "Aubameyang at Deportivo, at home to Elche on Monday night. Or Budimir at Osasuna, away at Celta on Sunday. Same price, same position, and the board has nothing else to say about it.",
    "",
    "Live now — first kickoff Friday, and every player locks at his own kickoff, so one of these two is still live a day after the other.",
    "",
    "Play free, no signup → verveq.com/weekend",
    "",
    "#fantasyfootball #football #laliga #aubameyang #budimir",
  ].join("\n"),
};

// reels link to /weekend; the tease-era assets keep their shipped bare-/ URLs
const TO_WEEKEND = new Set(["wknd-settleit", "wknd-referee", "wknd-squad", "wknd-dilemma-1", "wknd-dilemma-2", "wknd-dilemma-3", "wknd-dilemma-4", "wknd-dilemma-smoke"]);
// organic reels whose funnel goes straight to the builder (currently none —
// wknd-five ships as a PAID placement and carries its builder link in the
// boost setup block instead)
const TO_BUILDER = new Set([]);
// paid placements carry their one tagged link inline — appending the organic
// multi-platform block would hand the booster an untagged-link decision again
const SELF_LINKED = new Set(["wknd-42h", "wknd-five"]);

// Organic reels that are ALSO expected to be boosted. They keep the normal
// per-platform link block AND carry their own boost destination, because the
// first four boosts proved that a caption without one gets its destination
// improvised in the IG boost flow — and every improvisation cost money:
//
//   - the $17.65 Yamal boost went out on wknd-five's BUILDER url, so it landed
//     cold traffic in /v2/weekend/squad. 177 of its 186 sessions reached the
//     builder and NINE went anywhere else in the app. 8 squads, 0 claims.
//     Isolated against geography on the same Iberian audience: hub 57 sessions
//     -> 4 claims, builder 92 sessions -> 0 claims.
//   - it also inherited `utm_content=wknd-five`, making the two boosts
//     indistinguishable in PostHog except by utm_id.
//   - the two earlier dilemma boosts went out on utm_medium=bio.
//
// Hence: PAID DILEMMA TRAFFIC GOES TO THE HUB, never `?start=budget`. The
// builder deep link (WKND-ENTRY) is for warm traffic that already knows what
// 91.0 means. utm_content is the slug, so two boosts can never collide again.
const BOOSTABLE = new Set(["wknd-dilemma-4"]);

const boostBlock = (slug) =>
  [
    "",
    "——— BOOST SETUP — not caption text, do not paste above the line ———",
    "Destination URL (the boost flow's website field; captions aren't clickable):",
    `  https://verveq.com/weekend?utm_source=ig&utm_medium=boost&utm_campaign=weekend26&utm_content=${slug}`,
    "  ^ the HUB. Do NOT add ?start=budget on a paid placement — the builder",
    "    deep link measured 0 username claims across 92 cold sessions.",
    "CTA button: Play Game (fallback: Learn More)",
    "Budget: $10/day, custom targeting. The $18 broad-Europe boost cost $0.16",
    "  per visit against $0.09 for the $10 custom-targeted one.",
  ].join("\n");

export const buildWeekendCaption = (slug) => {
  const c = CAPTIONS[slug];
  if (!c) throw new Error(`No caption for ${slug}`);
  if (SELF_LINKED.has(slug)) return c + "\n";
  const organic = c + linkBlock(slug, TO_WEEKEND.has(slug), TO_BUILDER.has(slug));
  return organic + (BOOSTABLE.has(slug) ? boostBlock(slug) : "") + "\n";
};
