/** One line per word, and a long hyphenated word breaks after its hyphen ("PIERRE-" / "EMERICK"), so tiles stay readable. */
export function boardLines(tiles: ReadonlyArray<string | null>): Array<Array<{ char: string | null; index: number }>> {
  const words: Array<Array<{ char: string | null; index: number }>> = [[]];
  tiles.forEach((char, index) => {
    if (char === " ") words.push([]);
    else words[words.length - 1].push({ char, index });
  });
  return words.flatMap((word) => {
    const hyphen = word.findIndex((c) => c.char === "-");
    if (word.length <= 10 || hyphen < 0) return [word];
    return [word.slice(0, hyphen + 1), word.slice(hyphen + 1)];
  });
}
