/**
 * Share card contract (Ticket B, S5): the share surface is spoiler-free —
 * ZERO card names, zero card ids, zero board contents. Checked against the
 * entire pinned card set.
 */
import { describe, it, expect } from "vitest";
import { LocalMockApi } from "@/lib/drawApi";
import { MOCK_CARD_SET_SEED, MOCK_ENGINE_CONFIG } from "@/lib/drawApi/mockConfig";
import { generateCardSet } from "@/lib/drawEngine";
import type { DrawRunView } from "@/lib/drawApi/types";
import { buildIdentity, buildShareText, buildTrail } from "@/components/draw/share";
import type { ShareCardData } from "@/components/draw/share";

const FIXED_NOW = Date.parse("2026-07-16T12:00:00.000Z");

async function finishedRun(): Promise<DrawRunView> {
  const api = new LocalMockApi({ now: () => FIXED_NOW, storage: null });
  let view = await api.startRun();
  while (view.phase === "draft") {
    view = await api.submitChoice({ type: "pick", offerIndex: 0 });
  }
  while (view.phase !== "done") {
    view =
      view.phase === "bench"
        ? await api.submitChoice({ type: "bench", squadIndex: 0 })
        : await api.submitChoice({ type: "push" });
  }
  return view;
}

function shareDataFor(view: DrawRunView): ShareCardData {
  return {
    boardNumber: view.boardNumber,
    outcome: view.outcome!,
    trail: buildTrail(view.rounds, view.outcome!),
    identity: buildIdentity(view.rounds),
    score: view.finalScore ?? 0,
    url: "https://verveq.com/draw",
    // Ticket F (F6): the leak contract must hold whether or not the rarity
    // line renders, so the spoiler-free assertions below run with a population
    // above the floor — the branch that puts the MOST text on the card.
    rarity: { linePercent: 4.2, population: 500 },
  };
}

describe("Draw share text", () => {
  it("share TEXT is spoiler-free and carries the link", async () => {
    const view = await finishedRun();
    const data = shareDataFor(view);
    const text = buildShareText(data);
    expect(text).toContain(`The Draw #${view.boardNumber}`);
    expect(text).toContain("https://verveq.com/draw");
    const cardSet = generateCardSet(MOCK_CARD_SET_SEED, MOCK_ENGINE_CONFIG.cardGen);
    for (const card of cardSet) {
      expect(text).not.toContain(card.name);
      expect(text).not.toContain(card.id);
    }
  });

  it("identity line names a tag chain, never a card (when a chain was granted)", async () => {
    const view = await finishedRun();
    const identity = buildIdentity(view.rounds);
    if (identity !== null) {
      // Made only of what the players share, and the bonus.
      expect(identity).toMatch(/^(CLUB [A-Z]+|NATION [A-Z]+|Before 1980|1980s-90s|2000s|2010s on) ×[\d.]+$/);
    }
  });
});
