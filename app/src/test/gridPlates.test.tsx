/** The names round the grid must be readable whatever colour their plate is painted. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GridView } from "@/components/shell/play/attic/GridView";
import { StageContext } from "@/components/shell/play/attic/stage";
import type { VerveGridViewModel } from "@/hooks/useVerveGrid";

// The test page has no layout to watch.
vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });

const axis = (labels: string[]) => labels.map((label) => ({ label }));
const vm = {
  rows: axis(["Real Madrid", "Benfica", "Paris Saint-Germain"]),
  cols: axis(["Brazil", "Portugal", "Argentina"]),
  cells: Array.from({ length: 9 }, (_, i) => ({ rowIdx: (i / 3) | 0, colIdx: i % 3 })),
  lastVerdict: null, sending: null, searchOpen: false, activeCriteria: null, activeCellIndex: null, shakeCellIndex: null,
  searchQuery: "", minChars: 3, gameOver: false, openCell: () => {},
} as unknown as VerveGridViewModel;
const plate = (name: string) => screen.getByText(name).closest<HTMLElement>("[data-pad]")!;

describe("grid plates", () => {
  it("writes countries, which have no club colours, dark on cream", () => {
    render(<StageContext.Provider value={{ current: null }}><GridView vm={vm} /></StageContext.Provider>);
    for (const name of ["Brazil", "Portugal", "Argentina"]) {
      expect(plate(name).dataset.c).toBe("cream");
      expect(plate(name).dataset.ink).toBe("dark");
    }
    expect(plate("Benfica").dataset.ink).toBe("light");
    expect(plate("Real Madrid").dataset.ink).toBe("dark");
  });

  it("keeps the chosen name in its box while it is being checked", () => {
    render(<StageContext.Provider value={{ current: null }}><GridView vm={{ ...vm, sending: { cellIndex: 4, name: "Thiago Silva" } }} /></StageContext.Provider>);
    const box = screen.getByRole("button", { name: "Portugal × Benfica: Thiago Silva" });
    expect(box.textContent).toBe("Silva");
    expect(box.dataset.lit).toBe("on");
    expect(screen.getByTestId("grid-verdict").textContent).toBe("careerPath.checking");
  });
});
