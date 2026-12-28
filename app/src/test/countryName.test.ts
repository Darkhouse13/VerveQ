import { expect, it } from "vitest";
import { countryName } from "@/lib/countryName";
import letters from "../../convex/data/missing_letters_players.json";
import more from "../../convex/data/missing_letters_more.json";
import lettersDaily from "../../convex/data/lettersDaily.json";

it("says countries in the player's language", () => {
  expect(countryName("Netherlands", "fr")).toBe("Pays-Bas");
  expect(countryName("Germany", "es")).toBe("Alemania");
  expect(countryName("England", "fr-FR")).toBe("Angleterre");
  expect(countryName("Korea, South", "es")).toBe("Corea del Sur");
  expect(countryName("Ivory Coast", "es")).toBe("Costa de Marfil");
  expect(countryName("Netherlands", "pt")).toBe("Holanda");
  expect(countryName("Ivory Coast", "pt-BR")).toBe("Costa do Marfim");
  expect(countryName("Netherlands", "en")).toBe("Netherlands");
  expect(countryName("Korea, South", "en")).toBe("South Korea");
});

it("leaves what it doesn't know alone", () => {
  expect(countryName("Prussia", "fr")).toBe("Prussia");
  expect(countryName("", "fr")).toBe("");
});

it("names the countries that are gone, and China by its short name", () => {
  expect(countryName("Yugoslavia", "fr")).toBe("Yougoslavie");
  expect(countryName("Soviet Union", "pt")).toBe("União Soviética");
  expect(countryName("People's Republic of China", "es")).toBe("China");
  expect(countryName("People's Republic of China", "en")).toBe("China");
});

it("knows every country Missing Letters shows", () => {
  // Same word as in English.
  const same = { fr: ["Portugal", "France", "Costa Rica", "Ghana", "Gabon", "Ukraine", "Uruguay", "Canada", "Togo", "Liberia", "Nigeria"], es: ["Portugal", "Argentina", "Australia", "Austria", "Bulgaria", "Chile", "Colombia", "Costa Rica", "Ecuador", "Ghana", "Senegal", "Serbia", "Uruguay", "Togo", "Liberia", "Georgia", "Armenia", "Nigeria"], pt: ["Portugal", "Argentina", "Chile", "Costa Rica", "Montenegro", "Peru", "Senegal", "Togo"] };
  const daily = new Set(Object.values(lettersDaily).flatMap((d) => Object.values(d).flat()));
  const nations = [...new Set([...letters, ...more.filter((p) => daily.has(p.id))].map((p) => p.nation))];
  for (const lang of ["fr", "es", "pt"] as const) {
    expect(nations.filter((n) => countryName(n, lang) === n && !same[lang].includes(n))).toEqual([]);
  }
});
