import { maskSecrets } from "../clean.js";
import type { AgentId, AgentRequest } from "../types.js";
import { claudeCodeRoot, readClaudeCode } from "./claude-code.js";
import { clineRoots, readCline } from "./cline.js";
import { codexRoot, readCodex } from "./codex.js";
import { copilotRoot, readCopilot } from "./copilot.js";
import { cursorDb, readCursor } from "./cursor.js";
import { readExport, resolveExport } from "./exports.js";
import { hodmanAvailable, readHodman, type HodmanOptions } from "./hodman.js";

export const AGENT_LABELS: Record<AgentId, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  cline: "Cline",
  cursor: "Cursor",
  copilot: "GitHub Copilot",
  chatgpt: "ChatGPT",
  "claude-ai": "Claude.ai",
  hodman: "Hodman",
};

export type FoundSource = {
  agent: AgentId;
  label: string;
  where: string;
  requests: AgentRequest[];
  from: string;
  to: string;
};

/** Reads every source present on this machine, plus exported browser chats passed with --import and Hodman threads through the hodman CLI. */
export async function discoverSources(imports: string[] = [], hodman: HodmanOptions | null = {}, onStatus?: (s: string) => void, only?: Set<string>): Promise<FoundSource[]> {
  const readers: Array<{ agent: AgentId; where: string; read: () => AgentRequest[] }> = [
    { agent: "claude-code", where: claudeCodeRoot(), read: readClaudeCode },
    { agent: "codex", where: codexRoot(), read: readCodex },
    { agent: "cline", where: clineRoots().join(", ") || "VS Code globalStorage", read: readCline },
    { agent: "cursor", where: cursorDb(), read: readCursor },
    { agent: "copilot", where: copilotRoot(), read: readCopilot },
  ];
  for (const p of imports) {
    const file = resolveExport(p);
    if (file) readers.push({ agent: "chatgpt", where: file, read: () => readExport(file) });
    else process.stderr.write(`  --import ${p}: no conversations.json found\n`);
  }
  if (hodman && (!only || only.has("hodman"))) {
    const where = await hodmanAvailable(hodman);
    if (where) {
      process.stderr.write("  Hodman: reading accessible workspace threads, including shared work. Use --no-hodman to skip.\n");
      let cached: AgentRequest[] | null = null;
      try {
        onStatus?.("reading Hodman threads through the hodman CLI…");
        cached = await readHodman(hodman, (d, t) => onStatus?.(`reading Hodman threads ${d}/${t}…`));
      } catch (e) {
        process.stderr.write(`  Hodman: could not read\n`);
      }
      if (cached) {
        const list = cached;
        readers.push({ agent: "hodman", where: `hodman CLI · ${where}`, read: () => list });
      }
    }
  }
  const bySource = new Map<AgentId, FoundSource>();
  for (const r of readers) {
    if (only && !only.has(r.agent) && !(r.agent === "chatgpt" && only.has("claude-ai"))) continue;
    let requests: AgentRequest[] = [];
    try {
      requests = r.read();
    } catch (e) {
      process.stderr.write(`  ${AGENT_LABELS[r.agent]}: could not read\n`);
    }
    // An export may hold ChatGPT or Claude.ai chats: group by the agent each message reports.
    for (const req of requests) {
      if (only && !only.has(req.agent)) continue;
      if (!Number.isFinite(Date.parse(req.ts))) continue;
      req.ts = new Date(req.ts).toISOString();
      if (req.model && maskSecrets(req.model) !== req.model) req.model = null;
      if (req.model && !/^[a-zA-Z0-9][a-zA-Z0-9_.:/ +()-]{0,100}$/.test(req.model)) req.model = null;
      let s = bySource.get(req.agent);
      if (!s) {
        s = { agent: req.agent, label: AGENT_LABELS[req.agent], where: r.where, requests: [], from: req.ts, to: req.ts };
        bySource.set(req.agent, s);
      }
      s.requests.push(req);
      if (req.ts < s.from) s.from = req.ts;
      if (req.ts > s.to) s.to = req.ts;
    }
  }
  return [...bySource.values()].sort((a, b) => b.requests.length - a.requests.length);
}
