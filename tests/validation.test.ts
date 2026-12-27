import {describe,expect,it} from "vitest";
import {ROOM_STYLES} from "../lib/ai/prompts";
describe("ROOMSHIFT styles",()=>{it("contains twelve interior styles",()=>expect(ROOM_STYLES).toHaveLength(12));it("includes core styles",()=>{expect(ROOM_STYLES).toContain("Japandi");expect(ROOM_STYLES).toContain("Scandinavian");expect(ROOM_STYLES).toContain("Gaming room");expect(ROOM_STYLES).toContain("Dark academia");});});
