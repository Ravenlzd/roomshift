import type { RoomMeasurements } from "./ai/prompts";
export function parseRoomMeasurements(input: { width: string | null; length: string | null; height: string | null; unit: string | null }): RoomMeasurements | undefined {
  const values = [input.width, input.length, input.height].map(value => value?.trim() || "");
  if (values.every(value => !value)) return undefined;
  if (values.some(value => !value)) throw new Error("Enter width, length, and ceiling height, or leave all three blank.");
  const unit = input.unit === "ft" ? "ft" : input.unit === "m" || !input.unit ? "m" : undefined;
  if (!unit) throw new Error("Choose meters or feet.");
  const [width, length, height] = values.map(value => Number(value.replace(",", ".")));
  const maxRoomDimension = unit === "m" ? 50 : 164;
  const maxCeilingHeight = unit === "m" ? 15 : 50;
  if (![width, length, height].every(Number.isFinite) || width <= 0 || length <= 0 || height <= 0 || width > maxRoomDimension || length > maxRoomDimension || height > maxCeilingHeight) {
    throw new Error(`Enter valid room measurements in ${unit === "m" ? "meters" : "feet"}.`);
  }
  return { width, length, height, unit };
}
