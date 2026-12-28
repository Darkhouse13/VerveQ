import type { TFunction } from "i18next";

/** "Goalkeeper" in the player's language; the player table has a few men as "Forward". */
export const positionName = (position: string, t: TFunction<"play">): string =>
  t(`grid.position.${position === "Forward" ? "Attacker" : position}`, { defaultValue: position });
