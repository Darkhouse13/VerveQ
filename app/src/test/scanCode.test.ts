import { describe, expect, it } from "vitest";
import { SCAN_SIZE, scanCode } from "../lib/scanCode";

/** The first and last bytes of each row as text: compared square by square with a standard generator on 2026-12-28 (800 rooms of 800). */
const rows = (text: string) => scanCode(text)!.map((r) => parseInt(r.map(Number).join(""), 2).toString(36));

describe("the square code of a room", () => {
  it("stays the one that was checked against a standard generator", () => {
    expect(rows("https://verveq.com/arena/QMYYFM?ref=qr")).toMatchInlineSnapshot(`
      [
        "8tnw5b",
        "4ik56p",
        "6h2p99",
        "6h38t9",
        "6h2g65",
        "4je88x",
        "8tz2pr",
        "nz7k",
        "6ljud8",
        "3y39bl",
        "2mnocg",
        "8rg9q2",
        "3jvm0c",
        "5vad0x",
        "8vg6to",
        "5h0r6",
        "8f7x64",
        "6fq48l",
        "67ro1g",
        "69746q",
        "5e8vlj",
        "pc0v",
        "8tf8t8",
        "4jb5eb",
        "6h0nw4",
        "6hb5sf",
        "6hf9q6",
        "4iqy6i",
        "8tzhx8",
      ]
    `);
  });

  it("holds the address of a room and says no to anything longer", () => {
    expect(scanCode("https://verveq.com/arena/ABCDEF?ref=qr")).toHaveLength(SCAN_SIZE);
    expect(scanCode("x".repeat(42))).not.toBeNull();
    expect(scanCode("x".repeat(43))).toBeNull();
    expect(scanCode("https://verveq.com/é")).toBeNull();
  });
});
