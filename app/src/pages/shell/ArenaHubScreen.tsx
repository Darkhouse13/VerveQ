/**
 * `/arena`: play with friends. Open a room and send its code, or type the code
 * a friend sent. The room itself is `/arena/:code` (ArenaPlayScreen), which
 * keeps the code through picking a name.
 *
 * Open to anyone. The others in the room need a name to read: a visitor without
 * one is asked when the room is made (CreateArenaModal) or entered. Asked for at
 * the door, 19 of 64 people left without having seen what it was for.
 */
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ShellLayout } from "@/components/shell/ShellLayout";
import { GAME_PICTURE } from "@/components/shell/home/frontGames";
import { ARENA_CATEGORY_OPTIONS } from "@/lib/arena";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import CreateArenaModal from "@/pages/arena/CreateArenaModal";
import JoinArenaModal from "@/pages/arena/JoinArenaModal";

export default function ArenaHubScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  // From a game's own page: its questions are chosen already.
  const [subject] = useState(() => ARENA_CATEGORY_OPTIONS.find((o) => o.key === new URLSearchParams(location.search).get("subject"))?.key);
  const { t } = useTranslation("shell");
  const [open, setOpen] = useState<"create" | "join" | null>(
    // Sent here by a code that led nowhere (ArenaPlayScreen).
    (location.state as { open?: "create" | "join" } | null)?.open ?? null,
  );
  // Read once: a reload or Back must not open it again.
  useEffect(() => window.history.replaceState({ ...window.history.state, usr: null }, ""), []);
  const enter = (code: string) => {
    setOpen(null);
    navigate(SHELL_ROUTES.arenaPlay(code));
  };

  return (
    <ShellLayout title={t("modes.arena.name")} back onBack={() => navigate(SHELL_ROUTES.home)}>
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-4 py-2" data-testid="arena-hub">
        <img src={GAME_PICTURE.arena} alt="" width={160} height={160} className="mx-auto h-40 w-40 rounded-lg object-cover" />
        <div className="text-center">
          <h2 className="font-heading text-title-sm font-bold">{t("arenaHub.cardTitle")}</h2>
          <p className="mx-auto mt-1 max-w-xs text-body-sm text-muted-foreground">{t("arenaHub.cardBody")}</p>
        </div>
        <Button variant="primary" size="lg" block onClick={() => setOpen("create")}>
          {t("arenaHub.create")}
        </Button>
        <Button variant="secondary" size="lg" block onClick={() => setOpen("join")}>
          {t("arenaHub.join")}
        </Button>
      </div>
      {open === "create" && <CreateArenaModal subject={subject} onClose={() => setOpen(null)} onCreated={enter} />}
      {open === "join" && <JoinArenaModal onClose={() => setOpen(null)} onJoin={enter} />}
    </ShellLayout>
  );
}
