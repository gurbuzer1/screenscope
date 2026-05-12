import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runDir } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const rel = req.nextUrl.searchParams.get("path") ?? "";
  if (!rel || rel.includes("..")) return NextResponse.json({ error: "bad path" }, { status: 400 });
  const base = runDir(id);
  const abs = path.join(base, rel);
  if (!abs.startsWith(base)) return NextResponse.json({ error: "outside run" }, { status: 400 });
  try {
    const buf = await fs.readFile(abs);
    const ext = path.extname(abs).toLowerCase();
    const type = ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "application/octet-stream";
    return new NextResponse(new Uint8Array(buf), { headers: { "content-type": type, "cache-control": "public, max-age=3600" } });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
