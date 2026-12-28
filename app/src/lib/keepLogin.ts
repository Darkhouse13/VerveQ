/**
 * A second copy of the login.
 *
 * Inside Instagram on an iPhone, three of 23 people who opened a second page
 * within minutes were strangers there (PostHog and the login table, December
 * 2026): the server still had their login and was never asked, and PostHog's
 * own entry in the same storage was still there. The login is written once, in
 * the page's first second, and PostHog writes its entry again and again. So the
 * login is written again too, later and under a name of its own.
 *
 * Signing out, or a login the server refuses, forgets the copy (KeepLogin).
 */
const COPY = "verveq_login_copy";
/** Convex Auth's two entries, each followed by the deployment's address. */
const TOKEN = "__convexAuthJWT_";
const REFRESH = "__convexAuthRefreshToken_";

type Login = Record<string, string>;

function savedLogin(): Login | null {
  const login: Login = {};
  let token = false;
  let refresh = false;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !(key.startsWith(TOKEN) || key.startsWith(REFRESH))) continue;
    login[key] = localStorage.getItem(key) ?? "";
    token ||= key.startsWith(TOKEN);
    refresh ||= key.startsWith(REFRESH);
  }
  return token && refresh ? login : null;
}

function writeBack(login: Login): void {
  for (const [key, value] of Object.entries(login)) localStorage.setItem(key, value);
}

/** What this page last saw saved: what is written back should storage lose it all. */
let seen: Login | null = null;

/** Copies the login, or writes it back if it is gone from under a page that is still logged in. True = written back. */
export function keepLogin(): boolean {
  try {
    const login = savedLogin();
    if (!login) {
      if (!seen) return false;
      writeBack(seen);
      return true;
    }
    seen = login;
    const copy = JSON.stringify(login);
    if (localStorage.getItem(COPY) !== copy) localStorage.setItem(COPY, copy);
    return false;
  } catch {
    // Storage is full or shut: the login is where it was.
    return false;
  }
}

export function forgetLogin(): void {
  seen = null;
  try {
    localStorage.removeItem(COPY);
  } catch {
    // Nothing was kept there either.
  }
}

/** Another tab signed out: this one must not undo it. */
export function sawSignOut(e: Pick<StorageEvent, "key" | "newValue">): void {
  if (e.key === null || (e.key.startsWith(TOKEN) && e.newValue === null)) seen = null;
}

/** As the page opens: no login, but a copy of one. True = brought back. */
export function bringBackLogin(): boolean {
  try {
    if (savedLogin()) return false;
    const copy = JSON.parse(localStorage.getItem(COPY) ?? "null") as Login | null;
    if (!copy) return false;
    writeBack(copy);
    return true;
  } catch {
    return false;
  }
}
