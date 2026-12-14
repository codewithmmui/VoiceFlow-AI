"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AudioLines, BadgeDollarSign, BookOpen, CircleHelp, ClipboardList, Download, History as HistoryIcon, House, LogOut, Menu, NotebookPen, Settings, Shield, Trash2 } from "lucide-react";
import { api, ApiError, describe, download, json } from "@/lib/api";
import type { Capabilities, Profile } from "@/lib/types";
import { Brand } from "./brand";
import { SubscriptionPanel } from "./commercial";
import { DictationStudio } from "./dictation-studio";
import { Scratchpad } from "./scratchpad";
import { Dashboard, History, Vocabulary } from "./workspace-data";

const navigation = [
  { id: "home", label: "Home", icon: House },
  { id: "dictation", label: "Dictation Studio", icon: AudioLines },
  { id: "scratchpad", label: "Scratchpad", icon: NotebookPen },
  { id: "history", label: "History", icon: HistoryIcon },
  { id: "dictionary", label: "Dictionary", icon: BookOpen },
  { id: "snippets", label: "Snippets", icon: ClipboardList },
  { id: "subscription", label: "Subscription", icon: BadgeDollarSign },
  { id: "settings", label: "Settings", icon: Settings },
];
type Preferences = { save_history: boolean };

function AccountSettings({ preferences, onChange }: { preferences: Preferences; onChange: (value: Preferences) => void }) {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showDelete, setShowDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function change(value: boolean) {
    setError("");
    setBusy(true);
    try {
      const updated = await api<Preferences>("/settings", json("PATCH", { save_history: value }));
      onChange(updated);
      setMessage(value ? "Transcript history enabled." : "Transcript history disabled.");
    } catch (problem) { setError(describe(problem)); }
    finally { setBusy(false); }
  }
  async function clear() {
    if (!window.confirm("Permanently delete all saved transcriptions?")) return;
    setError("");
    try {
      await api("/settings/history", { method: "DELETE" });
      setMessage("Transcription history deleted.");
    } catch (problem) { setError(describe(problem)); }
  }
  async function exportData() {
    setError("");
    try {
      const data = await api<unknown>("/settings/export");
      download("voiceflow-account.json", JSON.stringify(data, null, 2), "application/json");
    } catch (problem) { setError(describe(problem)); }
  }
  async function removeAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/auth/account", json("DELETE", Object.fromEntries(new FormData(event.currentTarget))));
      router.replace("/");
    } catch (problem) { setError(describe(problem)); }
    finally { setBusy(false); }
  }
  return <section><div className="workspace-heading"><div><h1>Settings</h1><p>Manage transcript retention and account data.</p></div></div>
    <article className="studio-card settings-panel"><div className="card-heading"><span className="tile-icon"><Shield size={20}/></span><div><h2>Privacy</h2><p>Audio files are used temporarily for processing.</p></div></div>
      <label className="check-row"><input type="checkbox" checked={preferences.save_history} disabled={busy} onChange={event => void change(event.target.checked)}/><span><strong>Save transcription history</strong><small>Keep raw and formatted text from future recordings.</small></span></label>
      <div className="settings-actions"><button className="button outline" onClick={exportData}><Download size={17}/> Export account data</button><button className="button outline" onClick={clear}><Trash2 size={17}/> Delete saved transcripts</button></div>
    </article>
    <article className="studio-card settings-panel"><h2>Delete account</h2><p>Permanently remove your account, preferences, vocabulary, snippets, usage and transcripts.</p>
      {showDelete ? <form className="form-stack" onSubmit={removeAccount}><label>Confirm your password<input required type="password" name="password" autoComplete="current-password"/></label><div className="settings-actions"><button className="button danger" disabled={busy}>Permanently delete account</button><button type="button" className="button outline" onClick={() => setShowDelete(false)}>Cancel</button></div></form> : <button className="button outline" onClick={() => setShowDelete(true)}>Delete my account</button>}
    </article>
    {message && <p role="status" className="notice">{message}</p>}
    {error && <p role="alert" className="error-message">{error}</p>}
  </section>;
}

export function Workspace() {
  const router = useRouter();
  const params = useSearchParams();
  const view = params.get("view") || "dictation";
  const [profile, setProfile] = useState<Profile | null>(null);
  const [preferences, setPreferences] = useState<Preferences>({ save_history: false });
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [error, setError] = useState("");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    let active = true;
    api<Profile>("/auth/me").then(async user => {
      const config = await api<Preferences>("/settings");
      if (active) { setProfile(user); setPreferences(config); }
      const available = await api<Capabilities>("/dictation/capabilities", {}, false);
      if (active) setCapabilities(available);
    }).catch(problem => {
      if (!active) return;
      if (problem instanceof ApiError && problem.status === 401) router.replace("/login");
      else setError(describe(problem));
    });
    return () => { active = false; };
  }, [router]);

  async function logout() {
    try { await api("/auth/logout", { method: "POST" }, false); router.replace("/login"); }
    catch (problem) { setError(describe(problem)); }
  }
  if (!profile) return <main id="main" className="workspace-loading"><Brand/>{error ? <><p role="alert" className="error-message">{error}</p><Link href="/" className="button outline">Back to home</Link></> : <p role="status">Loading workspace…</p>}</main>;

  return <div className={`workspace-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
    <aside className="sidebar">
      <div className="sidebar-top"><Brand href="/studio?view=home"/><button className="icon-button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><Menu size={19}/></button></div>
      <nav aria-label="Workspace navigation">{navigation.map(({ id, label, icon: Icon }) => <Link key={id} href={id === "dictation" ? "/studio" : `/studio?view=${id}`} aria-current={view === id ? "page" : undefined} aria-label={label} title={label}><Icon size={19}/><span>{label}</span></Link>)}</nav>
      <div className="sidebar-bottom">{profile.role === "platform_admin" && <Link href="/admin" aria-label="Administration"><Shield size={19}/><span>Administration</span></Link>}<Link href="/help" aria-label="Help and support"><CircleHelp size={19}/><span>Help and support</span></Link><button onClick={logout} aria-label="Sign out"><LogOut size={19}/><span>Sign out</span></button></div>
    </aside>
    <main className="workspace-main" id="main">
      <div className="workspace-top"><span>My workspace</span><span className="avatar" title={profile.email} aria-label={profile.name}>{profile.name.slice(0, 1).toUpperCase()}</span></div>
      {error && <p role="alert" className="error-message">{error}</p>}
      {view === "home" ? <Dashboard name={profile.name}/> : view === "history" ? <History/> :
        view === "dictionary" || view === "snippets" ? <Vocabulary key={view} resource={view}/> :
        view === "scratchpad" ? <Scratchpad/> :
        view === "subscription" ? <SubscriptionPanel/> :
        view === "settings" ? <AccountSettings preferences={preferences} onChange={setPreferences}/> :
        <DictationStudio capabilities={capabilities} history={preferences.save_history}/>}
    </main>
  </div>;
}
