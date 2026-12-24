import { useTranslation } from "react-i18next";
import { titleIndex } from "../../../../../convex/lib/forgottenClub";

/** The title a day's score wins, in the player's language. */
export function useRankName(score: number): string {
  const { t } = useTranslation("play");
  return [
    t("forgottenClub.rank.0"),
    t("forgottenClub.rank.1"),
    t("forgottenClub.rank.2"),
    t("forgottenClub.rank.3"),
    t("forgottenClub.rank.4"),
  ][titleIndex(score)];
}
