import { ImageResponse } from "next/og";
import { brand } from "@/lib/brand";

export const alt = "VoiceFlow AI — Stop typing. Start talking.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column",
      justifyContent: "center", background: "#191326", padding: "82px", color: "#faf8ff" }}>
      <div style={{ display: "flex", fontSize: 29, color: "#d6b8ff", marginBottom: 40 }}>{brand}</div>
      <div style={{ display: "flex", flexDirection: "column", fontWeight: 700, fontSize: 99, lineHeight: 1 }}>
        <div>Stop typing.</div><div style={{ color: "#b58aff" }}>Start talking.</div>
      </div>
      <div style={{ display: "flex", fontSize: 28, marginTop: 34 }}>Your voice. Your words. Effortlessly.</div>
    </div>, size,
  );
}
