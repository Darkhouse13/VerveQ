export function initialsOf(name: string): string;
export function build(): Array<{ name: string; fame?: number; nation?: string; club?: string }>;
/** Well-known players Survival takes and never asks for, by initials. */
export function buildAlso(known: ReadonlyArray<{ name: string }>): Record<string, string[]>;
