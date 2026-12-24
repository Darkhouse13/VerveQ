import { LayoutGrid, User, type LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import { CatFace } from "@/components/shell/home/CatFace";
import { SHELL_ROUTES } from "@/lib/shellRoutes";

export type ShellTabKey = "play" | "games" | "profile";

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
  icon: ComponentType<{ size?: number; strokeWidth?: number }> | LucideIcon;
}

/**
 * Play · More games · Profile, the same three as on the home page
 * (components/shell/home). More games is a place on that page, so no path of
 * its own ever lights it.
 */
export const SHELL_TABS: readonly ShellTab[] = [
  { key: "play", path: SHELL_ROUTES.play, match: [SHELL_ROUTES.play], exact: true, labelKey: "nav.play", icon: CatFace },
  { key: "games", path: SHELL_ROUTES.moreGames, match: [], labelKey: "nav.games", icon: LayoutGrid },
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
