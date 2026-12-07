import { describe, expect, it } from "vitest";
import { generateMatches, matchPairKey } from "./matching";

const participantIds = ["ali", "ayse", "can", "deniz"];

describe("generateMatches", () => {
  it("creates one single-cycle assignment without self matches", () => {
    const matches = generateMatches(participantIds, new Set(), () => 0.5);

    expect(matches).toHaveLength(participantIds.length);
    expect(new Set(matches.map((match) => match.giverId))).toEqual(
      new Set(participantIds)
    );
    expect(new Set(matches.map((match) => match.receiverId))).toEqual(
      new Set(participantIds)
    );
    expect(matches.every((match) => match.giverId !== match.receiverId)).toBe(
      true
    );
  });

  it("does not reuse a forbidden directed pair", () => {
    const forbiddenPairs = new Set([matchPairKey("ali", "ayse")]);
    const matches = generateMatches(participantIds, forbiddenPairs, () => 0.5);

    expect(
      matches.some(
        (match) => match.giverId === "ali" && match.receiverId === "ayse"
      )
    ).toBe(false);
  });

  it("reports when previous matches make a draw impossible", () => {
    const forbiddenPairs = new Set(
      participantIds
        .filter((receiverId) => receiverId !== "ali")
        .map((receiverId) => matchPairKey("ali", receiverId))
    );

    expect(() =>
      generateMatches(participantIds, forbiddenPairs, () => 0.5)
    ).toThrow("No valid match exists");
  });
});
