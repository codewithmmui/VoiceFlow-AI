"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, AudioLines, Check, Mic, Play, Sparkles, Square } from "lucide-react";

const examples = [
  { label: "Email", raw: "Hey Sam, um, just wanted to check if we could move our call to Thursday. Let me know what time works for you.", clean: "Hey Sam,\n\nCould we move our call to Thursday? Let me know what time works for you." },
  { label: "Notes", raw: "Okay, so first, send the draft to Priya. Then, um, review the feedback. And finally, update the outline.", clean: "1. Send the draft to Priya.\n2. Review the feedback.\n3. Update the outline." },
  { label: "Developer", raw: "Open the file, um, src slash config dot ts. Add the variable API timeout in milliseconds.", clean: "Open src/config.ts and add a variable for the API timeout in milliseconds." },
];
const bars = [9, 12, 19, 28, 18, 34, 43, 26, 12, 24, 38, 57, 45, 62, 41, 25, 33, 52, 63, 54, 36, 21, 32, 47, 58, 36, 54, 40, 27, 15, 29, 39, 23, 15, 10, 8];

export function Demo() {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const example = examples[active];
  const stop = () => {
    if (utterance.current) window.speechSynthesis.cancel();
    utterance.current = null;
    setPlaying(false);
  };
  useEffect(() => () => {
    if (utterance.current) window.speechSynthesis.cancel();
  }, []);
  const [audioError, setAudioError] = useState("");
  function play() {
    if (playing) return stop();
    if (!("speechSynthesis" in window)) {
      setAudioError("Sample playback is unavailable in this browser.");
      return;
    }
    setAudioError("");
    const speech = new SpeechSynthesisUtterance(example.raw);
    speech.rate = 0.93;
    speech.onend = () => { utterance.current = null; setPlaying(false); };
    speech.onerror = () => {
      if (utterance.current !== speech) return;
      utterance.current = null;
      setPlaying(false);
      setAudioError("Sample playback is unavailable in this browser.");
    };
    utterance.current = speech;
    setPlaying(true);
    window.speechSynthesis.speak(speech);
  }

  return <section className="demo" id="demo" aria-labelledby="demo-title">
    <div className="demo-head">
      <div className="demo-heading"><span className="demo-icon"><AudioLines size={18}/></span><div><h2 id="demo-title">The Dictation Studio</h2><p>Interactive preview</p></div></div>
      <div className="demo-tabs" aria-label="Sample type">
        {examples.map((item, index) => <button key={item.label} aria-pressed={active === index} onClick={() => { stop(); setAudioError(""); setActive(index); }}>{item.label}</button>)}
      </div>
    </div>
    <div className={`demo-wave ${playing ? "wave-playing" : ""}`}>
      <span className="wave-ambient" aria-hidden="true"/>
      <div className="wave-bars" aria-hidden="true">{bars.map((height, index) => <i key={index} style={{ height, animationDelay: `${index * -32}ms` }} />)}</div>
      <button className="sample-play" onClick={play}>{playing ? <Square size={13} fill="currentColor"/> : <Play size={13} fill="currentColor"/>}{playing ? "Stop sample" : "Play sample"}</button>
      {audioError && <span className="sample-error" role="status">{audioError}</span>}
    </div>
    <div className="transcript-pair" aria-live="polite">
      <div className="demo-transcript"><div className="transcript-label"><Mic size={14}/> Raw speech</div><p>{example.raw}</p></div>
      <span className="demo-arrow" aria-hidden="true"><ArrowDown size={14}/></span>
      <div className="demo-transcript polished"><div className="transcript-label"><Sparkles size={14}/> Polished text <Check size={14} className="demo-check"/></div><p>{example.clean}</p></div>
    </div>
    <div className="demo-foot"><span><i/> Sample transcript</span><Link href="/studio">Open the studio <ArrowRight size={15}/></Link></div>
  </section>;
}
