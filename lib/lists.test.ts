import { describe, expect, it } from "vitest";
import { cutOff } from "@/lib/lists";

const items = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe("cutOff", () => {
  it("shows a short list whole", () => {
    expect(cutOff([], 3)).toEqual({ shown: [], rest: [] });
    expect(cutOff(items(3), 3)).toEqual({ shown: [1, 2, 3], rest: [] });
  });
  it("never hides just one", () => {
    expect(cutOff(items(4), 3)).toEqual({ shown: [1, 2, 3, 4], rest: [] });
  });
  it("folds the rest of a long one, in the same order", () => {
    expect(cutOff(items(6), 3)).toEqual({ shown: [1, 2, 3], rest: [4, 5, 6] });
  });
});
