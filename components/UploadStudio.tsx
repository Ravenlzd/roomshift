/* eslint-disable @next/next/no-img-element -- Blob previews and private API image URLs need native image elements. */
"use client";
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import Link from "next/link";
import StylePicker from "./StylePicker";
import ComparisonSlider from "./ComparisonSlider";
import CollectionGrid from "./CollectionGrid";
import type { RoomStyle } from "@/lib/ai/prompts";
import { FREE_STYLES } from "@/lib/ai/prompts";
import { LOCAL_DESIGNS_KEY, type SavedDesign } from "@/lib/designs";
type Result = { mode: "demo" | "live"; status: string; message?: string; designId?: string; resultUrl?: string; originalUrl?: string };
type Project = { id: string; name: string };
type PlanTier = "unknown" | "guest" | "free" | "plus";
const MAX_UPLOAD_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB || 4);
const MAX_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function UploadStudio() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [style, setStyle] = useState<RoomStyle>("Japandi");
  const [roomType, setRoomType] = useState("Living room");
  const [instructions, setInstructions] = useState("");
  const [measurementWidth, setMeasurementWidth] = useState("");
  const [measurementLength, setMeasurementLength] = useState("");
  const [measurementHeight, setMeasurementHeight] = useState("");
  const [measurementUnit, setMeasurementUnit] = useState<"m" | "ft">("m");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [saved, setSaved] = useState(false);
  const [planTier, setPlanTier] = useState<PlanTier>("unknown");
  const [freeUsed, setFreeUsed] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
  const [projectBusy, setProjectBusy] = useState(false);
  const [projectError, setProjectError] = useState("");

  useEffect(() => () => { if (preview.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    let mounted = true;
    async function loadAccount() {
      try {
        const response = await fetch("/api/billing/account", { cache: "no-store" });
        if (response.status === 401) { if (mounted) setPlanTier("guest"); return; }
        if (!response.ok) return;
        const account = await response.json() as { planTier?: PlanTier; used?: number };
        if (!mounted) return;
        setPlanTier(account.planTier === "plus" ? "plus" : "free");
        setFreeUsed(account.planTier !== "plus" && (account.used || 0) >= 1);
        const projectResponse = await fetch("/api/projects", { cache: "no-store" });
        if (!projectResponse.ok) return;
        const body = await projectResponse.json() as { projects?: Project[] };
        if (!mounted) return;
        const loaded = Array.isArray(body.projects) ? body.projects : [];
        setProjects(loaded);
        setProjectId(loaded[0]?.id || "");
      } catch { /* Local demo works without account services. */ }
    }
    void loadAccount();
    return () => { mounted = false; };
  }, []);

  function selectFile(selected: File | undefined) {
    if (!selected) return;
    setError(""); setResult(null); setSaved(false);
    if (!TYPES.includes(selected.type)) { setError("Choose a JPEG, PNG or WebP image."); return; }
    if (selected.size > MAX_BYTES) { setError(`Your image must be smaller than ${MAX_UPLOAD_MB} MB.`); return; }
    setFile(selected); setPreview(URL.createObjectURL(selected));
  }
  function onDrop(event: DragEvent<HTMLDivElement>) { event.preventDefault(); selectFile(event.dataTransfer.files[0]); }
  function onInput(event: ChangeEvent<HTMLInputElement>) { selectFile(event.target.files?.[0]); event.target.value = ""; }
  function clearFile() { setFile(null); setPreview(""); setResult(null); setError(""); setSaved(false); }

  async function createProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setProjectBusy(true); setProjectError("");
    try {
      const response = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newProjectName }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to create project.");
      const project = body.project as Project;
      setProjects(current => [...current, project]); setProjectId(project.id); setNewProjectName("");
    } catch (cause) { setProjectError(cause instanceof Error ? cause.message : "Unable to create project."); }
    finally { setProjectBusy(false); }
  }

  async function deleteProject() {
    const current = projects.find(project => project.id === projectId);
    if (!current || !window.confirm(`Delete “${current.name}” and its saved concepts?`)) return;
    setProjectError("");
    try {
      const response = await fetch(`/api/projects/${current.id}`, { method: "DELETE" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to delete project.");
      const next = projects.filter(project => project.id !== current.id);
      setProjects(next); setProjectId(next[0]?.id || "");
      window.dispatchEvent(new Event("roomshift:collection-updated"));
    } catch (cause) { setProjectError(cause instanceof Error ? cause.message : "Unable to delete project."); }
  }

  async function transform() {
    if (!file || busy || planTier === "guest" || ((planTier === "free" || planTier === "plus") && !projectId)) return;
    setBusy(true); setError(""); setResult(null); setSaved(false);
    try {
      const body = new FormData(); body.append("image", file); body.append("style", style); body.append("roomType", roomType); body.append("instructions", instructions);
      body.append("measurementWidth", measurementWidth); body.append("measurementLength", measurementLength); body.append("measurementHeight", measurementHeight); body.append("measurementUnit", measurementUnit);
      if (projectId) body.append("projectId", projectId);
      const response = await fetch("/api/transform", { method: "POST", body });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || "Transformation failed.");
      setResult(data as Result);
      if (planTier === "free" && (data as Result).mode === "live") setFreeUsed(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  async function saveDesign() {
    if (!result?.designId || !result.resultUrl) return;
    try {
      const response = await fetch("/api/designs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: result.designId }) });
      if (response.ok) { setSaved(true); window.dispatchEvent(new Event("roomshift:collection-updated")); return; }
      const existing: SavedDesign[] = JSON.parse(localStorage.getItem(LOCAL_DESIGNS_KEY) || "[]");
      const projectName = projects.find(project => project.id === projectId)?.name;
      const design: SavedDesign = { id: result.designId, title: `${roomType} concept`, style, image: result.resultUrl, createdAt: new Date().toISOString(), projectName };
      localStorage.setItem(LOCAL_DESIGNS_KEY, JSON.stringify([design, ...existing.filter(item => item.id !== design.id)]));
      setSaved(true); window.dispatchEvent(new Event("roomshift:collection-updated"));
    } catch { setError("Unable to save this design."); }
  }

  const stylesLocked = planTier === "free" || planTier === "guest";
  const projectLimit = planTier === "plus" ? 5 : 1;
  const canCreateProject = (planTier === "free" || planTier === "plus") && projects.length < projectLimit;
  const transformDisabled = !file || busy || planTier === "guest" || (planTier === "free" && freeUsed) || ((planTier === "free" || planTier === "plus") && !projectId);
  return <main className="studio-page">
    <header className="studio-topbar"><Link href="/" className="brand">ROOMSHIFT<span>®</span></Link><span>YOUR PERSONAL DESIGN STUDIO</span><Link href="/account">Account ↗</Link></header>
    <section className="studio-intro"><span className="eyebrow">THE DESIGN STUDIO / 001</span><h1>Make room for <em>possibility.</em></h1><p>Start with a photograph. Finish with a space that feels entirely different.</p></section>
    {planTier === "guest" && <div className="studio-plan-note">Create a free account for one room transformation. <Link href="/login">Sign in or join ↗</Link></div>}
    {planTier === "free" && <div className="studio-plan-note">{freeUsed ? "Your free transformation is used." : "Your free plan includes one transformation."} Three styles and one room project included. <Link href="/account">Explore Plus ↗</Link></div>}
    {planTier === "plus" && <div className="studio-plan-note">ROOMSHIFT Plus · 20 transformations each month · up to five room projects. <Link href="/account">Manage plan ↗</Link></div>}
    <div className="studio-layout"><section className="studio-form">
      <div className="studio-step"><span>01</span><div><h2>Bring your room.</h2><p>Upload a clear photograph of your space.</p></div></div>
      <div className={`upload-zone ${preview ? "has-image" : ""}`} onDragOver={event => event.preventDefault()} onDrop={onDrop}>{preview ? <><img src={preview} alt="Selected room"/><button type="button" className="remove-upload" onClick={clearFile}>Remove image ×</button></> : <><span className="upload-icon">↥</span><h3>Drop your room right here.</h3><p>Or choose an image from your device.</p><button type="button" className="secondary-button" onClick={() => inputRef.current?.click()}>Choose photograph</button><small>JPEG, PNG or WebP · Max {MAX_UPLOAD_MB} MB</small></>}<input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onInput}/></div>
      <div className="studio-step"><span>02</span><div><h2>Define your space.</h2><p>Choose the room type and the project it belongs to.</p></div></div>
      <select className="room-select" value={roomType} onChange={event => setRoomType(event.target.value)}>{["Bedroom","Living room","Kitchen","Office","Bathroom","Dining room","Gaming room","Other"].map(room => <option key={room}>{room}</option>)}</select>
      {(planTier === "free" || planTier === "plus") && <div className="project-picker"><label>Room project<select className="room-select" value={projectId} onChange={event => setProjectId(event.target.value)}><option value="">Choose a project</option>{projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>{projectId && <button type="button" className="project-delete" disabled={busy} onClick={() => void deleteProject()}>Delete this place</button>}{canCreateProject && <form className="new-project-form" onSubmit={createProject}><input aria-label="New room project name" value={newProjectName} onChange={event => setNewProjectName(event.target.value)} maxLength={60} placeholder="Name this place, e.g. Lake house" required/><button className="secondary-button" disabled={projectBusy}>{projectBusy ? "Adding…" : "Add place +"}</button></form>}{!canCreateProject && <p className="plan-help">{planTier === "free" ? "Free includes one saved place." : "Plus supports five saved places."}</p>}{projectError && <p className="error-message" role="alert">{projectError}</p>}</div>}
      <div className="studio-step"><span>03</span><div><h2>Add room measurements.</h2><p>Optional. Helps guide furniture scale and circulation.</p></div></div>
      <div className="measurements-grid"><label>Width<input inputMode="decimal" type="number" min="0.1" step="0.1" value={measurementWidth} onChange={event => setMeasurementWidth(event.target.value)} placeholder="4.2"/></label><label>Length<input inputMode="decimal" type="number" min="0.1" step="0.1" value={measurementLength} onChange={event => setMeasurementLength(event.target.value)} placeholder="5.1"/></label><label>Ceiling height<input inputMode="decimal" type="number" min="0.1" step="0.1" value={measurementHeight} onChange={event => setMeasurementHeight(event.target.value)} placeholder="2.7"/></label><label>Units<select value={measurementUnit} onChange={event => setMeasurementUnit(event.target.value as "m" | "ft")}><option value="m">Meters</option><option value="ft">Feet</option></select></label></div>
      <p className="measurements-note">Measurements are approximate design guidance; generated images are not construction drawings.</p>
      <div className="studio-step"><span>04</span><div><h2>Choose your aesthetic.</h2><p>{stylesLocked ? "Free includes Scandinavian, Japandi, and Cozy." : "Which direction feels like you?"}</p></div></div>
      <StylePicker value={style} onChange={setStyle} locked={!stylesLocked} freeStyles={FREE_STYLES}/>
      {stylesLocked && <p className="plan-help">Want every style? <Link href="/account">Upgrade to Plus ↗</Link></p>}
      <label className="instruction-label">Your personal touch<textarea value={instructions} onChange={event => setInstructions(event.target.value.slice(0,1000))} placeholder="Maybe warm oak floors, soft lighting, a reading corner..." maxLength={1000}/><small>{instructions.length}/1000</small></label>
      {error && <p className="error-message" role="alert">{error}</p>}
      <button type="button" className="generate-button" disabled={transformDisabled} onClick={transform}>{busy ? <><span className="spinner"/> Transforming your space…</> : planTier === "guest" ? "Sign in for your free design ↗" : freeUsed && planTier === "free" ? "Free design used · view Plus ↗" : "Transform my room ↗"}</button>
      {planTier === "guest" && <p className="privacy-note"><Link href="/login">Create a free account</Link> to get one room transformation.</p>}
      <p className="privacy-note">Your photograph is processed for this transformation and stored privately on this server when live generation is enabled. Avoid uploading sensitive personal information.</p>
    </section><section className="studio-preview"><div className="preview-heading"><span className="eyebrow">YOUR CREATIVE CANVAS</span><span>01 — 01</span></div>
      {!result && !preview && <div className="preview-empty"><span>✳</span><h2>Your next era starts here.</h2><p>Your room preview will appear here.</p></div>}
      {preview && !result && <div className="preview-image"><img src={preview} alt="Room preview"/><span>ORIGINAL ROOM</span></div>}
      {result?.mode === "demo" && <div className="demo-notice"><span>DEMO MODE · PREVIEW ONLY</span><h2>Your design is ready to configure.</h2><p>{result.message}</p><p>Connect an image provider in the server environment to create an actual transformed room image.</p></div>}
      {result?.mode === "live" && result.originalUrl && result.resultUrl && <><ComparisonSlider before={result.originalUrl} after={result.resultUrl}/><div className="result-actions"><a href={result.resultUrl} download="roomshift-transformation.png">Download image ↓</a><button onClick={saveDesign}>{saved ? "Saved ✓" : "Save concept ♡"}</button><button onClick={async () => { try { if (!navigator.share) throw new Error("Sharing is unavailable in this browser."); await navigator.share({ title: "My ROOMSHIFT design", url: window.location.href }); } catch (cause) { if (cause instanceof Error && cause.message !== "Share canceled") setError(cause.message); } }}>Share ↗</button></div></>}
      <div className="preview-footer"><span>ROOMSHIFT DESIGN STUDIO</span><span>MADE FOR YOUR SPACE.</span></div>
    </section></div><CollectionGrid key={saved ? "saved" : "collection"}/></main>;
}
