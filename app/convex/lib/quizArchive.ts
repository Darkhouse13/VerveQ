import { orderAnswerOptions } from "./answerOptions";

/** What the public pages need of a question, as it was asked or as it stands in the bank. */
export interface ArchivedQuestion {
  question: string;
  options: string[];
  correctAnswer: string;
  explanation?: string | null;
}

/**
 * The version of an asked question that may be published today. A question
 * taken out of the bank was wrong or out of date: null. One corrected since
 * (the World Cup top scorer) is published as corrected, never as first asked.
 * `changed` says its answers are not the ones people saw that day.
 */
export function publishable(asked: ArchivedQuestion, bank: ArchivedQuestion | null, checksum: string) {
  if (!bank) return null;
  const sameAnswers =
    bank.correctAnswer === asked.correctAnswer &&
    bank.options.length === asked.options.length &&
    bank.options.every((option) => asked.options.includes(option));
  return {
    question: bank.question,
    options: sameAnswers ? asked.options : orderAnswerOptions(bank.options, bank.correctAnswer, checksum),
    correctAnswer: bank.correctAnswer,
    explanation: bank.explanation ?? null,
    changed: !sameAnswers,
  };
}
