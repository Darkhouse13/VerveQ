/**
 * The DAILY GAMES' share and follow pieces (docs/RETURN_LOOP.md, parts A + B).
 *
 * "Share" opens a sheet with two ways out: a text share (the tier-grouped
 * grid plus the challenge link) and a 1080×1920 story image drawn on a
 * canvas. Both are prepared when the sheet opens, so the share call itself runs
 * straight from the tap — iOS drops the share sheet if an await sits between
 * the tap and navigator.share.
 *
 * The follow link is the "come back tomorrow" ask for Instagram visitors,
 * whose return path is the feed, not an inbox. It sits in the result screen's
 * quiet bottom line next to the email reminder.
 */
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { notify } from "@/lib/notify";
import { Copy, ExternalLink, Image as ImageIcon, Instagram, Link2, MessageCircle, Send } from "lucide-react";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { track } from "@/lib/analytics";
import { noteHandoffTap } from "@/lib/endAsk";
import type { DailyGame } from "./WhosOlderRetention";
import { INSTAGRAM_HANDLE, INSTAGRAM_URL, SHARE_UI, renderStoryImage, streakLinkUrl, tierGrid } from "@/lib/dailyShare";
import { getShareBaseUrl } from "@/lib/shareBase";
import { importWithReload } from "@/lib/lazyWithRetry";
import {
  type HandoffPlatform,
  cacheToken,
  handoffHref,
  handoffPlatform,
  handoffTargetUrl,
  readCachedToken,
} from "@/lib/openInBrowser";
import { api } from "../../../../../convex/_generated/api";

/** Lazy: the overlay kit is not needed until the result, which asks for it (below). */
const loadSheet = () => import("@/components/ui/sheet").then((m) => ({ default: m.Sheet }));
const Sheet = lazy(() => importWithReload(loadSheet));

// ── Share sheet ────────────────────────────────────────────────────────────

export type ShareResult = {
  edition: number;
  score: number;
  total: number;
  history: Array<{ correct: boolean }>;
  /** 0–100, only when the standing is shown on the result card (≥ 50%). */
  standingPct: number | null;
  /** Today's daily streak, drawn on the story in the standing's place. */
  streak: number | null;
};

