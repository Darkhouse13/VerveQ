import type { TFunction } from "i18next";

/**
 * The line under a score, with what there is to beat: "Points · your best: 900".
 * `best` is the player's best before this run; without one (or with a zero) there is nothing to say.
 */
export function withBest(t: TFunction<"play">, caption: string, score: number, best: number | null | undefined): string {
  if (!best) return caption;
  return `${caption} · ${score > best ? t("result.newBest") : t("result.toBeat", { best })}`;
}
