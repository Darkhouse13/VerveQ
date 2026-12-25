/** One line at the top while the phone has no connection: whatever waits, waits for that. */
import { WifiOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useOnline } from "@/hooks/useOnline";

export function OfflineNote() {
  const { t } = useTranslation("shell", { useSuspense: false });
  if (useOnline()) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-toast flex justify-center px-3 pt-[max(0.5rem,env(safe-area-inset-top))]" data-testid="offline-note">
      <p className="flex items-center gap-2 rounded-lg bg-cream px-3 py-2 text-body-sm font-bold text-ink shadow-lg">
        <WifiOff size={16} aria-hidden="true" />
        {t("app.offline")}
      </p>
    </div>
  );
}
