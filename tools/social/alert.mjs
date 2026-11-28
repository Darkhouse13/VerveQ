// VerveQ feed watchdog — emails the owner when the feed needs a human.
//
//   node alert.mjs [--test]
//
// Runs on the box inside the social-runner container, daily from the host's
// root crontab (`# verveq-social-alert`), next to publish.mjs:
//   docker exec --env-file /root/verveq-social-alert.env <runner> node /data/bin/alert.mjs
// The env file (chmod 600, never in the repo) holds RESEND_API_KEY, ALERT_FROM
// and ALERT_TO; POSTIZ_API_URL / POSTIZ_API_KEY come from the container.
//
// It alerts when, and only when, one of these is true:
//   - a post due in the last 26 hours did not publish (state ERROR, or still
//     not PUBLISHED 30 minutes after its time)
//   - fewer than 3 of the next 3 days have an Instagram post scheduled
//     (autofill on the desktop has not run for a long while, or failed)
//   - a pinned channel (slots.json) is missing or disconnected in Postiz
// --test sends a test email whatever the state. Node stdlib only.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(HERE, "slots.json"), "utf8"));
const API_URL = (process.env.POSTIZ_API_URL || "https://postiz.verveq.com/api").replace(/\/$/, "");
const { POSTIZ_API_KEY, RESEND_API_KEY, ALERT_FROM, ALERT_TO } = process.env;
const test = process.argv.includes("--test");
if (!POSTIZ_API_KEY || !RESEND_API_KEY || !ALERT_FROM || !ALERT_TO) throw new Error("missing POSTIZ_API_KEY / RESEND_API_KEY / ALERT_FROM / ALERT_TO");

const api = async (path) => {
  const r = await fetch(`${API_URL}/public/v1${path}`, { headers: { Authorization: POSTIZ_API_KEY } });
  if (!r.ok) throw new Error(`Postiz ${path} → ${r.status}`);
  return r.json();
};
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const now = Date.now();
const problems = [];

try {
  const integrations = await api("/integrations");
  for (const [platform, id] of Object.entries(config.channels)) {
    const hit = integrations.find((i) => i.id === id);
    if (!hit) problems.push(`${platform}: channel missing from Postiz`);
    else if (hit.disabled || hit.refreshNeeded) problems.push(`${platform}: channel needs reconnecting in Postiz`);
  }
  const start = new Date(now - 26 * 3600_000).toISOString();
  const end = new Date(now + 4 * 86_400_000).toISOString();
  const { posts = [] } = await api(`/posts?startDate=${encodeURIComponent(start)}&endDate=${encodeURIComponent(end)}`);
  for (const p of posts) {
    const at = Date.parse(p.publishDate);
    const late = at < now - 30 * 60_000 && p.state !== "PUBLISHED";
    if (p.state === "ERROR" || late) problems.push(`${p.integration?.providerIdentifier ?? "?"} post due ${p.publishDate}: ${p.state}`);
  }
  const ahead = new Set(posts.filter((p) => p.integration?.providerIdentifier === "instagram" && Date.parse(p.publishDate) > now).map((p) => day(Date.parse(p.publishDate))));
  const next3 = [1, 2, 3].map((i) => day(now + i * 86_400_000));
  const missing = next3.filter((d) => !ahead.has(d));
  if (missing.length) problems.push(`no Instagram post scheduled for ${missing.join(", ")} — run tools/social/autofill.mjs on the desktop`);
} catch (e) {
  problems.push(`watchdog could not read Postiz: ${e.message}`);
}

if (!problems.length && !test) {
  console.log(`${new Date().toISOString()} ok`);
  process.exit(0);
}
const subject = test && !problems.length ? "VerveQ feed watchdog: test (all fine)" : `VerveQ feed: ${problems.length} problem(s)`;
const text = [
  test && !problems.length ? "Test email — the feed is healthy right now." : "The VerveQ social feed needs a look:",
  "",
  ...problems.map((p) => `- ${p}`),
  "",
  "Postiz: https://postiz.verveq.com",
].join("\n");
const r = await fetch("https://api.resend.com/emails", {
  method: "POST",
  headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({ from: ALERT_FROM, to: [ALERT_TO], subject, text }),
});
console.log(`${new Date().toISOString()} ${problems.length} problem(s), email ${r.status} ${(await r.text()).slice(0, 120)}`);
process.exit(r.ok ? 0 : 1);
