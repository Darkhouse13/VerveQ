import { Gamepad2, User } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SHELL_ROUTES } from "@/lib/shellRoutes";

export type ShellTabKey = "play" | "profile";

export interface ShellTab {
  key: ShellTabKey;
  path: string;
  /**
   * Paths that light the tab: an exact match, or a prefix match on `/…/`
   * (so a tab stays lit across its sub-screens).
   */
  match: string[];
  /** Exact matches only (Play lights on `/home` itself, not its hash targets' sub-paths). */
  exact?: boolean;
  labelKey: string;
  icon: LucideIcon;
}

/**
 * Two tabs since 2026-11-27 (the "lighter" plan): Play · Profile. THE WEEKEND
 * and Ranks are gone. Before that, the four tabs (VerveQ ONE decision 10)
 * were Play · Weekend · Ranks · Profile.
 */
export const SHELL_TABS: readonly ShellTab[] = [
  { key: "play", path: SHELL_ROUTES.play, match: [SHELL_ROUTES.play], exact: true, labelKey: "nav.play", icon: Gamepad2 },
  // Settings opens from Profile, so it keeps the Profile tab lit.
  { key: "profile", path: SHELL_ROUTES.profile, match: [SHELL_ROUTES.profile, SHELL_ROUTES.settings], labelKey: "nav.profile", icon: User },
];

/** The tab a pathname belongs to, or undefined (a non-tab shell screen). */
export function activeTabKey(pathname: string): ShellTabKey | undefined {
  return SHELL_TABS.find((tab) =>
    tab.match.some((m) =>
      tab.exact ? pathname === m : pathname === m || pathname.startsWith(m + "/"),
    ),
  )?.key;
}
