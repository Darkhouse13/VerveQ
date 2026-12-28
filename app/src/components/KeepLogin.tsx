import { useEffect } from "react";
import { useConvexAuth } from "convex/react";
import { track } from "@/lib/analytics";
import { forgetLogin, keepLogin, sawSignOut } from "@/lib/keepLogin";

const EVERY_MS = 5000;

/** Keeps the login's second copy up to date while someone is logged in (lib/keepLogin.ts). Renders nothing. */
export function KeepLogin() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  useEffect(() => {
    if (!isAuthenticated) {
      if (!isLoading) forgetLogin();
      return;
    }
    let told = false;
    const look = () => {
      if (!keepLogin() || told) return;
      told = true;
      track("login_brought_back", { at: "playing" });
    };
    const every = window.setInterval(look, EVERY_MS);
    window.addEventListener("pagehide", look);
    window.addEventListener("storage", sawSignOut);
    look();
    return () => {
      window.clearInterval(every);
      window.removeEventListener("pagehide", look);
      window.removeEventListener("storage", sawSignOut);
    };
  }, [isLoading, isAuthenticated]);
  return null;
}
