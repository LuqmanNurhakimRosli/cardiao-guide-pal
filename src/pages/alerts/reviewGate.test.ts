import { describe, expect, it } from "vitest";
import { nextRequiredStep } from "./reviewGate";

describe("nextRequiredStep (F5: CHA₂DS₂-VASc → HAS-BLED → action review)", () => {
  it("asks for AF confirmation while the CDSS has not run", () => {
    expect(
      nextRequiredStep({
        status: "awaiting_confirmation",
        chaConfirmed: true,
        hasBledConfirmed: true,
      }),
    ).toBe("af");
  });

  it("asks for CHA₂DS₂-VASc when neither score is confirmed", () => {
    expect(
      nextRequiredStep({ status: "complete", chaConfirmed: null, hasBledConfirmed: null }),
    ).toBe("cha");
  });

  it("asks for HAS-BLED once CHA₂DS₂-VASc is confirmed", () => {
    expect(
      nextRequiredStep({ status: "complete", chaConfirmed: true, hasBledConfirmed: null }),
    ).toBe("hasbled");
  });

  it("treats a false CHA₂DS₂-VASc confirmation as unconfirmed", () => {
    expect(
      nextRequiredStep({ status: "complete", chaConfirmed: false, hasBledConfirmed: true }),
    ).toBe("cha");
  });

  it("opens the action review once both scores are confirmed", () => {
    expect(
      nextRequiredStep({ status: "complete", chaConfirmed: true, hasBledConfirmed: true }),
    ).toBe("review");
  });

  it("keeps the order: HAS-BLED confirmed does not skip CHA₂DS₂-VASc", () => {
    expect(
      nextRequiredStep({ status: "complete", chaConfirmed: undefined, hasBledConfirmed: true }),
    ).toBe("cha");
  });
});
