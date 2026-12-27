// Runs after `vite build`: writes a Brotli copy (`<name>.br`) next to every
// program file and 3D model in dist/. They come out 6 to 18% smaller than the
// gzip the server can make on the fly, and deploy/nginx.conf hands them to
// every browser that reads Brotli; the others keep getting gzip.
//
// Not packed: the service worker files (always fetched fresh, and small), and
// pictures, fonts and sounds, which are compressed already.
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const DIST =
  process.argv[2] ?? fileURLToPath(new URL("../dist", import.meta.url));
const { BROTLI_PARAM_QUALITY, BROTLI_PARAM_SIZE_HINT } = zlib.constants;
const pack = promisify(zlib.brotliCompress);
const unpack = promisify(zlib.brotliDecompress);

const files = ["assets", "attic", "entry"]
  .map((dir) => path.join(DIST, dir))
  .filter((dir) => fs.existsSync(dir))
  .flatMap((dir) =>
    fs
      .readdirSync(dir, { recursive: true })
      .map((name) => path.join(dir, String(name)))
      .filter((file) => /\.(js|css|bin)$/.test(file)),
  );
if (files.length === 0) throw new Error(`brotli: nothing to pack in ${DIST}`);

let before = 0;
let after = 0;
await Promise.all(
  files.map(async (file) => {
    const plain = fs.readFileSync(file);
    const small = await pack(plain, {
      params: {
        [BROTLI_PARAM_QUALITY]: 11,
        [BROTLI_PARAM_SIZE_HINT]: plain.length,
      },
    });
    // A damaged copy would be a blank page for everyone: check it opens again.
    if (!plain.equals(await unpack(small)))
      throw new Error(`brotli: ${file} does not come back the same`);
    fs.writeFileSync(`${file}.br`, small);
    before += plain.length;
    after += small.length;
  }),
);
console.log(
  `brotli: ${files.length} files, ${before >> 10} -> ${after >> 10} KB`,
);
