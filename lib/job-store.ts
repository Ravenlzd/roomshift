export type Job = { status: "processing" | "completed" | "failed"; error?: string; designId?: string };
export const jobs = new Map<string, Job>();
