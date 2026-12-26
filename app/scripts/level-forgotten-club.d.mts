type Player = { id: string; first: string; last: string };
export const PER_LEVEL: number;
/** Question id → how many of our players name him, 0 to 100. */
export function eases(questions: ReadonlyArray<Player>): Map<string, number | undefined>;
/** Question id → level, 1 to 6. */
export function levels(questions: ReadonlyArray<Player>): Map<string, number>;
