import OpenAI from "openai";
import type { RoomMeasurements, RoomStyle } from "./prompts";
import { buildTransformationPrompt } from "./prompts";
export type GenerationResult = { image: Buffer; mimeType: string; provider: string; model: string };
export interface ImageProvider { transform(input: { image: Buffer; mimeType: string; style: RoomStyle; roomType: string; instructions?: string; measurements?: RoomMeasurements }): Promise<GenerationResult> }
export class ProviderError extends Error { constructor(message: string, public readonly retryable: boolean) { super(message); this.name = "ProviderError"; } }
export class OpenAIImageProvider implements ImageProvider {
 private client: OpenAI;
 constructor(apiKey: string) { this.client = new OpenAI({ apiKey }); }
 async transform(input: Parameters<ImageProvider["transform"]>[0]): Promise<GenerationResult> {
  try {
   const file = new File([new Uint8Array(input.image)], "room.png", { type: input.mimeType });
   const model = process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.6-sunburst";
   const configuredQuality = process.env.OPENAI_IMAGE_QUALITY;
   const quality = configuredQuality === "low" || configuredQuality === "medium" || configuredQuality === "high" || configuredQuality === "auto" ? configuredQuality : "high";
   const out = await this.client.images.edit({ model, image: file, prompt: buildTransformationPrompt(input.style, input.roomType, input.instructions, input.measurements), size: "auto", quality });
   const encoded = out.data?.[0]?.b64_json;
   if (!encoded) throw new ProviderError("Image provider returned no image.", true);
   return { image: Buffer.from(encoded,"base64"), mimeType:"image/png", provider:"openai", model };
  } catch (e) { if (e instanceof ProviderError) throw e; const status=(e as {status?:number})?.status; throw new ProviderError(e instanceof Error ? e.message : "Image generation failed.", !status || status===429 || status>=500); }
 }
}
export function getImageProvider(): ImageProvider | null {
 const provider=process.env.IMAGE_PROVIDER || "demo";
 if(provider==="demo") return null;
 if(provider==="openai") { const key=process.env.OPENAI_API_KEY; if(!key) throw new Error("OPENAI_API_KEY is required when IMAGE_PROVIDER=openai."); return new OpenAIImageProvider(key); }
 throw new Error(`Unsupported image provider: ${provider}`);
}
