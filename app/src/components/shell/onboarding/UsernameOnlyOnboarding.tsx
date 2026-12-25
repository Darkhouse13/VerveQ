/**
 * Username-only onboarding (no password) for the low-friction v2 flow.
 *
 * One field, one button: pick a username and you're in. On submit we mint a
 * real Convex ANONYMOUS session (if the visitor has none yet) and then claim
 * the username server-side via `users.claimUsernameOnly`. Collisions are
 * rejected and the visitor simply retries — there is no auto-suffixing.
 *
 * This is a presentational/flow component reused in two places:
 *  - the `/welcome` route (generic "get started"), and
 *  - inline inside the Arena invite flow (so the lobby code is never dropped).
 *
 * The caller decides what "done" means via `onComplete` — it fires once the
 * user is an anonymous session WITH a username (server-authoritative).
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrandMark } from "@/components/ui/BrandMark";
import { useAuth, AuthError } from "@/contexts/AuthContext";
import { track } from "@/lib/analytics";
import { getEntrySource } from "@/lib/entrySource";
import { notify } from "@/lib/notify";
import { asUsername } from "@/lib/username";

// Mirror the server's username rule (convex/lib/usernames.ts) for instant,
// pre-submit feedback. The server remains the source of truth.
const USERNAME_RE = /^[a-z0-9_]{3,24}$/;

interface UsernameOnlyOnboardingProps {
  /** Lobby/invite code, forwarded to the claim for server scoping + rate limiting. */
  inviteCode?: string;
  /** Headline copy (defaults suit a generic "get started" context). */
  heading?: string;
  /** Sub copy under the headline. */
  subheading?: string;
  /** Submit button label (e.g. "Join the arena"). */
  submitLabel?: string;
  /** Fires once the visitor is an anonymous session WITH a username. */
  onComplete: () => void;
}

export function UsernameOnlyOnboarding({
  inviteCode,
  heading,
  subheading,
  submitLabel,
  onComplete,
}: UsernameOnlyOnboardingProps) {
  const { t } = useTranslation("screens");
  // Callers (e.g. the Arena invite flow) may pass already-translated copy; when
  // they don't (e.g. the generic /welcome route) fall back to translated defaults.
  const headingText =
    heading ?? t("usernameOnboard.heading", { defaultValue: "Pick a username" });
  const subheadingText =
    subheading ??
    t("usernameOnboard.subheading", {
      defaultValue: "That's all it takes to start playing. No email, no password.",
    });
  const submitText =
    submitLabel ?? t("usernameOnboard.submit", { defaultValue: "Save my name" });
  const {
    accountState,
    hasUsername,
    ensureSession,
    claimUsername,
  } = useAuth();
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const completedRef = useRef(false);

  const normalized = username.trim().toLowerCase();
  const valid = USERNAME_RE.test(normalized);

  // Already has a username (e.g. a returning anonymous+username user landed
  // here): hand control straight back to the caller.
  useEffect(() => {
    if (hasUsername && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  }, [hasUsername, onComplete]);

  const handleSubmit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      setError(null);
      if (!valid) {
        setError(
          t("usernameOnboard.invalid", {
            defaultValue:
              "Username must be 3-24 lowercase letters, numbers, or underscores.",
          }),
        );
        return;
      }
      setSubmitting(true);
      try {
        // Per the design flow: get a session, THEN claim the username. This
        // goes through the SAME ensureSession() the silent path uses, so
        // minting has one implementation (and one in-flight dedupe) whether it
        // is triggered by this form or by SessionRoute — the form is no longer
        // the sole owner of anonymous sign-in. claimUsername() rides out the
        // brief auth-propagation window itself.
        if (accountState === "loggedOut" && !(await ensureSession())) {
          throw new AuthError(
            "unknown",
            "Could not establish a guest session. Please try again.",
          );
        }
        await claimUsername(normalized, { inviteCode });
        // Fires only on a claim that actually SUCCEEDED. Deliberately not
        // hooked to onComplete(), which the effect above also calls for a
        // visitor who already had a username — that is an arrival, not a claim.
        // identify() follows from AuthContext once `me` resolves the new
        // account id; that is also what attributes this visitor's pre-claim
        // anonymous events to the person now being created.
        track("username_claimed", {
          entry_source: getEntrySource(),
          via_invite: !!inviteCode,
        });
        completedRef.current = true;
        // Say it worked: the claim is otherwise silent (the next screen is
        // just Home). The toaster outlives the navigation below.
        notify.success(
          t("usernameOnboard.claimed", {
            defaultValue: "You're @{{handle}} — your name is saved.",
            handle: normalized,
          }),
        );
        onComplete();
      } catch (err) {
        const message =
          err instanceof AuthError
            ? t(`authError.${err.code}`, { defaultValue: err.message })
            : err instanceof Error
              ? err.message
              : t("usernameOnboard.genericError", {
                  defaultValue: "Could not claim that username. Try another one.",
                });
        setError(message);
        setSubmitting(false);
      }
    },
    [
      valid,
      accountState,
      normalized,
      inviteCode,
      ensureSession,
      claimUsername,
      onComplete,
      t,
    ],
  );

  if (accountState === "loading" || (hasUsername && completedRef.current)) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="animate-spin" size={28} strokeWidth={2.5} />
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm mx-auto">
      <Card elevation="lifted" padding="lg">
        <div className="flex flex-col items-center text-center gap-3 mb-5">
          <BrandMark variant="mark" size="lg" />
          <div>
            <h1 className="font-heading text-title font-bold">{headingText}</h1>
            <p className="mt-1 text-body-sm text-muted-foreground">{subheadingText}</p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div>
            <Input
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              autoFocus
              placeholder={t("usernameOnboard.usernamePlaceholder", {
                defaultValue: "e.g. kingkenny",
              })}
              aria-label={t("usernameOnboard.usernameLabel", {
                defaultValue: "Username",
              })}
              value={username}
              onChange={(e) => {
                setUsername(asUsername(e.target.value));
                if (error) setError(null);
              }}
              disabled={submitting}
            />
            {/* The rule lives AT the field, always visible — the user learns
                what a valid username is before the error, not from it. */}
            <p className="mt-1.5 text-center text-meta text-muted-foreground">
              {t("usernameOnboard.rule", {
                defaultValue:
                  "3–24 characters: lowercase letters, numbers, underscores.",
              })}
            </p>
            <p className="mt-0.5 text-center text-meta text-muted-foreground">
              {t("usernameOnboard.handle", {
                defaultValue: "Your handle: @{{handle}}",
                handle:
                  normalized ||
                  t("usernameOnboard.handleFallback", { defaultValue: "…" }),
              })}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="text-center text-body-sm font-bold text-destructive"
            >
              {error}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            block
            loading={submitting}
            aria-label={submitting ? t("usernameOnboard.settingUp", { defaultValue: "Setting up…" }) : undefined}
          >
            {submitText}
          </Button>
        </form>

        <p className="mt-4 text-center text-meta text-muted-foreground">
          {t("usernameOnboard.footer", {
            defaultValue:
              "Username-only play is casual and unranked. You can add an email and password later to save your progress and go ranked.",
          })}
        </p>
      </Card>
    </div>
  );
}
