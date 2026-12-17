import { expect, it } from "vitest";
import { countryCodeForCountry, flagForCountry } from "../countries";

it("recognizes ISO country codes, English names and existing Polish/German aliases", () => {
  expect(countryCodeForCountry(" de ")).toBe("DE");
  expect(countryCodeForCountry("Germany")).toBe("DE");
  expect(countryCodeForCountry("Niemcy")).toBe("DE");
  expect(countryCodeForCountry("Deutschland")).toBe("DE");
  expect(countryCodeForCountry("NZ")).toBe("NZ");
  expect(countryCodeForCountry("New Zealand")).toBe("NZ");
  expect(flagForCountry("Polska")).toBe("🇵🇱");
});
it.each(["", "Unknown", "ZZ", "__proto__", "constructor", "<script>"])(
  "does not invent flags or CSS for an unknown country: %s",
  (country) => {
    expect(countryCodeForCountry(country)).toBeNull();
    expect(flagForCountry(country)).toBeNull();
  },
);
