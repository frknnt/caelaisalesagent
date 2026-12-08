"use client";

interface GlobalErrorProps {
  error: unknown;
  retry: () => void;
}

/** Replaces the root layout, so it brings its own document and styles. */
export default function GlobalError({ retry }: GlobalErrorProps) {
  return (
    <html lang="tr">
      <body
        style={{
          margin: 0,
          padding: "5rem 1.125rem",
          color: "#0b0c0f",
          background: "#ffffff",
          font: "1rem/1.6 system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <title>Bir şeyler ters gitti</title>
        <main role="alert">
          <h1 style={{ fontSize: "2.125rem", fontWeight: 400, margin: 0 }}>
            Bir şeyler ters gitti
          </h1>
          <p>Sayfa yüklenemedi. Birazdan tekrar deneyin.</p>
          <button
            type="button"
            onClick={retry}
            style={{
              minHeight: "3.5rem",
              padding: "0 2rem",
              border: 0,
              borderRadius: "999px",
              color: "#ffffff",
              background: "#0b0c0f",
              font: "inherit",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Tekrar dene
          </button>
        </main>
      </body>
    </html>
  );
}
