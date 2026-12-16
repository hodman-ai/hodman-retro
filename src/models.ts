import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { hasCommand, type AnalyzerConfig } from "./analyzer.js";

export type ModelOption = AnalyzerConfig & {
  label: string;
  note: string;
  /** Relative speed for the time estimate: seconds per batch of 40 messages, with 4 in parallel. */
  secondsPerBatch: number;
  /** Strong models also direct the Instagram video and write the story. */
  director: boolean;
};

type CodexModel = { slug: string; display_name?: string; visibility?: string };

function codexModels(): CodexModel[] {
  const file = path.join(process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex"), "models_cache.json");
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as { models?: CodexModel[] };
    return (data.models ?? []).filter((m) => m.visibility !== "hide");
  } catch {
    return [];
  }
}

async function ollamaModels(): Promise<string[]> {
  try {
    const r = await fetch("http://127.0.0.1:11434/api/tags", { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return [];
    const data = (await r.json()) as { models?: Array<{ name: string }> };
    return (data.models ?? []).map((m) => m.name);
  } catch {
    return [];
  }
}

/** Models the user can run on their own subscription or machine, best first. */
export async function modelOptions(): Promise<ModelOption[]> {
  const out: ModelOption[] = [];
  if (hasCommand("claude")) {
    out.push(
      { kind: "claude", model: "opus", effort: "medium", label: "Claude Opus 5.5 · medium", note: "your Claude subscription · best quality, slower", secondsPerBatch: 60, director: true },
      { kind: "claude", model: "sonnet", effort: "medium", label: "Claude Sonnet 5.5 · medium", note: "your Claude subscription · balanced", secondsPerBatch: 35, director: true },
      { kind: "claude", model: "haiku", label: "Claude Haiku 5.5", note: "your Claude subscription · fastest", secondsPerBatch: 20, director: false },
    );
  }
  if (hasCommand("codex")) {
    const models = codexModels();
    const pick = (slug: string) => models.find((m) => m.slug === slug);
    const astra = pick("gpt-6.3-astra") ?? models.find((m) => m.slug.includes("astra"));
    if (astra)
      out.push({ kind: "codex", model: astra.slug, effort: "medium", label: `${astra.display_name ?? astra.slug} · medium`, note: "your ChatGPT subscription · also directs your Instagram video", secondsPerBatch: 60, director: true });
    const luna = pick("gpt-6-luna") ?? models.find((m) => m.slug.includes("luna"));
    if (luna) out.push({ kind: "codex", model: luna.slug, effort: "low", label: `${luna.display_name ?? luna.slug} · low`, note: "your ChatGPT subscription · fast", secondsPerBatch: 25, director: false });
    if (!models.length) out.push({ kind: "codex", label: "Codex (your default model)", note: "your ChatGPT subscription", secondsPerBatch: 45, director: true });
  }
  for (const m of (await ollamaModels()).slice(0, 3)) {
    out.push({ kind: "ollama", model: m, label: `Ollama · ${m}`, note: "fully local, nothing leaves your machine", secondsPerBatch: 90, director: false });
  }
  return out;
}

export function estimateMinutes(option: Pick<ModelOption, "secondsPerBatch">, pending: number, concurrency = 4): number {
  const batches = Math.ceil(pending / 40);
  return Math.max(1, Math.round((batches * option.secondsPerBatch) / concurrency / 60));
}
