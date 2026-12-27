/** What the 3D asks for is there, and has a name that Cloudflare keeps near the players (it goes by the ending, and leaves out .glb and .json). */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { expect, it } from "vitest";
import sizes from "@/attic/sizes.js";

const FOLDER = "public/attic/v1/";
const there = readdirSync(FOLDER).filter((n) => n !== "sfx");

it("every file is there, as big as the loading bar thinks", () => {
  expect(Object.keys(sizes).sort()).toEqual(there.sort());
  for (const [name, [bytes]] of Object.entries(sizes)) expect([name, statSync(FOLDER + name).size]).toEqual([name, bytes]);
});

it("every file can be kept near the players, and nginx knows its type", () => {
  expect(there.filter((n) => !/\.(bin|webp|avif)$/.test(n))).toEqual([]);
  const conf = readFileSync("../deploy/nginx.conf", "utf8");
  const attic = conf.slice(conf.indexOf("location ^~ /attic/"), conf.indexOf("immutable", conf.indexOf("location ^~ /attic/")));
  expect(attic).toMatch(/model\/gltf-binary bin;/);
  expect(attic).toMatch(/image\/avif avif;/);
  expect(attic).toMatch(/gzip_types [^;]*model\/gltf-binary/);
});

it("a picture's lighter twin is lighter, and never the only one", () => {
  const twins = there.filter((n) => n.endsWith(".avif"));
  expect(twins.length).toBeGreaterThan(10);
  for (const n of twins) expect(statSync(FOLDER + n).size).toBeLessThan(statSync(FOLDER + n.replace(".avif", ".webp")).size);
});

it("the room at half size, for whoever comes straight for one game, is a third of the whole one", () => {
  const size = (n: string) => statSync(FOLDER + n).size;
  for (const kind of [".avif", ".webp"]) {
    const half = there.filter((n) => n.endsWith("_s" + kind));
    expect(half.length).toBe(8);
    const sum = (l: string[]) => l.reduce((a, n) => a + size(n), 0);
    expect(sum(half)).toBeLessThan(sum(half.map((n) => n.replace("_s.", "."))) * 0.45);
  }
});
