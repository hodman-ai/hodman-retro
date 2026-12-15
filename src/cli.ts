#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { parseArgs } from "node:util";

import { createAnalyzer, detectAnalyzer, homeRelative, type AnalyzerKind } from "./analyzer.js";
import { runChat } from "./chat.js";
import { classifyAll, pendingCount } from "./classify.js";
import { renderReport } from "./report.js";
import { suggestRules } from "./rules.js";
import { readClaudeCode } from "./sources/claude-code.js";
import { readCodex } from "./sources/codex.js";
import { buildReport } from "./stats.js";
import { loadExperiments, loadRules, saveDataset, saveExperiments, saveRules } from "./store.js";
import type { AgentId, AgentRequest } from "./types.js";

const HELP = `hodman-retro — a local retro of your work with coding agents

Usage:
  hodman-retro [report] [options]   analyze your history and open an HTML report (default)
  hodman-retro scan                 show what was found, no model calls
  hodman-retro chat [--with claude|codex]
                                    talk to your history with your own agent
  hodman-retro adopt <rule-id>      mark a suggested rule as adopted; next retros measure it
  hodman-retro help

Options:
  --since <7d|30d|90d|YYYY-MM-DD|all>   period to analyze (default: all)
  --lang <en|ru>                        report language (default: from $LANG)
  --analyzer <claude|codex|ollama|openai>
                                        model to classify with (default: first available)
  --model <name>                        analyzer model (claude: haiku; ollama: qwen3:8b)
  --base-url <url> --api-key-env <VAR>  for --analyzer openai (DeepSeek, OpenRouter, LiteLLM…)
  --agents <claude-code,codex>          sources to read (default: all found)
  --limit <n>                           only the latest n requests (quick try)
  --concurrency <n>                     parallel analyzer calls (default 4)
  --out <file>                          report path (default: ./retro-report-<date>.html)
  --no-rules                            skip lessons for agents
  --no-open                             do not open the report
  -y, --yes                             do not ask before calling the model

Everything stays on your machine except calls to the model you choose.
Data and cache: ~/.hodman-retro`;

function parseSince(v: string | undefined): { from: string | null; label: (ru: boolean) => string } {
  if (!v || v === "all") return { from: null, label: (ru) => (ru ? "Вся история" : "All time") };
  const m = /^(\d+)d$/.exec(v);
  if (m) {
    const days = Number(m[1]);
    const from = new Date(Date.now() - days * 864e5).toISOString();
    return { from, label: (ru) => (days === 7 ? (ru ? "Недельная ретро" : "Weekly retro") : ru ? `Последние ${days} дней` : `Last ${days} days`) };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return { from: new Date(v).toISOString(), label: (ru) => (ru ? `С ${v}` : `Since ${v}`) };
  throw new Error(`--since: expected 7d, 30d, YYYY-MM-DD or all, got ${v}`);
}

function readSources(agents: AgentId[] | null): AgentRequest[] {
  const want = (a: AgentId) => !agents || agents.includes(a);
  return [...(want("claude-code") ? readClaudeCode() : []), ...(want("codex") ? readCodex() : [])];
}

function openFile(file: string) {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", file] : [file];
  spawn(cmd, args, { stdio: "ignore", detached: true }).unref();
}

async function confirm(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return true;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(`${question} [Y/n] `)).trim().toLowerCase();
  rl.close();
  return answer === "" || answer === "y" || answer === "yes" || answer === "д" || answer === "да";
}

