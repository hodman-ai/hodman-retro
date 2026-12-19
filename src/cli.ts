#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { checkAccess, createAnalyzer, homeRelative, type AnalyzerKind } from "./analyzer.js";
import { runChat } from "./chat.js";
import { classifyAll, pendingCount } from "./classify.js";
import { detectLanguage, languageName, uiLang } from "./lang.js";
import { modelOptions, type ModelOption } from "./models.js";
import { renderReport } from "./report.js";
import { suggestRules } from "./rules.js";
import { discoverSources } from "./sources/index.js";
import { buildReport } from "./stats.js";
import { saveStory, loadExperiments, loadRules, saveDataset, saveExperiments, saveMessages, saveRules } from "./store.js";
import { templateStory, writeStory } from "./story.js";
import type { AgentRequest } from "./types.js";
import { exportVideo } from "./video.js";
import { banner, periods, printSources, runWizard, type Period } from "./wizard.js";
import { yearStats } from "./yir.js";

const HELP = `hodman retro — your year with AI agents, analyzed by your own model

Usage:
  hodman-retro                      interactive wizard: sources → model → Year in Review + video
  hodman-retro scan                 show what was found, no model calls
  hodman-retro chat [--with claude|codex]
                                    talk to your history with your own agent
  hodman-retro adopt <rule-id>      mark a suggested rule as adopted; next retros measure it
  hodman-retro help

Options (skip the wizard with -y):
  --period <year|12m|all>           default: year
  --since <7d|30d|YYYY-MM-DD>       custom period (overrides --period)
  --sources <claude-code,codex,cline,cursor,copilot,chatgpt,claude-ai>
  --import <path>                   ChatGPT / Claude.ai export folder or conversations.json (repeatable)
  --hodman-host <url> --hodman-tenant <name>
                                    Hodman threads through your hodman CLI (default: its current context)
  --no-hodman                       skip Hodman threads
  --analyzer <claude|codex|ollama|openai>  --model <name>  --effort <low|medium|high>
  --base-url <url> --api-key-env <VAR>     for --analyzer openai (DeepSeek, OpenRouter, LiteLLM…)
  --lang <code>                     report language, e.g. en, ru, es (default: the language you write to agents in)
  --video / --no-video              export the Instagram video with your Chrome (default: on)
  --limit <n>                       only the latest n messages (quick try)
  --concurrency <n>                 parallel model calls (default 4)
  --out <file>                      report path (default: ./hodman-retro-<period>.html)
  --no-rules  --no-open  -y

Your transcripts stay on your machine; only the model you choose sees them.
Data: ~/.hodman-retro/retro.db (SQLite).  © hodman retro · github.com/hodman-ai/hodman-retro`;

