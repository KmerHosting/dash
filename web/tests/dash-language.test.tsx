import { LOCALES } from "@/lib/locales";
import { describe, expect, it } from "vitest";
import { campaignText, type CampaignTexts } from "@/lib/campaign-text";
import { dashCopy } from "@/lib/dash-i18n";

const campaign: CampaignTexts = {
  message: { en: "{percent}% off until {end}.", fr: "{percent} % jusqu’au {end}." },
  actionLabel: { en: "Order now", fr: "Commander" },
  translations: { es: { message: "{percent} % hasta el {end}." } },
  percent: 50, minTopupMicros: null, promoCode: null, endsAt: "2026-12-31T23:00:00Z",
};

describe("language of the dashboard", () => {
  it("keeps the chosen language, not the one it was copied from", () => {
    for (const { code } of LOCALES) expect(dashCopy(code).locale).toBe(code);
  });
  it("shows the banner in the visitor's language, else in English", () => {
    expect(campaignText(campaign, "es")).toBe("50 % hasta el 31 de diciembre, 10:59 PM UTC.");
    expect(campaignText(campaign, "fr")).toBe("50 % jusqu’au 31 décembre, 10:59 PM UTC.");
    expect(campaignText(campaign, "ta")).toBe("50% off until Dec 31, 10:59 PM UTC.");
  });
});
