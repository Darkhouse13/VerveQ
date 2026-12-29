/**
 * Bridges the static SEO layer (app/seo/build.mjs) and the SPA. Mounted once
 * inside the Router. Renders nothing.
 *
 * - Shows the server-rendered `#seo` block only while the location is the page
 *   it belongs to: a Play tap navigates into the game client-side, the block
 *   hides, and Back brings it back without a reload.
 * - Routes `a[data-spa]` launch links through the router so the game opens with
 *   no page load (the bundle is already here).
 * - Starts the curiosity funnel on a static page's first render.
 */
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { isOnStaticPage, isSeoPath, staticSeoPath } from "@/lib/seoPages";
import { startSeoFunnel } from "@/lib/seoFunnel";
import NotFound from "@/pages/NotFound";

/** The address this document was loaded at. */
const LANDED_ON = typeof window === "undefined" ? "" : window.location.pathname;

export function SeoPageHost() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { accountState } = useAuth();

  // Visibility of the static block.
  useEffect(() => {
    const el = document.getElementById("seo");
    if (!el) return;
    // The sign-in form lives at the home address: the English home text is not its small print.
    const visible = isOnStaticPage(pathname) && !new URLSearchParams(search).has("mode");
    el.style.display = visible ? "" : "none";
    // The app's display face for titles stays off the reading pages (index.css).
    document.documentElement.classList.toggle("seo-static-page", visible && staticSeoPath() !== "/");
  }, [pathname, search]);

  // Client-side launch links.
  useEffect(() => {
    if (!staticSeoPath()) return;
    const onClick = (ev: MouseEvent) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      const link = (ev.target as Element | null)?.closest?.("a[data-spa]") as HTMLAnchorElement | null;
      if (!link) return;
      const href = link.getAttribute("href");
      if (!href || !href.startsWith("/")) return;
      ev.preventDefault();
      // An incoming ?ref= (e.g. daily_share from a shared result card) wins
      // over the page's own seo_* tag, so attribution survives the hop.
      const target = new URL(href, window.location.origin);
      const incoming = new URLSearchParams(window.location.search).get("ref");
      if (incoming && /^[a-z0-9_-]{1,32}$/i.test(incoming)) target.searchParams.set("ref", incoming);
      // The clubs of the page, or of the last box looked up in its finder.
      if (link.dataset.with) target.searchParams.set("with", link.dataset.with);
      navigate(`${target.pathname}${target.search}`);
      window.scrollTo(0, 0);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [navigate]);

  // The finder on the grid answer pages.
  useEffect(() => {
    const form = document.querySelector<HTMLFormElement>("#seo .seo-find");
    if (!form) return;
    let stop: (() => void) | null = null;
    let gone = false;
    void import("@/lib/boxFinder").then((m) => {
      if (!gone) stop = m.startBoxFinder(form);
    }).catch(() => {}); // without it the form leads to the finder's own page
    return () => {
      gone = true;
      stop?.();
    };
  }, []);

  // Funnel: once, on the static page itself, after auth has settled.
  useEffect(() => {
    if (accountState === "loading") return;
    if (!isSeoPath(pathname) || !isOnStaticPage(pathname)) return;
    startSeoFunnel(pathname, accountState !== "loggedOut");
  }, [accountState, pathname]);

  return null;
}

/**
 * Route element for the static layer's paths. On the page whose HTML is in
 * this document there is nothing to render. Reached client-side from anywhere
 * else (an in-app link), the HTML isn't here, so load it for real.
 */
export function SeoRouteOutlet() {
  const { pathname, search } = useLocation();
  const onPage = isOnStaticPage(pathname);
  // This document was asked for at this very address and holds no page: there
  // is none. Loading it again would give the same answer, without end.
  const nowhere = !onPage && pathname === LANDED_ON;
  useEffect(() => {
    if (!onPage && !nowhere) window.location.assign(`${pathname}${search}`);
  }, [onPage, nowhere, pathname, search]);
  return nowhere ? <NotFound /> : null;
}
