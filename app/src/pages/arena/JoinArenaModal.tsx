import { useState } from "react";
import { useTranslation } from "react-i18next";

import { NeoButton } from "@/components/neo/NeoButton";
import { NeoInput } from "@/components/neo/NeoInput";
import { FullscreenFlow } from "@/components/ui/fullscreen-flow";
import { normalizeArenaCode } from "@/lib/arena";

export default function JoinArenaModal({
  onClose,
  onJoin,
}: {
  onClose: () => void;
  onJoin: (code: string) => void;
}) {
  const { t } = useTranslation("screens");
  const [code, setCode] = useState("");
  const [short, setShort] = useState(false);
  const trimmed = normalizeArenaCode(code);
  const canSubmit = trimmed.length >= 4;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return setShort(true);
    onJoin(trimmed);
  };

  return (
    <FullscreenFlow
      onClose={onClose}
      title={t("joinArena.title")}
      closeLabel={t("joinArena.closeAria")}
    >
      <form className="px-5 py-4 flex-1 space-y-4" onSubmit={handleSubmit}>
        <p className="text-meta text-muted-foreground">
          {t("joinArena.instructions")}
        </p>

        <NeoInput
          autoFocus
          autoCapitalize="characters"
          autoComplete="off"
          inputMode="text"
          // No example code: two friends took it for one to make up, agreed on
          // BBBB44 and both landed on "no room" (24 December 2026).
          placeholder={t("joinArena.placeholder")}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setShort(false);
          }}
          aria-label={t("joinArena.placeholder")}
          aria-invalid={short || undefined}
          className="tracking-code uppercase text-center text-title-sm font-heading"
          maxLength={128}
        />

        {short && (
          <p role="alert" className="text-center text-body-sm font-bold text-destructive">
            {t("joinArena.short")}
          </p>
        )}

        <NeoButton
          type="submit"
          variant="primary"
          size="full"
        >
          {t("joinArena.joinButton")}
        </NeoButton>
      </form>
    </FullscreenFlow>
  );
}
