import { NextRequest, NextResponse } from "next/server";
import { newRun, executeRun } from "@/lib/runner";
import { writeRun, listRuns } from "@/lib/store";
import type { Target } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

function normalizeUrl(u: string): string {
  let s = u.trim();
  if (!s) return s;
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  return s;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.competitors)) {
    return NextResponse.json({ error: "expected { yours?: {label,url}, competitors: [{label,url}] }" }, { status: 400 });
  }
  const targets: Target[] = [];
  if (body.yours?.url) {
    targets.push({ label: body.yours.label || "your app", url: normalizeUrl(body.yours.url), kind: "you" });
  }
  for (const c of body.competitors) {
    if (!c?.url) continue;
    targets.push({ label: c.label || new URL(normalizeUrl(c.url)).hostname, url: normalizeUrl(c.url), kind: "competitor" });
  }
  if (targets.filter((t) => t.kind === "competitor").length === 0) {
    return NextResponse.json({ error: "need at least one competitor URL" }, { status: 400 });
  }

  const run = newRun(targets);
  await writeRun(run);
  // fire-and-forget — the route returns immediately; the run progresses on the server
  executeRun(run.id).catch(() => {});
  return NextResponse.json({ id: run.id });
}

export async function GET() {
  const runs = await listRuns();
  return NextResponse.json({ runs });
}
