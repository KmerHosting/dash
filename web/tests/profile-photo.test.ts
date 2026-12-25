import { describe, expect, it } from "vitest";
import { profilePhotoSize, shrinkProfilePhoto } from "@/lib/profile-photo";

describe("profile picture size", () => {
  it("makes large pictures smaller with the same proportions", () => {
    expect(profilePhotoSize(4000, 3000)).toEqual({ width: 427, height: 320 });
    expect(profilePhotoSize(1000, 2000)).toEqual({ width: 320, height: 640 });
  });
  it("never enlarges a small picture", () => {
    expect(profilePhotoSize(100, 80)).toEqual({ width: 100, height: 80 });
  });
  it("keeps the original when the browser cannot draw it", async () => {
    expect(await shrinkProfilePhoto("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
  });
});
