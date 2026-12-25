import { ImageResponse } from "next/og";
import { NAME } from "@/lib/name";
import { otterPicture } from "@/lib/otter-picture";

export const alt = `${NAME}: a live quiz with every phone in the room as an answer button`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 64, background: "linear-gradient(#c8eeea, #a3ded8)", color: "#4a2f26" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <img src={otterPicture} width={400} height={303} alt="" />
        <div style={{ width: 440, height: 22, borderRadius: 11, background: "#58b4bb", marginTop: -6 }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: Math.min(128, 1100 / NAME.length), letterSpacing: -3 }}>{NAME.toLowerCase()}</div>
        <div style={{ fontSize: 42, color: "#83480a" }}>Grab your phone and join the quiz</div>
      </div>
    </div>,
    size,
  );
}
