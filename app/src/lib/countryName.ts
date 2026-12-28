/**
 * A country in the player's language. The games' data carries English names
 * (some of them as old lists wrote them: "Korea, South"); the browser's own
 * region list does the translating. Anything it doesn't know stays as it is.
 */

/** Names the browser's English list spells another way. */
const CODE: Record<string, string> = {
  "Bosnia-Herzegovina": "BA",
  "Bosnia and Herzegovina": "BA",
  Turkey: "TR",
  Türkiye: "TR",
  "Czech Republic": "CZ",
  "Ivory Coast": "CI",
  "Cote d'Ivoire": "CI",
  "DR Congo": "CD",
  Congo: "CG",
  "Republic of the Congo": "CG",
  "Democratic Republic of the Congo": "CD",
  "China PR": "CN",
  "People's Republic of China": "CN",
  "The Gambia": "GM",
  Curacao: "CW",
  "Korea, South": "KR",
  "Korea, North": "KP",
  "Republic of Ireland": "IE",
  Neukaledonien: "NC",
  "Saint-Martin": "MF",
  Palestine: "PS",
  "Trinidad and Tobago": "TT",
  Tahiti: "PF",
  "Sao Tome and Principe": "ST",
  "Antigua and Barbuda": "AG",
  "Brunei Darussalam": "BN",
  "Southern Sudan": "SS",
  Macao: "MO",
  USA: "US",
};

/** What football calls a country, where the region list says it otherwise. */
const SAID: Record<string, Record<string, string>> = {
  en: { "Korea, South": "South Korea", "Korea, North": "North Korea", "Cote d'Ivoire": "Ivory Coast", Curacao: "Curaçao", Neukaledonien: "New Caledonia", Türkiye: "Turkey", "China PR": "China", "People's Republic of China": "China", "Democratic Republic of the Congo": "DR Congo" },
  fr: { Yugoslavia: "Yougoslavie", Czechoslovakia: "Tchécoslovaquie", "Soviet Union": "Union soviétique", "Serbia and Montenegro": "Serbie-et-Monténégro", "Democratic Republic of the Congo": "RD Congo", England: "Angleterre", Scotland: "Écosse", Wales: "Pays de Galles", "Northern Ireland": "Irlande du Nord", "DR Congo": "RD Congo", Congo: "Congo", Palestine: "Palestine", Tahiti: "Tahiti", Macao: "Macao" },
  es: { Yugoslavia: "Yugoslavia", Czechoslovakia: "Checoslovaquia", "Soviet Union": "Unión Soviética", "Serbia and Montenegro": "Serbia y Montenegro", "Democratic Republic of the Congo": "RD Congo", England: "Inglaterra", Scotland: "Escocia", Wales: "Gales", "Northern Ireland": "Irlanda del Norte", "DR Congo": "RD Congo", "Ivory Coast": "Costa de Marfil", "Cote d'Ivoire": "Costa de Marfil", Palestine: "Palestina", Tahiti: "Tahití", Macao: "Macao" },
  pt: { Yugoslavia: "Iugoslávia", Czechoslovakia: "Tchecoslováquia", "Soviet Union": "União Soviética", "Serbia and Montenegro": "Sérvia e Montenegro", "Democratic Republic of the Congo": "RD Congo", England: "Inglaterra", Scotland: "Escócia", Wales: "País de Gales", "Northern Ireland": "Irlanda do Norte", Netherlands: "Holanda", "DR Congo": "RD Congo", Congo: "Congo", "Czech Republic": "República Tcheca", Palestine: "Palestina", Tahiti: "Taiti", Macao: "Macau" },
};

let codes: Record<string, string> | null = null;
/** English name to region code, read once from the browser's list. */
function codeOf(name: string): string | undefined {
  if (CODE[name]) return CODE[name];
  if (!codes) {
    codes = {};
    const en = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    for (let a = 65; a <= 90; a++) {
      for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        const known = en.of(code);
        // A few names have an old or private code as well: the first one is kept.
        if (known && !codes[known]) codes[known] = code;
      }
    }
  }
  return codes[name];
}

export function countryName(name: string, language = "en"): string {
  const lang = language.slice(0, 2);
  const said = SAID[lang]?.[name];
  if (said || lang === "en") return said ?? name;
  try {
    const code = codeOf(name);
    return (code && new Intl.DisplayNames([lang], { type: "region" }).of(code)) || name;
  } catch {
    return name; // a browser without the list
  }
}
