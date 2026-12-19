import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { cleanHumanText, isInterruptMarker, tail } from "../clean.js";
import type { AgentRequest } from "../types.js";
import { walkFiles } from "./walk.js";

/**
 * Claude Code keeps one JSONL file per session under ~/.claude/projects/<encoded cwd>/.
 * Human turns are `type: "user"` records whose content is text, not a tool result.
 */
export function claudeCodeRoot(): string {
  return process.env.CLAUDE_CONFIG_DIR ? path.join(process.env.CLAUDE_CONFIG_DIR, "projects") : path.join(os.homedir(), ".claude", "projects");
}

type ClaudeRecord = {
  type?: string;
  isSidechain?: boolean;
  isMeta?: boolean;
  /** "system" marks task notifications and scheduled wake-ups injected by a harness. */
  promptSource?: string;
  sessionId?: string;
  cwd?: string;
  timestamp?: string;
  message?: { role?: string; model?: string; content?: unknown };
};

function textOf(content: unknown): { text: string; isToolResult: boolean } {
  if (typeof content === "string") return { text: content, isToolResult: false };
  if (!Array.isArray(content)) return { text: "", isToolResult: false };
  let isToolResult = false;
  const parts: string[] = [];
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    const b = block as { type?: string; text?: string };
    if (b.type === "tool_result") isToolResult = true;
    if (b.type === "text" && typeof b.text === "string") parts.push(b.text);
  }
  return { text: parts.join("\n"), isToolResult };
}

export function readClaudeCode(root = claudeCodeRoot()): AgentRequest[] {
  if (!fs.existsSync(root)) return [];
  const out: AgentRequest[] = [];
  for (const file of walkFiles(root, (f) => f.endsWith(".jsonl"))) {
    let lastReply = "";
    let pending: AgentRequest | undefined;
    let interrupted = false;
    let n = 0;
    const raw = fs.readFileSync(file, "utf8");
    for (const line of raw.split("\n")) {
      if (!line) continue;
      let rec: ClaudeRecord;
      try {
        rec = JSON.parse(line);
      } catch {
        continue;
      }
      if (rec.isSidechain) continue;
      // Retro's own analyzer runs must never be analyzed.
      if (rec.cwd?.includes(".hodman-retro")) break;
      if (rec.type === "assistant") {
        const last = out[out.length - 1];
        if (last && last.sessionId === (rec.sessionId ?? last.sessionId) && Array.isArray(rec.message?.content)) {
          last.steps = (last.steps ?? 0) + (rec.message!.content as Array<{ type?: string }>).filter((b) => b?.type === "tool_use").length;
        }
        const { text } = textOf(rec.message?.content);
        if (text.trim()) lastReply = text;
        if (pending && rec.message?.model && !rec.message.model.startsWith("<")) {
          pending.model = rec.message.model;
          pending = undefined;
        }
        continue;
      }
      if (rec.type !== "user" || rec.isMeta || rec.promptSource === "system") continue;
      const { text, isToolResult } = textOf(rec.message?.content);
      if (isToolResult) continue;
      if (isInterruptMarker(text.trim())) {
        interrupted = true;
        continue;
      }
      const human = cleanHumanText(text);
      if (!human) continue;
      const sessionId = rec.sessionId ?? path.basename(file, ".jsonl");
      out.push({
        id: `cc:${sessionId}:${n++}`,
        agent: "claude-code",
        sessionId,
        project: rec.cwd ? path.basename(rec.cwd) : "unknown",
        ts: rec.timestamp ?? new Date(fs.statSync(file).mtimeMs).toISOString(),
        text: human,
        prevReply: tail(lastReply, 400),
        afterInterrupt: interrupted,
        model: null,
        steps: 0,
      });
      pending = out.at(-1);
      interrupted = false;
    }
  }
  return out;
}