export function ShareSheet({
  game,
  open,
  onOpenChange,
  result,
  makeLink,
  picture,
}: {
  game: DailyGame;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result: ShareResult;
  /** Mints the challenge link (falls back to the plain link itself). Called once per open. */
  makeLink: () => Promise<string>;
  /**
   * Forgotten Club's own share: its team photo in place of the drawn story
   * (sent along with the text too, where the phone takes files) and its row of
   * points in place of the squares.
   */
  picture?: { blob: Blob | null; row: string };
}) {
  const { t } = useTranslation("play");
  const ui = SHARE_UI[game];
  const [link, setLink] = useState<string | null>(null);
  const [story, setStory] = useState<{ blob: Blob; url: string } | null>(null);
  const [showImage, setShowImage] = useState(false);
  const opened = useRef(false);
  const [asked, setAsked] = useState(open);
  if (open && !asked) setAsked(true);
  useEffect(() => void loadSheet().catch(() => undefined), []);

  const title = t(`${ui.ns}.title`);
  const standing =
    result.standingPct != null ? t("dailyShare.standing", { pct: result.standingPct }) : null;

  // Prepare both shares as the sheet opens, so each tap shares immediately.
  useEffect(() => {
    if (!open) {
      opened.current = false;
      setShowImage(false);
      return;
    }
    if (opened.current) return;
    opened.current = true;
    let cancelled = false;
    makeLink().then((l) => !cancelled && setLink(l));
    if (picture || game === "forgotten") {
      if (picture?.blob) setStory({ blob: picture.blob, url: URL.createObjectURL(picture.blob) });
      return () => {
        cancelled = true;
      };
    }
    renderStoryImage({
      game,
      title,
      edition: result.edition,
      score: result.score,
      total: result.total,
      history: result.history,
      standing: standing != null && result.standingPct != null ? { pct: result.standingPct, text: standing } : null,
      streak: result.streak
        ? { days: result.streak, text: t("dailyShare.storyStreak", { count: result.streak }) }
        : null,
      cta: t("dailyShare.storyCta"),
    })
      .then((blob) => !cancelled && setStory({ blob, url: URL.createObjectURL(blob) }))
      .catch((err) => console.error("Story image failed:", err));
    return () => {
      cancelled = true;
    };
    // Prepared once per opening, from the result it opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => { if (story) URL.revokeObjectURL(story.url); }, [story]);

  // Instagram's browser on Android has no share sheet: name the two ways out.
  const noShareSheet = typeof navigator.share !== "function" && /Android|iPhone|iPad/i.test(navigator.userAgent);

  const sent = (method: string) => track(`${ui.prefix}_share_sent`, { method, edition: result.edition });

  const shareText = () => {
    const lines = [
      t("dailyShare.text", { title, n: result.edition, score: result.score, total: result.total }),
      picture ? picture.row : tierGrid(result.history),
    ];
    if (standing) lines.push(standing);
    return lines.join("\n");
  };

  const storyFile = () =>
    story && new File([story.blob], `${ui.prefix}-${result.edition}.${story.blob.type === "image/jpeg" ? "jpg" : "png"}`, { type: story.blob.type });

  const sendToFriend = async () => {
    if (!link) return;
    const url = link;
    const text = shareText();
    if (navigator.share) {
      const photo = picture ? storyFile() : null;
      try {
        if (photo && navigator.canShare?.({ files: [photo] })) {
          await navigator.share({ files: [photo], text: `${text}\n${url}` });
        } else {
          await navigator.share({ title, text, url });
        }
        sent("native");
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      sent("clipboard");
      notify.success(t(`${ui.ns}.copied`));
    } catch {
      notify.error(t(`${ui.ns}.shareFailed`));
    }
  };

  const postToStory = async () => {
    const file = storyFile();
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        sent("image_native");
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    // In-app browsers can't take files: show the image to press-and-hold save.
    setShowImage(true);
    sent("image_sheet");
  };

  if (!asked) return null;
  return (
    <Suspense fallback={null}>
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        mdCenter
        eyebrow={`${title} #${result.edition}`}
        title={t("dailyShare.sheetTitle")}
        testId={`${ui.tid}-share-sheet`}
      >
        {showImage && story ? (
          <div className="grid gap-3">
            <img
              src={story.url}
              alt={t("dailyShare.storyAlt", { title, n: result.edition })}
              className="mx-auto max-h-[55dvh] w-auto max-w-full rounded-md neo-border"
              data-testid={`${ui.tid}-story-image`}
            />
            <p className="text-center text-body-sm">{t("dailyShare.storyHint")}</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {noShareSheet && (
              <Button
                variant="primary"
                size="lg"
                block
                disabled={!link}
                onClick={() => {
                  sent("whatsapp");
                  window.location.assign(`https://wa.me/?text=${encodeURIComponent(`${shareText()}\n${link}`)}`);
                }}
                data-testid={`${ui.tid}-share-whatsapp`}
              >
                <MessageCircle size={18} aria-hidden="true" />
                {t("dailyShare.whatsapp")}
              </Button>
            )}
            <Button
              variant={noShareSheet ? "secondary" : "primary"}
              size="lg"
              block
              onClick={sendToFriend}
              disabled={!link}
              data-testid={`${ui.tid}-share-friend`}
            >
              {noShareSheet ? <Copy size={18} aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
              {noShareSheet ? t("dailyShare.copyMessage") : t("dailyShare.friend")}
            </Button>
            {(!picture || picture.blob) && (
              <Button
                variant="secondary"
                size="lg"
                block
                onClick={postToStory}
                disabled={!story}
                data-testid={`${ui.tid}-share-story`}
              >
                <ImageIcon size={18} aria-hidden="true" />
                {t("dailyShare.story")}
              </Button>
            )}
          </div>
        )}
      </Sheet>
    </Suspense>
  );
}

// ── Follow link ────────────────────────────────────────────────────────────

/**
 * "Follow @playverveq" as one quiet link for Instagram visitors. Fires
 * `*_follow_shown` when it first renders and `*_follow_clicked` on the tap,
 * as the card it replaced did.
 */
export function FollowLink({ game }: { game: DailyGame }) {
  const { t } = useTranslation("play");
  const ui = SHARE_UI[game];
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    track(`${ui.prefix}_follow_shown`);
  }, [ui.prefix]);
  return (
    <a
      href={INSTAGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={`${ui.tid}-follow`}
      title={t("dailyShare.followBody")}
      onClick={() => track(`${ui.prefix}_follow_clicked`)}
      className="inline-flex min-h-11 items-center gap-2 px-2 text-body-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
    >
      <Instagram size={16} className="shrink-0" aria-hidden="true" />
      {t("dailyShare.followCta", { handle: INSTAGRAM_HANDLE })}
    </a>
  );
}

// ── Streak link ────────────────────────────────────────────────────────────

/**
 * Under the streak, in Instagram's in-app browser only: copy a link that
 * carries the streak to Safari/Chrome (docs/RETURN_LOOP.md part C). The copy
 * hands the clipboard a promise so the write keeps the tap's permission while
 * the link is minted; where that is refused the link is shown to copy by hand.
 */
export function StreakLinkOffer({ game, streak }: { game: DailyGame; streak: number }) {
  const { t } = useTranslation("play");
  const ui = SHARE_UI[game];
  const create = useMutation(api.dailyStreakLinks.createTransfer);
  const [link, setLink] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "copied" | "shown">("idle");

  const copy = async () => {
    if (state === "busy") return;
    setState("busy");
    const minted = create({}).then(({ token }) => streakLinkUrl(getShareBaseUrl(), game, token));
    minted.catch(() => undefined); // handled below; keeps the promise from reporting unhandled
    let copied = false;
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({ "text/plain": minted.then((u) => new Blob([u], { type: "text/plain" })) }),
        ]);
      } else {
        await navigator.clipboard.writeText(await minted);
      }
      copied = true;
    } catch {
      // Clipboard refused (or the mint failed): fall through and show the link.
    }
    try {
      const url = await minted;
      setLink(url);
      setState(copied ? "copied" : "shown");
      track("daily_streak_link_created", { game, streak, copied });
    } catch (err) {
      setState("idle");
      const code =
        err instanceof ConvexError && typeof err.data === "object" && err.data && "code" in err.data
          ? String((err.data as { code: unknown }).code)
          : null;
      notify.error(code === "rate_limited" ? t("dailyShare.keepRateLimited") : t("dailyShare.keepFailed"));
    }
  };

  return (
    <Card elevation="flat" padding="sm" className="grid gap-2" data-testid={`${ui.tid}-streak-link`}>
      <p className="text-body-sm font-bold">{t("dailyShare.keepTitle")}</p>
      <p className="text-body-sm text-muted-foreground">{t("dailyShare.keepBody", { count: streak })}</p>
      {link ? (
        <>
          <input
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            aria-label={t("dailyShare.keepCta")}
            data-testid={`${ui.tid}-streak-link-url`}
            className="w-full min-w-0 rounded-md neo-border bg-background px-2 py-1.5 font-mono text-meta text-foreground"
          />
          <p className="text-meta text-muted-foreground" role="status">
            {state === "copied" ? t("dailyShare.keepCopied") : t("dailyShare.keepManual")}
          </p>
        </>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          onClick={copy}
          loading={state === "busy"}
          data-testid={`${ui.tid}-streak-link-copy`}
        >
          <Link2 size={16} aria-hidden="true" />
          {t("dailyShare.keepCta")}
        </Button>
      )}
    </Card>
  );
}

