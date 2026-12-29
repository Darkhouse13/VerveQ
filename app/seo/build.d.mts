/** Types for seo/build.mjs, imported by vite.config.ts. */
export function generate(options: {
  distDir: string;
  refreshSnapshot?: boolean;
  log?: (message: string) => void;
}): Promise<{ pages: Array<{ path: string }>; source: string }>;

/** Throws when one of these lazy modules would load the 3D engine with it. */
export function checkNoCircles(manifest: Record<string, { file: string; imports?: string[] }> | null): void;
export function checkFirstLoad(
  manifest: Record<string, { file: string; isEntry?: boolean; imports?: string[]; dynamicImports?: string[] }> | null,
  screens: string[],
): void;
export function initialsExamples(many?: number): { initials: string; count: number; players: string[] }[];
