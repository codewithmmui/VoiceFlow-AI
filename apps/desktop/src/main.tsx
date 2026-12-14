import React, { useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import "./styles.css";

function Desktop() {
  const [origin, setOrigin] = useState("http://localhost:3000");
  const [problem, setProblem] = useState("");
  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem("");
    try { await invoke("open_workspace", { origin }); }
    catch (error) { setProblem(String(error)); }
  }
  return <main><div aria-hidden="true" className="mark">≋</div><h1>VoiceFlow AI</h1>
    <p>Open your dictation workspace in its own window.</p>
    <form onSubmit={connect}>
      <label htmlFor="origin">Workspace URL</label>
      <input id="origin" type="url" value={origin} maxLength={240} required onChange={event => setOrigin(event.target.value)}/>
      <button>Open workspace</button>
    </form>
    {problem && <p role="alert">{problem}</p>}
  </main>;
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Desktop/>);
