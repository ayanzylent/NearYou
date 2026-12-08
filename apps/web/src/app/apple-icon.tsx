import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#c6005c",
      }}
    >
      <svg width="112" height="112" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <line
          x1="7.2"
          y1="9.6"
          x2="12"
          y2="14.4"
          stroke="rgba(253, 242, 248, 0.68)"
          strokeWidth="7.4"
          strokeLinecap="round"
        />
        <line
          x1="16.8"
          y1="9.6"
          x2="12"
          y2="14.4"
          stroke="rgba(253, 242, 248, 0.68)"
          strokeWidth="7.4"
          strokeLinecap="round"
        />
      </svg>
    </div>,
    { ...size },
  );
}