function customSince(v: string): Period {
  const m = /^(\d+)d$/.exec(v);
  if (m) {
    const days = Number(m[1]);
    return { id: "all", label: days === 7 ? "Weekly retro" : `Last ${days} days`, from: new Date(Date.now() - days * 864e5).toISOString() };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return { id: "all", label: `Since ${v}`, from: new Date(v).toISOString() };
  throw new Error(`--since: expected 7d, 30d or YYYY-MM-DD, got ${v}`);
}

function openFile(file: string) {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", file] : [file];
  spawn(cmd, args, { stdio: "ignore", detached: true }).unref();
}

function progress(label: string) {
  return (done: number, total: number) => {
    if (!total) return;
    const w = 28;
    const k = Math.round((done / total) * w);
    process.stdout.write(`\r  ${label} [${"█".repeat(k)}${"░".repeat(w - k)}] ${done}/${total}`);
  };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      period: { type: "string" },
      since: { type: "string" },
      sources: { type: "string" },
      import: { type: "string", multiple: true },
      "hodman-host": { type: "string" },
      "hodman-tenant": { type: "string" },
      "no-hodman": { type: "boolean" },
      lang: { type: "string" },
      analyzer: { type: "string" },
      model: { type: "string" },
      effort: { type: "string" },
      "base-url": { type: "string" },
      "api-key-env": { type: "string" },
      limit: { type: "string" },
      concurrency: { type: "string" },
      out: { type: "string" },
      with: { type: "string" },
      video: { type: "boolean" },
      "no-video": { type: "boolean" },
      "no-rules": { type: "boolean" },
      "no-open": { type: "boolean" },
      yes: { type: "boolean", short: "y" },
      help: { type: "boolean", short: "h" },
    },
  });
  const command = positionals[0] ?? "report";
  const envLang = (process.env.LANG ?? "").slice(0, 2).toLowerCase();
  // Before sources are read (help, chat, adopt) only the flag and the environment are known.
  let contentLang = values.lang ?? (envLang || "en");
  let lang = uiLang(contentLang);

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
  if (command !== "report" && command !== "scan") {
    console.error(`Unknown command ${command}\n\n${HELP}`);
    return 1;
  }

  banner();
  process.stdout.write("  Looking for your agent history…\r");
  const hodmanOpts = values["no-hodman"] ? null : { host: values["hodman-host"], tenant: values["hodman-tenant"] };
  const sources = await discoverSources(values.import ?? [], hodmanOpts, (s) => process.stdout.write(`\r\x1b[K  ${s}`));
  process.stdout.write("\r\x1b[K");
  if (!values.lang) {
    const detected = detectLanguage(sources.flatMap((s) => s.requests));
    if (detected) contentLang = detected;
  }
  lang = uiLang(contentLang);
  console.log(`  Language: ${languageName(contentLang)}${values.lang ? "" : " — detected from your messages, change with --lang"}\n`);
  let period: Period = values.since ? customSince(values.since) : (periods(lang).find((p) => p.id === values.period) ?? periods(lang)[0]);
  let enabled = new Set(values.sources ? values.sources.split(",").map((s) => s.trim()) : sources.map((s) => s.agent));

  if (command === "scan") {
    printSources(sources, enabled, period);
    return 0;
  }

  const select = (en: Set<string>, p: Period): AgentRequest[] => {
    let list = sources.filter((s) => en.has(s.agent)).flatMap((s) => s.requests);
    if (p.from) list = list.filter((r) => r.ts >= p.from!);
    list.sort((a, b) => a.ts.localeCompare(b.ts));
    return values.limit ? list.slice(-Number(values.limit)) : list;
  };

  let option: ModelOption | undefined;
  let wantVideo = !values["no-video"];
  const interactive = process.stdin.isTTY && !values.yes && !values.analyzer;
  if (interactive) {
    const answer = await runWizard(sources, await modelOptions(), (en, p) => pendingCount(select(en, p)), lang);
    if (!answer) return 0;
    ({ enabled, period } = answer);
    option = answer.model;
    wantVideo = answer.video;
  } else {
    printSources(sources, enabled, period);
    if (values.analyzer) {
      const known = (await modelOptions()).find((o) => o.kind === values.analyzer && (!values.model || o.model === values.model));
      option = {
        kind: values.analyzer as AnalyzerKind,
        model: values.model ?? known?.model,
        effort: values.effort ?? known?.effort,
        label: known && (!values.effort || values.effort === known.effort) ? known.label : "",
        note: "",
        secondsPerBatch: 40,
        director: known?.director ?? true,
        baseUrl: values["base-url"],
        apiKeyEnv: values["api-key-env"],
      };
    } else option = (await modelOptions())[0];
  }
  if (!option) {
    console.error("No model found. Install Claude Code or Codex, run Ollama, or use --analyzer openai with --base-url and --api-key-env.");
    return 1;
  }

  const requests = select(enabled, period);
  if (!requests.length) {
    console.error("  No messages in this period.");
    return 1;
  }
  saveMessages(requests);
  const analyzer = createAnalyzer({ ...option, label: option.label || undefined });
  process.stdout.write(`  checking access to ${analyzer.label}…`);
  const denied = await checkAccess(analyzer);
  if (denied) {
    console.error(`\n  ${analyzer.label} is not available: ${denied}\n  Pick another model (run the wizard again) or log in to the CLI.`);
    return 1;
  }
  process.stdout.write(" ok\n");
  const pending = pendingCount(requests);
  console.log(`  ${requests.length.toLocaleString("en-US")} messages · ${pending.toLocaleString("en-US")} to analyze with ${analyzer.label}`);

  const started = Date.now();
  const { items, failed } = await classifyAll(requests, {
    analyzer,
    batchSize: 40,
    concurrency: values.concurrency ? Number(values.concurrency) : 4,
    onProgress: progress("analyzing"),
  });
  if (pending) process.stdout.write(`\n  done in ${Math.round((Date.now() - started) / 1000)} s${failed ? ` · ${failed} messages could not be classified` : ""}\n`);

  let rules = loadRules();
  if (!values["no-rules"]) {
    process.stdout.write("  writing lessons for your agents…\n");
    try {
      const fresh = await suggestRules(items, analyzer, contentLang);
      if (fresh.length) {
        saveRules(fresh);
        rules = fresh;
      }
    } catch (e) {
      console.error(`  lessons failed: ${(e as Error).message.slice(0, 200)}`);
    }
  }

  const stats = yearStats(items, period.label);
  let story = templateStory(stats, lang);
  process.stdout.write(`  writing your story${option.director ? " and editing the video" : ""}…\n`);
  try {
    story = await writeStory(stats, analyzer, contentLang, option.director);
    saveStory(analyzer.label, period.label, story);
  } catch (e) {
    console.error(`  story failed, using a plain template: ${(e as Error).message.slice(0, 160)}`);
  }

  saveDataset(items);
  const report = buildReport(items, { lang, analyzer: analyzer.label, periodLabel: period.label, rules, experiments: loadExperiments(), allItems: items });
  report.yir = stats;
  report.story = story;
  const base = path.resolve(values.out ? values.out.replace(/\.html?$/, "") : `hodman-retro-${period.id === "year" ? new Date().getFullYear() : period.id}`);
  const out = `${base}.html`;
  fs.writeFileSync(out, renderReport(report));
  console.log(`\n  ✦ ${story.archetype}${story.archetypeLine ? ` — ${story.archetypeLine}` : ""}`);
  console.log(`\n  Report: ${homeRelative(out)}`);

  if (wantVideo) {
    try {
      const file = await exportVideo(out, base, (s) => process.stdout.write(`  ${s}\n`));
      console.log(`  Video:  ${homeRelative(file)}`);
    } catch (e) {
      console.log(`  Video:  ${(e as Error).message}`);
    }
  }
  console.log(`\n  Talk to your history: hodman-retro chat\n  © hodman retro · github.com/hodman-ai/hodman-retro\n`);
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
