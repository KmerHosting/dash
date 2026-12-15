import { describe, expect, it } from "vitest";
import { appUrl } from "@/lib/app-urls";

const test: Array<[string, string | undefined]> = [
  ["https://lxc.kmerhosting.com", "https://lxc-test.kmerhosting.com/"],
  ["https://admin.dash.kmerhosting.com", undefined],
];

describe("appUrl", () => {
  it("sends production addresses to the configured test copy", () => {
    expect(appUrl("https://lxc.kmerhosting.com/login?kh_sso=abc&return_to=%2Fdashboard", test)).toBe(
      "https://lxc-test.kmerhosting.com/login?kh_sso=abc&return_to=%2Fdashboard",
    );
    expect(appUrl("https://lxc.kmerhosting.com", test)).toBe("https://lxc-test.kmerhosting.com");
  });

  it("leaves other addresses alone", () => {
    expect(appUrl("https://lxc.kmerhosting.com.evil.example/x", test)).toBe("https://lxc.kmerhosting.com.evil.example/x");
    expect(appUrl("https://admin.dash.kmerhosting.com/", test)).toBe("https://admin.dash.kmerhosting.com/");
    expect(appUrl("/?view=domains", test)).toBe("/?view=domains");
  });
});
