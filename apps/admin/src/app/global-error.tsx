"use client";

/**
 * Last resort when the root layout itself fails. It replaces the whole
 * document and gets none of the site's styles, so it carries its own.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#F2F6EE",
          color: "#14231B",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
        }}
      >
        <main style={{ maxWidth: 420, padding: 32, textAlign: "center" }}>
          <h1 style={{ fontSize: 28, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#53645A", lineHeight: 1.6 }}>The site couldn&apos;t load. Try again in a moment.</p>
          <button
            type="button"
            onClick={retry}
            style={{
              marginTop: 12,
              height: 48,
              padding: "0 24px",
              border: 0,
              borderRadius: 999,
              background: "#1F6B45",
              color: "#FFFFFF",
              fontWeight: 800,
              fontSize: 15,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
