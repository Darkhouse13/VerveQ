/**
 * What the page itself starts before the app's code is there. vite.config.ts
 * writes these into the head of index.html, so this file is read by Node too:
 * relative imports, and no `import.meta.env`.
 */
import { DAILY } from "./dailyPaths";

type Env = { VITE_CONVEX_SITE_URL?: string; VITE_CONVEX_URL?: string; VITE_ANONYMOUS_FIRST_ENABLED?: string };

export function convexSiteUrl(env: { VITE_CONVEX_SITE_URL?: string; VITE_CONVEX_URL?: string }): string {
  const configured = env.VITE_CONVEX_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const convexUrl = env.VITE_CONVEX_URL?.trim();
  if (!convexUrl) {
    throw new Error("VITE_CONVEX_URL is not configured.");
  }
  if (convexUrl.includes(".convex.cloud")) {
    return convexUrl.replace(".convex.cloud", ".convex.site").replace(/\/$/, "");
  }
  return convexUrl.replace(/\/$/, "");
}

/**
 * The script in the page's head (vite.config.ts): on a daily, a browser without
 * a session asks for its permit while the app is still downloading.
 */
export const bootScript = (siteUrl: string): string =>
  `(function(){try{if(!${DAILY}.test(location.pathname))return;` +
  `for(var i=0;i<localStorage.length;i++)if(localStorage.key(i).indexOf("__convexAuthJWT")===0)return;` +
  `window.__vqPermit={at:Date.now(),token:fetch(${JSON.stringify(`${siteUrl}/anonymous-onboarding/ip-permit`)},{method:"POST"})` +
  `.then(function(r){return r.ok?r.json():null}).then(function(b){return b&&b.permitToken||null}).catch(function(){return null})}}catch(e){}})()`;

/** The server's connection opens with the page: the app needs it a second later. */
export function bootTags(env: Env) {
  const server = env.VITE_CONVEX_URL?.trim();
  if (!server) return [];
  return [
    { tag: "link", attrs: { rel: "preconnect", href: new URL(server).origin, crossorigin: "" }, injectTo: "head-prepend" as const },
    ...(env.VITE_ANONYMOUS_FIRST_ENABLED === "true"
      ? [{ tag: "script", children: bootScript(convexSiteUrl(env)), injectTo: "head" as const }]
      : []),
  ];
}
