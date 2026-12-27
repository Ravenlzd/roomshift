import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
export const runtime = "nodejs";
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!/^[a-f0-9-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
    if (!isSupabaseAdminConfigured()) return NextResponse.json({ error: "Project storage is not configured." }, { status: 503 });
    const auth = await createSupabaseServerClient();
    const { data: { user } } = await auth.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const db = createSupabaseAdminClient();
    const { data: designs, error: listError } = await db.from("roomshift_designs").select("id").eq("project_id", id).eq("user_id", user.id);
    if (listError) throw listError;
    const paths = (designs || []).flatMap(design => [`${user.id}/${design.id}/original.png`, `${user.id}/${design.id}/result.png`]);
    if (paths.length) {
      const { error: storageError } = await db.storage.from("roomshift-designs").remove(paths);
      if (storageError) throw storageError;
    }
    const { error } = await db.from("roomshift_projects").delete().eq("id", id).eq("user_id", user.id);
    if (error) throw error;
    return NextResponse.json({ deleted: true, id });
  } catch { return NextResponse.json({ error: "Unable to delete project." }, { status: 500 }); }
}
