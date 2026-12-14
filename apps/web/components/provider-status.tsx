"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export function ProviderStatus() {
  const [label, setLabel] = useState("Checking provider configuration…");
  useEffect(() => {
    api<{ready: boolean; provider: string}>("/dictation/capabilities", {}, false)
      .then(info => setLabel(info.ready ? `Configured provider: ${info.provider}` : "Speech provider setup required"))
      .catch(() => setLabel("The workspace API is unavailable."));
  }, []);
  return <p role="status" className="notice">{label}</p>;
}
