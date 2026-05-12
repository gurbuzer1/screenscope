import { promises as fs } from "node:fs";
import path from "node:path";
import type { Run } from "./types";

const ROOT = path.join(process.cwd(), "data", "runs");

export function runDir(id: string) {
  return path.join(ROOT, id);
}

export async function ensureRunDir(id: string) {
  await fs.mkdir(runDir(id), { recursive: true });
}

export async function writeRun(run: Run) {
  await ensureRunDir(run.id);
  await fs.writeFile(path.join(runDir(run.id), "run.json"), JSON.stringify(run, null, 2));
}

export async function readRun(id: string): Promise<Run | null> {
  try {
    const buf = await fs.readFile(path.join(runDir(id), "run.json"), "utf8");
    return JSON.parse(buf) as Run;
  } catch {
    return null;
  }
}

export async function listRuns(): Promise<{ id: string; createdAt: string; status: string }[]> {
  try {
    const ids = await fs.readdir(ROOT);
    const out = await Promise.all(
      ids.map(async (id) => {
        const r = await readRun(id);
        return r ? { id: r.id, createdAt: r.createdAt, status: r.status } : null;
      })
    );
    return out.filter(Boolean) as { id: string; createdAt: string; status: string }[];
  } catch {
    return [];
  }
}
