import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";
import { createHash } from "crypto";
import { bootTags } from "./src/lib/bootTags";
import { appPageMatcher, freshPage } from "./src/lib/freshPage";
import { forwardScript } from "./src/lib/bringForward";

// Near-black brand ink: `--ink` / `--background` are `0 0% 7%` in
// src/index.css. Drives the manifest's theme_color and the
// <meta name="theme-color"> in index.html, so the browser chrome reads as the
// frame around the app.
const BRAND_INK = "#0b0d14";

// The shell's actual canvas: since VerveQ ONE decision 1 every route paints
// the ink ground (`:root --background` is `0 0% 7%`), so the splash screen is
// ink too and the handoff from splash to first render is a continuation
// instead of a cream-to-black flash.
const BRAND_CANVAS = BRAND_INK;

// Cache-buster for the icon files (scripts/generatePwaIcons.mjs keeps their
// names; nginx serves PNGs immutable for 30 days). Bump together with the
// `?v=` on the icon links in index.html and public/{terms,privacy}.
const ICON_VERSION = "2";

// Origins the service worker must never intercept, cache, or fallback-route.
// Convex carries every query/mutation/action plus auth; a cached or
// SW-mediated response there breaks real-time sync. PostHog is fire-and-forget
// analytics that must not be replayed from cache. Both are registered as
// explicit NetworkOnly routes rather than left to fall through unmatched, so
// the exclusion is a stated contract in the generated sw.js instead of an
// accident of route ordering.
const CONVEX_URL_PATTERN = /^https:\/\/[^/]+\.convex\.(cloud|site)\//;
const POSTHOG_URL_PATTERN = /^https:\/\/[^/]+\.posthog\.com\//;
// verveq.com/s/d/* is proxied by nginx straight to the Convex .site
// httpAction (deploy/nginx.conf `location ^~ /s/d/`), which serves the OG
// taunt card to crawlers and 302s humans. It must reach the network untouched
// — both as a navigation (denylist) and as a subresource (NetworkOnly).
const SHARE_ROUTE_PATTERN = /^\/s\/d\//;

// ── The static layer ────────────────────────────────────────────────────────
// nginx serves these from disk (`location /` → `try_files $uri $uri/`) and the
// SPA router has no route for any of them. They are NOT SPA paths, so a
// navigation must reach the network; answering one from the saved shell
// hands back app-shell.html and the app renders its own 404.
//
// This is not hypothetical: /games/* shipped missing from the denylist, so a
// first-time visitor (no SW yet) and a crawler got the real SEO landing pages
// while any RETURNING visitor — precisely the population the SW exists for —
// got a 404. A denylist gap fails asymmetrically like this by construction,
// which is why the set below is derived from nginx + public/ rather than from
// the one case that was observed.
//
// /games/* and the public legal pages are real static documents in public/
// and must bypass the SPA fallback. Same for /s/r/:slug (App.tsx:579) — only
// /s/d/ is proxied away from the SPA.
const STATIC_PAGES_PATTERN =
  /^\/(?:games|football-quiz|who-played-for|career-path-quiz|fr|es|pt|about|privacy|terms|delete-account)(?:\/|$)/;
const STATIC_ASSET_DIR_PATTERN = /^\/(?:og|arena-logos|attic)\//;
const WEBMANIFEST_PATTERN = /^\/manifest\.webmanifest$/;
// Mirrors deploy/nginx.conf's `location ~* \.(js|css|png|...)$` rule. Catches
// /sw.js, /workbox-*.js, /vq-logo.png, /placeholder.svg, /pwa-*.png and the
// apple-touch icons in one place instead of enumerating files that change.
// Safe as a blanket rule because no SPA route ends in a file extension.
const STATIC_FILE_EXT_PATTERN =
  /\.(?:js|css|png|jpe?g|gif|ico|svg|webp|woff2?)$/i;

// What sw.js imports to bring people off a version saved before 26 December
// (src/lib/bringForward.ts). Named by its content: nginx keeps .js for a month.
const FORWARD_SCRIPT = forwardScript(STATIC_PAGES_PATTERN);
const FORWARD_FILE = `sw-forward-${createHash("sha256").update(FORWARD_SCRIPT).digest("hex").slice(0, 8)}.js`;

// Source-map upload to Sentry runs only when the deploy host provides the
// full credential set (plus the release SHA the maps belong to). When it
// does: maps are built as 'hidden' (no sourceMappingURL reference in the
// bundle), uploaded tied to the release, then deleted from dist/ so the
// deployed webroot never serves a .map. Without credentials no maps are
// generated at all — either way nothing map-shaped ships.
const SENTRY_UPLOAD_ENABLED = Boolean(
  process.env.SENTRY_AUTH_TOKEN &&
    process.env.SENTRY_ORG &&
    process.env.SENTRY_PROJECT &&
    process.env.VITE_RELEASE_SHA,
);

