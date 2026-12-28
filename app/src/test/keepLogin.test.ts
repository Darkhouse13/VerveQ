/** The login's second copy (lib/keepLogin.ts): what storage loses comes back, what was signed out does not. */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { LOGIN_LASTS_MS } from "../../convex/lib/loginLife";
import { bringBackLogin, forgetLogin, keepLogin, sawSignOut } from "@/lib/keepLogin";

const JWT = "__convexAuthJWT_httpsdeployment";
const REFRESH = "__convexAuthRefreshToken_httpsdeployment";
const login = (n: number) => {
  localStorage.setItem(JWT, `jwt${n}`);
  localStorage.setItem(REFRESH, `refresh${n}`);
};
const lose = () => {
  localStorage.removeItem(JWT);
  localStorage.removeItem(REFRESH);
};

describe("the login's second copy", () => {
  beforeEach(() => {
    forgetLogin();
    localStorage.clear();
  });

  it("brings the login back as the next page opens", () => {
    login(1);
    expect(keepLogin()).toBe(false);
    lose();
    expect(bringBackLogin()).toBe(true);
    expect(localStorage.getItem(JWT)).toBe("jwt1");
    expect(localStorage.getItem(REFRESH)).toBe("refresh1");
    expect(bringBackLogin()).toBe(false);
  });

  it("copies the newest login, a guest's or an account's", () => {
    login(1);
    keepLogin();
    login(2);
    keepLogin();
    lose();
    bringBackLogin();
    expect(localStorage.getItem(REFRESH)).toBe("refresh2");
  });

  it("writes back a login gone from under a page that is still logged in, even with the copy", () => {
    login(1);
    keepLogin();
    localStorage.clear();
    expect(keepLogin()).toBe(true);
    expect(localStorage.getItem(JWT)).toBe("jwt1");
    expect(keepLogin()).toBe(false);
  });

  it("leaves a signed-out browser signed out", () => {
    login(1);
    keepLogin();
    lose();
    forgetLogin();
    expect(keepLogin()).toBe(false);
    expect(bringBackLogin()).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it("does not undo a sign-out in another tab", () => {
    login(1);
    keepLogin();
    lose();
    sawSignOut({ key: JWT, newValue: null });
    expect(keepLogin()).toBe(false);
    expect(localStorage.getItem(JWT)).toBeNull();
  });

  it("never touches a login that is there, nor half of one", () => {
    login(1);
    keepLogin();
    login(2);
    expect(bringBackLogin()).toBe(false);
    expect(localStorage.getItem(JWT)).toBe("jwt2");
    forgetLogin();
    localStorage.removeItem(REFRESH);
    expect(keepLogin()).toBe(false);
    expect(localStorage.getItem("verveq_login_copy")).toBeNull();
  });

  it("does nothing for a copy that cannot be read", () => {
    localStorage.setItem("verveq_login_copy", "{half");
    expect(bringBackLogin()).toBe(false);
  });
});

it("a login lasts a year, not the library's 30 days", () => {
  expect(LOGIN_LASTS_MS).toBe(365 * 24 * 60 * 60 * 1000);
  const auth = readFileSync("convex/auth.ts", "utf8");
  expect(auth).toContain("session: { totalDurationMs: LOGIN_LASTS_MS, inactiveDurationMs: LOGIN_LASTS_MS }");
});
