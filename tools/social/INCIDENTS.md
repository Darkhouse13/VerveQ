# Social publishing incidents

## Incident 2026-10-15: Meta login reset, posts failed, fixed and rescheduled

**What broke.** At about 11:00 UTC on 2026-10-15, Meta invalidated the Facebook login session behind every Postiz instance on the box: Terralore, VerveQ, Working Shown and Good To Know Daily. The error was 190, "The session has been invalidated because the user changed their password or Facebook has changed the session for security reasons." Every Instagram and Facebook post due after that failed with `state=ERROR`. Postiz itself stayed healthy. The failures here were: 4 posts (the 12:30 and 17:30 posts, Instagram and Facebook).

**How it was fixed.**
- Postiz's own *Add Channel* reconnect got stuck at the account picker. It left a stray "Hamza Ben Taieb" channel with a red "!", and clicking it did nothing. That stray row did, however, hold a valid user token for this instance's own Meta app.
- From that token, Claude fetched a fresh never-expiring **Page** token (`GET /{page-id}?fields=access_token`, checked with `debug_token`; it was issued by this instance's own Meta app).
- Claude wrote the Page token onto the original channel rows in the Postiz `Integration` table, so the channel ids are unchanged and nothing downstream had to change. Then Claude soft-deleted the stray row.
- Backup of the old rows: `/root/integration-backup-2026-10-15-lmizsgaeiypte8pwawbklt7r.tsv` on hetzner.

**Rescheduled.** Claude (Claude Code) rescheduled the failed posts for the same evening, with a gap of 1 hour or more from the other posts, through the public API (`/root/resched-2026-10-15.py`; same caption, media and settings), then deleted the failed copies. New times (Casablanca): "Who's older?" at 22:00 IG / 22:10 FB, and "Nine names" at 23:30 IG / 23:40 FB, after the queued 20:30/20:40 post.

**If it happens again.**
1. Click *Add Channel* in Postiz and log in. It's fine if it gets stuck.
2. Repeat the token swap above.
- Gotcha: Cloudflare in front of some Postiz domains returns 403 to python-urllib's default User-Agent, so send a browser UA.
