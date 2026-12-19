import readline from "node:readline/promises";

import { homeRelative } from "./analyzer.js";
import { estimateMinutes, type ModelOption } from "./models.js";
import type { FoundSource } from "./sources/index.js";

const c = {
  bold: (s: string) => `\x1b[1m${s}\x1b[22m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[22m`,
  green: (s: string) => `\x1b[32m${s}\x1b[39m`,
  blue: (s: string) => `\x1b[34m${s}\x1b[39m`,
};

export function banner(): void {
  console.log(`\n  ${c.bold("hodman")} ${c.dim("retro")}  ${c.dim("— your year with AI agents, analyzed by your own model")}\n`);
}

function n(x: number): string {
  return x.toLocaleString("en-US");
}

export type Period = { id: "year" | "12m" | "all"; label: string; from: string | null };

export function periods(lang: "en" | "ru" = "en", now = new Date()): Period[] {
  const y = now.getFullYear();
  const ru = lang === "ru";
  return [
    { id: "year", label: ru ? `Итоги ${y} года` : `${y} Year in Review`, from: `${y}-01-01T00:00:00.000Z` },
    { id: "12m", label: ru ? "Последние 12 месяцев" : "Last 12 months", from: new Date(now.getTime() - 365 * 864e5).toISOString() },
    { id: "all", label: ru ? "Вся история" : "All time", from: null },
  ];
}

function inPeriod(s: FoundSource, p: Period): number {
  return p.from ? s.requests.filter((r) => r.ts >= p.from!).length : s.requests.length;
}

export function printSources(sources: FoundSource[], enabled: Set<string>, period: Period): void {
  console.log(c.bold("  Found on this computer"));
  sources.forEach((s, i) => {
    const mark = enabled.has(s.agent) ? c.green("[x]") : "[ ]";
    const count = inPeriod(s, period);
    console.log(`  ${mark} ${i + 1}. ${s.label.padEnd(16)} ${n(count).padStart(7)} messages  ${c.dim(`${s.from.slice(0, 7)} → ${s.to.slice(0, 7)}  ${homeRelative(s.where)}`)}`);
  });
  if (!sources.length) console.log("  nothing yet — Retro reads Claude Code, Codex, Cline, Cursor and GitHub Copilot history");
  console.log(c.dim("      ChatGPT / Claude.ai: export your data and pass the folder with --import <path>\n"));
}

export async function runWizard(
  sources: FoundSource[],
  options: ModelOption[],
  pendingFor: (enabled: Set<string>, period: Period) => number,
  lang: "en" | "ru" = "en",
  fixedPeriod?: Period,
): Promise<{ enabled: Set<string>; period: Period; model: ModelOption; video: boolean } | null> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const ps = fixedPeriod ? [fixedPeriod] : periods(lang);
    let period = ps[0];
    const enabled = new Set(sources.map((s) => s.agent));

    // 1. Period
    console.log(c.bold("  1. Period"));
    ps.forEach((p, i) => console.log(`     ${i + 1}. ${p.label}`));
    const pAns = (await rl.question(`  Choose [1]: `)).trim();
    period = ps[Number(pAns) - 1] ?? ps[0];
    console.log();

    // 2. Sources
    for (;;) {
      printSources(sources, enabled, period);
      const ans = (await rl.question("  2. Toggle sources by number (e.g. 3 5), Enter to continue: ")).trim();
      if (!ans) break;
      for (const t of ans.split(/[\s,]+/)) {
        const s = sources[Number(t) - 1];
        if (s) enabled.has(s.agent) ? enabled.delete(s.agent) : enabled.add(s.agent);
      }
      console.log();
    }
    if (!enabled.size) {
      console.log("  No sources selected.");
      return null;
    }

    // 3. Model
    const pending = pendingFor(enabled, period);
    console.log();
    console.log(c.bold("  3. Which model analyzes your history?"));
    console.log(c.dim(`     ${n(pending)} messages still need analysis; everything else is cached in ~/.hodman-retro`));
    if (!options.length) {
      console.log("  No model found: install Claude Code or Codex, or run Ollama.");
      return null;
    }
    options.forEach((o, i) => {
      const est = pending ? c.dim(` · ~${estimateMinutes(o, pending)} min`) : "";
      console.log(`     ${i + 1}. ${o.label.padEnd(30)} ${c.dim(o.note)}${est}`);
    });
    const def = Math.max(0, options.findIndex((o) => o.director)) + 1;
    const mAns = (await rl.question(`  Choose [${def}]: `)).trim();
    const model = options[Number(mAns || def) - 1];
    if (!model) return null;

    console.log("  Analysis shares excerpts (700 characters of your message + 300 of the previous reply) and aggregate stats with the selected provider. Masking is incomplete. Usage may cost money.");
    if (enabled.has("hodman")) console.log("  Hodman is selected. Only analyze shared workspace messages with permission.");
    if (model.kind === "ollama") console.log("  Ollama: use a trusted local model, not a cloud model, for offline analysis.");
    if (!/^y(es)?$/i.test((await rl.question(`  Analyze with ${model.label}? [y/N]: `)).trim())) return null;

    // 4. Video
    let video = false;
    const vAns = (await rl.question(`\n  4. Make a vertical video for Instagram${model.director ? ` (edited by ${model.label.split(" ·")[0]})` : ""}? [Y/n]: `)).trim().toLowerCase();
    video = vAns === "" || vAns.startsWith("y") || vAns.startsWith("д");
    console.log();
    return { enabled, period, model, video };
  } finally {
    rl.close();
  }
}
