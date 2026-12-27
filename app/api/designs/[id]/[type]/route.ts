import { NextResponse } from "next/server";
import { readPrivateImage } from "@/lib/storage";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; type: string }> }) {
  try {
    const { id, type } = await params;
    if (type !== "original" && type !== "result") return NextResponse.json({ error: "Invalid image type." }, { status: 400 });
    let ownerId: string | undefined;
    if (isSupabaseConfigured()) {
      const auth = await createSupabaseServerClient();
      const { data: { user } } = await auth.auth.getUser();
      if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
      ownerId = user.id;
    }
    const image = await readPrivateImage(id, type, ownerId);
    return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return NextResponse.json({ error: "Image unavailable." }, { status: 404 }); }
}
