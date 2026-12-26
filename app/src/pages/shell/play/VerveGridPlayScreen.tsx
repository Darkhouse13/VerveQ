/**
 * VerveGrid (solo) on the v2 shell — a bespoke `GridStage` over the EXISTING,
 * untouched `verveGrid` backend. Server-authoritative throughout: the screen
 * holds only a `sessionId` and renders the sanitized view-model from
 * `useVerveGrid`. Flag-gated by the shell (ShellGate) and additive — the live
 * `/verve-grid` route is unaffected.
 */
import { useCallback, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PlayStage } from "@/components/shell/play/PlayStage";
import { GridStage } from "@/components/shell/play/grid/GridStage";
import { ClubPicker } from "@/components/shell/play/attic/ClubPicker";
import { track } from "@/lib/analytics";
import { askForClub, clubSlug, keepClub, keptClub, SKIPS_BEFORE_ASKING } from "@/lib/gridClub";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { useVerveGrid } from "@/hooks/useVerveGrid";
import { parseDifficulty, type Difficulty } from "@/lib/difficulty";
import { TierControl } from "@/components/shell/play/TierControl";

export default function VerveGridPlayScreen() {
  const { t } = useTranslation("play");
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sport = params.get("sport") || "football";
  // Tier lives in the URL; a direct deep link (no param) falls back to easy.
  // The in-screen TierControl writes here, and useVerveGrid keys its auto-start
  // on it, so the URL stays the one place the run's tier is decided.
  const difficulty = parseDifficulty(params.get("difficulty"));

  const pickTier = useCallback(
    (tier: Difficulty) => {
      const nextParams = new URLSearchParams(params);
      nextParams.set("difficulty", tier);
      // replace: Back should leave the mode, not walk the player through every
      // tier they auditioned.
      setParams(nextParams, { replace: true });
    },
    [params, setParams],
  );

  const [club, setClub] = useState(keptClub);
  const [choosing, setChoosing] = useState(false);
  const skips = useRef(0);
  // The list opened by itself in place of a new grid: that grid comes when it closes.
  const owed = useRef(false);
  const vm = useVerveGrid(sport, difficulty, params.get("with"), club && clubSlug(club));
  // Board untouched — no cell locked in yet, so re-tiering is still free.
  const preRun = !vm.gameOver && vm.emptyCount === vm.totalCells;

  const goCompete = () => navigate(SHELL_ROUTES.competeSportGrid(sport));

  if (vm.loading) {
    return (
      <PlayStage mode="grid" title={t("verveGrid.title")} onExit={goCompete} exitLabel={t("grid.quit")}>
        <div className="flex items-center justify-center py-16">
          <p className="font-heading font-bold text-title-sm animate-pulse motion-reduce:animate-none">{t("verveGrid.building")}</p>
        </div>
      </PlayStage>
    );
  }

  if (vm.startupState) {
    return (
      <PlayStage mode="grid" title={t("verveGrid.title")} onExit={goCompete} exitLabel={t("grid.quit")}>
        <div className="flex flex-col items-center justify-center py-10">
          <Card elevation="lifted" padding="lg" className="w-full text-center">
            <p className="font-heading font-bold text-title">
              {vm.startupState === "unsupported"
                ? t("verveGrid.unsupportedTitle")
                : t("verveGrid.startFailedTitle")}
            </p>
            <p className="text-body-sm text-muted-foreground mt-3 leading-relaxed">
              {vm.startupState === "unsupported"
                ? t("verveGrid.unsupportedMessage")
                : t("verveGrid.startFailedMessage")}
            </p>
            <div className="grid grid-cols-1 gap-3 mt-6">
              {vm.startupState === "unsupported" ? (
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate("/difficulty?sport=football&mode=verve-grid")}
                >
                  {t("verveGrid.playFootball")}
                </Button>
              ) : (
                <Button variant="primary" size="lg" onClick={vm.startGame}>
                  {t("verveGrid.tryAgain")}
                </Button>
              )}
              <Button variant="secondary" size="lg" onClick={goCompete}>
                {t("verveGrid.backToCompete")}
              </Button>
            </div>
          </Card>
        </div>
      </PlayStage>
    );
  }

  return (
    <GridStage
      vm={vm}
      onExit={goCompete}
      over={
        preRun && choosing ? (
          <ClubPicker
            club={club}
            onClose={() => {
              setChoosing(false);
              if (owed.current) vm.newGrid();
              owed.current = false;
            }}
            onPick={(next) => {
              setChoosing(false);
              const due = owed.current;
              owed.current = false;
              if (next === club) return void (due && vm.newGrid());
              setClub(next);
              keepClub(next);
              vm.newGrid(next && clubSlug(next));
            }}
          />
        ) : undefined
      }
      /* Pre-run only: once a cell is locked in the tier is fixed for the run
         (the server already dealt this board at that ceiling). */
      header={
        preRun ? (
          <div className="mb-2 flex flex-wrap items-end justify-center gap-2">
            <TierControl value={difficulty} onChange={pickTier} disabled={vm.dealing || vm.submitting} />
            <Button
              variant="secondary"
              size="md"
              className="mb-[3px] px-3"
              onClick={() => setChoosing(true)}
              disabled={vm.dealing || vm.submitting}
              data-testid="grid-club"
            >
              {club ?? t("grid.clubPick")}
              <ChevronDown size={16} aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="md"
              className="mb-[3px] px-3"
              onClick={() => {
                skips.current += 1;
                if (!club && skips.current === SKIPS_BEFORE_ASKING && askForClub()) {
                  track("grid_club_offered", { difficulty });
                  owed.current = true;
                  return setChoosing(true);
                }
                vm.newGrid();
              }}
              disabled={vm.dealing || vm.submitting}
              aria-label={t("grid.newGrid")}
              data-testid="grid-another"
            >
              <RefreshCw size={16} aria-hidden="true" />
              {t("grid.another")}
            </Button>
          </div>
        ) : undefined
      }
    />
  );
}
