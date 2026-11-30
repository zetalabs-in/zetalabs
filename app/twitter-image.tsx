import { ImageResponse } from "next/og";

export const alt = "Deo Saju · ZetaLabs: developer and security engineer from Kochi, Kerala";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Paper-and-ink social card matching the hand-drawn house
export default function TwitterImage() {
  const ink = "#141414";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#fbf9f5", padding: 48, fontFamily: "Georgia, serif" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", border: `6px solid ${ink}`, boxShadow: `12px 12px 0 ${ink}`, background: "#fffdf8", padding: "48px 56px" }}>
          <div style={{ display: "flex", fontSize: 26, letterSpacing: 6, color: "#c2502e", textTransform: "uppercase" }}>zetalabs.in · Kochi, Kerala</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 112, fontWeight: 700, color: ink, lineHeight: 1 }}>Deo Saju</div>
            <div style={{ fontSize: 44, color: ink, marginTop: 16 }}>Full-stack · Security · AI developer</div>
            <div style={{ fontSize: 32, color: "#555", marginTop: 12 }}>Founder of ZetaLabs · github.com/d3osaju</div>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div style={{ fontSize: 30, color: ink, fontStyle: "italic" }}>Welcome to my home: walk through a hand-drawn 3D house.</div>
            <svg width="190" height="130" viewBox="0 0 240 170" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 150 H220" /><path d="M40 150 V90 H200 V150" /><path d="M24 94 L120 38 L216 94" /><path d="M105 150 V112 H135 V150" />
              <path d="M55 105 H85 V128 H55 Z" /><path d="M155 105 H185 V128 H155 Z" />
            </svg>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
