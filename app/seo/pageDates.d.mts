type Dated = readonly [hash: string, since: string | null];
export const NIGHTLY: Set<string>;
export function pageWords(html: string): string;
export function wordsHash(html: string): string;
export function datePages(hashes: Record<string, string>, before: Readonly<Record<string, Dated>>, today: string): Record<string, Dated>;
