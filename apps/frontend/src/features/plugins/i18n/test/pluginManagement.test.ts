import { createInstance } from "i18next";
import { describe, expect, it } from "vitest";
import { registerPluginManagementResources } from "../pluginManagement";
import en from "../en.json";
import pl from "../pl.json";
import de from "../de.json";

describe("plugin management translations", () => {
  it("ships complete PL/EN/DE text and matching interpolation parameters", () => {
    for (const resource of [pl, de]) {
      expect(Object.keys(resource).sort()).toEqual(Object.keys(en).sort());
      for (const key of Object.keys(en) as Array<keyof typeof en>) {
        expect(resource[key].trim().length).toBeGreaterThan(0);
        expect(resource[key]).not.toMatch(/\uFFFD|\p{L}\?\p{L}/u);
        expect(resource[key].match(/{{[^}]+}}/g)).toEqual(en[key].match(/{{[^}]+}}/g));
      }
    }
  });

  it("registers its own namespace without replacing the installed core language pack", async () => {
    const instance = createInstance();
    await instance.init({
      lng: "de", fallbackLng: "en", defaultNS: "translation",
      resources: { de: { translation: { identifier: "Existing core translation" } } },
    });
    registerPluginManagementResources(instance);
    expect(instance.t("identifier")).toBe("Existing core translation");
    expect(instance.t("identifier", { ns: "plugin-management" })).toBe(de.identifier);
    await instance.changeLanguage("pl-PL");
    expect(instance.t("disableFirst", { ns: "plugin-management" })).toBe(pl.disableFirst);
    await instance.changeLanguage("fr");
    expect(instance.t("disableFirst", { ns: "plugin-management" })).toBe(en.disableFirst);
  });
});
