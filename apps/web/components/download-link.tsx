"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";

export function detectDevice(ua: string, touchPoints: number): string {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return "iOS / iPadOS";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Macintosh|Mac OS/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "";
}

export function DownloadLink() {
  const [device, setDevice] = useState("");
  useEffect(() => setDevice(detectDevice(navigator.userAgent, navigator.maxTouchPoints)), []);
  const fragment = device === "iOS / iPadOS" ? "ios" : device.toLowerCase();
  return <Link className="button primary" href={`/download${fragment ? `#${fragment}` : ""}`}><Download size={18}/> {device ? `Download for ${device}` : "Download for your device"}</Link>;
}
