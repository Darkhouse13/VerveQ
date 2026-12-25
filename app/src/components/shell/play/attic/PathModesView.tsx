/** Career Path's two ways to play, as two solid keys under the moon. */
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useStage } from "./stage";

export function PathModesView({ onClassic, onLadder }: { onClassic: () => void; onLadder: () => void }) {
  const { t } = useTranslation("play");
  const stage = useStage({ show: (m) => m.show && { box: m.show } });
  useEffect(() => {
    stage.current?.tell("deal", { i: 0 });
  }, [stage]);
  const mode = (id: "classic" | "ladder", onPick: () => void) => (
    <button
      type="button"
      className="at-mode"
      data-pad="key"
      data-c="paper"
      onClick={(e) => {
        stage.current?.press(e.currentTarget);
        onPick();
      }}
      data-testid={`career-path-mode-${id}`}
    >
      <b>{t(`careerPath.${id}ModeTitle`)}</b>
      <span>{t(`careerPath.${id}ModeDescription`)}</span>
      <em>{t(`careerPath.${id}ModeMeta`)}</em>
    </button>
  );
  return (
    <div className="at-deck">
      <h2 className="at-hq">{t("careerPath.chooseModeTitle")}</h2>
      {mode("classic", onClassic)}
      {mode("ladder", onLadder)}
    </div>
  );
}
