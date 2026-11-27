import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { knowledgeQuestions } from "../../convex/knowledgeQuestions";

describe("Knowledge Which Came First mode", () => {
  it("ships a dedicated verified Which Came First question pool", () => {
    const cameFirst = knowledgeQuestions.filter(
      (q) => q.category === "which_came_first",
    );

    expect(cameFirst).toHaveLength(550);
    for (const q of cameFirst) {
      expect(q.sport).toBe("knowledge");
      expect(q.bucket).toContain("knowledge_came_first");
      expect(q.checksum).toMatch(/^knowledge_came_first_v[12]_/);
      expect(q.question).toMatch(/Which came first\?/);
      expect(q.options).toHaveLength(2);
      expect(q.options).toContain(q.correctAnswer);
    }
  });

  it("routes solo Knowledge Which Came First through quiz sessions with a distinct mode", () => {
    const tiles = readFileSync("src/pages/shell/competeModeTiles.ts", "utf8");
    const app = readFileSync("src/App.tsx", "utf8");
    const difficulty = readFileSync("src/pages/DifficultyScreen.tsx", "utf8");
    const quizHook = readFileSync("src/hooks/useSoloQuiz.ts", "utf8");
    const quizSessions = readFileSync("convex/quizSessions.ts", "utf8");
    // Rating settlement moved to convex/lib/rankedSettle.ts (loop round 4).
    const games = readFileSync("convex/lib/rankedSettle.ts", "utf8");

    // The Which Came First tile left Play 2026-11-27 (lighter plan); the
    // question pool and quiz-session branch stay because Arena draws on them.
    // DifficultyScreen routes the came_first variant distinctly. Asserts the
    // real branch (not a planted URL fragment) so the picker keeps preserving
    // the Which Came First mode into the quiz deep link.
    expect(difficulty).toContain('mode === "came_first" ? "came_first" : "quiz"');
    expect(quizHook).toContain('const mode = params.get("mode") || "quiz"');
    expect(quizHook).toContain('mode: isCameFirst ? "came_first" : "quiz"');
    expect(quizSessions).toContain("mode: v.optional(v.string())");
    expect(quizSessions).toContain('session.mode === "came_first"');
    expect(games).toContain("const mode = session.mode ?? \"quiz\"");
  });

  it("lets Knowledge challenges use Which Came First without enabling sport survival", () => {
    const challenge = readFileSync("src/pages/ChallengeScreen.tsx", "utf8");
    const createDuel = readFileSync("src/pages/challenge/CreateDuelModal.tsx", "utf8");
    const duels = readFileSync("convex/duels.ts", "utf8");

    expect(challenge).toContain("formatModeLabel");
    expect(challenge).toContain("api.duels.listMine");
    expect(createDuel).toContain('type DuelKind = "knowledge" | "came_first" | "sports"');
    expect(createDuel).toContain('handleSelectKind("came_first")');
    expect(createDuel).toContain('mode: kind === "came_first" ? "came_first" : "quiz"');
    expect(createDuel).toContain('category: "which_came_first"');
    expect(duels).toContain('mode === "came_first"');
    expect(duels).toContain('question.category === "which_came_first"');
    // The live-match came_first parity assertions were removed with the
    // dormant challenge subsystem; duels are the only came_first PvP path.
  });
});
