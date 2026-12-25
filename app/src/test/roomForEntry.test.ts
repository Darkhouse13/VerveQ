/** The room fetched while the page opens must be the one the game's own gate then waits for. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { ROOMS } from "@/lib/inkEntry";

const app = readFileSync(resolve(__dirname, "../App.tsx"), "utf8");
const routes = [...app.matchAll(/path="([^"]+)" element=\{(.*)\} \/>/g)].flatMap(([, path, element]) => {
  const game = /<AtticGate game="(\w+)">/.exec(element)?.[1];
  return game ? [[path.replace(":code", "ABCD"), game] as const] : [];
});

it("covers every route with a room, with the same scene", () => {
  expect(routes.length).toBeGreaterThanOrEqual(10);
  for (const [path, game] of routes) expect([path, ROOMS.find(([re]) => re.test(path))?.[1]]).toEqual([path, game]);
});

it("fetches no room for pages without one", () => {
  for (const path of ["/", "/home", "/settings", "/leaderboards", "/career-path/guess", "/profile"]) {
    expect([path, ROOMS.some(([re]) => re.test(path))]).toEqual([path, false]);
  }
});
