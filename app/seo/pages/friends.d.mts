type Lang = "en" | "fr" | "es" | "pt";
type RoomQuestion = { question: string; options: string[]; correctAnswer: string };

/** A room's longest length in whole minutes. */
export function roomMinutes(rounds: number, perRound: number): number;
/** The part of a friends' page under "How it works". */
export function friendsBody(lang: Lang, rooms: RoomQuestion[]): string;
export function friendsFaqs(lang: Lang): { q: string; a: string }[];
