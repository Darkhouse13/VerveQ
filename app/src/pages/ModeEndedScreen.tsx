import { RoomBackdrop } from "@/components/ui/room-backdrop";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/**
 * Closing line for a mode that was retired on 2026-11-27 (the "lighter" plan,
 * research/lighter-2026-11). Old bookmarks, reels and share links land here
 * instead of on Home with no explanation. Remove once those links have died
 * down, together with the mode's code.
 */
export default function ModeEndedScreen({ mode }: { mode: "weekend" | "duels" }) {
  const navigate = useNavigate();
  const { t } = useTranslation("shell");
  return (
    <div className="relative isolate flex min-h-[100dvh] items-center justify-center bg-background px-4" data-testid={`ended-${mode}`}>
      <RoomBackdrop />
      <Card elevation="lifted" padding="lg" className="w-full max-w-md text-center">
        <h1 className="font-heading text-title font-bold">{t(`ended.${mode}.title`)}</h1>
        <p className="mt-2 text-body-sm text-muted-foreground">{t(`ended.${mode}.body`)}</p>
        {mode === "duels" && (
          <Button size="lg" block className="mt-6" onClick={() => navigate("/arena")}>
            {t("ended.duels.cta")}
          </Button>
        )}
        <Button size="lg" block variant={mode === "duels" ? "secondary" : undefined} className={mode === "duels" ? "mt-3" : "mt-6"} onClick={() => navigate("/home")}>
          {t("ended.home")}
        </Button>
      </Card>
    </div>
  );
}
