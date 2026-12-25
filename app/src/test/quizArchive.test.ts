/** The public quiz pages: closed quizzes, as corrected since, in three languages. */
import { describe, expect, it } from "vitest";
import { publishable } from "../../convex/lib/quizArchive";
import { buildQuizArchive } from "../../seo/pages/quizArchive.mjs";
import { buildIntlQuizArchive } from "../../seo/pages/quizArchiveIntl.mjs";

const asked = { question: "Who has the most goals?", options: ["Messi", "Klose", "Müller", "Ronaldo"], correctAnswer: "Klose" };

describe("what may be published of an asked question", () => {
  it("keeps the day's order when nothing changed", () => {
    const bank = { ...asked, options: ["Klose", "Messi", "Müller", "Ronaldo"], explanation: "16 goals." };
    expect(publishable(asked, bank, "x")).toEqual({ ...asked, explanation: "16 goals.", changed: false });
  });

  it("publishes a corrected question as corrected", () => {
    const bank = { question: "Who has the most goals now?", options: ["Klose", "Mbappé", "Müller", "Messi"], correctAnswer: "Mbappé" };
    const now = publishable(asked, bank, "x")!;
    expect(now).toMatchObject({ question: bank.question, correctAnswer: "Mbappé", changed: true });
    expect([...now.options].sort()).toEqual([...bank.options].sort());
  });

  it("does not publish a question taken out of the game", () => {
    expect(publishable(asked, null, "x")).toBeNull();
  });
});

describe("the pages", () => {
  const question = (n: number, extra = {}) => ({
    question: `Question ${n}?`, options: ["Egypt", "Ghana"], correctAnswer: "Ghana", explanation: null, category: "international", imageUrl: null, difficulty: "easy",
    tr: { fr: { question: `Question ${n} en français ?`, options: ["Égypte", "Ghana (fr)"], explanation: null }, es: { question: `¿Pregunta ${n}?`, options: ["Egipto", "Ghana (es)"], explanation: "Así es." } },
    ...extra,
  });
  const archive = { days: [{ date: "2026-12-24", changed: 1, questions: [question(1, { imageUrl: "https://x/y.png" }), question(2)] }, { date: "2026-12-23", changed: 0, questions: [question(3)] }] };

  it("reads the game's translations and pairs the right answer", () => {
    const es = buildIntlQuizArchive(archive, "es");
    const day = es.pages.find((p: { path: string }) => p.path === "/es/quiz-futbol/2026-12-24/")!;
    expect(day.body).toContain("¿Pregunta 2?");
    expect(day.body).toContain("<strong>Ghana (es)</strong>. Así es.");
    expect(day.body.match(/<li class="r"><label><input type="radio" name="q2" \/>([^<]*)/)![1]).toBe("Ghana (es)");
    expect(day.body.match(/<li class="r">/g)).toHaveLength(2); // one right answer to tap per question
    expect(day.body).toContain("Desde entonces ha cambiado");
    expect(es.pages.find((p: { path: string }) => p.path === "/es/quiz-futbol/2026-12-23/")!.body).not.toContain("Desde entonces ha cambiado");
    expect(es.dayCount).toBe(2);
  });

  it("counts a question that came back once", () => {
    const again = { days: [...archive.days, { date: "2026-12-22", changed: 0, questions: [question(2), question(3)] }] };
    const hub = buildQuizArchive(again).pages.find((p: { path: string }) => p.path === "/football-quiz/")!;
    expect(hub.body).toContain("3 questions");
  });

  it("puts one question of the last finished quiz on the daily page, never a picture", () => {
    expect(buildQuizArchive(archive).ofTheDay!.question).toBe("Question 2?");
    expect(buildIntlQuizArchive(archive, "fr").ofTheDay!.html).toContain("Question 2 en français ?");
    expect(buildQuizArchive({ days: [] }).ofTheDay).toBeNull();
  });
});
