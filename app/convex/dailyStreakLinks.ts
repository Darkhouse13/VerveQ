/**
 * STREAK LINKS — carrying a daily-game streak to another browser without an
 * email (docs/RETURN_LOOP.md part C).
 *
 * Every browser is its own anonymous account, and half the daily players play
 * inside Instagram's in-app browser. A player there copies a link
 * (`createTransfer`); opening it in Safari/Chrome (`claimTransfer`, `?st=` on
 * /older, /letters or /forgotten) joins that browser's account to theirs, and from then on
 * every daily game's streak counts every account in the group
 * (lib/dailyGames.ts streakUserIds). Rules: lib/whosOlderRetention.ts.
 *
 * Nobody pressed our button for it, while one player in ten left Instagram by
 * its own "Open in external browser" (December 2026), which opens the address
 * the page has at that moment. So inside Instagram the address carries a key
 * (`carryKey`, `?go=`, src/lib/carryOver.ts), and a daily they had begun moves
 * along.
 */
import { ConvexError, v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { deriveAnonymousOnboardingIpKeyFromMetadata } from "./anonymousOnboardingIp";
import { getTodayUTC } from "./lib/daily";
import { assertSessionUser } from "./lib/authz";
import { streakGroupOf } from "./lib/dailyGames";
import {
  CARRY_KEY_TTL_MS,
  STREAK_TRANSFERS_PER_DAY,
  STREAK_TRANSFER_TTL_MS,
  carryKeyState,
  placeOf,
  planStreakMerge,
  streakTransferState,
} from "./lib/whosOlderRetention";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A new one is made only after the last was used. */
const CARRY_KEYS_PER_DAY = 10;

function randomToken(): string {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
}

/** "Copy link" under the streak: a fresh one-week token for the caller. */
export const createTransfer = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await assertSessionUser(ctx, userId);
    const now = Date.now();
    const recent = await ctx.db
      .query("dailyStreakTransfers")
      .withIndex("by_from_created", (q) => q.eq("fromUserId", userId).gt("createdAt", now - DAY_MS))
      .take(CARRY_KEYS_PER_DAY + STREAK_TRANSFERS_PER_DAY);
    if (recent.filter((r) => r.here === undefined).length >= STREAK_TRANSFERS_PER_DAY) throw new ConvexError({ code: "rate_limited" });
    const token = randomToken();
    await ctx.db.insert("dailyStreakTransfers", {
      token,
      fromUserId: userId,
      createdAt: now,
      expiresAt: now + STREAK_TRANSFER_TTL_MS,
      claimCount: 0,
    });
    return { token };
  },
});

/**
 * The key a guest's address carries inside Instagram: the one they have, good
 * for another half hour, or a new one. `claimed` = the last one was used, so
 * this player went on in their own browser. No key for a real account (it signs
 * in there) or when the network cannot be told.
 */
export const carryKey = mutation({
  args: { device: v.string() },
  handler: async (ctx, { device }) => {
    const none = { token: null, claimed: false };
    const userId = await getAuthUserId(ctx);
    if (!userId) return none;
    await assertSessionUser(ctx, userId);
    const user = await ctx.db.get(userId);
    const here = placeOf(await deriveAnonymousOnboardingIpKeyFromMetadata(ctx), device);
    if (!here || user?.isAnonymous !== true) return none;
    const now = Date.now();
    const keys = (
      await ctx.db
        .query("dailyStreakTransfers")
        .withIndex("by_from_created", (q) => q.eq("fromUserId", userId).gt("createdAt", now - DAY_MS))
        .order("desc")
        .take(CARRY_KEYS_PER_DAY + STREAK_TRANSFERS_PER_DAY)
    ).filter((r) => r.here !== undefined);
    const last = keys[0];
    const expiresAt = now + CARRY_KEY_TTL_MS;
    if (last && last.claimCount === 0) {
      await ctx.db.patch(last._id, { here, expiresAt });
      return { token: last.token, claimed: false };
    }
    if (keys.length >= CARRY_KEYS_PER_DAY) return none;
    const token = randomToken();
    await ctx.db.insert("dailyStreakTransfers", { token, fromUserId: userId, createdAt: now, expiresAt, claimCount: 0, here });
    return { token, claimed: Boolean(last) };
  },
});

