import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { expect, it } from "vitest";

const conf = readFileSync("../deploy/nginx.conf", "utf8");

it("the build ends by packing the program files and the 3D models", () => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
  expect(scripts.build).toMatch(/vite build && node scripts\/brotli\.mjs$/);

  const dist = mkdtempSync(join(tmpdir(), "vq-brotli-"));
  try {
    mkdirSync(join(dist, "assets"));
    mkdirSync(join(dist, "attic/v1"), { recursive: true });
    const words = "const club = 'forgotten';\n".repeat(400);
    for (const name of ["assets/a.js", "assets/a.css", "attic/v1/cat.glb.bin", "attic/v1/cat.webp", "sw.js"])
      writeFileSync(join(dist, name), words);
    execFileSync("node", ["scripts/brotli.mjs", dist]);
    for (const name of ["assets/a.js", "assets/a.css", "attic/v1/cat.glb.bin"])
      expect(brotliDecompressSync(readFileSync(join(dist, `${name}.br`))).toString()).toBe(words);
    // Pictures are packed already; the service worker is always asked for fresh.
    expect(existsSync(join(dist, "attic/v1/cat.webp.br"))).toBe(false);
    expect(existsSync(join(dist, "sw.js.br"))).toBe(false);
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});

it("nginx sends a packed copy with its real type and says that it is packed", () => {
  const rules = [...conf.matchAll(/location ~ (\S+)\\\.br\$ \{([^}]*\{ \}[^}]*)\}/g)];
  expect(rules.map((r) => r[1]).sort()).toEqual(["\\.bin", "\\.css", "\\.js"]);
  for (const [, , body] of rules) {
    expect(body).toMatch(/internal;/);
    expect(body).toMatch(/gzip off;/); // or it is packed twice, and unreadable
    expect(body).toMatch(/default_type (application\/javascript|text\/css|model\/gltf-binary);/);
    expect(body).toMatch(/add_header Content-Encoding br;/);
    expect(body).toMatch(/add_header Vary Accept-Encoding;/);
    expect(body).toMatch(/immutable/);
  }
});
