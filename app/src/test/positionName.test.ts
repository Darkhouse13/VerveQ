/** A grid's position columns, in the four languages. */
import { describe, expect, it } from "vitest";
import i18next from "i18next";
import en from "@/i18n/locales/en/play.json";
import es from "@/i18n/locales/es/play.json";
import fr from "@/i18n/locales/fr/play.json";
import pt from "@/i18n/locales/pt/play.json";
import { positionName } from "@/lib/positionName";

describe("positions", () => {
  it("are in the player's language, whatever word the table uses", async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: "fr", resources: Object.fromEntries(Object.entries({ en, es, fr, pt }).map(([l, play]) => [l, { play }])) });
    const say = (lng: string, word: string) => positionName(word, i18n.getFixedT(lng, "play") as never);
    expect(["Goalkeeper", "Defender", "Midfielder", "Attacker", "Forward"].map((w) => say("fr", w))).toEqual(["Gardien", "Défenseur", "Milieu", "Attaquant", "Attaquant"]);
    expect(say("pt", "Goalkeeper")).toBe("Goleiro");
    expect(say("es", "Forward")).toBe("Delantero");
    expect(say("en", "Attacker")).toBe("Attacker");
    expect(say("es", "Libero")).toBe("Libero");
  });
});
