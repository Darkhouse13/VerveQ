/** The public quiz pages: closed quizzes, as corrected since, in three languages. */
import { describe, expect, it } from "vitest";
import { publishable } from "../../convex/lib/quizArchive";
import { buildQuizArchive } from "../../seo/pages/quizArchive.mjs";
import { buildIntlQuizArchive } from "../../seo/pages/quizArchiveIntl.mjs";
import { byLevel, outOfDate, sameQuestion, subjectLine, subjectsByShare } from "../../seo/pages/quizFigures.mjs";
import { noteFor } from "../../seo/pages/quizPick.mjs";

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

describe("easy, medium and hard", () => {
  const item = (ease: number | undefined) => ({ q: { question: `at ${ease}` }, en: { ease }, date: "2026-12-24" });
  const heads = (list: { q: { above?: string } }[]) => list.map((x) => x.q.above?.replace(/<[^>]+>/g, "")).filter(Boolean);

  it("runs from easy to hard under three headings", () => {
    const list = byLevel([40, 80, 50, 30, 70, 48, 20, 61, 59].map(item), "en");
    expect(list.map((x: { en: { ease: number } }) => x.en.ease)).toEqual([80, 70, 61, 59, 50, 48, 40, 30, 20]);
    expect(heads(list)).toEqual(["Easy questions", "Medium questions", "Hard questions"]);
  });

  it("keeps one list when a part would be too short, and the old order when a question has no figure", () => {
    expect(heads(byLevel([80, 70, 65, 50, 30, 20, 10].map(item)))).toEqual([]);
    expect(byLevel([20, undefined, 80].map(item)).map((x: { en: { ease?: number } }) => x.en.ease)).toEqual([20, undefined, 80]);
  });

  it("knows the same question in other words, and leaves different ones alone", () => {
    const q = (question: string, correctAnswer = "Denmark", imageUrl: string | null = null) => ({ question, correctAnswer, imageUrl });
    expect(sameQuestion(q("Which country won UEFA Euro 1992?"), q("Which country famously won UEFA Euro 1992 after being invited?"))).toBe(true);
    expect(sameQuestion(q("Which country won UEFA Euro 1992?"), q("Which country won the 1995 Confederations Cup?"))).toBe(false);
    expect(sameQuestion(q("Who is the most expensive goalkeeper of all time?"), q("As of 2024, who remains the most expensive goalkeeper in football history?"))).toBe(true);
    expect(sameQuestion(q("Which player has the most assists in Bundesliga history?"), q("Which player holds the outright record for the most assists in a single Bundesliga season?"))).toBe(false);
    expect(sameQuestion(q("Who is this player?", "Beto", "a.png"), q("Who is this player?", "Beto", "b.png"))).toBe(false);
  });

  it("leaves out a question that dates itself two years back", () => {
    expect(outOfDate("As of 2024, who is the most expensive goalkeeper?", 2026)).toBe(true);
    expect(outOfDate("As of the end of 2026, who is Manchester City's most expensive signing?", 2027)).toBe(false);
    expect(outOfDate("As of the end of 2026, who is Manchester City's most expensive signing?", 2028)).toBe(true);
    expect(outOfDate("Who won the 2022 World Cup?", 2026)).toBe(false);
  });

  it("says how a subject goes from real answers only", () => {
    const ranked = subjectsByShare([{ slug: "a", cats: ["badge_identification"] }, { slug: "b", cats: ["la_liga"] }, { slug: "none", cats: ["no_such_category"] }]);
    expect(ranked.map((s: { slug: string }) => s.slug)).toEqual(["a", "b"]);
    expect(subjectLine(ranked, "a", "club badge")).toContain("the easiest of our 2 subjects");
    expect(subjectLine(ranked, "b", "La Liga")).toContain("the hardest of our 2 subjects");
    expect(subjectLine(ranked, "none", "x")).toBe("");
  });

  it("does not say the answer twice", () => {
    expect(noteFor({ correctAnswer: "Ben White", explanation: "Ben White: right-back, England. One of his clubs: Arsenal." })).toBe("Right-back, England. One of his clubs: Arsenal.");
    expect(noteFor({ correctAnswer: "Ben White", explanation: "Ben White : arrière droit, Angleterre." })).toBe("Arrière droit, Angleterre.");
    expect(noteFor({ correctAnswer: "Arsenal", category: "badge_identification", explanation: "London, England. Founded in 1886." })).toBe("London, England. Founded in 1886.");
    expect(noteFor({ correctAnswer: "Egypt", explanation: "Egypt have won seven." })).toBe("Egypt have won seven.");
  });
});
