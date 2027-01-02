import { ImageResponse } from "next/og";
import { otterPicture } from "@/lib/otter-picture";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#ffe3a0" }}>
      <img src={otterPicture} width={158} height={120} alt="" />
    </div>,
    size,
  );
}
