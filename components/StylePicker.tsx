"use client";
import { ROOM_STYLES, type RoomStyle } from "@/lib/ai/prompts";
const descriptions: Record<RoomStyle, string> = {
  Scandinavian: "Bright, natural and functional", Japandi: "Calm Japanese-Nordic harmony", "Modern luxury": "Refined and sophisticated", Minimalist: "Less, but better", Industrial: "Raw materials and bold character", Contemporary: "Fresh, balanced and modern", Vintage: "Timeless pieces and personality", Cozy: "Warm, soft and welcoming", Mediterranean: "Earthy, sun-washed living", "Dark academia": "Moody, classic and atmospheric", Futuristic: "Sculptural and forward-looking", "Gaming room": "Immersive technology and comfort"
};
export default function StylePicker({ value, onChange, locked = false, freeStyles = [] }: { value: RoomStyle; onChange: (style: RoomStyle) => void; locked?: boolean; freeStyles?: readonly RoomStyle[] }) {
  return <div className="style-selector">{ROOM_STYLES.map((style, index) => {
    const unavailable = locked && !freeStyles.includes(style);
    return <button type="button" key={style} onClick={() => onChange(style)} disabled={unavailable} aria-pressed={value === style} aria-disabled={unavailable} title={unavailable ? "Included with ROOMSHIFT Plus" : descriptions[style]} className={`style-option ${value === style ? "selected" : ""} ${unavailable ? "locked" : ""}`}><span className="style-number">{String(index + 1).padStart(2, "0")}</span><span className="style-option-copy"><strong>{style}</strong><small>{unavailable ? "Plus style · Upgrade to unlock" : descriptions[style]}</small></span><span className="style-check">{unavailable ? "⌑" : value === style ? "✓" : "+"}</span></button>;
  })}</div>;
}
