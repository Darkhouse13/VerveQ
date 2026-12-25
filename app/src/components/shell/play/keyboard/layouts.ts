/** The rows people know from their own phone. Accents are never needed: every answer is matched without them. */
const QWERTY = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const AZERTY = ["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN"];
const SPANISH = ["QWERTYUIOP", "ASDFGHJKLÑ", "ZXCVBNM"];

/** `names`: whole names are typed, so a Spanish player gets the Ñ (the single missing letters are A to Z only). */
export function layoutFor(language: string | undefined, names: boolean): ReadonlyArray<string> {
  const lang = (language ?? "en").slice(0, 2);
  if (lang === "fr") return AZERTY;
  return lang === "es" && names ? SPANISH : QWERTY;
}
