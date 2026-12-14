"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AudioLines, Clipboard, Clock3, Download, Mic, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";
import { api, describe, download, json } from "@/lib/api";
import type { Term, Transcript, Usage } from "@/lib/types";

export function Dashboard({ name }: { name: string }) {
  const [usage, setUsage] = useState<Usage>();
  const [recent, setRecent] = useState<Transcript[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([api<Usage>("/usage"), api<Transcript[]>("/dictation/history?limit=5")])
      .then(([report, items]) => { if (active) { setUsage(report); setRecent(items); } })
      .catch(problem => { if (active) setError(describe(problem)); });
    return () => { active = false; };
  }, []);
  const high = Math.max(1, ...(usage?.activity.map(day => day.words) || []));
  return <section><div className="workspace-heading"><div><h1>Hello, {name}</h1><p>Your dictation activity and recent transcripts.</p></div><Link href="/studio" className="button primary"><Mic size={17}/> New dictation</Link></div>
    <div className="stats-grid">{[
      ["Words dictated", usage?.words.toLocaleString()],
      ["Recording time", usage && `${(usage.duration / 60).toFixed(1)} min`],
      ["Est. time saved", usage && `${usage.estimated_minutes_saved} min`],
      ["Dictation speed", usage && `${usage.average_wpm} wpm`],
    ].map(([label, value]) => <article className="studio-card" key={label}><p>{label}</p><strong>{value ?? "—"}</strong></article>)}</div>
    {usage && <><p className="studio-privacy">Time saved is estimated at 40 typed words per minute, minus recording time. Dictation time remaining today is {Math.max(0, (usage.daily_limit_seconds - usage.today_seconds) / 60).toFixed(1)} minutes.</p>
      <div className="studio-card activity"><h2>Last seven days</h2><div className="activity-bars">{usage.activity.map(day => <div key={day.date} title={`${day.date}: ${day.words} words`}><span aria-label={`${day.words} words`} style={{ height: Math.max(3, (day.words / high) * 100) + "%" }}/><small>{new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(new Date(day.date))}</small></div>)}</div></div></>}
    <div className="studio-card recent"><h2>Recent transcripts</h2>{recent.length ? recent.map(item => <article key={item.id}><Clock3 size={16}/><span>{item.formatted}</span></article>) : <p>No saved transcriptions yet.</p>}</div>
    {error && <p role="alert" className="error-message">{error}</p>}
  </section>;
}

export function Vocabulary({ resource }: { resource: "dictionary" | "snippets" }) {
  const dictionary = resource === "dictionary";
  const label = dictionary ? "Dictionary" : "Snippets";
  const [items, setItems] = useState<Term[]>([]);
  const [query, setQuery] = useState("");
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<Term | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api<Term[]>(`/${resource}?q=${encodeURIComponent(query)}`, { signal: controller.signal })
      .then(setItems).catch(problem => { if (!controller.signal.aborted) setError(describe(problem)); });
    return () => controller.abort();
  }, [resource, query, revision]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api(`/${resource}${editing ? `/${editing.id}` : ""}`, json(editing ? "PATCH" : "POST", payload));
      setShowForm(false);
      setEditing(null);
      setRevision(value => value + 1);
    } catch (problem) { setError(describe(problem)); }
    finally { setBusy(false); }
  }
  async function remove(item: Term) {
    if (!window.confirm(`Delete “${item.trigger}”?`)) return;
    try {
      await api(`/${resource}/${item.id}`, { method: "DELETE" });
      setRevision(value => value + 1);
    } catch (problem) { setError(describe(problem)); }
  }
  return <section><div className="workspace-heading"><div><h1>{label}</h1><p>{dictionary ? "Use your preferred spelling for names and technical terms." : "Say a complete trigger phrase to expand reusable text."}</p></div>
    <button className="button primary" onClick={() => { setEditing(null); setShowForm(true); }}><Plus size={17}/> {dictionary ? "Add word" : "Add snippet"}</button></div>
    {showForm && <div className="studio-card edit-card"><div className="card-heading"><h2>{editing ? "Edit" : "Add"} {dictionary ? "dictionary entry" : "snippet"}</h2><button className="icon-button" aria-label="Close form" onClick={() => { setEditing(null); setShowForm(false); }}><X size={18}/></button></div>
      <form className="form-stack" key={editing?.id || "new"} onSubmit={save}>
        <label>Spoken phrase<input autoFocus required name="trigger" maxLength={160} defaultValue={editing?.trigger}/></label>
        <label>{dictionary ? "Preferred spelling" : "Expanded text"}<textarea required name="replacement" maxLength={dictionary ? 240 : 6000} rows={dictionary ? 2 : 5} defaultValue={editing?.replacement}/></label>
        {!dictionary && <small>Use {"{{date}}"} to insert today’s date.</small>}
        <label>Category<input name="category" maxLength={60} defaultValue={editing?.category}/></label>
        <button className="button primary" disabled={busy}>Save</button>
      </form></div>}
    <div className="studio-card"><label className="search-field"><Search size={17}/><input aria-label={`Search ${label.toLowerCase()}`} placeholder={`Search ${label.toLowerCase()}`} value={query} onChange={event => setQuery(event.target.value)}/></label>
      {items.length ? <div className="record-list">{items.map(item => <article key={item.id}>
        <div><strong>{item.trigger}</strong><p dir="auto">{item.replacement}</p>{item.category && <small>{item.category}</small>}</div>
        <div className="row-actions"><button className="icon-button" aria-label={`Edit ${item.trigger}`} onClick={() => { setEditing(item); setShowForm(true); }}><Pencil size={17}/></button>
        <button className="icon-button" aria-label={`Delete ${item.trigger}`} onClick={() => remove(item)}><Trash2 size={17}/></button></div>
      </article>)}</div> : <p className="empty-copy">No matching entries.</p>}
    </div>
    {error && <p role="alert" className="error-message">{error}</p>}
  </section>;
}

