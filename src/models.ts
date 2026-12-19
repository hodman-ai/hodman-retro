import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { hasCommand, type AnalyzerConfig } from "./analyzer.js";

export type ModelOption = AnalyzerConfig & {
  label: string;
  /** Time per batch of 40 messages. */
  secondsPerBatch: number;
  /** Whether to ask for custom scene selection and timing. */
  director: boolean;
};

export type AnalysisPlan = {
  label: string;
  classifier: ModelOption;
  /** Absent for a single model that handles both steps. */
  writer?: ModelOption;
};

type CodexModel = { slug: string; display_name?: string; visibility?: string };

function codexModels(): CodexModel[] {
  const file = path.join(process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex"), "models_cache.json");
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as { models?: CodexModel[] };
    return (data.models ?? []).filter((m) => m.visibility !== "hide" && typeof m.slug === "string");
  } catch {
    return [];
  }
}

async function ollamaModels(): Promise<string[]> {
  try {
    const r = await fetch("http://127.0.0.1:11434/api/tags", { redirect: "error", signal: AbortSignal.timeout(1500) });
    if (!r.ok) return [];
    const data = (await r.json()) as { models?: Array<{ name: string }> };
    return (data.models ?? []).map((m) => m.name);
  } catch {
    return [];
  }
}

/** Keep individual model settings available to explicit --analyzer/--model runs. */
export async function modelOptions(): Promise<ModelOption[]> {
  const out: ModelOption[] = [];
  if (hasCommand("claude")) {
    out.push(
      { kind: "claude", model: "opus", effort: "medium", label: "Claude Opus · medium", secondsPerBatch: 60, director: true },
      { kind: "claude", model: "sonnet", effort: "medium", label: "Claude Sonnet · medium", secondsPerBatch: 35, director: true },
      { kind: "claude", model: "haiku", label: "Claude Haiku", secondsPerBatch: 20, director: false },
    );
  }
  if (hasCommand("codex")) {
    const models = codexModels();
    const pick = (slug: string) => models.find((m) => m.slug === slug);
    const astra = pick("gpt-6.3-astra") ?? models.find((m) => m.slug.includes("astra"));
    const luna = pick("gpt-6-luna") ?? models.find((m) => m.slug.includes("luna"));
    if (astra) out.push({ kind: "codex", model: astra.slug, effort: "medium", label: `${astra.display_name ?? astra.slug} · medium`, secondsPerBatch: 60, director: true });
    if (luna) out.push({ kind: "codex", model: luna.slug, effort: "low", label: `${luna.display_name ?? luna.slug} · low`, secondsPerBatch: 25, director: false });
    if (!astra && !luna) out.push({ kind: "codex", label: "Codex (your default model)", secondsPerBatch: 45, director: true });
  }
  for (const m of (await ollamaModels()).slice(0, 3)) {
    out.push({ kind: "ollama", model: m, label: `Ollama · ${m}`, secondsPerBatch: 90, director: false });
  }
  return out;
}

/** Only pair models from the same provider. Never silently substitute another classifier. */
export function wizardPlans(options: ModelOption[]): AnalysisPlan[] {
  const plans: AnalysisPlan[] = [];
  const haiku = options.find(o => o.kind === "claude" && o.model === "haiku");
  const opus = options.find(o => o.kind === "claude" && o.model === "opus");
  if (haiku && opus) plans.push({ label: "Claude — Haiku + Opus", classifier: haiku, writer: opus });

  const codex = options.filter(o => o.kind === "codex");
  const luna = codex.find(o => o.model?.includes("luna"));
  const astra = codex.find(o => o.model?.includes("astra"));
  if (luna && astra && luna !== astra) {
    plans.push({ label: "Codex — Luna + Astra", classifier: luna, writer: astra });
  } else {
    for (const model of codex) plans.push({ label: model.model ? `Codex — ${model.label}` : model.label, classifier: model });
  }
  for (const model of options.filter(o => o.kind === "ollama")) plans.push({ label: model.label, classifier: model });
  return plans;
}

export function estimateMinutes(option: Pick<ModelOption, "secondsPerBatch">, pending: number, concurrency = 4): number {
  const batches = Math.ceil(pending / 40);
  return Math.max(1, Math.round((batches * option.secondsPerBatch) / concurrency / 60));
}
