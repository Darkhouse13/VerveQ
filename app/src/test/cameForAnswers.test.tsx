import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FOR_ANSWERS } from "@/lib/cameForAnswers";
import { ResultDetails, ResultScreen } from "@/components/shell/play/result/ResultScreen";

const page = () =>
  render(
    <ResultScreen
      hero={<p>hero</p>}
      actions={<p>actions</p>}
      details={
        <ResultDetails summary="Your answers" testId="d">
          <p>answers</p>
        </ResultDetails>
      }
    />,
  );
const answersFirst = () =>
  !!(screen.getByText("answers").compareDocumentPosition(screen.getByText("actions")) & Node.DOCUMENT_POSITION_FOLLOWING);

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "");
});

describe('"See your answers"', () => {
  it("opens the result on the answers", () => {
    window.history.replaceState({ usr: FOR_ANSWERS }, "");
    page();
    expect(screen.getByTestId("d")).toHaveAttribute("open");
    expect(answersFirst()).toBe(true);
  });

  it("just after a game they stay folded, under the buttons", () => {
    page();
    expect(screen.getByTestId("d")).not.toHaveAttribute("open");
    expect(answersFirst()).toBe(false);
  });
});
