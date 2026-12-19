import { describe, expect, it } from "vitest";
import {
  callingCodeForCountry,
  callingCodeMatchesCountry,
  countriesWithoutCallingCode,
  countryIsoForValue,
  normalizeCallingCode,
  normalizeCustomerCountry,
} from "../src/lib/phone-country";

describe("customer country and calling code", () => {
  it("normalises calling codes to digits only", () => {
    for (const value of ["+237", "237", "0237", "00237", " +237 "]) expect(normalizeCallingCode(value)).toBe("237");
    expect(normalizeCallingCode("092")).toBe("92");
    expect(normalizeCallingCode("")).toBe("");
  });

  it("resolves ISO codes and legacy labels to an ISO code", () => {
    expect(countryIsoForValue("CM")).toBe("CM");
    expect(countryIsoForValue("cm")).toBe("CM");
    expect(countryIsoForValue("Cameroon")).toBe("CM");
    expect(countryIsoForValue("Atlantis")).toBe("");
    expect(countryIsoForValue("237")).toBe("");
  });

  it("prefills and checks the calling code of a country", () => {
    expect(callingCodeForCountry("CM")).toBe("237");
    expect(callingCodeForCountry("Cameroon")).toBe("237");
    expect(callingCodeMatchesCountry("237", "CM")).toBe(true);
    expect(callingCodeMatchesCountry("880", "CM")).toBe(false);
    expect(callingCodeMatchesCountry("", "CM")).toBe(true);
    expect(callingCodeMatchesCountry("237", null)).toBe(true);
  });

  it("requires a country and a known calling code", () => {
    expect(normalizeCustomerCountry({ country: "", callingCode: "237" })).toEqual({ ok: false, problem: "country_required" });
    expect(normalizeCustomerCountry({ country: "CM", callingCode: "607" })).toEqual({ ok: false, problem: "calling_code_invalid" });
    expect(normalizeCustomerCountry({ country: "Cameroun", callingCode: "237" })).toEqual({ ok: false, problem: "country_required" });
    expect(normalizeCustomerCountry({ country: "Cameroon", callingCode: "+0237" })).toEqual({ ok: true, country: "CM", callingCode: "237" });
    expect(normalizeCustomerCountry({ country: "", callingCode: "", requireCountry: false })).toEqual({ ok: true, country: "", callingCode: "" });
  });

  it("knows a calling code for nearly every country in the picker", () => {
    expect(countriesWithoutCallingCode().length).toBeLessThan(15);
  });
});
