import { NextResponse } from "next/server";
import { deletePrivateDesign } from "@/lib/storage";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
export const runtime = "nodejs";
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    let ownerId: string | undefined;
    if (isSupabaseConfigured()) {
      const auth = await createSupabaseServerClient();
      const { data: { user } } = await auth.auth.getUser();
      if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
      ownerId = user.id;
    }
    await deletePrivateDesign(id, ownerId);
    return NextResponse.json({ deleted: true, id });
  } catch { return NextResponse.json({ error: "Unable to delete design." }, { status: 404 }); }
}
