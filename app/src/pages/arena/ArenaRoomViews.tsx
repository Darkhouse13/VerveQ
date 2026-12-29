/**
 * Arena room views (lobby, countdown, round break, final, not-in-room) shared
 * by the shell Arena play screen.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  Crown,
  Hourglass,
  QrCode,
  RotateCcw,
  Share2,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import { notify } from "@/lib/notify";
import { friendlyError } from "@/lib/errors";

import { NeoCard } from "@/components/neo/NeoCard";
import { NeoButton } from "@/components/neo/NeoButton";
import { NeoBadge } from "@/components/neo/NeoBadge";
import { Card } from "@/components/ui/card";
import { ResultDetails, ResultScreen } from "@/components/shell/play/result/ResultScreen";
import { HeroPill, ResultHero } from "@/components/shell/play/result/ResultHero";
import { ResultActions } from "@/components/shell/play/result/ResultActions";
import { NextTodayFor } from "@/components/shell/play/result/NextTodayFor";
import { cn } from "@/lib/utils";
import { SCAN_SIZE, scanCode } from "@/lib/scanCode";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import {
  arenaCategoryEmoji,
  arenaCategoryLabel,
  arenaModeCapacity,
  arenaModeLabel,
  arenaModeVerboseLabel,
  buildArenaUrl,
  shareArenaLink,
  isArenaPlayerAway,
  useClockOffset,
  usePhaseAnchor,
  useTick,
} from "@/lib/arena";

type Room = NonNullable<FunctionReturnType<typeof api.challengeArenas.getRoom>>;
type RoomPlayer = Room["players"][number];
type ArenaSummary = NonNullable<
  FunctionReturnType<typeof api.challengeArenas.getArenaSummary>
>;
type ArenaSummaryPlayerStats = ArenaSummary["players"][number];

const COUNTDOWN_MS = 3_000;
const ROUND_BREAK_MS = 8_000;
const FORCE_START_GRACE_LABEL_MS = 15_000;

// ───────────────────────── LOBBY ─────────────────────────

export function LobbyView({
  room,
  userId,
}: {
  room: Room;
  userId: Id<"users"> | undefined;
}) {
  const { t } = useTranslation("screens");
  const setReady = useMutation(api.challengeArenas.setReady);
  const setTeam = useMutation(api.challengeArenas.setTeam);
  const startMut = useMutation(api.challengeArenas.start);
  const tick = useTick(500);
  const [scanOpen, setScanOpen] = useState(false);
  const scan = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scanOpen) scan.current?.scrollIntoView({ block: "center" });
  }, [scanOpen]);

  const me = userId ? room.players.find((p) => p.userId === userId) : null;
  const active = room.players.filter((p) => !p.left);
  const isHost = !!userId && room.hostId === userId;
  const capacity = arenaModeCapacity(room.mode);
  const hasSeat = active.length < capacity;
  // Pressing Start is the host's "ready".
  const allReady = active.length >= 2 && active.every((p) => p.ready || p.userId === room.hostId);
  const teamCounts = useMemo(() => countTeams(active), [active]);
  const teamsValid =
    room.mode !== "2v2"
      ? true
      : teamCounts.A >= 1 &&
        teamCounts.B >= 1 &&
        teamCounts.A <= 2 &&
        teamCounts.B <= 2 &&
        active.every((p) => p.team === "A" || p.team === "B");

  const canStartNormal = isHost && active.length >= 2 && allReady && teamsValid;
  const forceAvailable =
    isHost &&
    active.length >= 2 &&
    teamsValid &&
    tick >= room.forceStartAvailableAt;
  const blockedReasons = startBlockedReasons({
    active,
    allReady,
    teamsValid,
    mode: room.mode,
    t,
  });

  const handleReady = async () => {
    if (!me) return;
    try {
      await setReady({ arenaId: room.arenaId, ready: !me.ready });
    } catch (e) {
      notify.error(friendlyError(e, t("arenaRoom.readyFailed")));
    }
  };

  const handleTeam = async (team: "A" | "B") => {
    try {
      await setTeam({ arenaId: room.arenaId, team });
    } catch (e) {
      notify.error(friendlyError(e, t("arenaRoom.teamFailed")));
    }
  };

  const handleStart = async (force = false) => {
    try {
      await startMut({ arenaId: room.arenaId, force });
    } catch (e) {
      notify.error(friendlyError(e, t("arenaRoom.startFailed")));
    }
  };

  const handleShare = async () => {
    const res = await shareArenaLink(room.code, undefined, t);
    if (res === "copied") notify.success(t("arenaRoom.linkCopied"));
    if (res === "failed") notify.error(t("arenaRoom.shareLinkFailed"));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildArenaUrl(room.code));
      notify.success(t("arenaRoom.linkCopied"));
    } catch {
      notify.error(t("arenaRoom.copyFailed"));
    }
  };

  // Desktop splits the lobby into two columns — room info (code · teams ·
  // players) on the left, status + controls on the right — so the room fits
  // common laptop heights without the controls falling below the fold, even
  // at FFA-5 capacity. On mobile the grid collapses to one column whose child
  // order (code → teams → roster → waiting → controls) and 1.25rem rhythm are
  // identical to the original stack.
  return (
    <div data-lobby className="flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-5 md:items-start">
      <div className="contents md:flex md:flex-col md:gap-5">
        <NeoCard shadow="lg" className="text-center">
          <p className="text-meta text-muted-foreground mb-1">
            {t("arenaRoom.code")}
          </p>
          {/* The spacing after the last letter would push the code off centre. */}
          <p className="translate-x-[0.2em] whitespace-nowrap font-mono font-bold text-display tracking-code">{room.code}</p>
          <p className="text-meta text-muted-foreground mt-1">
            {t("arenaRoom.joined", { count: active.length, capacity })} · {arenaModeLabel(room.mode)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <NeoButton variant="secondary" size="md" className="gap-1.5 px-2" onClick={handleShare}>
              <Share2 size={14} strokeWidth={3} className="shrink-0" />
              {t("arenaRoom.share")}
            </NeoButton>
            <NeoButton variant="secondary" size="md" className="gap-1.5 px-2" onClick={handleCopy}>
              <Copy size={14} strokeWidth={3} className="shrink-0" />
              {t("arenaRoom.copyLink")}
            </NeoButton>
            {hasSeat && (
              <NeoButton
                variant="secondary"
                size="md"
                className="col-span-2 gap-1.5 px-2 md:hidden"
                aria-expanded={scanOpen}
                onClick={() => setScanOpen((open) => !open)}
              >
                <QrCode size={14} strokeWidth={3} className="shrink-0" />
                {t(scanOpen ? "arenaRoom.scanHide" : "arenaRoom.scanShow")}
              </NeoButton>
            )}
          </div>
          {hasSeat && scanOpen && (
            <div ref={scan} className="mt-4 md:hidden">
              <ScanCode code={room.code} className="mx-auto w-[min(13rem,60svh)]" />
              <p className="pt-2 text-meta text-muted-foreground">{t("arenaRoom.scanHow")}</p>
            </div>
          )}
        </NeoCard>

        {room.mode === "2v2" && (
          <TeamPicker
            me={me}
            active={active}
            teamCounts={teamCounts}
            onPick={handleTeam}
          />
        )}

        <Roster
          room={room}
          userId={userId}
          capacity={capacity}
        />
      </div>

      {/* On a phone the two columns are one list, and the last block of it (Ready, Start) stays at the foot of the screen. */}
      <div className="contents md:flex md:flex-col md:gap-5">
        {/* A computer has the room to show it at once; a phone asks for it above. */}
        {hasSeat && (
          <NeoCard className="hidden items-center gap-4 md:flex">
            <ScanCode code={room.code} className="w-[148px] shrink-0" />
            <div>
              <p className="font-heading font-bold">{t("arenaRoom.scan")}</p>
              <p className="pt-1 text-meta text-muted-foreground">{t("arenaRoom.scanHow")}</p>
            </div>
          </NeoCard>
        )}

        {!isHost && (
          <NeoCard className="text-center">
            <p className="text-meta text-muted-foreground">
              {t("arenaRoom.waitingForHost")}
            </p>
          </NeoCard>
        )}

        {isHost && blockedReasons.length > 0 && (
          <NeoCard color="default" className="text-meta">
            <p className="font-heading font-bold mb-1.5">
              {t("arenaRoom.waitingOn")}
            </p>
            <ul className="space-y-1 list-disc list-inside text-muted-foreground">
              {blockedReasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </NeoCard>
        )}

        <div
          className={cn(
            "z-10 -mx-4 space-y-2.5 bg-gradient-to-t from-background from-70% to-transparent px-4 pb-7 pt-6 md:static md:mx-0 md:bg-none md:p-0",
            // Nothing may lie over the square while it is being read.
            !(hasSeat && scanOpen) && "sticky -bottom-6",
          )}
        >
          {!isHost && (
            <NeoButton variant={me?.ready ? "secondary" : "primary"} size="full" onClick={handleReady}>
              {me?.ready ? (
                <>
                  <Check size={16} strokeWidth={3} /> {t("arenaRoom.ready")}
                </>
              ) : (
                t("arenaRoom.markReady")
              )}
            </NeoButton>
          )}

          {isHost && (
            <NeoButton
              variant="primary"
              size="full"
              disabled={!canStartNormal}
              onClick={() => void handleStart(false)}
            >
              {t("arenaRoom.start")}
            </NeoButton>
          )}

          {isHost && !canStartNormal && active.length >= 2 && (
            <NeoButton
              variant={forceAvailable ? "secondary" : "ghost"}
              size="full"
              className="text-balance text-body-sm"
              disabled={!forceAvailable}
              onClick={() => void handleStart(true)}
            >
              {forceAvailable
                ? t("arenaRoom.forceStart")
                : t("arenaRoom.forceStartIn", {
                    time: formatCountdown(
                      Math.max(0, room.forceStartAvailableAt - tick),
                      FORCE_START_GRACE_LABEL_MS,
                    ),
                  })}
            </NeoButton>
          )}
        </div>
      </div>
    </div>
  );
}

