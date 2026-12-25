import { SHELL_ROUTES } from "@/lib/shellRoutes";

export function accountChoiceUrl(next: string): string {
  return `${SHELL_ROUTES.account}?next=${encodeURIComponent(next)}`;
}

export function upgradeUrl(next: string): string {
  return `${SHELL_ROUTES.upgrade}?next=${encodeURIComponent(next)}`;
}
