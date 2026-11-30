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
            <svg width="150" height="150" viewBox="0 0 64 64" fill="none" stroke={ink} strokeLinecap="round" strokeLinejoin="round">
              <rect x="8" y="8" width="53" height="53" rx="11" fill={ink} stroke="none" />
              <rect x="3.5" y="3.5" width="53" height="53" rx="11" fill="#fbf9f5" strokeWidth="3" />
              <path d="M10.5 47.5 H49.5" strokeWidth="3" /><path d="M17 31 V47.5 M43 31 V47.5" strokeWidth="3" />
              <path d="M7.5 33 Q12.5 32.5 15.5 29.5 L30 14.5 L44.5 29.5 Q47.5 32.5 52.5 33" strokeWidth="3.4" />
              <path d="M25 20 L30 14.5 L35 20 Z" fill={ink} strokeWidth="1.6" />
              <path d="M25.5 47.5 V39.5 Q30 34 34.5 39.5 V47.5 Z" fill="#c2502e" strokeWidth="2.6" />
            </svg>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
