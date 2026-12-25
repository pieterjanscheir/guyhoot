import { ImageResponse } from "next/og";
import { NAME } from "@/lib/name";
import { owlPicture } from "@/lib/owl-picture";

export const alt = `${NAME}: a live quiz with every phone in the room as an answer button`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 64, background: "linear-gradient(#0d2329, #1b434a)", color: "#fbf2de" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <img src={owlPicture} width={308} height={336} alt="" />
        <div style={{ width: 380, height: 22, borderRadius: 11, background: "#6b4a30", marginTop: -10 }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: Math.min(128, 1100 / NAME.length), letterSpacing: -5 }}>{NAME.toLowerCase()}</div>
        <div style={{ fontSize: 42, color: "#ffb955" }}>Grab your phone and join the quiz</div>
      </div>
    </div>,
    size,
  );
}