const DAILY_TABLES = ["whosOlderSessions", "missingLettersSessions", "forgottenClubSessions", "top10Sessions"] as const;

/**
 * Today's dailies the player had in Instagram's browser. A finished one is
 * found through the group; one still open goes to the browser they left for,
 * unless it has its own.
 */
async function bringDailies(ctx: Pick<MutationCtx, "db">, from: Id<"users">, to: Id<"users">): Promise<boolean> {
  const dateKey = getTodayUTC();
  let carried = false;
  for (const table of DAILY_TABLES) {
    const daily = (userId: Id<"users">) =>
      ctx.db
        .query(table)
        .withIndex("by_user_kind_date", (q) => q.eq("userId", userId).eq("kind", "daily").eq("dateKey", dateKey))
        .first();
    const theirs = await daily(from);
    if (!theirs || (await daily(to))) continue;
    if (theirs.status === "active") await ctx.db.patch(theirs._id, { userId: to });
    carried = true;
  }
  return carried;
}

/**
 * A streak link was opened. Joins this browser's account to the sender's
 * group. Never throws on a bad link: a stale or mistyped `?st=` must not break
 * the game it opens, so every refusal is a `reason`.
 */
export const claimTransfer = mutation({
  args: { token: v.string(), device: v.optional(v.string()) },
  handler: async (ctx, { token, device }) => {
    if (token.length < 32 || token.length > 128) return { ok: false as const, reason: "unknown" as const };
    const userId = await getAuthUserId(ctx);
    if (!userId) return { ok: false as const, reason: "signed_out" as const };
    const transfer = await ctx.db
      .query("dailyStreakTransfers")
      .withIndex("by_token", (q) => q.eq("token", token))
      .first();
    if (!transfer) return { ok: false as const, reason: "unknown" as const };
    const { here } = transfer;
    const state =
      here === undefined
        ? streakTransferState(transfer, userId, Date.now())
        : carryKeyState(
            { ...transfer, here },
            userId,
            placeOf(await deriveAnonymousOnboardingIpKeyFromMetadata(ctx), device ?? ""),
            Date.now(),
          );
    // The sender reopening their own link (same browser) is fine and silent.
    if (state === "own") return { ok: true as const, accounts: 1, alreadyLinked: true, carried: false };
    if (state !== "ok") return { ok: false as const, reason: state };

    const from = await streakGroupOf(ctx, transfer.fromUserId);
    const to = await streakGroupOf(ctx, userId);
    const plan = planStreakMerge(
      { userId: transfer.fromUserId, groupId: from.groupId, members: from.members },
      { userId, groupId: to.groupId, members: to.members },
    );
    if (!plan.ok) return { ok: false as const, reason: "group_full" as const };
    if (!plan.alreadyLinked) await writeGroup(ctx, plan.groupId, plan.members as Id<"users">[]);
    // A key from the address bar is spent at once, and where it was made forgotten.
    if (here !== undefined) await ctx.db.patch(transfer._id, { claimCount: 1, here: "" });
    else if (!plan.alreadyLinked) await ctx.db.patch(transfer._id, { claimCount: transfer.claimCount + 1 });
    const carried = here !== undefined && (await bringDailies(ctx, transfer.fromUserId, userId));
    return { ok: true as const, accounts: plan.members.length, alreadyLinked: plan.alreadyLinked, carried };
  },
});

/** Points every member's link row at `groupId`, adding rows for new members. */
async function writeGroup(ctx: Pick<MutationCtx, "db">, groupId: string, members: Id<"users">[]) {
  const now = Date.now();
  for (const userId of members) {
    const row = await ctx.db
      .query("dailyStreakLinks")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!row) await ctx.db.insert("dailyStreakLinks", { groupId, userId, createdAt: now });
    else if (row.groupId !== groupId) await ctx.db.patch(row._id, { groupId });
  }
}
