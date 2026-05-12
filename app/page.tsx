"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Row = { label: string; url: string };

export default function HomePage() {
  const router = useRouter();
  const [yours, setYours] = useState<Row>({ label: "your app", url: "" });
  const [competitors, setCompetitors] = useState<Row[]>([
    { label: "", url: "" },
    { label: "", url: "" },
  ]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function updateCompetitor(i: number, patch: Partial<Row>) {
    setCompetitors((c) => c.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  }
  function addCompetitor() {
    if (competitors.length >= 5) return;
    setCompetitors((c) => [...c, { label: "", url: "" }]);
  }
  function removeCompetitor(i: number) {
    setCompetitors((c) => c.filter((_, idx) => idx !== i));
  }

  async function start() {
    setErr(null);
    const cleaned = competitors.filter((c) => c.url.trim());
    if (cleaned.length === 0) {
      setErr("Add at least one competitor URL.");
      return;
    }
    setBusy(true);
    try {
      const resp = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          yours: yours.url.trim() ? yours : null,
          competitors: cleaned,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || "failed to start");
      router.push(`/run/${data.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">competitor screen analysis</h1>
        <p className="text-muted max-w-2xl">
          Paste your app + a few competitor URLs. screenscope crawls each, captures the key
          public screens, then uses Claude vision to surface what they ship that you don't —
          functionality and frontend, on one page.
        </p>
      </section>

      <section className="card space-y-6">
        <div>
          <div className="label mb-2">your app (optional — leave blank to compare just competitors)</div>
          <div className="flex gap-2">
            <input
              className="flex-1 border border-line rounded-md px-3 py-2 text-sm"
              placeholder="label (e.g. Acme)"
              value={yours.label}
              onChange={(e) => setYours({ ...yours, label: e.target.value })}
            />
            <input
              className="flex-[2] border border-line rounded-md px-3 py-2 text-sm font-mono"
              placeholder="https://your.app"
              value={yours.url}
              onChange={(e) => setYours({ ...yours, url: e.target.value })}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="label">competitors (1–5)</div>
          {competitors.map((c, i) => (
            <div key={i} className="flex gap-2">
              <input
                className="flex-1 border border-line rounded-md px-3 py-2 text-sm"
                placeholder="label (optional)"
                value={c.label}
                onChange={(e) => updateCompetitor(i, { label: e.target.value })}
              />
              <input
                className="flex-[2] border border-line rounded-md px-3 py-2 text-sm font-mono"
                placeholder="https://competitor.com"
                value={c.url}
                onChange={(e) => updateCompetitor(i, { url: e.target.value })}
              />
              <button
                type="button"
                onClick={() => removeCompetitor(i)}
                className="btn btn-ghost"
                disabled={competitors.length <= 1}
                aria-label="remove"
              >
                ×
              </button>
            </div>
          ))}
          <button type="button" onClick={addCompetitor} className="btn btn-ghost" disabled={competitors.length >= 5}>
            + add competitor
          </button>
        </div>

        {err && <div className="text-sm text-accent">{err}</div>}

        <div className="flex items-center gap-3 pt-2 border-t border-line">
          <button onClick={start} disabled={busy} className="btn btn-primary">
            {busy ? "starting…" : "analyze →"}
          </button>
          <span className="text-xs text-muted">
            uses Playwright (chromium) + Claude vision. ~30–90s per competitor.
          </span>
        </div>
      </section>

      <section className="text-xs text-muted">
        <details>
          <summary className="cursor-pointer">how it works</summary>
          <ol className="list-decimal pl-5 mt-2 space-y-1">
            <li>For each URL, screenscope tries common public paths (/, /pricing, /features, /login, /signup, /about, …).</li>
            <li>It takes a 1440×900 screenshot of each one that loads.</li>
            <li>Claude vision turns each screenshot into structured JSON: purpose, CTAs, components, layout, palette, copy tone, a11y flags, feature hints.</li>
            <li>A synthesis pass diffs your app against competitors and produces a gap report.</li>
          </ol>
        </details>
      </section>
    </div>
  );
}
