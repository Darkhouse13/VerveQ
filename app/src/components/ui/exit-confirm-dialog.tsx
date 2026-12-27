import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./dialog";

/** "Leave the game?": the second step of ExitButton (ui/icon-button), which loads it. */
export default function ExitConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  again,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  again?: { label: string; onAgain: () => void };
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {/* Staying is the lime key and comes first; leaving is one plain tap below. */}
        <div className="flex flex-col gap-3">
          <Button size="lg" onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          {again && (
            <Button
              variant="secondary"
              data-testid="exit-again"
              onClick={() => {
                onOpenChange(false);
                again.onAgain();
              }}
            >
              {again.label}
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
