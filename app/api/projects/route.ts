import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
export const runtime = "nodejs";
export async function GET() {
  try {
    if (!isSupabaseAdminConfigured()) return NextResponse.json({ error: "Project storage is not configured." }, { status: 503 });
    const auth = await createSupabaseServerClient();
    const { data: { user } } = await auth.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const { data, error } = await createSupabaseAdminClient().from("roomshift_projects").select("id,name,created_at").eq("user_id", user.id).order("created_at", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ projects: data || [] });
  } catch { return NextResponse.json({ error: "Unable to load projects." }, { status: 500 }); }
}
export async function POST(request: Request) {
  try {
    if (!isSupabaseAdminConfigured()) return NextResponse.json({ error: "Project storage is not configured." }, { status: 503 });
    const auth = await createSupabaseServerClient();
    const { data: { user } } = await auth.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const body = await request.json() as { name?: unknown };
    if (typeof body.name !== "string") return NextResponse.json({ error: "Enter a project name." }, { status: 400 });
    const { data, error } = await createSupabaseAdminClient().rpc("create_roomshift_project", { p_user_id: user.id, p_name: body.name });
    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    if (!result?.created) {
      const message = result?.reason === "project_limit_reached" ? `Your plan allows ${result.project_limit} saved room projects.` : result?.reason === "duplicate_name" ? "A project with that name already exists." : "Enter a project name of 1–60 characters.";
      return NextResponse.json({ error: message }, { status: 409 });
    }
    return NextResponse.json({ project: { id: result.project_id, name: result.project_name } }, { status: 201 });
  } catch { return NextResponse.json({ error: "Unable to create project." }, { status: 500 }); }
}
