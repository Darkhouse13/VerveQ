import { expect, it } from "vitest";
import { countryName } from "@/lib/countryName";
import letters from "../../convex/data/missing_letters_players.json";

it("says countries in the player's language", () => {
  expect(countryName("Netherlands", "fr")).toBe("Pays-Bas");
  expect(countryName("Germany", "es")).toBe("Alemania");
  expect(countryName("England", "fr-FR")).toBe("Angleterre");
  expect(countryName("Korea, South", "es")).toBe("Corea del Sur");
  expect(countryName("Ivory Coast", "es")).toBe("Costa de Marfil");
  expect(countryName("Netherlands", "en")).toBe("Netherlands");
  expect(countryName("Korea, South", "en")).toBe("South Korea");
});

it("leaves what it doesn't know alone", () => {
  expect(countryName("Yugoslavia", "fr")).toBe("Yugoslavia");
  expect(countryName("", "fr")).toBe("");
});

it("knows every country Missing Letters shows", () => {
  // Same word in both languages.
  const same = { fr: ["Portugal", "France", "Costa Rica", "Ghana", "Gabon", "Ukraine", "Uruguay"], es: ["Portugal", "Argentina", "Australia", "Austria", "Bulgaria", "Chile", "Colombia", "Costa Rica", "Ecuador", "Ghana", "Senegal", "Serbia", "Uruguay"] };
  const nations = [...new Set((letters as Array<{ nation: string }>).map((p) => p.nation))];
  for (const lang of ["fr", "es"] as const) {
    expect(nations.filter((n) => countryName(n, lang) === n && !same[lang].includes(n))).toEqual([]);
  }
});
