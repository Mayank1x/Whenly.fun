import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";
export function makeCard(title: string, label: string) {
  const icon = readFileSync(
    join(process.cwd(), "public", "apple-touch-icon.png"),
  ).toString("base64");
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#142249",
        color: "white",
        display: "flex",
        flexDirection: "column",
        padding: "62px 78px",
        fontWeight: 700,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          fontSize: 54,
          letterSpacing: -2,
        }}
      >
        <img
          width={72}
          height={72}
          alt=""
          src={"data:image/png;base64," + icon}
          style={{ marginRight: 16 }}
        />
        Whenly
      </div>
      <div style={{ display: "flex", alignItems: "center", flex: 1 }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 675,
            paddingRight: 36,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 28,
              color: "#b4c7ff",
              marginBottom: 22,
            }}
          >
            {label}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: title.length > 30 ? 64 : 84,
              letterSpacing: -3,
              lineHeight: 1.06,
            }}
          >
            {title}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            width: 344,
            transform: "rotate(8deg)",
          }}
        >
          {["?", "?", "?", "?"].map((v, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 150,
                height: 150,
                margin: 8,
                borderRadius: 28,
                fontSize: 108,
                color: i === 3 ? "#142249" : "white",
                background: i === 3 ? "#ffda73" : "#4064ed",
              }}
            >
              {v}
            </div>
          ))}
        </div>
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
