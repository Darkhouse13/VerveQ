/** "Create an account" in front of a ranked mode. Lazy: a daily never shows it, and it brings the whole shell frame. */
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Lock } from "lucide-react";
import { NeoCard } from "@/components/neo/NeoCard";
import { NeoButton } from "@/components/neo/NeoButton";
import { Button } from "@/components/ui/button";
import { ShellLayout } from "@/components/shell/ShellLayout";
import { SHELL_ROUTES } from "@/lib/shellRoutes";
import { accountChoiceUrl, upgradeUrl } from "@/lib/accountUrls";
import { freeAlternative } from "@/lib/freeAlternative";
import type { AccountState } from "@/contexts/AuthContext";

export default function FullAccountGate({
  next,
  state,
}: {
  next: string;
  state: AccountState;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  // A guest (a name, no password) creates an account in place and keeps
  // everything. Anyone else goes through the chooser first.
  const canUpgrade = state === "usernameOnly";
  const alternative = freeAlternative(next);

  return (
    <ShellLayout hideNav center back onBack={() => navigate(SHELL_ROUTES.home)}>
      <div className="w-full max-w-sm mx-auto">
        <NeoCard shadow="lg" className="p-6 text-center">
          <div className="neo-border rounded-lg bg-muted w-fit p-3 mx-auto mb-4">
            <Lock size={28} strokeWidth={2.5} />
          </div>
          <h1 className="text-title font-heading font-bold mb-2">
            {alternative ? t("gate.title") : t("gate.titleOther")}
          </h1>
          <p className="text-body-sm text-muted-foreground mb-5">
            {canUpgrade ? t("gate.bodyUpgrade") : t("gate.bodyCreate")}
          </p>
          <NeoButton
            variant="primary"
            size="full"
            onClick={() => navigate(canUpgrade ? upgradeUrl(next) : accountChoiceUrl(next))}
          >
            {t("gate.cta")}
          </NeoButton>
          {alternative && (
            <NeoButton
              variant="secondary"
              size="full"
              className="mt-3"
              onClick={() => navigate(alternative.to)}
              data-testid="gate-free-alternative"
            >
              {alternative.key === "altDaily" ? t("gate.altDaily") : t("gate.altSurvival")}
            </NeoButton>
          )}
          <p className="text-body-sm text-muted-foreground font-heading mt-3">
            <Button variant="link" onClick={() => navigate(SHELL_ROUTES.home)}>
              {t("gate.later")}
            </Button>
          </p>
        </NeoCard>
      </div>
    </ShellLayout>
  );
}
