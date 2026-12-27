/* eslint-disable @next/next/no-img-element -- Blob previews and private API image URLs need native image elements. */
"use client";
import { useEffect, useState } from "react";
import type { SavedDesign } from "@/lib/designs";
const KEY = "roomshift-designs";
const COLLECTIONS = ["My Bedroom", "Dream Apartment", "Office Ideas", "Gaming Setup", "Future Home"];

export default function CollectionGrid() {
  const [designs, setDesigns] = useState<SavedDesign[]>([]);
  const [collection, setCollection] = useState(COLLECTIONS[0]);
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const response = await fetch("/api/designs", { cache: "no-store" });
        if (response.ok) {
          const body = await response.json() as { designs?: SavedDesign[] };
          if (mounted && Array.isArray(body.designs)) { setDesigns(body.designs); return; }
        }
      } catch { /* Local demo collections remain available without account setup. */ }
      try {
        const parsed: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
        if (mounted) setDesigns(Array.isArray(parsed) ? parsed.filter((x): x is SavedDesign => !!x && typeof x.id === "string" && typeof x.image === "string") : []);
      } catch { if (mounted) setDesigns([]); }
    };
    void load();
    const refresh = () => { void load(); };
    window.addEventListener("roomshift:collection-updated", refresh);
    return () => { mounted = false; window.removeEventListener("roomshift:collection-updated", refresh); };
  }, []);
  async function remove(id: string) {
    try {
      const response = await fetch(`/api/designs/${id}`, { method: "DELETE" });
      if (response.ok) { setDesigns(items => items.filter(item => item.id !== id)); return; }
    } catch { /* Fall back to the local collection. */ }
    const next = designs.filter(item => item.id !== id);
    setDesigns(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  }
  return <section className="collection-section"><div className="collection-heading"><div><span className="eyebrow">YOUR PRIVATE SPACE · SAVED DESIGNS</span><h2>Saved concepts.</h2></div><select value={collection} onChange={event => setCollection(event.target.value)} aria-label="Collection">{COLLECTIONS.map(name => <option key={name}>{name}</option>)}</select></div>{designs.length === 0 ? <div className="empty-collection"><span>✳</span><h3>Your next favorite room belongs here.</h3><p>Save a transformation to start your collection.</p></div> : <div className="saved-grid">{designs.map(design => <article className="saved-card" key={design.id}><img src={design.image} alt={design.title}/><div><h3>{design.title}</h3><p>{design.style} · {design.projectName || collection}</p><button onClick={() => void remove(design.id)}>Remove</button></div></article>)}</div>}</section>;
}
