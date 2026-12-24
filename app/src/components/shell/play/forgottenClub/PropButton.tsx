import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * The buttons that are props of the scene: "Shoot" on the ticket, the club
 * slips, the layer that skips a finish. Styled in forgottenClub.css; every
 * other button on the screen is the house Button.
 */
export const PropButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { look?: "go" | "slip" | "plain" | "round" | "layer" }
>(({ look = "go", className, type = "button", ...props }, ref) => (
  <button ref={ref} type={type} className={cn(`fc-${look}`, className)} {...props} />
));
PropButton.displayName = "PropButton";