export function History() {
  const [items, setItems] = useState<Transcript[]>([]);
  const [q, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const limit = 15;
  useEffect(() => {
    const controller = new AbortController();
    api<Transcript[]>(`/dictation/history?q=${encodeURIComponent(q)}&limit=${limit + 1}&offset=${page * limit}`, { signal: controller.signal })
      .then(setItems).catch(problem => { if (!controller.signal.aborted) setError(describe(problem)); });
    return () => controller.abort();
  }, [q, page]);

  async function favorite(entry: Transcript) {
    try {
      const updated = await api<Transcript>(`/dictation/${entry.id}`, json("PATCH", { favorite: !entry.favorite }));
      setItems(values => values.map(item => item.id === entry.id ? updated : item));
    } catch (problem) { setError(describe(problem)); }
  }
  async function remove(entry: Transcript) {
    if (!window.confirm("Permanently delete this transcript?")) return;
    try {
      await api(`/dictation/${entry.id}`, { method: "DELETE" });
      setItems(values => values.filter(item => item.id !== entry.id));
    } catch (problem) { setError(describe(problem)); }
  }
  async function copy(entry: Transcript) {
    try { await navigator.clipboard.writeText(entry.formatted); setMessage("Copied to clipboard."); }
    catch { setError("Clipboard access is unavailable. Select the transcript to copy it."); }
  }

  return <section><div className="workspace-heading"><div><h1>History</h1><p>Search and manage the transcripts you chose to keep.</p></div></div>
    <div className="studio-card"><label className="search-field"><Search size={17}/><input aria-label="Search transcripts" placeholder="Search transcripts" value={q} onChange={event => { setQuery(event.target.value); setPage(0); }}/></label>
      {items.length ? <div className="record-list">{items.slice(0, limit).map(entry => <article key={entry.id}>
        <div className="history-text"><small>{new Date(entry.created_at).toLocaleString()} · {entry.word_count} words · {entry.language}</small><p dir="auto">{entry.formatted}</p><details><summary>View raw transcript</summary><p dir="auto">{entry.raw}</p></details></div>
        <div className="row-actions"><button className="icon-button" aria-label="Favorite" aria-pressed={entry.favorite} onClick={() => favorite(entry)}><Star size={17} fill={entry.favorite ? "currentColor" : "none"}/></button><button className="icon-button" aria-label="Copy transcript" onClick={() => copy(entry)}><Clipboard size={17}/></button>
          <button className="icon-button" aria-label="Download transcript" onClick={() => download("voiceflow-transcript.txt", entry.formatted)}><Download size={17}/></button><button className="icon-button" aria-label="Delete transcript" onClick={() => remove(entry)}><Trash2 size={17}/></button></div>
      </article>)}</div> : <div className="empty-copy"><AudioLines size={22}/><p>No transcripts found.</p></div>}
      {(page > 0 || items.length > limit) && <div className="row-actions pager"><button className="button outline small" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button><button className="button outline small" disabled={items.length <= limit} onClick={() => setPage(page + 1)}>Next</button></div>}
    </div>
    {message && <p role="status" className="notice">{message}</p>}
    {error && <p role="alert" className="error-message">{error}</p>}
  </section>;
}
