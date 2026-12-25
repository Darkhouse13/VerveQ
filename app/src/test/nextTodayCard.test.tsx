/** Every game of the day has a "Next today" card, in every language. One without crashed every result page (2026-12-25). */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { NextTodayCard } from "@/components/shell/play/result/ResultActions";
import { TODAY_ORDER } from "@/components/shell/play/result/nextToday";
import en from "@/i18n/locales/en/play.json";
import fr from "@/i18n/locales/fr/play.json";
import es from "@/i18n/locales/es/play.json";

afterEach(cleanup);

describe("Next today", () => {
  it.each(TODAY_ORDER)("has a card for %s", (game) => {
    render(
      <MemoryRouter>
        <NextTodayCard target={{ kind: "game", game, route: "/x" }} testId="next" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("next").getAttribute("data-target")).toBe(game);
    for (const words of [en, fr, es]) {
      const { title, body } = words.result.next[game];
      expect(title && body).toBeTruthy();
    }
  });
});
