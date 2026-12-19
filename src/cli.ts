#!/usr/bin/env node
import { spawn } from "node:child_process";
import { writePrivate } from "./private.js";
import path from "node:path";
import { parseArgs } from "node:util";

import { checkAccess, createAnalyzer, homeRelative, type AnalyzerKind } from "./analyzer.js";
import { runChat } from "./chat.js";
import { classifyAll, pendingCount } from "./classify.js";
import { detectLanguage, languageName, uiLang } from "./lang.js";
import { modelOptions, wizardPlans, type ModelOption } from "./models.js";
import { renderReport } from "./report.js";
import { discoverSources } from "./sources/index.js";
import { buildReport } from "./stats.js";
import { saveStory, loadExperiments, loadRules, saveDataset, saveExperiments, stateDir } from "./store.js";
import { templateStory, writeStory } from "./story.js";
import type { AgentRequest } from "./types.js";
import { exportVideo } from "./video.js";
import { banner, periods, printSources, runWizard, type Period } from "./wizard.js";
import { yearStats } from "./yir.js";

const HELP = `hodman retro — your year with AI agents, analyzed by the tools you already use

Usage:
  hodman-retro                      interactive wizard: sources → model pair → Year in Review + video
                                    Claude: Haiku + Opus · Codex: Luna + Astra (when available)
  hodman-retro scan                 show what was found, no model calls
  hodman-retro chat --with claude|codex --yes
                                    open last --save-chat export in your agent (can send its contents)
  hodman-retro help

Options (skip the wizard with -y):
  --period <year|12m|all>           default: year
  --since <7d|30d|YYYY-MM-DD>       custom period (overrides --period)
  --sources <claude-code,codex,cline,cursor,copilot,chatgpt,claude-ai,hodman>
  --import <path>                   ChatGPT / Claude.ai export folder or conversations.json (repeatable)
  --no-hodman                       skip the hodman CLI entirely (also during scan)
  --hodman                          auto-detect your current personal project (default)
  --hodman-project <uuid>           select one project, including a shared one; your own messages only
  --hodman-host <url> --hodman-tenant <name>
                                    Hodman threads through your hodman CLI (default: its current context)
  --examples                        embed private excerpts in HTML (off by default)
  --save-chat                       write classified messages to a private local chat file
  --analyzer <claude|codex|ollama|openai>  --model <name>  --effort <low|medium|high>
  --base-url <url> --api-key-env <VAR>     for --analyzer openai (DeepSeek, OpenRouter, LiteLLM…)
  --lang <code>                     report language, e.g. en, ru, es (default: the language you write to agents in)
  --video / --no-video              export the Instagram video with your Chrome (default: on)
  --limit <n>                       only the latest n messages (quick try)
  --concurrency <n>                 parallel model calls (default 4)
  --out <file>                      report path (default: ~/.hodman-retro/hodman-retro-<period>.html)
  --no-open  -y

In a pair, only the first model receives excerpts. The second receives aggregate stats.
Explicit --analyzer runs use a single model for both steps. Masking is best effort.
Non-interactive analysis requires --analyzer AND --yes.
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
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer.exe" : "xdg-open";
  const args = [file];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => console.warn("Open the HTML file manually.")).unref();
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
  process.umask(0o077);
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      period: { type: "string" },
      since: { type: "string" },
      sources: { type: "string" },
      import: { type: "string", multiple: true },
      "hodman-project": { type: "string" },
      "hodman-host": { type: "string" },
      "hodman-tenant": { type: "string" },
      hodman: { type: "boolean" },
      examples: { type: "boolean" },
      "save-chat": { type: "boolean" },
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
  if (command === "chat") {
    if (!values.yes || !["claude", "codex"].includes(values.with ?? "")) throw new Error("Your agent may send the last saved dataset to its provider. Confirm with chat --with claude|codex --yes");
    return runChat(lang, values.with as "claude" | "codex");
  }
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

  const interactive = process.stdin.isTTY && !values.yes && !values.analyzer;
  if (command === "report" && !interactive && (!values.yes || !values.analyzer)) {
    throw new Error("Non-interactive analysis sends selected excerpts and statistics to your analyzer. Pass --analyzer <name> --yes to consent.");
  }
  if (values.analyzer !== undefined && !["claude", "codex", "ollama", "openai"].includes(values.analyzer)) throw new Error("Unknown analyzer");
  if (values.effort && !["low", "medium", "high"].includes(values.effort)) throw new Error("Invalid effort");
  for (const key of ["limit", "concurrency"] as const) {
    const v = values[key];
    if (v !== undefined && (!Number.isSafeInteger(Number(v)) || Number(v) <= 0 || (key === "concurrency" && Number(v) > 32))) throw new Error(`Invalid --${key}`);
  }
  if (values.period !== undefined && !periods().some((p) => p.id === values.period)) throw new Error("Invalid period");
  const only = values.sources === undefined ? undefined : new Set(values.sources.split(",").map((s) => s.trim()));
  if (values.since === "") throw new Error("Invalid --since");
  if (values["hodman-project"] !== undefined && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(values["hodman-project"])) throw new Error("Invalid --hodman-project UUID");
  if (values["no-hodman"] && (values.hodman || values["hodman-project"] || values["hodman-host"] || values["hodman-tenant"] || only?.has("hodman"))) throw new Error("Conflicting Hodman options");
  banner();
  process.stdout.write("  Looking for your agent history…\r");
  const hodmanOpts = values["no-hodman"] ? null : { project: values["hodman-project"], host: values["hodman-host"], tenant: values["hodman-tenant"] };
  const sources = await discoverSources(values.import ?? [], hodmanOpts, (s) => process.stdout.write(`\r\x1b[K  ${s}`), only);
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
    if (values.limit) list = list.slice(-Number(values.limit));
    // Do not attach a reply from before the selected time window.
    const seen = new Set<string>();
    return list.map((r) => {
      const key = `${r.agent}:${r.sessionId}`;
      if (seen.has(key)) return r;
      seen.add(key);
      return { ...r, prevReply: "" };
    });
  };

  let option: ModelOption | undefined;
  let writerOption: ModelOption | undefined;
  let wantVideo = !values["no-video"];
  if (interactive) {
    const answer = await runWizard(sources, wizardPlans(await modelOptions()), (en, p) => pendingCount(select(en, p)), lang, values.since || values.period ? period : undefined);
    if (!answer) return 0;
    ({ enabled, period } = answer);
    option = answer.plan.classifier;
    writerOption = answer.plan.writer;
    wantVideo = answer.video;
  } else {
    printSources(sources, enabled, period);
    if (values.analyzer) {
      const known = values.analyzer === "claude" || values.analyzer === "codex" ? (await modelOptions()).find((o) => o.kind === values.analyzer && values.model === o.model) : undefined;
      option = {
        kind: values.analyzer as AnalyzerKind,
        model: values.model ?? known?.model,
        effort: values.effort ?? known?.effort,
        label: known && (!values.effort || values.effort === known.effort) ? known.label : "",
        secondsPerBatch: 40,
        director: known?.director ?? true,
        baseUrl: values["base-url"],
        apiKeyEnv: values["api-key-env"],
      };
    }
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

  const classifier = createAnalyzer({ ...option, label: option.label || undefined });
  const writer = writerOption ? createAnalyzer(writerOption) : classifier;
  const direct = (writerOption ?? option).director;
  const pending = pendingCount(requests);
  // Verify both roles before sending any excerpts. A warm cache needs only the writer.
  const required = pending && writer !== classifier ? [classifier, writer] : [writer];
  for (const model of required) {
    process.stdout.write(`  checking access to ${model.label}…`);
    const denied = await checkAccess(model);
    if (denied) {
      console.error(`\n  ${model.label} is not available: ${denied}\n  Pick another option or log in to the CLI.`);
      return 1;
    }
    process.stdout.write(" ok\n");
  }
  const work = pending ? `${pending.toLocaleString("en-US")} to classify with ${classifier.label}` : "no new classification needed";
  console.log(`  ${requests.length.toLocaleString("en-US")} messages · ${work}`);

  const started = Date.now();
  const { items, failed } = await classifyAll(requests, {
    analyzer: classifier,
    batchSize: 40,
    concurrency: values.concurrency ? Number(values.concurrency) : 4,
    onProgress: progress("analyzing"),
  });
  if (pending) process.stdout.write(`\n  done in ${Math.round((Date.now() - started) / 1000)} s${failed ? ` · ${failed} messages could not be classified` : ""}\n`);

  if (!items.length) throw new Error("No messages classified. Check analyzer access.");
  const stats = yearStats(items, period.label);
  let story = templateStory(stats, lang);
  process.stdout.write(`  writing your story${direct ? " and planning the video" : ""} with ${writer.label}…\n`);
  try {
    story = await writeStory(stats, writer, contentLang, direct);
    saveStory(writer.label, period.label, story);
  } catch (e) {
    console.error(`  story failed, using a plain template`);
  }

  if (values["save-chat"]) saveDataset(items);
  const analyzer = pending ? classifier.label : (lang === "ru" ? "локальные метки" : "local labels");
  const report = buildReport(items, { lang, analyzer, periodLabel: period.label });
  report.yir = stats;
  report.story = story;
  const base = path.resolve(values.out ? values.out.replace(/\.html?$/, "") : path.join(stateDir(), `hodman-retro-${period.id === "year" ? new Date().getFullYear() : period.id}`));
  const out = `${base}.html`;
  writePrivate(out, renderReport(report, values.examples));
  if (values.examples) console.warn("  Private HTML contains message excerpts. Do not share the file.");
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
  console.log(`\n  © hodman retro · github.com/hodman-ai/hodman-retro\n`);
  if (!values["no-open"]) openFile(out);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error((e as Error).message.replace(/[\x00-\x1f\x7f]/g, " "));
    process.exit(1);
  },
);
