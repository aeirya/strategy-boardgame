import { describe, expect, it } from "vitest";
import { matchPieceMoves } from "./pieceMotion";

const piece = (kind: string, x: number, y = 0) => ({ kind, x, y });

describe("matchPieceMoves", () => {
  it("pairs a departed unit with its nearest arrival of the same kind", () => {
    const result = matchPieceMoves(
      [piece("a:infantry", 0), piece("a:infantry", 100), piece("b:cavalry", 50)],
      [piece("a:infantry", 0), piece("a:infantry", 130), piece("b:cavalry", 50)]
    );
    expect(result.moved).toEqual([{ from: piece("a:infantry", 100), to: piece("a:infantry", 130) }]);
    expect(result.added).toEqual([]);
    expect(result.removed).toEqual([]);
  });

  it("reports recruits and losses without sliding one kind into another", () => {
    const result = matchPieceMoves([piece("b:cavalry", 50)], [piece("a:infantry", 50)]);
    expect(result).toEqual({ moved: [], added: [piece("a:infantry", 50)], removed: [piece("b:cavalry", 50)] });
  });
});
