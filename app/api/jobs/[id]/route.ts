import { NextResponse } from "next/server";
import { jobs } from "@/lib/job-store";
export const runtime="nodejs";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) { const {id}=await params; if(!/^[a-f0-9-]{36}$/i.test(id)) return NextResponse.json({error:"Invalid job ID."},{status:400}); const job=jobs.get(id); if(!job) return NextResponse.json({error:"Job not found."},{status:404}); return NextResponse.json(job); }
