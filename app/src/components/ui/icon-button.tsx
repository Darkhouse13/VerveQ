import { Suspense, forwardRef, lazy, useEffect, useState } from "react";
import { cva } from "class-variance-authority";
import { ArrowLeft, LogOut, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { afterFirstPaint } from "@/lib/afterFirstPaint";
import { askOnBack } from "@/lib/backAsks";
import { importWithReload } from "@/lib/lazyWithRetry";

/** Lazy: the overlay kit weighs more than most screens, and few people leave mid-round. */
const loadConfirm = () => import("./exit-confirm-dialog");
const ExitConfirmDialog = lazy(() => importWithReload(loadConfirm));

/**
 * The shell namespace (`SHELL_NS` in @/i18n), named here rather than imported:
 * importing @/i18n initializes i18next as a side effect, and a primitive the
 * whole shell renders must not pull that into every screen's module graph.
 */
const SHELL_NS = "shell";

/**
 * IconButton — a square, icon-only control with a ≥44px hit area.
 * `aria-label` is required: an icon alone names nothing for a screen reader.
 */
const iconButtonVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center rounded-lg transition duration-press disabled:cursor-not-allowed disabled:text-muted-foreground",
  {
    variants: {
      variant: {
        ghost: "border-2 border-transparent bg-transparent text-foreground enabled:hover:bg-muted",
        secondary:
          "neo-border neo-shadow bg-card text-card-foreground enabled:hover:bg-muted enabled:active:translate-y-0.5 enabled:active:neo-shadow-sm disabled:shadow-none",
        primary:
          "key-lime bg-primary text-primary-foreground disabled:bg-muted disabled:shadow-none",
      },
      size: {
        sm: "h-11 w-11 [&_svg]:h-[18px] [&_svg]:w-[18px]",
        md: "h-12 w-12 [&_svg]:h-[22px] [&_svg]:w-[22px]",
      },
    },
    defaultVariants: { variant: "ghost", size: "sm" },
  },
);

type IconButtonVariant = "ghost" | "secondary" | "primary";

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  "aria-label": string;
  variant?: IconButtonVariant;
  size?: "sm" | "md";
}

const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button ref={ref} type={type} className={cn(iconButtonVariants({ variant, size }), className)} {...props} />
  ),
);
IconButton.displayName = "IconButton";

type WrapperProps = Omit<IconButtonProps, "aria-label" | "children"> & { "aria-label"?: string };

/** ← Back. Label defaults to the shell's translated "Back". */
const BackButton = forwardRef<HTMLButtonElement, WrapperProps>(({ "aria-label": label, ...props }, ref) => {
  const { t } = useTranslation(SHELL_NS);
  return (
    <IconButton ref={ref} aria-label={label ?? t("common.back", { defaultValue: "Back" })} {...props}>
      <ArrowLeft aria-hidden="true" />
    </IconButton>
  );
});
BackButton.displayName = "BackButton";

/** ✕ Close. Label defaults to the shell's translated "Close". */
const CloseButton = forwardRef<HTMLButtonElement, WrapperProps>(({ "aria-label": label, ...props }, ref) => {
  const { t } = useTranslation(SHELL_NS);
  return (
    <IconButton ref={ref} aria-label={label ?? t("common.close", { defaultValue: "Close" })} {...props}>
      <X aria-hidden="true" />
    </IconButton>
  );
});
CloseButton.displayName = "CloseButton";

export interface ExitConfirm {
  title: string;
  description?: string;
  /** Defaults to the button's own label. */
  confirmLabel?: string;
  cancelLabel?: string;
  /** A third way, between staying and leaving: the same game again from the start. */
  again?: { label: string; onAgain: () => void };
}

export interface ExitButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children"> {
  onExit: () => void;
  /** Visible label. Defaults to "Exit". */
  label?: string;
  /** Icon before the label. Defaults to a leave arrow. */
  icon?: React.ReactNode;
  /** When set, a confirm dialog opens first and `onExit` runs only on confirm. */
  confirm?: ExitConfirm;
}

/** Leave a game or flow: icon + label, 44px tall, optional confirm step. */
function ExitButton({ onExit, label, icon, confirm, className, ...props }: ExitButtonProps) {
  const { t } = useTranslation(SHELL_NS);
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  const text = label ?? t("common.exit", { defaultValue: "Exit" });
  const confirms = confirm !== undefined;
  useEffect(() => {
    if (confirms) afterFirstPaint(() => void loadConfirm().catch(() => undefined));
  }, [confirms]);
  // The phone's Back button asks the same question.
  useEffect(() => {
    if (!confirms) return;
    return askOnBack(() => {
      setAsked(true);
      setOpen(true);
    });
  }, [confirms]);

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className={cn("px-3", className)}
        onClick={() => {
          if (!confirm) return onExit();
          setAsked(true);
          setOpen(true);
        }}
        {...props}
      >
        {icon ?? <LogOut aria-hidden="true" className="h-[18px] w-[18px]" />}
        {text}
      </Button>
      {confirm && asked && (
        <Suspense fallback={null}>
          <ExitConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title={confirm.title}
            description={confirm.description}
            confirmLabel={confirm.confirmLabel ?? text}
            cancelLabel={confirm.cancelLabel ?? t("common.cancel", { defaultValue: "Cancel" })}
            onConfirm={onExit}
            again={confirm.again}
          />
        </Suspense>
      )}
    </>
  );
}

export { IconButton, BackButton, CloseButton, ExitButton };