/** The room's address for a phone's camera: dark squares on a light tile with the empty border readers need. */
function ScanCode({ code, className }: { code: string; className?: string }) {
  const { t } = useTranslation("screens");
  const path = useMemo(() => {
    const squares = scanCode(`${buildArenaUrl(code)}?ref=qr`);
    return squares?.map((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : "")).join("")).join("");
  }, [code]);
  if (!path) return null;
  return (
    <svg
      viewBox={`0 0 ${SCAN_SIZE + 8} ${SCAN_SIZE + 8}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={t("arenaRoom.scan")}
      className={cn("block rounded-lg bg-cream text-ink", className)}
      data-testid="arena-scan"
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}

function countTeams(players: RoomPlayer[]) {
  const counts = { A: 0, B: 0, none: 0 };
  for (const p of players) {
    if (p.team === "A") counts.A += 1;
    else if (p.team === "B") counts.B += 1;
    else counts.none += 1;
  }
  return counts;
}

function startBlockedReasons({
  active,
  allReady,
  teamsValid,
  mode,
  t,
}: {
  active: RoomPlayer[];
  allReady: boolean;
  teamsValid: boolean;
  mode: string;
  t: TFunction;
}) {
  const reasons: string[] = [];
  if (active.length < 2) reasons.push(t("arenaRoom.needTwoPlayers"));
  if (mode === "2v2" && !teamsValid) {
    reasons.push(t("arenaRoom.needTeams"));
  }
  if (active.length >= 2) {
    const unready = active.filter((p) => !p.ready && !p.isHost).map((p) => p.nameSnapshot);
    if (unready.length > 0) {
      reasons.push(t("arenaRoom.notReadyList", { names: unready.join(", ") }));
    }
  }
  if (active.length >= 2 && allReady && teamsValid) return [];
  return reasons;
}

function TeamPicker({
  me,
  active,
  teamCounts,
  onPick,
}: {
  me: RoomPlayer | null;
  active: RoomPlayer[];
  teamCounts: { A: number; B: number; none: number };
  onPick: (team: "A" | "B") => void;
}) {
  const { t } = useTranslation("screens");
  return (
    <div>
      <p className="text-body-sm font-heading font-bold mb-2">{t("arenaRoom.teams")}</p>
      <div className="grid grid-cols-2 gap-2">
        {(["A", "B"] as const).map((team) => {
          const members = active.filter((p) => p.team === team);
          const isMine = me?.team === team;
          const full = members.length >= 2 && !isMine;
          return (
            <NeoCard
              key={team}
              color={isMine ? "primary" : "default"}
              onClick={full ? undefined : () => onPick(team)}
              className={`py-3 ${full ? "is-dimmed" : ""}`}
            >
              <div className="flex items-center justify-between mb-1">
                <p className="font-heading font-bold text-body-sm">{t("arenaRoom.team", { team })}</p>
                <NeoBadge
                  color={isMine ? "accent" : "muted"}
                  size="sm"
                >
                  {teamCounts[team]}/2
                </NeoBadge>
              </div>
              <div className="space-y-0.5">
                {members.length === 0 && (
                  <p className="text-meta text-muted-foreground">{t("arenaRoom.empty")}</p>
                )}
                {members.map((m) => (
                  <p
                    key={m.userId}
                    className="text-meta font-mono truncate"
                  >
                    @{m.nameSnapshot}
                  </p>
                ))}
              </div>
            </NeoCard>
          );
        })}
      </div>
    </div>
  );
}

function Roster({
  room,
  userId,
  capacity,
}: {
  room: Room;
  userId: Id<"users"> | undefined;
  capacity: number;
}) {
  const { t } = useTranslation("screens");
  const active = room.players.filter((p) => !p.left);
  const slotsToFill = Math.max(0, capacity - active.length);
  const offset = useClockOffset(room.serverNow);
  const serverNowEstimate = useTick(5_000) - offset;
  return (
    <div>
      <p className="text-body-sm font-heading font-bold mb-2 flex items-center gap-1.5">
        <Users size={12} strokeWidth={3} /> {t("arenaRoom.players")}
      </p>
      <div className="space-y-1.5">
        {active.map((p) => (
          <PlayerRow
            key={p.userId}
            player={p}
            isMe={!!userId && p.userId === userId}
            away={isArenaPlayerAway(p, serverNowEstimate)}
          />
        ))}
        {Array.from({ length: slotsToFill }).map((_, i) => (
          <NeoCard
            key={`empty-${i}`}
            className="py-2.5 text-meta text-muted-foreground"
          >
            <span>{t("arenaRoom.waitingForPlayer")}</span>
          </NeoCard>
        ))}
      </div>
    </div>
  );
}

function PlayerRow({
  player,
  isMe,
  away,
}: {
  player: RoomPlayer;
  isMe: boolean;
  away: boolean;
}) {
  const { t } = useTranslation("screens");
  return (
    <NeoCard color={isMe ? "primary" : "default"} className="py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {player.isHost && (
            <Crown size={14} strokeWidth={3} className="shrink-0" />
          )}
          <span className="font-heading font-bold text-body-sm truncate">
            {player.nameSnapshot}
            {isMe && t("arenaRoom.youSuffix")}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {player.team && (
            <NeoBadge color="muted" size="sm">
              <Shield size={10} strokeWidth={3} /> {player.team}
            </NeoBadge>
          )}
          {away ? (
            <NeoBadge color="muted" size="sm">
              {t("arenaRoom.away")}
            </NeoBadge>
          ) : (
            <NeoBadge color={player.ready || player.isHost ? "success" : "muted"} size="sm">
              {player.ready || player.isHost ? t("arenaRoom.ready") : t("arenaRoom.notReady")}
            </NeoBadge>
          )}
        </div>
      </div>
    </NeoCard>
  );
}

// ───────────────────────── COUNTDOWN ─────────────────────────

export function CountdownView({ room }: { room: Room }) {
  const { t } = useTranslation("screens");
  const anchor = usePhaseAnchor(`${room.arenaId}:countdown`);
  const tick = useTick(120);
  const elapsed = anchor ? Math.max(0, tick - anchor) : 0;
  const remaining = Math.max(0, COUNTDOWN_MS - elapsed);
  const seconds = Math.max(1, Math.ceil(remaining / 1000));
  const firstCategory = room.config.categories[0] ?? "football_quiz";

  return (
    <div className="space-y-4 pt-6">
      <NeoCard shadow="lg" className="text-center py-10">
        <p className="text-body-sm font-heading font-bold text-muted-foreground mb-3">
          {t("arenaRoom.getReady")}
        </p>
        <p className="font-mono font-bold text-score">{seconds}</p>
        <p className="text-body-sm font-heading font-bold text-muted-foreground mt-4">
          {t("arenaRoom.roundOf", { round: 1, rounds: room.config.rounds })}
        </p>
        <NeoBadge color="muted" size="md" className="mt-2 text-body">
          {arenaCategoryEmoji(firstCategory)} {arenaCategoryLabel(firstCategory, t)}
        </NeoBadge>
      </NeoCard>
    </div>
  );
}

// ───────────────────────── ROUND BREAK ─────────────────────────

export function RoundBreakView({
  room,
  userId,
}: {
  room: Room;
  userId: Id<"users"> | undefined;
}) {
  const { t } = useTranslation("screens");
  const readyNextRound = useMutation(api.challengeArenas.readyNextRound);
  const anchor = usePhaseAnchor(
    `${room.arenaId}:break:${room.currentRound}`,
  );
  const tick = useTick(250);
  const elapsed = anchor ? Math.max(0, tick - anchor) : 0;
  const remaining = Math.max(0, ROUND_BREAK_MS - elapsed);
  const seconds = Math.ceil(remaining / 1000);

  const me = userId ? room.players.find((p) => p.userId === userId) : null;
  const isLastRound = room.currentRound + 1 >= room.config.rounds;
  const nextCategory = isLastRound
    ? null
    : room.config.categories[room.currentRound + 1] ?? null;

  const handleReady = async () => {
    try {
      await readyNextRound({ arenaId: room.arenaId });
    } catch (e) {
      notify.error(friendlyError(e, t("arenaRoom.readyFailed")));
    }
  };

  return (
    <div className="space-y-5">
      <NeoCard shadow="lg" className="text-center py-5">
        <p className="text-body-sm font-heading font-bold text-muted-foreground mb-1">
          {t("arenaRoom.roundComplete", { round: room.currentRound + 1 })}
        </p>
        <NeoBadge color="muted" size="md" className="text-body">
          {arenaCategoryEmoji(
            room.config.categories[room.currentRound] ?? "football_quiz",
          )}{" "}
          {arenaCategoryLabel(
            room.config.categories[room.currentRound] ?? "football_quiz",
            t,
          )}
        </NeoBadge>
      </NeoCard>

      <LeaderboardCard
        room={room}
        rows={room.roundLeaderboard ?? []}
        title={t("arenaRoom.roundStandings")}
      />

      {nextCategory && (
        <NeoCard color="blue" className="text-center">
          <p className="text-body-sm font-heading font-bold text-muted-foreground mb-1">
            {t("arenaRoom.nextRound")}
          </p>
          <p className="font-heading font-bold text-body">
            {arenaCategoryEmoji(nextCategory)} {arenaCategoryLabel(nextCategory, t)}
          </p>
        </NeoCard>
      )}

      <NeoButton
        variant={me?.ready ? "secondary" : "primary"}
        size="full"
        disabled={!me || me.ready}
        onClick={() => void handleReady()}
      >
        {me?.ready ? (
          <>
            <Check size={16} strokeWidth={3} /> {t("arenaRoom.ready")}
          </>
        ) : (
          <>
            <ChevronRight size={16} strokeWidth={3} /> {t("arenaRoom.readyNextRound")}
          </>
        )}
      </NeoButton>

      <p className="text-center text-meta text-muted-foreground inline-flex items-center justify-center gap-1.5 w-full">
        <Hourglass size={12} strokeWidth={3} />
        {t("arenaRoom.autoAdvance", { seconds })}
      </p>
    </div>
  );
}

// ───────────────────────── FINAL ─────────────────────────

export function FinalView({
  room,
  userId,
  rematching,
  onRematch,
}: {
  room: Room;
  userId: Id<"users"> | undefined;
  rematching: boolean;
  onRematch: () => void;
}) {
  const { t } = useTranslation("screens");
  const summary = useQuery(api.challengeArenas.getArenaSummary, {
    arenaId: room.arenaId,
  });

  if (summary === undefined) {
    return (
      <Card elevation="lifted" className="text-center py-10">
        <Trophy size={24} strokeWidth={2.5} className="mx-auto mb-2 text-muted-foreground" aria-hidden="true" />
        <p className="font-heading font-bold text-body-sm animate-pulse motion-reduce:animate-none">
          {t("arenaRoom.tallying")}
        </p>
      </Card>
    );
  }

  if (summary === null) {
    return (
      <FinalUnavailable
        room={room}
        rematching={rematching}
        onRematch={onRematch}
      />
    );
  }

  return (
    <FinalSummaryView
      room={room}
      summary={summary}
      userId={userId}
      rematching={rematching}
      onRematch={onRematch}
    />
  );
}

/** Rematch, in its three states — the result screen's next action. */
function rematchAction(
  room: Room,
  rematching: boolean,
  onRematch: () => void,
  t: TFunction,
) {
  return {
    label: room.rematchArenaCode
      ? t("arenaRoom.joinRematch")
      : rematching
        ? t("arenaRoom.buildingLobby")
        : t("arenaRoom.rematch"),
    icon: <RotateCcw size={18} aria-hidden="true" />,
    onClick: onRematch,
    disabled: rematching,
    testId: "arena-rematch",
  };
}

function FinalUnavailable({
  room,
  rematching,
  onRematch,
}: {
  room: Room;
  rematching: boolean;
  onRematch: () => void;
}) {
  const { t } = useTranslation("screens");
  return (
    <ResultScreen
      testId="arena-result"
      hero={
        <Card elevation="lifted" padding="lg" className="text-center">
          <Trophy size={24} strokeWidth={2.5} className="mx-auto mb-3 text-muted-foreground" aria-hidden="true" />
          <p className="font-heading font-bold text-body">{t("arenaRoom.finalUnavailable")}</p>
          <p className="text-meta text-muted-foreground mt-2 max-w-xs mx-auto">
            {t("arenaRoom.finalUnavailableBody")}
          </p>
        </Card>
      }
      actions={
        <ResultActions
          primary={{
            label: t("arenaRoom.shareArena"),
            icon: <Share2 size={18} aria-hidden="true" />,
            onClick: () => {
              void shareArenaLink(room.code, undefined, t).then((res) => {
                if (res === "copied") notify.success(t("arenaRoom.linkCopied"));
                if (res === "failed") notify.error(t("arenaRoom.shareFailed"));
              });
            },
            testId: "arena-share",
          }}
          secondary={[rematchAction(room, rematching, onRematch, t)]}
        />
      }
    />
  );
}

function formatSummaryNames(
  identities: Array<{ nameSnapshot: string }> | undefined,
  fallback: string,
) {
  if (!identities || identities.length === 0) return fallback;
  if (identities.length === 1) return identities[0].nameSnapshot;
  if (identities.length === 2) {
    return `${identities[0].nameSnapshot} & ${identities[1].nameSnapshot}`;
  }
  return `${identities
    .slice(0, -1)
    .map((p) => p.nameSnapshot)
    .join(", ")} & ${identities[identities.length - 1].nameSnapshot}`;
}

function formatAccuracy(stats: ArenaSummaryPlayerStats | undefined) {
  if (!stats || stats.questionsAnswered === 0) return "—";
  return `${Math.round(stats.accuracy * 100)}%`;
}

function formatAvgCorrect(stats: ArenaSummaryPlayerStats | undefined) {
  if (!stats || stats.avgCorrectMs === null) return "—";
  const seconds = stats.avgCorrectMs / 1000;
  if (seconds >= 10) return `${seconds.toFixed(1)}s`;
  return `${seconds.toFixed(2)}s`;
}

function formatAvgMsCompact(avgMs: number | null | undefined) {
  if (avgMs === null || avgMs === undefined) return "—";
  const seconds = avgMs / 1000;
  if (seconds >= 10) return `${seconds.toFixed(1)}s`;
  return `${seconds.toFixed(2)}s`;
}

/**
 * The arena's end on the shared ResultScreen (VerveQ ONE P3.2): your score
 * (your team's, in 2v2) as the hero with your finishing place, the winner on
 * the status line, ONE lime Share, the rematch as the next action, and the
 * awards + full standings folded underneath.
 */
function FinalSummaryView({
  room,
  summary,
  userId,
  rematching,
  onRematch,
}: {
  room: Room;
  summary: ArenaSummary;
  userId: Id<"users"> | undefined;
  rematching: boolean;
  onRematch: () => void;
}) {
  const { t } = useTranslation("screens");
  const playerStatsById = useMemo(() => {
    const map = new Map<Id<"users">, ArenaSummaryPlayerStats>();
    for (const player of summary.players) {
      map.set(player.userId, player);
    }
    return map;
  }, [summary.players]);

  const topPlayer = summary.rankings.players[0] ?? null;
  const topTeam = summary.rankings.teams[0] ?? null;

  const meAsPlayer = userId
    ? summary.rankings.players.find((row) => row.userId === userId) ?? null
    : null;
  const myTeamRow =
    summary.isTeamMode && meAsPlayer
      ? summary.rankings.teams.find((t) =>
          t.playerIds.some((id) => id === userId),
        ) ?? null
      : null;

  const handleShareCard = async () => {
    const code = room.code;
    let text: string;
    if (tied) {
      text = t("arenaRoom.shareTextDraw", { code, mine: myScore });
    } else if (summary.isTeamMode && topTeam) {
      const myTeamScore = myTeamRow?.totalScore ?? 0;
      text = t("arenaRoom.shareTextTeam", {
        code,
        team: topTeam.label,
        score: topTeam.totalScore,
        mine: myTeamScore,
      });
    } else if (topPlayer) {
      const myScore = meAsPlayer?.totalScore ?? 0;
      text = t("arenaRoom.shareTextSolo", {
        code,
        name: topPlayer.nameSnapshot,
        score: topPlayer.totalScore,
        mine: myScore,
      });
    } else {
      text = t("arenaRoom.shareTextEmpty", { code });
    }
    const res = await shareArenaLink(code, text);
    if (res === "shared") notify.success(t("arenaRoom.resultShared"));
    if (res === "copied") notify.success(t("arenaRoom.resultCopied"));
    if (res === "failed") notify.error(t("arenaRoom.shareFailed"));
  };

  const modeLabel = arenaModeVerboseLabel(summary.mode, t);
  const subTitle = `${room.config.rounds}R×${room.config.perRound}Q · ${summary.totalQuestions}Q`;

  // Your place: your team's in 2v2, your own otherwise.
  const myScore = summary.isTeamMode ? myTeamRow?.totalScore ?? 0 : meAsPlayer?.totalScore ?? 0;
  const myRank = summary.isTeamMode ? myTeamRow?.rank : meAsPlayer?.rank;
  const field = summary.isTeamMode ? summary.rankings.teams.length : summary.rankings.players.length;
  const won = myRank === 1;
  // Level at the top is a draw, not a win for whoever comes first in the alphabet.
  const first = summary.isTeamMode ? summary.rankings.teams : summary.rankings.players;
  const tied = first.filter((row) => row.rank === 1).length > 1;
  const quit = summary.isTeamMode ? [] : summary.rankings.players.filter((row) => row.left);
  const winnerLine = tied
    ? t("arenaRoom.drawLine", { count: topPlayer && !summary.isTeamMode ? topPlayer.totalScore : topTeam?.totalScore ?? 0 })
    : won && quit.length === summary.rankings.players.length - 1 && quit.length > 0
      ? t("arenaRoom.theyLeft", { names: quit.map((row) => row.nameSnapshot).join(", "), count: quit.length })
      : summary.isTeamMode
    ? topTeam
      ? t("arenaRoom.winsWith", { name: topTeam.label, score: topTeam.totalScore })
      : t("arenaRoom.noScore")
    : topPlayer
      ? t("arenaRoom.winsWith", { name: topPlayer.nameSnapshot, score: topPlayer.totalScore })
      : t("arenaRoom.noScore");

  return (
    <ResultScreen
      testId="arena-result"
      hero={
        <ResultHero
          eyebrow={t("arenaRoom.finalEyebrow", { code: room.code })}
          score={myScore}
          caption={summary.isTeamMode ? t("arenaRoom.yourTeam") : t("arenaRoom.yourScore")}
          testId="arena-result-hero"
        >
          {myRank != null && (
            <HeroPill testId="arena-result-rank">
              {won ? t(tied ? "arenaRoom.draw" : "arenaRoom.youWin") : t("arenaRoom.rankOf", { rank: myRank, field })}
            </HeroPill>
          )}
        </ResultHero>
      }
      status={
        <p className="flex items-center justify-center gap-1.5 text-center text-body-sm font-bold" data-testid="arena-result-winner">
          <Crown size={16} className="text-mode-accent" aria-hidden="true" />
          {winnerLine}
        </p>
      }
      actions={
        <ResultActions
          primary={{
            label: t("arenaRoom.shareResult"),
            icon: <Share2 size={18} aria-hidden="true" />,
            onClick: () => void handleShareCard(),
            testId: "arena-share",
          }}
          secondary={[rematchAction(room, rematching, onRematch, t)]}
          // Friends who came for the match hear of the dailies here; under the rematch, which groups play in chains.
          note={<NextTodayFor from={null} mode="arena" gamesOnly />}
        />
      }
      details={
        <ResultDetails summary={t("arenaRoom.finalStandings")} testId="arena-result-standings">
          <div className="space-y-3 pt-1">
            <FinalAwards summary={summary} />
            <FinalStandingsCard
              summary={summary}
              userId={userId}
              playerStatsById={playerStatsById}
              modeLabel={modeLabel}
              subTitle={subTitle}
            />
          </div>
        </ResultDetails>
      }
    />
  );
}

function FinalAwards({ summary }: { summary: ArenaSummary }) {
  const { t } = useTranslation("screens");
  const fastestNames = formatSummaryNames(summary.superlatives.fastest, "—");
  const sharpshooterNames = formatSummaryNames(
    summary.superlatives.sharpshooter,
    "—",
  );
  const hotStreakNames = formatSummaryNames(summary.superlatives.hotStreak, "—");

  const fastestStat =
    summary.superlatives.fastest.length === 0
      ? "—"
      : formatAvgMsCompact(summary.superlatives.fastest[0].avgCorrectMs);
  const sharpshooterStat =
    summary.superlatives.sharpshooter.length === 0
      ? "—"
      : `${Math.round(summary.superlatives.sharpshooter[0].accuracy * 100)}%`;
  const hotStreakStat =
    summary.superlatives.hotStreak.length === 0
      ? "—"
      : `${summary.superlatives.hotStreak[0].longestStreak}🔥`;

  return (
    <div className="grid grid-cols-3 gap-2">
      <AwardChip label={t("arenaRoom.awardFastest")} names={fastestNames} stat={fastestStat} />
      <AwardChip label={t("arenaRoom.awardAccuracy")} names={sharpshooterNames} stat={sharpshooterStat} />
      <AwardChip label={t("arenaRoom.awardStreak")} names={hotStreakNames} stat={hotStreakStat} />
    </div>
  );
}

/** One superlative: a neutral tile — colour is not spent on awards. */
function AwardChip({
  label,
  names,
  stat,
}: {
  label: string;
  names: string;
  stat: string;
}) {
  return (
    <Card elevation="flat" padding="sm" className="text-center">
      <p className="font-mono text-eyebrow uppercase text-muted-foreground">{label}</p>
      <p className="font-mono font-bold text-body mt-1 leading-tight">{stat}</p>
      <p className="text-eyebrow font-heading font-bold mt-1 leading-tight break-words" title={names}>
        {names}
      </p>
    </Card>
  );
}

function FinalStandingsCard({
  summary,
  userId,
  playerStatsById,
  modeLabel,
  subTitle,
}: {
  summary: ArenaSummary;
  userId: Id<"users"> | undefined;
  playerStatsById: Map<Id<"users">, ArenaSummaryPlayerStats>;
  modeLabel: string;
  subTitle: string;
}) {
  const topScore = summary.isTeamMode
    ? summary.rankings.teams[0]?.totalScore ?? null
    : summary.rankings.players[0]?.totalScore ?? null;

  return (
    <div>
      <p className="mb-2 font-mono text-eyebrow uppercase text-muted-foreground">
        {modeLabel} · {subTitle}
      </p>

      <StandingsHeader />

      <div className="space-y-1">
        {summary.isTeamMode
          ? renderTeamStandings(summary, userId, playerStatsById, topScore)
          : renderSoloStandings(summary, userId, playerStatsById, topScore)}
      </div>
    </div>
  );
}

function StandingsHeader() {
  const { t } = useTranslation("screens");
  return (
    <div className="grid grid-cols-[28px_1fr_56px_44px_56px] items-center gap-2 px-2 pb-1 mb-1 border-b-2 border-border font-mono text-eyebrow uppercase text-muted-foreground">
      <span>#</span>
      <span>{t("arenaRoom.colPlayer")}</span>
      <span className="text-right">{t("arenaRoom.colScore")}</span>
      <span className="text-right">{t("arenaRoom.colAccuracy")}</span>
      <span className="text-right">{t("arenaRoom.colAvg")}</span>
    </div>
  );
}

function renderSoloStandings(
  summary: ArenaSummary,
  userId: Id<"users"> | undefined,
  playerStatsById: Map<Id<"users">, ArenaSummaryPlayerStats>,
  topScore: number | null,
) {
  return summary.rankings.players.map((row) => {
    const stats = playerStatsById.get(row.userId);
    const isMe = !!userId && row.userId === userId;
    const isWinner = topScore !== null && !row.left && row.totalScore === topScore;
    return (
      <StandingsRow
        key={String(row.userId)}
        rankBadge={String(row.rank).padStart(2, "0")}
        name={row.nameSnapshot}
        score={row.totalScore}
        acc={formatAccuracy(stats)}
        avg={formatAvgCorrect(stats)}
        isMe={isMe}
        isWinner={isWinner}
        left={row.left}
      />
    );
  });
}

function renderTeamStandings(
  summary: ArenaSummary,
  userId: Id<"users"> | undefined,
  playerStatsById: Map<Id<"users">, ArenaSummaryPlayerStats>,
  topTeamScore: number | null,
) {
  const rows: React.ReactNode[] = [];
  let playerCounter = 1;
  for (const team of summary.rankings.teams) {
    const isTopTeam =
      topTeamScore !== null && team.totalScore === topTeamScore;
    rows.push(
      <TeamHeaderRow
        key={`team-${team.id}`}
        teamMarker={`T-${team.id}`}
        label={team.label}
        score={team.totalScore}
        isWinner={isTopTeam}
      />,
    );
    const members = team.playerIds
      .map((id) => playerStatsById.get(id))
      .filter((p): p is ArenaSummaryPlayerStats => p !== undefined)
      .sort(
        (a, b) =>
          b.totalScore - a.totalScore ||
          a.nameSnapshot.localeCompare(b.nameSnapshot),
      );
    for (const member of members) {
      const isMe = !!userId && member.userId === userId;
      rows.push(
        <StandingsRow
          key={String(member.userId)}
          rankBadge={String(playerCounter).padStart(2, "0")}
          name={member.nameSnapshot}
          score={member.totalScore}
          acc={formatAccuracy(member)}
          avg={formatAvgCorrect(member)}
          isMe={isMe}
          isWinner={false}
          left={member.left}
          indented
        />,
      );
      playerCounter += 1;
    }
  }
  return rows;
}

function TeamHeaderRow({
  teamMarker,
  label,
  score,
  isWinner,
}: {
  teamMarker: string;
  label: string;
  score: number;
  isWinner: boolean;
}) {
  const { t } = useTranslation("screens");
  return (
    <div
      className={cn(
        "grid grid-cols-[36px_1fr_56px_44px_56px] items-center gap-2 px-2 py-2 rounded-md neo-border",
        isWinner ? "bg-mode-accent text-ink" : "bg-muted",
      )}
    >
      <span className="font-mono font-bold text-eyebrow tracking-normal text-center neo-border rounded-sm bg-background text-foreground px-1 py-0.5">
        {teamMarker}
      </span>
      <span className="font-heading font-bold text-body-sm truncate uppercase">
        {label}
      </span>
      <span className="font-mono font-bold text-body-sm text-right">{score}</span>
      <span className="font-mono text-eyebrow tracking-normal text-right">{t("arenaRoom.teamTag")}</span>
      <span className="font-mono text-eyebrow tracking-normal text-right">·</span>
    </div>
  );
}

function StandingsRow({
  rankBadge,
  name,
  score,
  acc,
  avg,
  isMe,
  isWinner,
  left,
  indented,
}: {
  rankBadge: string;
  name: string;
  score: number;
  acc: string;
  avg: string;
  isMe: boolean;
  isWinner: boolean;
  left: boolean;
  indented?: boolean;
}) {
  const { t } = useTranslation("screens");
  return (
    <div
      className={cn(
        "grid grid-cols-[28px_1fr_56px_44px_56px] items-center gap-2 px-2 py-2 rounded-md",
        isWinner ? "bg-mode-accent text-ink" : isMe && "bg-muted",
        indented && "pl-3",
      )}
    >
      <span className="font-mono font-bold text-eyebrow tracking-normal text-center">
        {isWinner ? <Crown size={14} className="mx-auto" aria-label={t("arenaRoom.winner")} /> : rankBadge}
      </span>
      <span className="font-heading font-bold text-body-sm truncate inline-flex items-center gap-1.5">
        <span className="truncate">{name}</span>
        {isMe && <span className="font-mono text-eyebrow uppercase">{t("arenaRoom.youTag")}</span>}
        {left && <span className="font-mono text-eyebrow uppercase">{t("arenaRoom.leftTag")}</span>}
      </span>
      <span className="font-mono font-bold text-body-sm text-right">{score}</span>
      <span className="font-mono text-eyebrow tracking-normal text-right">{acc}</span>
      <span className="font-mono text-eyebrow tracking-normal text-right">{avg}</span>
    </div>
  );
}

function LeaderboardCard({
  room,
  rows,
  title,
}: {
  room: Room;
  rows: Array<{
    rank: number;
    id: string;
    label: string;
    score: number;
    playerIds: Array<Id<"users">>;
  }>;
  title: string;
}) {
  const { t } = useTranslation("screens");
  if (rows.length === 0) {
    return (
      <div>
        <p className="text-body-sm font-heading font-bold mb-2">
          {title}
        </p>
        <NeoCard className="text-center text-meta text-muted-foreground py-3">
          {t("arenaRoom.noScoresYet")}
        </NeoCard>
      </div>
    );
  }
  const teamMode = room.mode === "2v2";
  return (
    <div>
      <p className="text-body-sm font-heading font-bold mb-2">{title}</p>
      <div className="space-y-1.5">
        {rows.map((row) => (
          <NeoCard key={`${row.id}`} className="py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono font-bold text-body-sm w-6 text-center">
                  #{row.rank}
                </span>
                <div className="min-w-0">
                  <p className="font-heading font-bold text-body-sm truncate">
                    {row.label}
                  </p>
                  {teamMode && (
                    <p className="text-meta font-mono text-muted-foreground truncate">
                      {row.playerIds
                        .map(
                          (id) =>
                            room.players.find((p) => p.userId === id)
                              ?.nameSnapshot ?? "?",
                        )
                        .join(" + ")}
                    </p>
                  )}
                </div>
              </div>
              <span className="font-mono font-bold text-body">{row.score}</span>
            </div>
          </NeoCard>
        ))}
      </div>
    </div>
  );
}

// ───────────────────────── HELPERS ─────────────────────────

export function NotInRoom({
  title,
  detail,
  onBack,
  backLabel,
  onOpenRoom,
  onRetry,
}: {
  title: string;
  detail?: string;
  onBack?: () => void;
  backLabel?: string;
  /** The code leads nowhere: a room of one's own, or the code once more. In place of the way back. */
  onOpenRoom?: () => void;
  onRetry?: () => void;
}) {
  const { t } = useTranslation("screens");
  if (onOpenRoom && onRetry) {
    return (
      <div className="min-h-screen bg-background px-5 py-8 flex flex-col items-center justify-center" data-testid="arena-no-room">
        <NeoCard shadow="lg" className="w-full max-w-md text-center py-8">
          <h1 className="font-heading font-bold text-title-sm mb-2">{title}</h1>
          <p className="text-body-sm text-muted-foreground mb-5 break-words">{detail}</p>
          <div className="space-y-3">
            <NeoButton variant="primary" size="full" onClick={onOpenRoom}>
              {t("createArena.title")}
            </NeoButton>
            <NeoButton variant="secondary" size="full" onClick={onRetry}>
              {t("joinArena.again")}
            </NeoButton>
          </div>
        </NeoCard>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-background px-5 py-8 flex flex-col items-center justify-center">
      <NeoCard shadow="lg" className="w-full max-w-md text-center py-8">
        <p className="font-heading font-bold text-title-sm mb-2">{title}</p>
        {detail && (
          <p className="text-meta text-muted-foreground mb-5 break-words">
            {detail}
          </p>
        )}
        <NeoButton
          variant="primary"
          size="full"
          onClick={onBack ?? (() => (window.location.pathname = "/challenge"))}
        >
          <ArrowRight size={14} strokeWidth={3} />
          {backLabel ?? t("arenaRoom.back")}
        </NeoButton>
      </NeoCard>
    </div>
  );
}

function formatCountdown(remainingMs: number, totalMs: number) {
  void totalMs;
  const seconds = Math.max(1, Math.ceil(remainingMs / 1000));
  return `${seconds}s`;
}
