"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type RecordStatus = "Idle" | "Listening" | "Recording" | "Paused" | "Processing" | "Completed" | "Cancelled" | "Failed";

type Capture = {
  stream: MediaStream;
  recorder: MediaRecorder;
  audio: AudioContext | null;
  timer?: number;
  parts: Blob[];
  partsSize: number;
  started: number;
  pausedAt: number;
  pausedMs: number;
  cancelled: boolean;
};

export function useRecorder(onRecording: (blob: Blob) => void, maxSeconds: number, maxBytes: number) {
  const [state, setState] = useState<RecordStatus>("Idle");
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const capture = useRef<Capture | null>(null);
  const activation = useRef(0);
  const callback = useRef(onRecording);
  useEffect(() => { callback.current = onRecording; }, [onRecording]);

  const release = useCallback((current: Capture) => {
    if (current.timer !== undefined) window.clearInterval(current.timer);
    current.stream.getTracks().forEach(track => track.stop());
    if (current.audio) void current.audio.close().catch(() => {});
    if (capture.current === current) capture.current = null;
  }, []);

  function finish() {
    const current = capture.current;
    if (current && current.recorder.state !== "inactive") current.recorder.stop();
  }

  function cancel() {
    activation.current++;
    const current = capture.current;
    if (current) {
      current.cancelled = true;
      if (current.recorder.state !== "inactive") current.recorder.stop();
      release(current);
    }
    setState("Cancelled");
    setLevel(0);
  }

  useEffect(() => () => {
    activation.current++;
    const current = capture.current;
    if (current) {
      current.cancelled = true;
      if (current.recorder.state !== "inactive") current.recorder.stop();
      release(current);
    }
  }, [release]);

  async function start(deviceId: string) {
    if (capture.current) return;
    const generation = ++activation.current;
    setError("");
    setElapsed(0);
    setState("Listening");
    let stream: MediaStream | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error("Microphone recording needs a supported browser and HTTPS or localhost.");
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (generation !== activation.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const mimeType = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"]
        .find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
      const current: Capture = {
        stream, recorder, audio: null, parts: [], partsSize: 0,
        started: performance.now(), pausedAt: 0, pausedMs: 0, cancelled: false,
      };
      capture.current = current;
      recorder.ondataavailable = event => {
        if (!event.data.size || current.cancelled) return;
        current.partsSize += event.data.size;
        if (current.partsSize > maxBytes) {
          current.cancelled = true;
          if (recorder.state !== "inactive") recorder.stop();
          release(current);
          setState("Failed");
          setError("The recording exceeded the upload limit. Try a shorter recording.");
          return;
        }
        current.parts.push(event.data);
      };
      recorder.onstop = () => {
        if (current.cancelled) return;
        release(current);
        setLevel(0);
        callback.current(new Blob(current.parts, { type: recorder.mimeType || "audio/webm" }));
      };
      const fail = (message: string) => {
        if (current.cancelled || capture.current !== current) return;
        current.cancelled = true;
        if (recorder.state !== "inactive") recorder.stop();
        release(current);
        setState("Failed");
        setLevel(0);
        setError(message);
      };
      recorder.onerror = () => fail("Recording failed. Check your microphone and try again.");
      stream.getTracks().forEach(track => track.addEventListener("ended", () => fail("The microphone disconnected.")));
      let analyser: AnalyserNode | undefined;
      try {
        current.audio = new AudioContext();
        void current.audio.resume().catch(() => {});
        analyser = current.audio.createAnalyser();
        analyser.fftSize = 256;
        current.audio.createMediaStreamSource(stream).connect(analyser);
      } catch {
        // Recording still works when visual metering is unavailable.
      }
      const waveform = new Uint8Array(256);
      recorder.start(500);
      setState("Recording");
      current.timer = window.setInterval(() => {
        if (recorder.state !== "recording") return;
        const seconds = (performance.now() - current.started - current.pausedMs) / 1000;
        setElapsed(Math.floor(seconds));
        if (analyser) {
          analyser.getByteTimeDomainData(waveform);
          const energy = waveform.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0);
          setLevel(Math.min(1, Math.sqrt(energy / waveform.length) * 5));
        }
        if (seconds >= maxSeconds - 0.2) recorder.stop();
      }, 80);
    } catch (problem) {
      if (capture.current) release(capture.current);
      else stream?.getTracks().forEach(track => track.stop());
      if (generation !== activation.current) return;
      const errorName = problem instanceof DOMException ? problem.name : "";
      const message = errorName === "NotAllowedError"
        ? "Microphone access was denied. Allow it in your browser’s site settings."
        : errorName === "NotFoundError" || errorName === "OverconstrainedError"
          ? "The selected microphone is unavailable. Choose another device."
          : problem instanceof Error ? problem.message : "Could not start the microphone.";
      setState("Failed");
      setError(message);
    }
  }

  function pause() {
    const current = capture.current;
    if (!current) return;
    if (current.recorder.state === "recording") {
      current.recorder.pause();
      current.pausedAt = performance.now();
      setState("Paused");
      setLevel(0);
    } else if (current.recorder.state === "paused") {
      current.pausedMs += performance.now() - current.pausedAt;
      current.recorder.resume();
      setState("Recording");
    }
  }

  return { state, setState, elapsed, level, error, start, finish, pause, cancel };
}
