import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The server's lists of players and answers stay on the server. A page that
 * reads one small constant from a file that also imports such a list makes
 * every visitor download it: "next today" did that with Missing Letters' 75 KB
 * (26 to 27 December 2026), and every game waited for it.
 */
const APP = path.resolve(__dirname, "../..");
const CONVEX = path.join(APP, "convex") + path.sep;

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const f = path.join(dir, name);
    if (statSync(f).isDirectory()) return name === "test" ? [] : files(f);
    return /\.tsx?$/.test(name) && !/\.(test|spec)\./.test(name) ? [f] : [];
  });

/** What a file really loads: type-only imports are gone once it is built. */
function loads(file: string): string[] {
  const code = readFileSync(file, "utf8");
  const found: string[] = [];
  for (const m of code.matchAll(/^(?:import|export)\s+(?!type\b)([^;"']*?)\s*from\s*["']([^"']+)["']/gm)) {
    const names = /^\{([\s\S]*)\}$/.exec(m[1].trim())?.[1].split(",").map((n) => n.trim()).filter(Boolean);
    if (names?.length && names.every((n) => n.startsWith("type "))) continue;
    found.push(m[2]);
  }
  for (const m of code.matchAll(/^import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/gm)) found.push(m[1] ?? m[2]);
  return found;
}

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? path.join(APP, "src", spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null;
  return [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, path.join(base, "index.ts")].find((f) => existsSync(f) && statSync(f).isFile()) ?? null;
}

describe("what the pages download", () => {
  it("carries none of the server's data files", () => {
    const bad: string[] = [];
    let shared = 0;
    const seen = new Set<string>();
    const follow = (file: string, way: string[]) => {
      for (const spec of loads(file)) {
        const to = resolve(file, spec);
        if (!to?.startsWith(CONVEX) || to.includes(`${path.sep}_generated${path.sep}`)) continue;
        const here = [...way, path.relative(APP, to)];
        if (to.endsWith(".json")) bad.push(here.join(" -> "));
        else if (!seen.has(to)) {
          seen.add(to);
          shared++;
          follow(to, here);
        }
      }
    };
    for (const f of files(path.join(APP, "src"))) follow(f, [path.relative(APP, f)]);
    expect(bad).toEqual([]);
    // It did look: the pages share a handful of small files with the server.
    expect(shared).toBeGreaterThan(5);
  });
});
