import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
const root = path.resolve(process.env.STORAGE_DIR || "./private-storage");
const bucket = "roomshift-designs";
function safeId(id: string) { if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error("Invalid resource identifier."); return id; }
function safeOwner(id: string) { return safeId(id); }
export function createDesignId() { return randomUUID(); }
export async function savePrivateImage(id: string, image: Buffer, type: "original" | "result", ownerId?: string) {
  const safe = safeId(id);
  if (isSupabaseAdminConfigured()) {
    if (!ownerId) throw new Error("Design owner is required for cloud storage.");
    const path = `${safeOwner(ownerId)}/${safe}/${type}.png`;
    const { error } = await createSupabaseAdminClient().storage.from(bucket).upload(path, image, { contentType: "image/png", upsert: false });
    if (error) throw new Error(`Private image storage failed: ${error.message}`);
    return;
  }
  if (process.env.NODE_ENV === "production") throw new Error("Persistent private storage is not configured.");
  const directory = path.join(root, safe);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, `${type}.png`), image, { flag: "wx", mode: 0o600 });
}
export async function readPrivateImage(id: string, type: "original" | "result", ownerId?: string) {
  const safe = safeId(id);
  if (isSupabaseAdminConfigured()) {
    if (!ownerId) throw new Error("Design owner is required for cloud storage.");
    const path = `${safeOwner(ownerId)}/${safe}/${type}.png`;
    const { data, error } = await createSupabaseAdminClient().storage.from(bucket).download(path);
    if (error || !data) throw new Error("Image unavailable.");
    return Buffer.from(await data.arrayBuffer());
  }
  if (process.env.NODE_ENV === "production") throw new Error("Persistent private storage is not configured.");
  return readFile(path.join(root, safe, `${type}.png`));
}
export async function deletePrivateDesign(id: string, ownerId?: string) {
  const safe = safeId(id);
  if (isSupabaseAdminConfigured()) {
    if (!ownerId) throw new Error("Design owner is required for cloud storage.");
    const db = createSupabaseAdminClient();
    const { error: storageError } = await db.storage.from(bucket).remove([`${safeOwner(ownerId)}/${safe}/original.png`, `${safeOwner(ownerId)}/${safe}/result.png`]);
    if (storageError) throw new Error("Unable to remove private design files.");
    const { error } = await db.from("roomshift_designs").delete().eq("id", safe).eq("user_id", ownerId);
    if (error) throw new Error("Unable to remove design record.");
    return;
  }
  if (process.env.NODE_ENV === "production") throw new Error("Persistent private storage is not configured.");
  await rm(path.join(root, safe), { recursive: true, force: true });
}
