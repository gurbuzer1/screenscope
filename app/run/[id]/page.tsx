"use client";

import { use, useEffect, useState } from "react";
import type { Run, AnalyzedScreen } from "@/lib/types";

function assetUrl(runId: string, file?: string) {
  if (!file) return undefined;
  return `/api/runs/${runId}/asset?path=${encodeURIComponent(file)}`;
}

export default function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [run, setRun] = useState<Run | null>(null);
  const [open, setOpen] = useState<AnalyzedScreen | null>(null);

  useEffect(() => {
    let cancel = false;
    async function poll() {
      try {
        const r = await fetch(`/api/runs/${id}`, { cache: "no-store" });
        if (!r.ok) return;
        const data = (await r.json()) as Run;
        if (cancel) return;
        setRun(data);
        if (data.status === "done" || data.status === "error") return;
      } catch {}
      if (!cancel) setTimeout(poll, 1500);
    }
    poll();
    return () => {
      cancel = true;
    };
  }, [id]);

  if (!run) return <div className="text-muted">loading…</div>;

  const byCompetitor = new Map<string, AnalyzedScreen[]>();
  for (const s of run.screens) {
    const arr = byCompetitor.get(s.competitor) ?? [];
    arr.push(s);
    byCompetitor.set(s.competitor, arr);
  }
  const competitors = run.targets.map((t) => t.label);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <div className="label">run {run.id}</div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {run.status === "done" ? "analysis ready" : run.status === "error" ? "failed" : "in progress"}
          </h1>
          <p className="text-sm text-muted mt-1">{run.step}</p>
          {run.error && <p className="text-sm text-accent mt-1">{run.error}</p>}
        </div>
        {run.status !== "done" && run.status !== "error" && <Spinner />}
      </div>

      {run.gap && <GapPanel gap={run.gap} />}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">screens</h2>
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${competitors.length}, minmax(0, 1fr))` }}>
          {competitors.map((label) => {
            const target = run.targets.find((t) => t.label === label);
            const screens = byCompetitor.get(label) ?? [];
            return (
              <div key={label} className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <div className="font-medium">{label}</div>
                  {target?.kind === "you" && <span className="chip">you</span>}
                </div>
                <div className="text-xs text-muted truncate font-mono">{target?.url}</div>
                <div className="space-y-3">
                  {screens.map((s) => (
                    <button
                      key={s.path + s.url}
                      type="button"
                      className="w-full text-left card hover:border-ink transition"
                      onClick={() => setOpen(s)}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <code className="text-xs">{s.path}</code>
                        {s.ok ? (
                          s.analysis ? <span className="chip">analyzed</span>
                          : s.analysisError ? <span className="chip text-accent">err</span>
                          : <span className="chip">…</span>
                        ) : (
                          <span className="chip text-muted">skip</span>
                        )}
                      </div>
                      {s.ok && s.screenshotFile ? (
                        <img
                          src={assetUrl(run.id, s.screenshotFile)}
                          alt={s.path}
                          className="w-full aspect-[16/10] object-cover object-top border border-line rounded"
                          loading="lazy"
                        />
                      ) : (
                        <div className="aspect-[16/10] border border-dashed border-line rounded flex items-center justify-center text-xs text-muted">
                          {s.error || (s.status ? `HTTP ${s.status}` : "—")}
                        </div>
                      )}
                      {s.analysis && (
                        <div className="mt-2 text-xs text-muted line-clamp-2">{s.analysis.purpose}</div>
                      )}
                    </button>
                  ))}
                  {screens.length === 0 && <div className="text-xs text-muted">waiting…</div>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {open && <ScreenModal runId={run.id} screen={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Spinner() {
  return (
    <div className="h-3 w-3 rounded-full bg-accent animate-pulse" aria-label="working" />
  );
}

function GapPanel({ gap }: { gap: NonNullable<Run["gap"]> }) {
  return (
    <section className="card space-y-5 bg-white">
      <div>
        <div className="label">positioning gap</div>
        <p className="mt-1">{gap.positioning_gap}</p>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <Block title="competitor-only features" items={gap.competitor_only_features.map((f) => `${f.feature} — ${f.competitors.join(", ")}`)} />
        <Block title="your unique features" items={gap.your_unique_features} empty="(none surfaced)" />
        <Block title="shared features" items={gap.shared_features} />
        <Block title="common UI patterns" items={gap.ui_patterns_common} />
        <Block title="UI patterns missing in yours" items={gap.ui_patterns_missing_in_yours} empty="(none)" />
        <Block title="copy tone summary" body={gap.copy_tone_summary} />
      </div>
      <div>
        <div className="label mb-2">recommended next screens to build</div>
        <ul className="space-y-2">
          {gap.recommended_next_screens.map((r, i) => (
            <li key={i} className="text-sm">
              <span className="font-medium">{r.screen}</span> — <span className="text-muted">{r.why}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Block({ title, items, body, empty }: { title: string; items?: string[]; body?: string; empty?: string }) {
  return (
    <div>
      <div className="label">{title}</div>
      {body ? (
        <p className="text-sm mt-1">{body}</p>
      ) : items && items.length > 0 ? (
        <ul className="mt-1 list-disc pl-5 text-sm space-y-0.5">
          {items.map((it, i) => <li key={i}>{it}</li>)}
        </ul>
      ) : (
        <p className="text-sm text-muted mt-1">{empty ?? "—"}</p>
      )}
    </div>
  );
}

function ScreenModal({ runId, screen, onClose }: { runId: string; screen: AnalyzedScreen; onClose: () => void }) {
  const a = screen.analysis;
  return (
    <div
      role="dialog"
      className="fixed inset-0 bg-ink/60 z-50 flex items-stretch justify-center p-6"
      onClick={onClose}
    >
      <div
        className="bg-paper rounded-lg max-w-6xl w-full overflow-auto grid md:grid-cols-2 gap-4 p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          {screen.screenshotFile ? (
            <img
              src={`/api/runs/${runId}/asset?path=${encodeURIComponent(screen.screenshotFile)}`}
              alt={screen.path}
              className="w-full border border-line rounded"
            />
          ) : (
            <div className="text-sm text-muted">no screenshot</div>
          )}
        </div>
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="label">{screen.competitor}</div>
              <div className="font-mono text-xs break-all">{screen.url}</div>
            </div>
            <button onClick={onClose} className="btn btn-ghost">close</button>
          </div>
          {a ? (
            <>
              <Block title="purpose" body={a.purpose} />
              <Block title="primary CTA" body={a.primary_cta ?? "—"} />
              <Block title="secondary CTAs" items={a.secondary_ctas} />
              <Block title="components" items={a.components} />
              <Block title="layout pattern" body={a.layout_pattern} />
              <div>
                <div className="label">palette</div>
                <div className="flex gap-2 mt-1">
                  {a.palette.map((hex, i) => (
                    <div key={i} className="text-xs flex items-center gap-1">
                      <span className="inline-block h-4 w-4 rounded border border-line" style={{ background: hex }} />
                      <code>{hex}</code>
                    </div>
                  ))}
                </div>
              </div>
              <Block title="copy tone" body={a.copy_tone} />
              <Block title="UX observations" items={a.ux_observations} />
              <Block title="accessibility flags" items={a.accessibility_flags} empty="(none surfaced)" />
              <Block title="feature signals" items={a.feature_signals} />
            </>
          ) : screen.analysisError ? (
            <div className="text-sm text-accent">{screen.analysisError}</div>
          ) : (
            <div className="text-sm text-muted">analyzing…</div>
          )}
        </div>
      </div>
    </div>
  );
}
