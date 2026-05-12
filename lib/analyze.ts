import Anthropic from "@anthropic-ai/sdk";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { AnalyzedScreen, CapturedScreen, GapReport, ScreenAnalysis, Target } from "./types";
import { runDir } from "./store";

const VISION_MODEL = process.env.SCREENSCOPE_VISION_MODEL || "claude-sonnet-4-6";
const SYNTH_MODEL = process.env.SCREENSCOPE_SYNTH_MODEL || "claude-opus-4-7";

function client() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY missing — set it in .env or environment");
  return new Anthropic({ apiKey: key });
}

const PER_SCREEN_SYSTEM = `You are a senior product designer auditing a single product screenshot.
Return ONLY a JSON object matching this exact schema (no prose, no markdown fences):
{
  "purpose": string,                       // one sentence: what this screen is for
  "primary_cta": string | null,            // the main call-to-action text, or null
  "secondary_ctas": string[],              // other notable CTAs
  "components": string[],                  // ["hero", "logo wall", "pricing table", "testimonial grid", ...]
  "layout_pattern": string,                // short descriptive label
  "palette": string[],                     // 3-6 dominant hex colors like "#ffaa00"
  "copy_tone": string,                     // e.g. "playful, technical, jargon-heavy"
  "ux_observations": string[],             // 2-5 specific observations (good and bad)
  "accessibility_flags": string[],         // 0-5 likely a11y issues visible in the screenshot
  "feature_signals": string[]              // explicit product features hinted at by this screen
}
Be concrete, not generic. Reference actual visible elements.`;

function extractJson(text: string): unknown {
  const fence = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/```\s*([\s\S]*?)```/);
  const candidate = fence ? fence[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("no JSON object found in model output");
  return JSON.parse(candidate.slice(start, end + 1));
}

export async function analyzeScreen(runId: string, screen: CapturedScreen): Promise<AnalyzedScreen> {
  if (!screen.ok || !screen.screenshotFile) return screen;
  try {
    const abs = path.join(runDir(runId), screen.screenshotFile);
    const buf = await fs.readFile(abs);
    const b64 = buf.toString("base64");
    const c = client();
    const resp = await c.messages.create({
      model: VISION_MODEL,
      max_tokens: 1200,
      system: PER_SCREEN_SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/png", data: b64 } },
            {
              type: "text",
              text: `Screen from ${screen.competitor} — path ${screen.path} (${screen.url}). Analyze and return JSON only.`,
            },
          ],
        },
      ],
    });
    const text = resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    const analysis = extractJson(text) as ScreenAnalysis;
    return { ...screen, analysis };
  } catch (err) {
    return { ...screen, analysisError: err instanceof Error ? err.message : String(err) };
  }
}

const SYNTH_SYSTEM = `You compare a "your app" product against several competitors using per-screen analyses.
Return ONLY a JSON object with this schema (no prose, no markdown fences):
{
  "shared_features": string[],
  "competitor_only_features": [{ "feature": string, "competitors": string[] }],
  "your_unique_features": string[],
  "ui_patterns_common": string[],
  "ui_patterns_missing_in_yours": string[],
  "copy_tone_summary": string,
  "recommended_next_screens": [{ "screen": string, "why": string }],
  "positioning_gap": string
}
Be specific and decisive. If "your app" is absent or has no screens, leave your_unique_features as [] and write positioning_gap as a recommendation for what positioning they should claim.`;

export async function synthesize(targets: Target[], analyzed: AnalyzedScreen[]): Promise<GapReport> {
  const grouped = new Map<string, AnalyzedScreen[]>();
  for (const s of analyzed) {
    if (!s.analysis) continue;
    const arr = grouped.get(s.competitor) ?? [];
    arr.push(s);
    grouped.set(s.competitor, arr);
  }
  const youLabel = targets.find((t) => t.kind === "you")?.label;
  const summary = {
    you: youLabel ? { label: youLabel, screens: grouped.get(youLabel) ?? [] } : null,
    competitors: targets
      .filter((t) => t.kind === "competitor")
      .map((t) => ({ label: t.label, screens: grouped.get(t.label) ?? [] })),
  };

  const c = client();
  const resp = await c.messages.create({
    model: SYNTH_MODEL,
    max_tokens: 2000,
    system: SYNTH_SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text:
              "Inputs (per-screen analyses already produced):\n\n" +
              JSON.stringify(summary, null, 2) +
              "\n\nReturn the gap-report JSON now.",
          },
        ],
      },
    ],
  });
  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");
  return extractJson(text) as GapReport;
}
