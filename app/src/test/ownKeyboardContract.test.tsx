/**
 * One keyboard for every game that is typed: ours. On a phone the phone's own
 * must never come up; on a computer the real one is enough.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Keys } from "@/components/shell/play/keyboard/Keys";
import { layoutFor } from "@/components/shell/play/keyboard/layouts";
import { addKey, dropKey, keysMode, ownKeys } from "@/components/shell/play/keyboard/useOwnKeys";

const press = (id: string) => fireEvent.pointerDown(screen.getByTestId(id));

describe("the keys", () => {
  it("act on touch, not on release, and leave the focus alone", () => {
    const onLetter = vi.fn();
    render(<Keys testId="t" onLetter={onLetter} onDelete={() => {}} />);
    // false: the default (moving the focus to the key) was prevented
    expect(press("t-key-A")).toBe(false);
    expect(onLetter).toHaveBeenCalledExactlyOnceWith("A");
  });

  it("work without a pointer, and a tap is never counted twice", () => {
    const onLetter = vi.fn();
    render(<Keys testId="t" onLetter={onLetter} onDelete={() => {}} />);
    fireEvent.click(screen.getByTestId("t-key-B"), { detail: 0 });
    fireEvent.click(screen.getByTestId("t-key-C"), { detail: 1 });
    expect(onLetter.mock.calls).toEqual([["B"]]);
  });

  it("hand a real keyboard's letters to the line, but not one typed elsewhere", () => {
    render(
      <>
        <input inputMode="none" data-testid="line" />
        <input data-testid="other" />
        <Keys testId="t" onLetter={() => {}} onDelete={() => {}} />
      </>,
    );
    screen.getByTestId("other").focus();
    fireEvent.keyDown(document.activeElement!, { key: "a" });
    expect(screen.getByTestId("other")).toHaveFocus();
    screen.getByTestId("other").blur();
    fireEvent.keyDown(document.body, { key: "c", ctrlKey: true });
    expect(screen.getByTestId("line")).not.toHaveFocus();
    fireEvent.keyDown(document.body, { key: "a" });
    expect(screen.getByTestId("line")).toHaveFocus();
  });

  it("have a space only where whole names are typed", () => {
    const { rerender } = render(<Keys testId="t" onLetter={() => {}} onDelete={() => {}} />);
    expect(screen.queryByTestId("t-space")).toBeNull();
    rerender(<Keys testId="t" onLetter={() => {}} onDelete={() => {}} onSpace={() => {}} />);
    expect(screen.getByTestId("t-space")).toBeInTheDocument();
  });

  describe("held delete", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    it("clears the line, and stops when the finger lifts", () => {
      const onDelete = vi.fn();
      render(<Keys testId="t" onLetter={() => {}} onDelete={onDelete} />);
      press("t-backspace");
      expect(onDelete).toHaveBeenCalledTimes(1);
      act(() => void vi.advanceTimersByTime(700));
      const held = onDelete.mock.calls.length;
      expect(held).toBeGreaterThan(3);
      fireEvent.pointerUp(screen.getByTestId("t-backspace"));
      act(() => void vi.advanceTimersByTime(700));
      expect(onDelete).toHaveBeenCalledTimes(held);
    });
  });
});

describe("the letters", () => {
  it("sit where each country's phones have them, all 26 of them", () => {
    expect(layoutFor("fr-FR", true)[0]).toBe("AZERTYUIOP");
    expect(layoutFor("en", true)[0]).toBe("QWERTYUIOP");
    expect(layoutFor("es", true).join("")).toContain("Ñ");
    expect(layoutFor("es", false).join("")).not.toContain("Ñ");
    for (const lang of ["en", "fr", "es", "pt", undefined]) {
      const all = layoutFor(lang, false).join("");
      for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") expect(all).toContain(c);
    }
  });

  it("write a name as a name", () => {
    const typed = (keys: string) => [...keys].reduce(addKey, "");
    expect(typed("ZIDANE")).toBe("Zidane");
    expect(typed("VAN  DIJK")).toBe("Van Dijk");
    expect(typed(" A")).toBe("A");
    expect(dropKey("Ñu")).toBe("Ñ");
  });
});

describe("the phone's own keyboard", () => {
  it("stays down on a phone and is untouched on a computer", () => {
    expect(ownKeys()).toBe(false);
    expect(keysMode()).toBeUndefined();
    const was = window.matchMedia;
    window.matchMedia = ((q: string) => ({ ...was(q), matches: true })) as typeof window.matchMedia;
    expect(keysMode()).toBe("none");
    window.matchMedia = was;
  });

  it("every game that is typed uses our keys, in 3D and without", () => {
    const at = "src/components/shell/play/";
    for (const file of [
      `${at}attic/Typing.tsx`,
      `${at}attic/LettersView.tsx`,
      `${at}attic/GridView.tsx`,
      `${at}forgottenClub/AskView.tsx`,
      `${at}grid/GridSearchSheet.tsx`,
      "src/pages/shell/play/MissingLettersPlayScreen.tsx",
      "src/pages/shell/play/CareerPathClassicGame.tsx",
      "src/pages/shell/play/CareerPathLadderGame.tsx",
      "src/pages/shell/play/SurvivalPlayScreen.tsx",
      "src/pages/shell/play/ArenaPlayScreen.tsx",
    ]) {
      expect(readFileSync(file, "utf8"), file).toMatch(/keyboard\/|attic\/Typing/);
    }
  });
});