// ── Static SEO layer ────────────────────────────────────────────────────────
// seo/build.mjs turns the built shell into the indexable pages (/games/*, the
// quiz archive, grid answers, career path quizzes), app-shell.html and the
// sitemap. writeBundle runs after the bundle is on disk and BEFORE
// vite-plugin-pwa's closeBundle, so the precache revisions below are computed
// from the final index.html / app-shell.html.
function seoStaticLayer(): Plugin {
  return {
    name: "verveq-seo-static-layer",
    apply: "build",
    async writeBundle(options) {
      const { generate } = await import("./seo/build.mjs");
      await generate({ distDir: options.dir ?? path.resolve(__dirname, "dist") });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 5173,
    hmr: {
      overlay: false,
    },
  },
  build: {
    // seo/build.mjs reads it to check what each daily loads first.
    manifest: true,
    sourcemap: SENTRY_UPLOAD_ENABLED ? ("hidden" as const) : false,
    rollupOptions: {
      output: {
        // One named chunk for Forgotten Club's engine, so the precache below
        // can leave it out and the bundle test can check nothing else pulls it in.
        // Its data files stay out: Career Path and VerveGrid read the club
        // colours, and would fetch the whole engine for them.
        manualChunks: (id: string) =>
          /\/src\/attic\/[^?]*\.js(\?|$)|\/node_modules\/three\//.test(id) ? "attic-engine" : undefined,
      },
    },
  },
  plugins: [
    react(),
    { name: "verveq-boot-tags", transformIndexHtml: () => bootTags(loadEnv(mode, __dirname)) },
    seoStaticLayer(),
    {
      name: "sw-forward",
      apply: "build",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: FORWARD_FILE, source: FORWARD_SCRIPT });
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      // Registration lives in src/main.tsx via `virtual:pwa-register`, so it
      // ships inside the hashed bundle instead of as a separate unhashed
      // registerSW.js the html would have to reference.
      injectRegister: null,
      includeAssets: ["favicon.svg", "favicon-48x48.png", "apple-touch-icon.png", "robots.txt"],
      manifest: {
        id: "/",
        name: "VerveQ",
        short_name: "VerveQ",
        description:
          "Daily football games. Who's Older, Missing Letters, Career Path and more. Can you beat it?",
        start_url: "/",
        scope: "/",
        display: "standalone",
        lang: "en",
        theme_color: BRAND_INK,
        background_color: BRAND_CANVAS,
        icons: [
          { src: `/pwa-192x192.png?v=${ICON_VERSION}`, sizes: "192x192", type: "image/png", purpose: "any" },
          { src: `/pwa-512x512.png?v=${ICON_VERSION}`, sizes: "512x512", type: "image/png", purpose: "any" },
          {
            src: `/pwa-maskable-512x512.png?v=${ICON_VERSION}`,
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // App shell only. public/arena-logos (291 files, 1.4M) and
        // public/games are demand-loaded artwork — precaching them would pay
        // their whole weight on every install for assets most sessions never
        // request.
        globPatterns: [
          // Not index.html: a saved home page would be served before the new one.
          "app-shell.html",
          "assets/**/*.{js,css,woff2}",
          "favicon.svg",
          "favicon-48x48.png",
          "pwa-*.png",
          "apple-touch-icon*.png",
        ],
        // Forgotten Club's 3D engine (three.js + the attic) and its display
        // face: only that game's players download them.
        globIgnores: ["assets/attic-*", "assets/bowlby-*"],
        cleanupOutdatedCaches: true,
        importScripts: [FORWARD_FILE],
        // No saved page in front of the network (the plugin's default would
        // be index.html): see src/lib/freshPage.ts, the first rule below.
        navigateFallback: null,
        runtimeCaching: [
          {
            // Everything nginx serves from something other than the SPA shell
            // is left out: offline, the app would answer it with its own 404.
            urlPattern: appPageMatcher([
              SHARE_ROUTE_PATTERN,
              STATIC_PAGES_PATTERN,
              STATIC_ASSET_DIR_PATTERN,
              WEBMANIFEST_PATTERN,
              STATIC_FILE_EXT_PATTERN,
              /^\/healthz$/,
              /^\/robots\.txt$/,
              /^\/sitemap\.xml$/,
              /\.map$/,
            ]),
            handler: freshPage,
          },
          // Order matters — Workbox matches routes in registration order, so
          // every pass-through rule is declared before any caching one.
          //
          // Both methods are registered deliberately: Workbox's registerRoute
          // defaults to GET, and Convex's HTTP transport (queries, mutations,
          // actions, auth) is POST — a GET-only rule would leave the calls
          // that matter relying on unmatched-request fall-through instead of
          // a stated exclusion. PostHog's capture endpoint is POST likewise.
          // (The Convex realtime WebSocket needs no rule at all: service
          // workers never see WebSocket handshakes.)
          { urlPattern: CONVEX_URL_PATTERN, handler: "NetworkOnly", method: "GET" },
          { urlPattern: CONVEX_URL_PATTERN, handler: "NetworkOnly", method: "POST" },
          { urlPattern: POSTHOG_URL_PATTERN, handler: "NetworkOnly", method: "GET" },
          { urlPattern: POSTHOG_URL_PATTERN, handler: "NetworkOnly", method: "POST" },
          // The share vanity route is only ever fetched as a navigation or an
          // <img> (card.png), so GET alone covers it.
          { urlPattern: SHARE_ROUTE_PATTERN, handler: "NetworkOnly", method: "GET" },
          {
            // The only fonts the app loads are Google-hosted (index.html
            // <link>), so "precache the fonts" has to be a runtime rule.
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
            handler: "CacheFirst",
            options: {
              cacheName: "verveq-fonts",
              expiration: { maxEntries: 32, maxAgeSeconds: 60 * 60 * 24 * 365 },
              // Font files come back opaque (status 0) from the CDN.
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
    ...(SENTRY_UPLOAD_ENABLED
      ? [
          sentryVitePlugin({
            org: process.env.SENTRY_ORG,
            project: process.env.SENTRY_PROJECT,
            authToken: process.env.SENTRY_AUTH_TOKEN,
            release: { name: process.env.VITE_RELEASE_SHA },
            sourcemaps: {
              filesToDeleteAfterUpload: ["./dist/**/*.map"],
            },
            telemetry: false,
          }),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
