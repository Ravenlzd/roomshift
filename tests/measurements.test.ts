import { describe, expect, it } from "vitest";
import { parseRoomMeasurements } from "../lib/measurements";
import { buildTransformationPrompt } from "../lib/ai/prompts";
describe("room measurements", () => {
  it("allows dimensions to be omitted", () => expect(parseRoomMeasurements({ width: "", length: "", height: "", unit: "m" })).toBeUndefined());
  it("requires all three dimensions together", () => expect(() => parseRoomMeasurements({ width: "4", length: "", height: "2.6", unit: "m" })).toThrow(/all three/));
  it("rejects non-positive dimensions", () => expect(() => parseRoomMeasurements({ width: "0", length: "5", height: "2.5", unit: "m" })).toThrow(/valid room measurements/));
  it("adds supplied dimensions as scale guidance", () => expect(buildTransformationPrompt("Japandi", "Bedroom", "", { width: 4, length: 5, height: 2.6, unit: "m" })).toContain("Width: 4 m"));
});
