import type { AgentId, AgentRequest } from "../types.js";
import { claudeCodeRoot, readClaudeCode } from "./claude-code.js";
import { clineRoots, readCline } from "./cline.js";
import { codexRoot, readCodex } from "./codex.js";
import { copilotRoot, readCopilot } from "./copilot.js";
import { cursorDb, readCursor } from "./cursor.js";
import { readExport, resolveExport } from "./exports.js";

export const AGENT_LABELS: Record<AgentId, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  cline: "Cline",
  cursor: "Cursor",
  copilot: "GitHub Copilot",
  chatgpt: "ChatGPT",
  "claude-ai": "Claude.ai",
};

export type FoundSource = {
  agent: AgentId;
  label: string;
  where: string;
  requests: AgentRequest[];
  from: string;
  to: string;
};

/** Reads every source present on this machine, plus exported browser chats passed with --import. */
export function discoverSources(imports: string[] = []): FoundSource[] {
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
  const bySource = new Map<AgentId, FoundSource>();
  for (const r of readers) {
    let requests: AgentRequest[] = [];
    try {
      requests = r.read();
    } catch (e) {
      process.stderr.write(`  ${AGENT_LABELS[r.agent]}: could not read (${(e as Error).message.slice(0, 120)})\n`);
    }
    // An export may hold ChatGPT or Claude.ai chats: group by the agent each message reports.
    for (const req of requests) {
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
