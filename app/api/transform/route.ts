import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { validateImage } from "@/lib/validation";
import { parseRoomMeasurements } from "@/lib/measurements";
import { deletePrivateDesign, savePrivateImage } from "@/lib/storage";
import { getImageProvider } from "@/lib/ai/provider";
import { FREE_STYLES, ROOM_STYLES, ROOM_TYPES } from "@/lib/ai/prompts";
import { jobs } from "@/lib/job-store";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
export const runtime = "nodejs";
export const maxDuration = 120;
export async function POST(request: Request) {
  let designId: string | undefined;
  let ownerId: string | undefined;
  let usageId: string | undefined;
  let projectId: string | undefined;
  let database: ReturnType<typeof createSupabaseAdminClient> | undefined;
  try {
    const form = await request.formData();
    const file = form.get("image"); const style = form.get("style"); const roomType = form.get("roomType"); const instructions = form.get("instructions");
    const projectValue = form.get("projectId");
    if (!(file instanceof File)) return NextResponse.json({ error: "An image is required." }, { status: 400 });
    if (typeof style !== "string" || !ROOM_STYLES.includes(style as typeof ROOM_STYLES[number])) return NextResponse.json({ error: "Invalid interior style." }, { status: 400 });
    if (typeof roomType !== "string" || !ROOM_TYPES.includes(roomType as typeof ROOM_TYPES[number])) return NextResponse.json({ error: "Invalid room type." }, { status: 400 });
    if (instructions !== null && typeof instructions !== "string") return NextResponse.json({ error: "Invalid instructions." }, { status: 400 });
    const measurements = parseRoomMeasurements({ width: form.get("measurementWidth") as string | null, length: form.get("measurementLength") as string | null, height: form.get("measurementHeight") as string | null, unit: form.get("measurementUnit") as string | null });
    const validated = await validateImage(file);
    const provider = getImageProvider();
    if (!provider) return NextResponse.json({ mode: "demo", status: "preview_only", message: "Demo mode is active. No transformed image has been generated.", selectedStyle: style, roomType });

    if (process.env.NODE_ENV === "production" && (!isSupabaseConfigured() || !isSupabaseAdminConfigured())) {
      return NextResponse.json({ error: "Accounts and persistent storage must be configured before live transformations are enabled." }, { status: 503 });
    }
    if (isSupabaseConfigured()) {
      const auth = await createSupabaseServerClient();
      const { data: { user } } = await auth.auth.getUser();
      if (!user) return NextResponse.json({ error: "Create a free account to use your first transformation." }, { status: 401 });
      if (!isSupabaseAdminConfigured()) return NextResponse.json({ error: "Billing database service credentials are missing." }, { status: 503 });
      if (typeof projectValue !== "string" || !/^[a-f0-9-]{36}$/i.test(projectValue)) return NextResponse.json({ error: "Choose a saved room project first." }, { status: 400 });
      ownerId = user.id;
      projectId = projectValue;
      database = createSupabaseAdminClient();
      const { data, error } = await database.rpc("reserve_roomshift_generation", { p_user_id: user.id, p_project_id: projectId });
      if (error) throw new Error("Unable to verify your transformation allowance.");
      const reservation = Array.isArray(data) ? data[0] : data;
      if (!reservation?.allowed) {
        const reason = reservation?.reason;
        const message = reason === "period_limit_reached" ? `You have used all ${reservation.monthly_limit} transformations this month.` : reason === "free_trial_used" ? "Your one free transformation has been used. Get ROOMSHIFT Plus for 20 transformations each month." : "Choose a room project that belongs to your account.";
        return NextResponse.json({ error: message, reason }, { status: reason === "project_required" ? 400 : 402 });
      }
      usageId = reservation.usage_id;
      if (reservation.plan_tier === "free" && !FREE_STYLES.includes(style as typeof FREE_STYLES[number])) {
        await database.rpc("release_roomshift_generation", { p_usage_id: usageId });
        usageId = undefined;
        return NextResponse.json({ error: "That style is part of Plus. Choose Scandinavian, Japandi, or Cozy for your free design." }, { status: 402 });
      }
    }

    designId = randomUUID();
    const jobId = randomUUID();
    jobs.set(jobId, { status: "processing" });
    await savePrivateImage(designId, validated.buffer, "original", ownerId);
    const result = await provider.transform({ image: validated.buffer, mimeType: validated.mimeType, style: style as typeof ROOM_STYLES[number], roomType, instructions: typeof instructions === "string" ? instructions : "", measurements });
    await savePrivateImage(designId, result.image, "result", ownerId);
    if (ownerId && projectId && database) {
      const { error: designError } = await database.from("roomshift_designs").insert({ id: designId, user_id: ownerId, project_id: projectId, title: `${roomType} concept`, style, room_type: roomType, measurements: measurements || null, is_saved: false });
      if (designError) throw new Error("Unable to save design to your account.");
      const { error: completeError } = await database.rpc("complete_roomshift_generation", { p_usage_id: usageId, p_design_id: designId });
      if (completeError) throw new Error("Unable to record transformation usage.");
    }
    jobs.set(jobId, { status: "completed", designId });
    return NextResponse.json({ mode: "live", jobId, designId, status: "completed", resultUrl: `/api/designs/${designId}/result`, originalUrl: `/api/designs/${designId}/original` });
  } catch (error) {
    if (usageId && database) await Promise.resolve(database.rpc("release_roomshift_generation", { p_usage_id: usageId })).catch(() => undefined);
    if (designId) await deletePrivateDesign(designId, ownerId).catch(() => undefined);
    const message = error instanceof Error ? error.message : "Unexpected transformation error.";
    const status = message.includes("OPENAI_API_KEY") || message.includes("Unsupported image provider") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
