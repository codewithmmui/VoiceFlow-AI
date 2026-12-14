"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AudioLines, Check, Clipboard, Download, FileAudio, Mic, Pause, Play, Sparkles, Square, X } from "lucide-react";
import { api, describe, download, json } from "@/lib/api";
import type { Capabilities, Transcript } from "@/lib/types";
import { useRecorder } from "./use-recorder";

const styles = [
  ["smart", "Smart dictation"], ["raw", "Raw transcription"], ["professional", "Professional"], ["casual", "Casual"],
  ["email", "Email"], ["developer", "Developer"], ["academic", "Academic"], ["creative", "Creative"], ["concise", "Concise"], ["custom", "Custom"],
];
const formatLabels: Record<string, string> = {
  ai: "AI formatting applied", local: "Basic formatting applied", preserved: "Basic formatting applied to preserve protected terms",
  fallback: "Basic formatting applied after provider error", snippet: "Voice snippet expanded", off: "Cleanup off",
};

export function DictationStudio({ capabilities, history }: { capabilities: Capabilities | null; history: boolean }) {
  const [language, setLanguage] = useState("auto");
  const [style, setStyle] = useState("smart");
  const [intensity, setIntensity] = useState("balanced");
  const [instructions, setInstructions] = useState("");
  const [device, setDevice] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [result, setResult] = useState<Transcript | null>(null);
  const [text, setText] = useState("");
  const [rawVisible, setRawVisible] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const upload = useRef<HTMLInputElement>(null);

  async function processAudio(file: Blob) {
    setError("");
    setMessage("");
    if (!file.size || !capabilities || file.size > capabilities.max_bytes) {
      recorder.setState("Failed");
      setError("The recording is empty or exceeds the upload limit.");
      return;
    }
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    recorder.setState("Processing");
    const form = new FormData();
    const extension = file.type.includes("mp4") ? "m4a" : file.type.includes("ogg") ? "ogg" : "webm";
    form.append("audio", file, file instanceof File ? file.name : `recording.${extension}`);
    Object.entries({ language, style, intensity, instructions }).forEach(([name, value]) => form.append(name, value));
    try {
      const data = await api<Transcript>("/dictation/upload", { method: "POST", body: form, signal: controller.signal });
      if (controller.signal.aborted) return;
      setResult(data);
      setText(data.formatted);
      setRawVisible(style === "raw");
      recorder.setState("Completed");
    } catch (problem) {
      if (controller.signal.aborted) return;
      recorder.setState("Failed");
      setError(describe(problem));
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  const recorder = useRecorder(processAudio, capabilities?.max_seconds || 300, capabilities?.max_bytes || 16_777_216);
  const engaged = ["Listening", "Recording", "Paused"].includes(recorder.state);
  const busy = engaged || recorder.state === "Processing";
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const media = navigator.mediaDevices;
    let active = true;
    const update = () => media.enumerateDevices().then(list => {
      if (active) setDevices(list.filter(entry => entry.kind === "audioinput" && entry.deviceId));
    }).catch(() => {});
    void update();
    media.addEventListener("devicechange", update);
    return () => { active = false; media.removeEventListener("devicechange", update); };
  }, [recorder.state]);

  async function copy() {
    setError("");
    try {
      await navigator.clipboard.writeText(rawVisible ? result?.raw || "" : text);
      setMessage("Copied to clipboard.");
    } catch {
      setError("Clipboard access is unavailable. Select the text and copy it.");
    }
  }

  async function saveNote() {
    setError("");
    try {
      await api("/notes", json("POST", { title: "Dictation note", body: visibleText, tag: "Dictation" }));
      setMessage("Saved in Scratchpad.");
    } catch (problem) { setError(describe(problem)); }
  }

  function cancel() {
    request.current?.abort();
    recorder.cancel();
    setError("");
    setMessage("Recording cancelled.");
  }

  const ready = !!capabilities?.ready;
  const visibleText = rawVisible ? result?.raw || "" : text;
  const words = visibleText.trim().split(/\s+/u).filter(part => /[\p{L}\p{N}]/u.test(part)).length;

  return <section aria-labelledby="studio-title">
    <div className="workspace-heading"><div><h1 id="studio-title">Dictation Studio</h1><p>Record, review, and take your words with you.</p></div><span className="pill"><i/>{capabilities?.provider.startsWith("whisper") ? "Local processing" : ready ? "Cloud processing" : "Provider setup required"}</span></div>
    {!ready && <div className="notice">Microphone transcription becomes available when your operator configures OpenAI or whisper.cpp. <Link href="/help">Get help</Link></div>}
    {ready && <p className="studio-privacy">{history ? "Transcript history is enabled." : "Transcript history is off."} <Link href="/studio?view=settings">Privacy settings</Link></p>}
    <div className="studio-grid">
      <div className="studio-card">
        <div className="card-heading"><div className="tile-icon"><Mic size={20}/></div><div><h2>Recording</h2><p>{ready ? `Up to ${Math.floor(capabilities.max_seconds / 60)} minutes per recording` : "Speech provider unavailable"}</p></div></div>
        <div className={`record-stage ${engaged ? "record-active" : ""}`}>
          <span className="record-state" role="status"><i/> {recorder.state}</span>
          <div className="live-wave" aria-label={recorder.level > 0.08 ? "Voice activity detected" : "No voice activity detected"} role="img">
            {Array.from({ length: 27 }, (_, index) => <i key={index} style={{ height: 4 + recorder.level * (15 + 42 * Math.sin((index + 1) * 0.51) ** 2) }}/>)}
          </div>
          <span className="timer">{Math.floor(recorder.elapsed / 60).toString().padStart(2, "0")}:{(recorder.elapsed % 60).toString().padStart(2, "0")}</span>
          <div className="record-controls">
            {!busy && <button className="button primary" disabled={!ready} onClick={() => { setMessage(""); setError(""); void recorder.start(device); }}><Mic size={17}/> Start recording</button>}
            {["Recording", "Paused"].includes(recorder.state) && <><button className="button primary" onClick={recorder.finish}><Square size={14}/> Stop and transcribe</button><button className="icon-button" aria-label={recorder.state === "Paused" ? "Resume" : "Pause"} onClick={recorder.pause}>{recorder.state === "Paused" ? <Play size={18}/> : <Pause size={18}/>}</button></>}
            {busy && <button className="icon-button" aria-label="Cancel recording or processing" onClick={cancel}><X size={18}/></button>}
          </div>
        </div>
        <div className="studio-controls">
          <label>Microphone<select disabled={busy} value={device} onChange={event => setDevice(event.target.value)}><option value="">System default</option>{devices.map((item, index) => <option key={item.deviceId} value={item.deviceId}>{item.label || `Microphone ${index + 1}`}</option>)}</select></label>
          <label>Language<select disabled={busy || !ready} value={language} onChange={event => setLanguage(event.target.value)}>{Object.entries(capabilities?.languages || { auto: "Detect automatically" }).map(([code, title]) => <option key={code} value={code}>{title}</option>)}</select></label>
          <label>Writing style<select disabled={busy} value={style} onChange={event => setStyle(event.target.value)}>{styles.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          <label>Cleanup<select disabled={busy || style === "raw"} value={intensity} onChange={event => setIntensity(event.target.value)}>{["off", "light", "balanced", "advanced"].map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></label>
        </div>
        {style === "custom" && <label className="custom-label">Style instructions<input value={instructions} onChange={event => setInstructions(event.target.value)} maxLength={1000} disabled={busy} placeholder="For example, use short paragraphs"/></label>}
        <input ref={upload} type="file" hidden accept=".wav,.mp3,.m4a,.flac,.webm,.ogg" onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void processAudio(file); }}/>
        <button className="button outline upload-button" disabled={busy || !ready} onClick={() => upload.current?.click()}><FileAudio size={18}/> Upload audio</button>
      </div>

      <div className="studio-card editor-card">
        <div className="card-heading"><div className="tile-icon"><Sparkles size={20}/></div><div><h2>Transcript</h2><p>{result ? formatLabels[result.format_status] || "Transcription complete" : "Your words will appear here."}</p></div></div>
        <div className="editor-tabs" aria-label="Transcript version"><button aria-pressed={!rawVisible} onClick={() => setRawVisible(false)}><Sparkles size={15}/> Formatted</button><button aria-pressed={rawVisible} disabled={!result} onClick={() => setRawVisible(true)}><AudioLines size={15}/> Raw</button></div>
        <textarea className="transcript-editor" aria-label={rawVisible ? "Raw transcript" : "Editable formatted transcript"} dir="auto" placeholder="Record or upload audio to see the transcript." value={visibleText} readOnly={rawVisible} onChange={event => setText(event.target.value)}/>
        <div className="editor-foot"><span>{words} {words === 1 ? "word" : "words"}</span><div><button disabled={!visibleText} className="button outline small" onClick={saveNote}>Save note</button><button disabled={!visibleText} className="button outline small" onClick={() => download("voiceflow-transcript.txt", visibleText)}><Download size={15}/> Export</button><button disabled={!visibleText} className="button dark small" onClick={copy}><Clipboard size={15}/> Copy</button></div></div>
      </div>
    </div>
    {(error || recorder.error) && <p role="alert" className="error-message">{error || recorder.error}</p>}
    {message && <p className="notice" role="status"><Check size={16}/> {message}</p>}
  </section>;
}