// ── Open in browser ────────────────────────────────────────────────────────

/**
 * Inside Instagram's in-app browser: one tap opens this game in Chrome
 * (Android) or Safari (iOS) with the streak carried over (lib/openInBrowser).
 * The streak link is minted as the card mounts so the tap is a plain link with
 * nothing to wait on. Where the OS can't be told apart, the copy-a-link card
 * stays. After the tap the card also offers the link to copy, for when
 * Instagram swallows the hand-off.
 */
export function StreakHandoff({ game, streak, lead = false }: { game: DailyGame; streak: number; lead?: boolean }) {
  const platform = handoffPlatform();
  if (!platform) return <StreakLinkOffer game={game} streak={streak} />;
  return <OpenInBrowserOffer game={game} streak={streak} platform={platform} lead={lead} />;
}

function OpenInBrowserOffer({
  game,
  streak,
  platform,
  lead,
}: {
  game: DailyGame;
  streak: number;
  platform: HandoffPlatform;
  /** This finish's one ask: lime. Otherwise a quieter button in the details. */
  lead: boolean;
}) {
  const { t } = useTranslation("play");
  const ui = SHARE_UI[game];
  const create = useMutation(api.dailyStreakLinks.createTransfer);
  // undefined = minting; null = no token (the link still opens the browser, without the streak).
  const [token, setToken] = useState<string | null | undefined>(() => readCachedToken(game) ?? undefined);
  const [taps, setTaps] = useState(0);
  const shown = useRef(false);

  useEffect(() => {
    if (token !== undefined) return;
    let cancelled = false;
    create({})
      .then(({ token: minted }) => {
        cacheToken(game, minted);
        if (!cancelled) setToken(minted);
      })
      .catch(() => !cancelled && setToken(null));
    return () => {
      cancelled = true;
    };
  }, [create, game, token]);

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    track("open_in_browser_shown", { game, platform, streak });
  }, [game, platform, streak]);

  const target = handoffTargetUrl(getShareBaseUrl(), game, token ?? null);
  const browser = platform === "ios" ? "Safari" : "Chrome";

  return (
    <Card elevation="flat" padding="sm" className="grid gap-2" data-testid={`${ui.tid}-open-in-browser`}>
      <p className="text-body-sm font-bold">{t("dailyShare.handoffTitle", { count: streak })}</p>
      <p className="text-body-sm text-muted-foreground">{t("dailyShare.handoffBody", { browser })}</p>
      <Button
        variant={lead ? "primary" : "secondary"}
        size={lead ? "lg" : "md"}
        block
        loading={token === undefined}
        onClick={() => {
          setTaps(taps + 1);
          noteHandoffTap();
          if (lead && taps === 0) track("end_primary_tapped", { game, kind: "handoff" });
          track("open_in_browser_clicked", { game, platform, streak, with_streak: token !== null, tap: taps + 1 });
          // Straight from the tap: Instagram only lets a user gesture leave its browser.
          window.location.href = handoffHref(target, platform, taps);
        }}
        data-testid={`${ui.tid}-open-in-browser-cta`}
      >
        <ExternalLink size={16} aria-hidden="true" />
        {t("dailyShare.handoffCta", { browser })}
      </Button>
      {taps > 0 && (
        <>
          <p className="text-meta text-muted-foreground">{t("dailyShare.handoffFallback", { browser })}</p>
          <input
            readOnly
            value={target}
            onFocus={(e) => e.currentTarget.select()}
            aria-label={t("dailyShare.keepCta")}
            className="w-full min-w-0 rounded-md neo-border bg-background px-2 py-1.5 font-mono text-meta text-foreground"
          />
        </>
      )}
    </Card>
  );
}
