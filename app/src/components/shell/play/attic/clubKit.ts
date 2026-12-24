/** A club's shirt by any spelling of its name, for scarves and plates. Built by tools/club-kits.py. */
import type { AtticKit } from "@/attic/world.js";
import kits from "@/attic/clubKits.json";

const KITS = kits as Record<string, string>;
const LETTERS: Record<string, string> = { ø: "o", đ: "d", ł: "l", ß: "ss", ı: "i", æ: "ae" };

const fold = (name: string) =>
  name
    .toLowerCase()
    .replace(/[øđłßıæ]/g, (c) => LETTERS[c])
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");

/** `null`: we do not know this club's colours, and do not guess them. */
export function clubKit(name: string): AtticKit | null {
  const [p, a, b, s, k] = (KITS[fold(name)] ?? "").split(" ");
  return k ? { p, a, b, s, k } : null;
}
