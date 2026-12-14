"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Clipboard, Download, Plus, Sparkles, Trash2, X } from "lucide-react";
import { api, describe, download, json } from "@/lib/api";

type Note = { id: string; title: string; body: string; tag: string; updated_at: string };
type Draft = Omit<Note, "updated_at">;
const empty: Draft = { id: "", title: "", body: "", tag: "" };
const operations = [
  ["rewrite", "Improve writing"], ["summarize", "Summarize"], ["checklist", "Extract action items"],
  ["developer_prompt", "Create a development prompt"], ["translate", "Translate"],
];

export function Scratchpad() {
  const [items, setItems] = useState<Note[]>([]);
  const [q, setQuery] = useState("");
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [candidate, setCandidate] = useState("");
  const [operation, setOperation] = useState("rewrite");
  const [language, setLanguage] = useState("en");
  const [capabilities, setCapabilities] = useState<{ ready: boolean; languages: Record<string, string> }>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api<Note[]>(`/notes?q=${encodeURIComponent(q)}`, { signal: controller.signal }).then(setItems)
      .catch(problem => { if (!controller.signal.aborted) setError(describe(problem)); });
    return () => controller.abort();
  }, [q, revision]);
  useEffect(() => {
    const controller = new AbortController();
    api<{ ready: boolean; languages: Record<string, string> }>("/ai/transform/capabilities", { signal: controller.signal })
      .then(setCapabilities).catch(problem => { if (!controller.signal.aborted) setError(describe(problem)); });
    return () => controller.abort();
  }, []);

  function open(item: Draft) { setDraft(item); setCandidate(""); setMessage(""); setError(""); }
  function update<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft(current => current ? { ...current, [field]: value } : null);
    setCandidate("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      const { id, ...data } = draft;
      const stored = await api<Note>(id ? `/notes/${id}` : "/notes", json(id ? "PATCH" : "POST", data));
      setDraft(stored);
      setRevision(prev => prev + 1);
      setMessage("Note saved.");
    } catch (problem) { setError(describe(problem)); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!draft?.id || !window.confirm("Permanently delete this note?")) return;
    setError("");
    try {
      await api(`/notes/${draft.id}`, { method: "DELETE" });
      setDraft(null);
      setRevision(prev => prev + 1);
    } catch (problem) { setError(describe(problem)); }
  }
  async function transform() {
    if (!draft?.body.trim()) return;
    setBusy(true);
    setError("");
    setCandidate("");
    try {
      const transformed = await api<{ text: string }>("/ai/transform", json("POST", { text: draft.body, operation, language }));
      setCandidate(transformed.text);
    } catch (problem) { setError(describe(problem)); }
    finally { setBusy(false); }
  }

  return <section>
    <div className="workspace-heading"><div><h1>Scratchpad</h1><p>Keep notes and turn rough ideas into a document.</p></div>
      <button className="button primary" disabled={busy} onClick={() => open(empty)}><Plus size={17}/> New note</button>
    </div>
    <div className="studio-grid notes-grid">
      <div className="studio-card"><label className="search-field"><input value={q} onChange={event => setQuery(event.target.value)}
        aria-label="Search notes" placeholder="Search notes"/></label>
        {items.length ? <div className="notes-list">{items.map(item => <button key={item.id} disabled={busy}
          className="note-select" aria-pressed={draft?.id === item.id} onClick={() => open(item)}>
          <strong>{item.title}</strong><span>{item.tag || new Date(item.updated_at).toLocaleDateString()}</span>
        </button>)}</div> : <p className="empty-copy">No saved notes found.</p>}
      </div>
      {draft ? <div className="studio-card">
        <form className="form-stack" onSubmit={save}>
          <label>Title<input required value={draft.title} maxLength={160} disabled={busy}
            onChange={event => update("title", event.target.value)}/></label>
          <label>Tag<input value={draft.tag} maxLength={60} disabled={busy} onChange={event => update("tag", event.target.value)}/></label>
          <label>Note<textarea rows={10} value={draft.body} maxLength={30000} disabled={busy} dir="auto"
            onChange={event => update("body", event.target.value)}/></label>
          <div className="settings-actions">
            <button className="button primary" disabled={busy}>Save note</button>
            {draft.id && <button type="button" className="icon-button" disabled={busy} aria-label="Delete note" onClick={remove}><Trash2 size={17}/></button>}
            <button type="button" className="icon-button" disabled={busy || !draft.body} aria-label="Copy note" onClick={() =>
              navigator.clipboard.writeText(draft.body).then(() => setMessage("Copied to clipboard."))
                .catch(() => setError("Clipboard access is unavailable. Select the note text and copy it."))
            }><Clipboard size={17}/></button>
            <button type="button" className="button outline small" disabled={busy || !draft.body}
              onClick={() => download("voiceflow-note.md", `# ${draft.title}\n\n${draft.body}`, "text/markdown")}><Download size={15}/> Markdown</button>
            <button type="button" className="button outline small" disabled={busy || !draft.body}
              onClick={() => download("voiceflow-note.txt", draft.body)}><Download size={15}/> TXT</button>
            <button type="button" className="button outline small" disabled={busy || !draft.body}
              onClick={() => download("voiceflow-note.json", JSON.stringify(draft, null, 2), "application/json")}><Download size={15}/> JSON</button>
          </div>
        </form>
        {capabilities?.ready && <div className="studio-controls notes-controls">
          <label>Transformation<select value={operation} disabled={busy} onChange={event => setOperation(event.target.value)}>
            {operations.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          {operation === "translate" && <label>Output language<select value={language} disabled={busy} onChange={event => setLanguage(event.target.value)}>
            {Object.entries(capabilities.languages).filter(([id]) => id !== "auto").map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>}
          <button disabled={busy || !draft.body.trim()} type="button" className="button outline" onClick={() => void transform()}><Sparkles size={17}/> Preview change</button>
        </div>}
        {candidate && <div className="note-preview"><h2>Preview</h2><p dir="auto">{candidate}</p><div className="settings-actions">
          <button className="button primary small" onClick={() => update("body", candidate)}>Apply to draft</button>
          <button className="button outline small" onClick={() => setCandidate("")}><X size={16}/> Discard preview</button></div></div>}
      </div> : <div className="studio-card empty-copy">Choose a note or create one.</div>}
    </div>
    {message && <p className="notice" role="status">{message}</p>}
    {error && <p className="error-message" role="alert">{error}</p>}
  </section>;
}
