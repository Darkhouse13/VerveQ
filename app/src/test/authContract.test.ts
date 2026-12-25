/**
 * BLOCKER-1 regression suite.
 *
 * Three concerns are locked in here:
 *   1. The shared password policy (length 8..72, common-list rejection,
 *      case-insensitive) that both the Convex Password provider
 *      (`validatePasswordRequirements` hook in convex/auth.ts) and the
 *      frontend LoginScreen use.
 *   2. The AuthContext flow helpers route each flow through the Convex
 *      `signIn("password", ...)` action with the correct `flow` arg, derive
 *      the right profile username, and surface discriminable errors as
 *      AuthError with a stable `code`.
 *   3. Legacy @verveq.local emails are rejected as defense-in-depth on the
 *      client — the invalidateLegacyAuth migration covers the server side.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { act, renderHook } from "@testing-library/react";
import {
  validatePassword,
  describePasswordReason,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  COMMON_PASSWORDS,
} from "../../convex/lib/passwordPolicy";

// Hoisted mocks for the Convex Auth + Convex React hooks consumed by
// AuthContext. We wire them before importing AuthContext so the module
// picks up the mocks at import time.
const authMock = vi.hoisted(() => ({
  signIn: vi.fn(async (..._args: unknown[]) => ({ signingIn: true })),
  signOut: vi.fn(async () => {}),
  query: vi.fn(async (..._args: unknown[]) => "free"),
  useQuery: vi.fn((..._args: unknown[]) => null as unknown),
  useMutation: vi.fn((..._args: unknown[]) => vi.fn(async () => "user_id")),
}));

vi.mock("@convex-dev/auth/react", () => ({
  useAuthActions: () => ({
    signIn: authMock.signIn,
    signOut: authMock.signOut,
  }),
}));

vi.mock("convex/react", () => ({
  useQuery: (...args: unknown[]) => authMock.useQuery(...args),
  useMutation: (...args: unknown[]) => authMock.useMutation(...args),
  // Handshake settled, no session — the neutral default for these flows.
  useConvexAuth: () => ({ isLoading: false, isAuthenticated: false }),
  useConvex: () => ({ query: authMock.query }),
}));

vi.mock("../../convex/_generated/api", () => ({
  api: {
    users: {
      me: "users.me",
      checkUsername: "users.checkUsername",
      ensureProfile: "users.ensureProfile",
      claimUsernameOnly: "users.claimUsernameOnly",
      upgradeUsernameOnly: "users.upgradeUsernameOnly",
    },
    funnel: {
      sessionHeartbeat: "funnel.sessionHeartbeat",
    },
  },
}));

import { AccountSwitchContext } from "@/contexts/accountSwitch";
import {
  AuthProvider,
  AuthError,
  useAuth,
  normalizeEmail,
  isLegacyVerveqEmail,
} from "@/contexts/AuthContext";

// ─────────────────────────────────────────────────────────────────────────────
// 1. Password policy
// ─────────────────────────────────────────────────────────────────────────────
describe("validatePassword", () => {
  it("rejects a password shorter than the minimum length", () => {
    const short = "a".repeat(PASSWORD_MIN_LENGTH - 1);
    expect(short).toHaveLength(PASSWORD_MIN_LENGTH - 1);
    const result = validatePassword(short);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("too-short");
  });

  it("accepts a password exactly at the minimum length that is not common", () => {
    const pw = "Zq7$mnPk"; // 8 chars, unlikely to appear in any leaked list
    expect(pw).toHaveLength(PASSWORD_MIN_LENGTH);
    expect(validatePassword(pw)).toEqual({ ok: true, reason: null });
  });

  it("rejects a password longer than the maximum length", () => {
    const long = "a".repeat(PASSWORD_MAX_LENGTH + 1);
    const result = validatePassword(long);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("too-long");
  });

  it("accepts a password exactly at the maximum length", () => {
    const pw = "Zq7$mnPkL9#r" + "a".repeat(PASSWORD_MAX_LENGTH - 12);
    expect(pw).toHaveLength(PASSWORD_MAX_LENGTH);
    expect(validatePassword(pw)).toEqual({ ok: true, reason: null });
  });

  it("rejects a password that is in the bundled common-password list", () => {
    const common = COMMON_PASSWORDS[0];
    expect(common.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
    const result = validatePassword(common);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("too-common");
  });

  it("is case-insensitive when checking the common-password list", () => {
    const common = COMMON_PASSWORDS[0];
    const mixed = common.toUpperCase();
    const result = validatePassword(mixed);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("too-common");
  });

  it("describePasswordReason produces user-facing text for each reason", () => {
    expect(describePasswordReason("too-short")).toMatch(/at least/i);
    expect(describePasswordReason("too-long")).toMatch(/characters or fewer/i);
    expect(describePasswordReason("too-common")).toMatch(/too common/i);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. AuthContext flows
// ─────────────────────────────────────────────────────────────────────────────

function wrapper({ children }: { children: React.ReactNode }) {
  return React.createElement(AuthProvider, null, children);
}

beforeEach(() => {
  authMock.signIn.mockReset();
  authMock.signIn.mockResolvedValue({ signingIn: true });
  authMock.signOut.mockReset();
  authMock.useQuery.mockReset();
  authMock.useQuery.mockReturnValue(null);
  authMock.useMutation.mockReset();
  authMock.useMutation.mockReturnValue(vi.fn(async () => "user_id"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("AuthContext — isLegacyVerveqEmail", () => {
  it("flags @verveq.local emails case-insensitively", () => {
    expect(isLegacyVerveqEmail("Alice@VerveQ.Local")).toBe(true);
    expect(isLegacyVerveqEmail("alice@verveq.local")).toBe(true);
    expect(isLegacyVerveqEmail("alice@example.com")).toBe(false);
  });

  it("normalizeEmail trims and lowercases", () => {
    expect(normalizeEmail("  Alice@EXAMPLE.com ")).toBe("alice@example.com");
  });
});

describe("AuthContext session classification", () => {
  it("treats Convex anonymous users as guests even before isGuest is patched", () => {
    authMock.useQuery.mockReturnValue({
      _id: "anon_user",
      username: "guest_123",
      isAnonymous: true,
      totalGames: 0,
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.isGuest).toBe(true);
    expect(result.current.user?.isGuest).toBe(true);
  });
});

describe("AuthContext.signUp", () => {
  it("calls convex signIn with flow=signUp and ensureProfile afterwards", async () => {
    const ensureProfile = vi.fn(async (_args?: Record<string, unknown>) => "user_id");
    authMock.useMutation.mockReturnValue(ensureProfile);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await result.current.signUp(
        "alice@example.com",
        "Zq7$mnPkL9#r",
        "alice_the_striker",
        "Alice",
      );
    });

    expect(authMock.signIn).toHaveBeenCalledTimes(1);
    expect(authMock.signIn.mock.calls[0][0]).toBe("password");
    const params = authMock.signIn.mock.calls[0][1] as Record<string, unknown>;
    expect(params.flow).toBe("signUp");
    expect(params.email).toBe("alice@example.com");
    expect(params.password).toBe("Zq7$mnPkL9#r");
    expect(params.displayName).toBe("Alice");

    expect(ensureProfile).toHaveBeenCalledWith({
      username: "alice_the_striker",
      displayName: "Alice",
      isGuest: false,
    });
  });

  it("throws AuthError(weak_password) when password is too short", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.signUp("alice@example.com", "shortpw", "alice", "Alice"),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "weak_password",
    });
    expect(authMock.signIn).not.toHaveBeenCalled();
  });

  it("throws AuthError(weak_password) when password is in the common list", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    const common = COMMON_PASSWORDS[0];
    await expect(
      result.current.signUp("alice@example.com", common, "alice", "Alice"),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "weak_password",
    });
    expect(authMock.signIn).not.toHaveBeenCalled();
  });

  it("rejects legacy @verveq.local emails as defense-in-depth on signUp", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.signUp("alice@verveq.local", "Zq7$mnPkL9#r", "alice", "Alice"),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "legacy_email",
    });
    expect(authMock.signIn).not.toHaveBeenCalled();
  });

  it("rejects malformed emails", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.signUp("not-an-email", "Zq7$mnPkL9#r", "alice"),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "invalid_email",
    });
    expect(authMock.signIn).not.toHaveBeenCalled();
  });

  it("maps a Convex 'Invalid password' error into AuthError(weak_password)", async () => {
    authMock.signIn.mockRejectedValueOnce(new Error("Invalid password"));
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.signUp("alice@example.com", "Zq7$mnPkL9#r", "alice"),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "weak_password",
    });
  });

  it("throws AuthError(invalid_username) when username is malformed", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.signUp("alice@example.com", "Zq7$mnPkL9#r", "ab"),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "invalid_username",
    });
    expect(authMock.signIn).not.toHaveBeenCalled();
  });

  it.each([
    ["taken", "username_taken"],
    ["not_allowed", "username_not_allowed"],
  ])("a name that is %s makes no account", async (state, code) => {
    authMock.query.mockResolvedValueOnce(state);
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(result.current.signUp("alice@example.com", "Zq7$mnPkL9#r", "darkhouse13")).rejects.toMatchObject({ code });
    expect(authMock.signIn).not.toHaveBeenCalled();
  });

  it("puts the account on the guest who asks for it, so the streak stays", async () => {
    authMock.useQuery.mockReturnValue({ _id: "anon_1", isAnonymous: true });
    const mutate = vi.fn(async (..._args: unknown[]) => "ok");
    authMock.useMutation.mockReturnValue(mutate as never);
    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await result.current.signUp("Alice@example.com", "Zq7$mnPkL9#r", "alice");
    });
    expect(mutate).toHaveBeenCalledWith({ username: "alice", email: "alice@example.com", password: "Zq7$mnPkL9#r", displayName: undefined });
    expect(authMock.signIn).not.toHaveBeenCalled();
    authMock.useQuery.mockReturnValue(null);
  });

  it("an email that is refused points to signing in, without saying it exists", async () => {
    authMock.signIn.mockRejectedValueOnce(new Error("[CONVEX A(auth:signIn)] [Request ID: x] Server Error"));
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(result.current.signUp("alice@example.com", "Zq7$mnPkL9#r", "alice")).rejects.toMatchObject({ code: "signup_failed" });
  });

  it("maps backend duplicate username rejection into AuthError(username_taken)", async () => {
    const ensureProfile = vi.fn(async () => {
      throw new Error("Username is already taken. Choose another one.");
    });
    authMock.useMutation.mockReturnValue(ensureProfile);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.signUp("alice@example.com", "Zq7$mnPkL9#r", "darkhouse13", "Alice"),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "username_taken",
    });
  });

});

describe("AuthContext.signIn", () => {
  it("calls convex signIn with flow=signIn", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await result.current.signIn("alice@example.com", "Zq7$mnPkL9#r");
    });
    const params = authMock.signIn.mock.calls[0][1] as Record<string, unknown>;
    expect(params.flow).toBe("signIn");
    expect(params.email).toBe("alice@example.com");
  });

  // docs/OPEN_BUGS.md #10: a guest → account sign-in must restart the auth
  // layer, or the live connection keeps the guest's token until a reload.
  it("restarts the auth layer after a successful sign-in, and only then", async () => {
    const onAccountSwitch = vi.fn();
    const switchWrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        AccountSwitchContext.Provider,
        { value: onAccountSwitch },
        React.createElement(AuthProvider, null, children),
      );
    const { result } = renderHook(() => useAuth(), { wrapper: switchWrapper });
    authMock.signIn.mockRejectedValueOnce(new Error("Invalid credentials"));
    await expect(result.current.signIn("alice@example.com", "Zq7$mnPkL9#r")).rejects.toBeTruthy();
    expect(onAccountSwitch).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.signIn("alice@example.com", "Zq7$mnPkL9#r");
    });
    expect(onAccountSwitch).toHaveBeenCalledTimes(1);
  });

  it("maps Convex 'Invalid credentials' into AuthError(invalid_credentials)", async () => {
    authMock.signIn.mockRejectedValueOnce(new Error("Invalid credentials"));
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.signIn("alice@example.com", "Zq7$mnPkL9#r"),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "invalid_credentials",
    });
  });

  it("rejects legacy @verveq.local emails at signIn", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.signIn("alice@verveq.local", "Zq7$mnPkL9#r"),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "legacy_email",
    });
    expect(authMock.signIn).not.toHaveBeenCalled();
  });
});

describe("AuthContext.startAnonymousSession", () => {
  it("gets an IP permit before calling Convex anonymous sign-in", async () => {
    vi.stubEnv("VITE_CONVEX_SITE_URL", "https://unit-test.convex.site");
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ permitToken: "permit_123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.startAnonymousSession();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://unit-test.convex.site/anonymous-onboarding/ip-permit",
      expect.objectContaining({ method: "POST" }),
    );
    expect(authMock.signIn).toHaveBeenCalledWith("anonymous", {
      anonymousOnboardingIpPermit: "permit_123",
    });
  });
});

describe("AuthContext.requestPasswordReset", () => {
  it("calls convex signIn with flow=reset and no password", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await result.current.requestPasswordReset("alice@example.com");
    });
    const params = authMock.signIn.mock.calls[0][1] as Record<string, unknown>;
    expect(params.flow).toBe("reset");
    expect(params).not.toHaveProperty("password");
    expect(params.email).toBe("alice@example.com");
  });

  it("rejects malformed email without calling signIn", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.requestPasswordReset("nope"),
    ).rejects.toMatchObject({ code: "invalid_email" });
    expect(authMock.signIn).not.toHaveBeenCalled();
  });

  // Production Convex redacts a plain Error's message to a bare "Server Error"
  // before it reaches the browser, so an unknown email (Convex Auth throws
  // `InvalidAccountId`) is indistinguishable from any other opaque failure.
  // Resolving keeps the reset form from confirming which emails are
  // registered — LoginScreen's neutral toast covers both cases.
  it("resolves silently when the account does not exist (prod, redacted)", async () => {
    authMock.signIn.mockRejectedValueOnce(
      new Error(
        "[CONVEX A(auth:signIn)] [Request ID: 9ac79f4673483ca7] Server Error\n  Called by client",
      ),
    );
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.requestPasswordReset("ghost@example.com"),
    ).resolves.toBeUndefined();
  });

  it("resolves silently when the account does not exist (dev, legible)", async () => {
    authMock.signIn.mockRejectedValueOnce(
      new Error(
        "[CONVEX A(auth:signIn)] [Request ID: abc] Server Error\nUncaught Error: InvalidAccountId\n    at retrieveAccount (../../node_modules/@convex-dev/auth/src/server/implementation/index.ts:602:9)\n  Called by client",
      ),
    );
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.requestPasswordReset("ghost@example.com"),
    ).resolves.toBeUndefined();
  });

  // A genuine send failure is a ConvexError; its `data` survives redaction and
  // must still reach the user rather than being swallowed as a silent success.
  it("surfaces a real send failure as reset_unavailable with friendly copy", async () => {
    const convexError = Object.assign(
      new Error("[CONVEX A(auth:signIn)] [Request ID: def] Server Error"),
      { data: { code: "reset_unavailable" } },
    );
    authMock.signIn.mockRejectedValueOnce(convexError);
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.requestPasswordReset("alice@example.com"),
    ).rejects.toMatchObject({
      code: "reset_unavailable",
      message: "Couldn’t send your reset code right now. Try again in a moment.",
    });
  });
});

// The reported bug: a raw "[CONVEX A(auth:signIn)] … Server Error" string was
// rendered inline by LoginScreen. AuthError.message is shown verbatim, so no
// flow may ever put transport noise into it.
describe("AuthError never carries raw Convex transport noise", () => {
  const RAW =
    "[CONVEX A(auth:signIn)] [Request ID: 9ac79f4673483ca7] Server Error\n  Called by client";

  it("maps an opaque signIn failure to safe copy", async () => {
    authMock.signIn.mockRejectedValueOnce(new Error(RAW));
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.signIn("alice@example.com", "Zq7$mnPkL9#r"),
    ).rejects.toMatchObject({
      code: "invalid_credentials",
      message: "That email and password combination does not match any account.",
    });
  });

  it("maps an opaque confirmPasswordReset failure to safe copy", async () => {
    authMock.signIn.mockRejectedValueOnce(new Error(RAW));
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.confirmPasswordReset(
        "alice@example.com",
        "123456",
        "Zq7$mnPkL9#r",
      ),
    ).rejects.toMatchObject({ code: "invalid_code" });
  });

  it.each([
    ["opaque server error", RAW],
    ["unrecognised server text", "[CONVEX A(auth:signIn)] Uncaught Error: kaboom internal detail"],
  ])("never leaks %s into AuthError.message", async (_label, raw) => {
    authMock.signIn.mockRejectedValueOnce(new Error(raw));
    const { result } = renderHook(() => useAuth(), { wrapper });
    const err = await result.current
      .signIn("alice@example.com", "Zq7$mnPkL9#r")
      .catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    for (const noise of ["[CONVEX", "Request ID", "Server Error", "Called by client", "kaboom"]) {
      expect((err as Error).message).not.toContain(noise);
    }
  });

  // A server message is only a routing signal: matching one of the recognised
  // phrases must not license passing the rest of that message through, or a
  // recognised phrase becomes a carrier for whatever internal detail trails it.
  it.each([
    ["username must", "invalid_username"],
    ["too many", "rate_limited"],
    ["password must be", "weak_password"],
    ["too common", "weak_password"],
    ["invalid password", "weak_password"],
  ])(
    "matches %s for routing but answers with curated copy",
    async (phrase, expectedCode) => {
      authMock.signIn.mockRejectedValueOnce(
        new Error(
          `[CONVEX A(auth:signIn)] [Request ID: xyz] Server Error\nUncaught Error: ${phrase} SECRET_INTERNAL_DETAIL\n  Called by client`,
        ),
      );
      const { result } = renderHook(() => useAuth(), { wrapper });
      const err = (await result.current
        .signIn("alice@example.com", "Zq7$mnPkL9#r")
        .catch((e: Error) => e)) as Error & { code: string };
      expect(err.code).toBe(expectedCode);
      expect(err.message).not.toContain("SECRET_INTERNAL_DETAIL");
      expect(err.message).not.toContain("[CONVEX");
    },
  );
});

describe("AuthContext.confirmPasswordReset", () => {
  it("calls convex signIn with flow=reset-verification and the code+newPassword", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await result.current.confirmPasswordReset(
        "alice@example.com",
        "123456",
        "Zq7$mnPkL9#r",
      );
    });
    const params = authMock.signIn.mock.calls[0][1] as Record<string, unknown>;
    expect(params.flow).toBe("reset-verification");
    expect(params.code).toBe("123456");
    expect(params.newPassword).toBe("Zq7$mnPkL9#r");
    expect(params.email).toBe("alice@example.com");
  });

  it("rejects a weak newPassword before calling convex", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.confirmPasswordReset("alice@example.com", "123456", "short"),
    ).rejects.toMatchObject({ code: "weak_password" });
    expect(authMock.signIn).not.toHaveBeenCalled();
  });

  it("maps Convex 'Invalid code' into AuthError(invalid_code)", async () => {
    authMock.signIn.mockRejectedValueOnce(new Error("Invalid code"));
    const { result } = renderHook(() => useAuth(), { wrapper });
    await expect(
      result.current.confirmPasswordReset(
        "alice@example.com",
        "000000",
        "Zq7$mnPkL9#r",
      ),
    ).rejects.toMatchObject({ code: "invalid_code" });
  });
});

describe("AuthError", () => {
  it("is a named Error subclass with a code property", () => {
    const err = new AuthError("invalid_email", "bad email");
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("AuthError");
    expect(err.code).toBe("invalid_email");
    expect(err.message).toBe("bad email");
  });
});

describe("AuthContext.signOutToGuest", () => {
  it("signs out, then enters a tab-local guest session without profile writes", async () => {
    const ensureProfile = vi.fn(async () => "user_id");
    authMock.useMutation.mockReturnValue(ensureProfile);
    window.sessionStorage.clear();

    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await result.current.signOutToGuest();
    });

    expect(authMock.signOut).toHaveBeenCalledTimes(1);
    expect(authMock.signIn).not.toHaveBeenCalled();
    expect(ensureProfile).not.toHaveBeenCalled();
    expect(result.current.isGuest).toBe(true);
    expect(window.sessionStorage.getItem("verveq_guest_session")).toBe("1");
  });

  it("orders signOut before enabling the local guest session", async () => {
    const order: string[] = [];
    authMock.signOut.mockImplementationOnce(async () => {
      order.push("signOut");
    });
    const originalSetItem = window.sessionStorage.setItem.bind(window.sessionStorage);
    const setItemSpy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation((key: string, value: string) => {
        order.push(`session:${key}`);
        return originalSetItem(key, value);
      });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await result.current.signOutToGuest();
    });

    expect(order).toEqual(["signOut", "session:verveq_guest_session"]);
    setItemSpy.mockRestore();
  });

  it("keeps the original logout() method on the context surface", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(typeof result.current.logout).toBe("function");
    await act(async () => {
      await result.current.logout();
    });
    expect(authMock.signOut).toHaveBeenCalledTimes(1);
  });
});

describe("AuthContext temporary guest policy", () => {
  it("creates a tab-local guest without Convex anonymous sign-in or profile writes", async () => {
    const ensureProfile = vi.fn(async () => "user_id");
    authMock.useMutation.mockReturnValue(ensureProfile);
    window.sessionStorage.clear();

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.loginAsGuest();
    });

    expect(authMock.signIn).not.toHaveBeenCalled();
    expect(ensureProfile).not.toHaveBeenCalled();
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.isGuest).toBe(true);
    expect(result.current.user).toMatchObject({
      _id: "guest_tab",
      username: "",
      displayName: "Guest",
      isGuest: true,
      totalGames: 0,
    });
    expect(window.sessionStorage.getItem("verveq_guest_session")).toBe("1");
  });

  it("clears tab-local guest state before creating a real username account", async () => {
    window.sessionStorage.setItem("verveq_guest_session", "1");
    const ensureProfile = vi.fn(async () => "user_id");
    authMock.useMutation.mockReturnValue(ensureProfile);

    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.isGuest).toBe(true);

    await act(async () => {
      await result.current.signUp("alice@example.com", "Zq7$mnPkL9#r", "alice", "Alice");
    });

    expect(window.sessionStorage.getItem("verveq_guest_session")).toBeNull();
    expect(ensureProfile).toHaveBeenCalledWith({
      username: "alice",
      displayName: "Alice",
      isGuest: false,
    });
  });
});
