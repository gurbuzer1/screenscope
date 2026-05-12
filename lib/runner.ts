import { captureAll } from "./capture";
import { analyzeScreen, synthesize } from "./analyze";
import { writeRun, readRun } from "./store";
import type { Run, Target } from "./types";

const MAX_PAGES = Number(process.env.SCREENSCOPE_MAX_PAGES ?? 6);

export function newRun(targets: Target[]): Run {
  return {
    id: `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    status: "queued",
    step: "queued",
    targets,
    screens: [],
  };
}

export async function executeRun(runId: string) {
  const run = await readRun(runId);
  if (!run) return;
  try {
    run.status = "capturing";
    run.step = `Capturing ${run.targets.length} target(s)`;
    await writeRun(run);

    const captured = await captureAll(runId, run.targets, { maxPages: MAX_PAGES });
    run.screens = captured;
    run.status = "analyzing";
    run.step = `Analyzing ${captured.filter((s) => s.ok).length} screen(s) with vision model`;
    await writeRun(run);

    const analyzed = [];
    for (const s of captured) {
      const a = await analyzeScreen(runId, s);
      analyzed.push(a);
      // periodic checkpoint so the UI can stream progress
      run.screens = [...analyzed, ...captured.slice(analyzed.length)];
      await writeRun(run);
    }
    run.screens = analyzed;
    run.status = "synthesizing";
    run.step = "Synthesizing cross-competitor gap report";
    await writeRun(run);

    run.gap = await synthesize(run.targets, analyzed);
    run.status = "done";
    run.step = "done";
    await writeRun(run);
  } catch (err) {
    run.status = "error";
    run.step = "error";
    run.error = err instanceof Error ? err.message : String(err);
    await writeRun(run);
  }
}
