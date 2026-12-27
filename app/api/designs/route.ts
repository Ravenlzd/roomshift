import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
export const runtime = "nodejs";
export async function GET() {
  try {
    if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) return NextResponse.json({ error: "Account collections are not configured." }, { status: 503 });
    const auth = await createSupabaseServerClient();
    const { data: { user } } = await auth.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const { data, error } = await createSupabaseAdminClient().from("roomshift_designs").select("id,title,style,created_at,project:roomshift_projects(name)").eq("user_id", user.id).eq("is_saved", true).order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return NextResponse.json({ designs: (data || []).map(design => ({ id: design.id, title: design.title, style: design.style, image: `/api/designs/${design.id}/result`, createdAt: design.created_at, projectName: Array.isArray(design.project) ? design.project[0]?.name : (design.project as {name?:string}|null)?.name })) });
  } catch { return NextResponse.json({ error: "Unable to load saved designs." }, { status: 500 }); }
}
export async function POST(request: Request) {
  try {
    if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) return NextResponse.json({ error: "Account collections are not configured." }, { status: 503 });
    const auth = await createSupabaseServerClient();
    const { data: { user } } = await auth.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const body = await request.json() as { id?: unknown };
    if (typeof body.id !== "string" || !/^[a-f0-9-]{36}$/i.test(body.id)) return NextResponse.json({ error: "Invalid design ID." }, { status: 400 });
    const { data, error } = await createSupabaseAdminClient().from("roomshift_designs").update({ is_saved: true }).eq("id", body.id).eq("user_id", user.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Design not found." }, { status: 404 });
    return NextResponse.json({ saved: true, id: data.id });
  } catch { return NextResponse.json({ error: "Unable to save design." }, { status: 500 }); }
}