function summarize(requests: AgentRequest[]) {
  const byAgent = new Map<string, number>();
  const byMonth = new Map<string, number>();
  for (const r of requests) {
    byAgent.set(r.agent, (byAgent.get(r.agent) ?? 0) + 1);
    byMonth.set(r.ts.slice(0, 7), (byMonth.get(r.ts.slice(0, 7)) ?? 0) + 1);
  }
  console.log(`Found ${requests.length} messages you wrote to coding agents:`);
  for (const [a, n] of byAgent) console.log(`  ${a.padEnd(12)} ${n}`);
  console.log("By month: " + [...byMonth.entries()].sort().map(([m, n]) => `${m}: ${n}`).join(", "));
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      since: { type: "string" },
      lang: { type: "string" },
      analyzer: { type: "string" },
      model: { type: "string" },
      "base-url": { type: "string" },
      "api-key-env": { type: "string" },
      agents: { type: "string" },
      limit: { type: "string" },
      concurrency: { type: "string" },
      out: { type: "string" },
      with: { type: "string" },
      "no-rules": { type: "boolean" },
      "no-open": { type: "boolean" },
      yes: { type: "boolean", short: "y" },
      help: { type: "boolean", short: "h" },
    },
  });
  const command = positionals[0] ?? "report";
  const lang: "en" | "ru" = (values.lang ?? (process.env.LANG ?? "").slice(0, 2)) === "ru" ? "ru" : "en";

  if (values.help || command === "help") {
    console.log(HELP);
    return 0;
  }

  if (command === "chat") return runChat(lang, values.with as "claude" | "codex" | undefined);

  if (command === "adopt") {
    const id = positionals[1];
    const rule = loadRules().find((r) => r.id === id);
    if (!rule) {
      console.error(`Unknown rule id ${id}. Ids are shown in the Lessons section of the report.`);
      return 1;
    }
    const list = loadExperiments().filter((e) => e.ruleId !== id);
    list.push({ ruleId: rule.id, rule: rule.rule, category: rule.category, since: new Date().toISOString() });
    saveExperiments(list);
    console.log(`Adopted: ${rule.rule}\nThe next retros compare corrections in "${rule.category}" before and after today.`);
    return 0;
  }

  const agents = values.agents ? (values.agents.split(",").map((s) => s.trim()) as AgentId[]) : null;
  const since = parseSince(values.since);
  let requests = readSources(agents).sort((a, b) => a.ts.localeCompare(b.ts));
  if (since.from) requests = requests.filter((r) => r.ts >= since.from!);
  if (values.limit) requests = requests.slice(-Number(values.limit));

  if (command === "scan") {
    summarize(requests);
    return 0;
  }
  if (command !== "report") {
    console.error(`Unknown command ${command}\n\n${HELP}`);
    return 1;
  }
  if (!requests.length) {
    console.error("No agent history found. Retro reads ~/.claude/projects (Claude Code) and ~/.codex/sessions (Codex).");
    return 1;
  }
  summarize(requests);

  const kind = (values.analyzer as AnalyzerKind | undefined) ?? (await detectAnalyzer());
  if (!kind) {
    console.error("No analyzer found. Install Claude Code or Codex, run Ollama, or use --analyzer openai with --base-url and --api-key-env.");
    return 1;
  }
  const analyzer = createAnalyzer({ kind, model: values.model, baseUrl: values["base-url"], apiKeyEnv: values["api-key-env"] });
  const batchSize = 40;
  const pending = pendingCount(requests);
  const calls = Math.ceil(pending / batchSize) + (values["no-rules"] ? 0 : 1);
  if (pending > 0) {
    console.log(`\n${pending} messages need analysis: about ${calls} calls to ${analyzer.label}.`);
    if (kind === "claude" || kind === "codex") console.log("This uses your subscription limits; the messages go only to that model.");
    if (!values.yes && !(await confirm("Continue?"))) return 0;
  }

  const started = Date.now();
  const { items, failed } = await classifyAll(requests, {
    analyzer,
    batchSize,
    concurrency: values.concurrency ? Number(values.concurrency) : 4,
    onProgress: (done, total) => total && process.stdout.write(`\r  classifying ${done}/${total} batches`),
  });
  if (pending > 0) process.stdout.write(`\n  done in ${Math.round((Date.now() - started) / 1000)} s${failed ? `, ${failed} messages failed` : ""}\n`);

  let rules = loadRules();
  if (!values["no-rules"]) {
    process.stdout.write("  writing lessons for your agents…\n");
    try {
      const fresh = await suggestRules(items, analyzer, lang);
      if (fresh.length) {
        const known = new Map(rules.map((r) => [r.id, r]));
        for (const r of fresh) known.set(r.id, r);
        saveRules([...known.values()]);
        rules = fresh;
      }
    } catch (e) {
      console.error(`  lessons failed: ${(e as Error).message.slice(0, 200)}`);
    }
  }

  saveDataset(items);
  const report = buildReport(items, {
    lang,
    analyzer: analyzer.label,
    periodLabel: since.label(lang === "ru"),
    rules,
    experiments: loadExperiments(),
    allItems: items,
  });
  const out = path.resolve(values.out ?? `retro-report-${new Date().toISOString().slice(0, 10)}.html`);
  fs.writeFileSync(out, renderReport(report));
  console.log(`\nReport: ${homeRelative(out)}\nTalk to your history: hodman-retro chat`);
  if (!values["no-open"]) openFile(out);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error((e as Error).message);
    process.exit(1);
  },
);
