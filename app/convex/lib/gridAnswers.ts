import also from "../data/gridAlso.json";

const ALSO: Record<string, string[] | undefined> = also;

/**
 * Every right answer for a box: the grid's own list, and the men it leaves out
 * proven to belong (scripts/buildGridAlso.mjs). Without them Alan Shearer was
 * wrong for Newcastle and England: the player table calls him British.
 */
export function allAnswers(rowKey: string, colKey: string, validPlayerIds: readonly string[]): string[] {
  return [...new Set([...validPlayerIds, ...(ALSO[`${rowKey}|${colKey}`] ?? [])])];
}
