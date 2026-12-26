import { describe, expect, it } from "vitest";
import { kineticEnergy } from "../src/energy";
import { simulate } from "../src/simulation";
describe("Energy model", () => {
  it("calculates kinetic energy", () => expect(kineticEnergy(2, 3)).toBe(9));
  it("rejects negative mass", () =>
    expect(() => kineticEnergy(-1, 3)).toThrow());
  it("formats simulation result", () =>
    expect(simulate(2, 3).label).toBe("9.00 J"));
});
