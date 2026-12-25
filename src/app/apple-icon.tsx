import { ImageResponse } from "next/og";
import { owlPicture } from "@/lib/owl-picture";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#153239" }}>
      <img src={owlPicture} width={132} height={144} alt="" />
    </div>,
    size,
  );
}
