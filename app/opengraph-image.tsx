import { ImageResponse } from "next/og";

import {
  markBlue,
  markC,
  markD,
  markGray,
  markViewBox,
} from "@/components/brand/mark";

export const alt = "Cael AI Sales Agent. Her Konuşmayı Satışa Dönüştürün.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        background: "linear-gradient(180deg, #ffffff 0%, #eceef1 100%)",
        color: "#0b0c0f",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <svg width="84" height="84" viewBox={markViewBox}>
          <path d={markC} fill={markGray} />
          <path d={markD} fill={markBlue} />
        </svg>
        <div style={{ fontSize: 40 }}>Cael AI Sales Agent</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 92 }}>
        <div>Her Konuşmayı</div>
        <div style={{ display: "flex" }}>
          <span style={{ color: markBlue, marginRight: 24 }}>Satışa</span>
          Dönüştürün
        </div>
      </div>
    </div>,
    size,
  );
}
