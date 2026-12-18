"use client";
import { useEffect } from "react";
export default function ErrorPage({ error, reset }) {
  useEffect(() => {
    console.error("Creative Score rendering failed", error.digest || "client");
  }, [error]);
  return (
    <div className="portal">
      <section>
        <h1>Unable to display this view</h1>
        <p>
          Retry the page or check service health. Refreshing clears unsaved
          edits.
        </p>
        <button onClick={reset}>Retry</button>{" "}
        <a href="/api/health" target="_blank" rel="noreferrer">
          Check health
        </a>
      </section>
    </div>
  );
}
