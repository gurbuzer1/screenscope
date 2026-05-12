import { chromium } from "playwright";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { CapturedScreen, Target } from "./types";
import { runDir } from "./store";

const COMMON_PATHS = ["/", "/pricing", "/features", "/product", "/how-it-works", "/about", "/login", "/signup", "/get-started"];

function slugifyLabel(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "target";
}
function slugifyPath(p: string) {
  if (p === "/" || p === "") return "home";
  return p.replace(/^\//, "").replace(/[\/?&=]/g, "_") || "page";
}

export async function captureTarget(runId: string, target: Target, opts: { maxPages: number }): Promise<CapturedScreen[]> {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: "screenscope/0.1 (+https://github.com/)",
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  const out: CapturedScreen[] = [];
  const baseSlug = slugifyLabel(target.label);
  const dir = path.join(runDir(runId), "screens", baseSlug);
  await fs.mkdir(dir, { recursive: true });

  const base = new URL(target.url);
  const tried = new Set<string>();

  for (const p of COMMON_PATHS) {
    if (out.filter((s) => s.ok).length >= opts.maxPages) break;
    const u = new URL(p, base).toString();
    if (tried.has(u)) continue;
    tried.add(u);
    const fileSlug = `${slugifyPath(p)}.png`;
    const filePath = path.join(dir, fileSlug);
    try {
      const resp = await page.goto(u, { waitUntil: "domcontentloaded", timeout: 25000 });
      const status = resp?.status() ?? 0;
      // settle a bit for hero animations / fonts
      await page.waitForTimeout(1500);
      const title = await page.title().catch(() => undefined);
      if (status >= 400) {
        out.push({ competitor: target.label, path: p, url: u, ok: false, status, title });
        continue;
      }
      // If redirected back to home for a non-/ path, skip duplicates
      const finalUrl = page.url();
      if (p !== "/" && new URL(finalUrl).pathname === "/") {
        out.push({ competitor: target.label, path: p, url: u, ok: false, status, title, error: "redirect-to-home" });
        continue;
      }
      await page.screenshot({ path: filePath, fullPage: false });
      out.push({
        competitor: target.label,
        path: p,
        url: finalUrl,
        ok: true,
        status,
        screenshotFile: path.relative(runDir(runId), filePath).replace(/\\/g, "/"),
        title,
      });
    } catch (err) {
      out.push({
        competitor: target.label,
        path: p,
        url: u,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  await ctx.close();
  await browser.close();
  return out;
}

export async function captureAll(runId: string, targets: Target[], opts: { maxPages: number }): Promise<CapturedScreen[]> {
  const all: CapturedScreen[] = [];
  for (const t of targets) {
    const screens = await captureTarget(runId, t, opts);
    all.push(...screens);
  }
  return all;
}
