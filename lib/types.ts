export type Target = {
  label: string;        // "Linear" or "your app"
  url: string;          // root URL
  kind: "you" | "competitor";
};

export type CapturedScreen = {
  competitor: string;   // label
  path: string;         // "/", "/pricing"
  url: string;
  ok: boolean;
  status?: number;
  screenshotFile?: string;  // relative path under data/runs/{id}/
  title?: string;
  error?: string;
};

export type ScreenAnalysis = {
  purpose: string;
  primary_cta: string | null;
  secondary_ctas: string[];
  components: string[];        // ["hero", "feature grid", "logo wall", ...]
  layout_pattern: string;      // e.g. "single-column hero + 3-col features"
  palette: string[];           // hex
  copy_tone: string;
  ux_observations: string[];
  accessibility_flags: string[];
  feature_signals: string[];   // explicit feature hints surfaced on this screen
};

export type AnalyzedScreen = CapturedScreen & {
  analysis?: ScreenAnalysis;
  analysisError?: string;
};

export type GapReport = {
  shared_features: string[];        // present across most competitors
  competitor_only_features: { feature: string; competitors: string[] }[];
  your_unique_features: string[];
  ui_patterns_common: string[];     // patterns 2+ competitors use
  ui_patterns_missing_in_yours: string[];
  copy_tone_summary: string;
  recommended_next_screens: { screen: string; why: string }[];
  positioning_gap: string;          // one paragraph
};

export type RunStatus =
  | "queued"
  | "capturing"
  | "analyzing"
  | "synthesizing"
  | "done"
  | "error";

export type Run = {
  id: string;
  createdAt: string;
  status: RunStatus;
  step: string;          // human-readable current step
  targets: Target[];
  screens: AnalyzedScreen[];
  gap?: GapReport;
  error?: string;
};
