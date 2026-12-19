import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

import { cleanHumanText, isInterruptMarker, tail } from "../clean.js";
import type { AgentRequest } from "../types.js";
import { walkFiles } from "./walk.js";

/**
 * Codex writes rollout files under ~/.codex/sessions/YYYY/MM/DD/, plain JSONL or zstd-compressed.
 * Human turns are `response_item` messages with role "user"; harness context is filtered by cleanHumanText.
 */
export function codexRoot(): string {
  return path.join(process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex"), "sessions");
}

type CodexRecord = {
  timestamp?: string;
  type?: string;
  payload?: {
    type?: string;
    role?: string;
    id?: string;
    cwd?: string;
    model?: string;
    content?: Array<{ type?: string; text?: string }>;
  };
};

function readRollout(file: string): string {
  const buf = fs.readFileSync(file);
  return (file.endsWith(".zst") ? zlib.zstdDecompressSync(buf) : buf).toString("utf8");
}

export function readCodex(root = codexRoot()): AgentRequest[] {
  if (!fs.existsSync(root)) return [];
  const out: AgentRequest[] = [];
  for (const file of walkFiles(root, (f) => f.endsWith(".jsonl") || f.endsWith(".jsonl.zst"))) {
    let raw: string;
    try {
      raw = readRollout(file);
    } catch {
      continue;
    }
    let sessionId = path.basename(file).replace(/\.jsonl(\.zst)?$/, "");
    let project = "unknown";
    let model: string | null = null;
    let lastReply = "";
    let interrupted = false;
    let n = 0;
    for (const line of raw.split("\n")) {
      if (!line) continue;
      let rec: CodexRecord;
      try {
        rec = JSON.parse(line);
      } catch {
        continue;
      }
      const p = rec.payload;
      if (!p) continue;
      if (rec.type === "session_meta") {
        if (p.cwd?.includes(".hodman-retro")) break;
        if (p.id) sessionId = p.id;
        if (p.cwd) project = path.basename(p.cwd);
        continue;
      }
      if (rec.type === "turn_context" && p.model) {
        model = p.model;
        continue;
      }
      if (rec.type === "response_item" && (p.type === "function_call" || p.type === "custom_tool_call" || p.type === "local_shell_call")) {
        const last = out[out.length - 1];
        if (last && last.sessionId === sessionId) last.steps = (last.steps ?? 0) + 1;
        continue;
      }
      if (rec.type !== "response_item" || p.type !== "message") continue;
      const text = (p.content ?? []).map((c) => c.text ?? "").join("\n");
      if (p.role === "assistant") {
        if (text.trim()) lastReply = text;
        continue;
      }
      if (p.role !== "user") continue;
      if (isInterruptMarker(text.trim())) {
        interrupted = true;
        continue;
      }
      const human = cleanHumanText(text);
      if (!human) continue;
      out.push({
        id: `cx:${sessionId}:${n++}`,
        agent: "codex",
        sessionId,
        project,
        ts: rec.timestamp ?? new Date(fs.statSync(file).mtimeMs).toISOString(),
        text: human,
        prevReply: tail(lastReply, 400),
        afterInterrupt: interrupted,
        model,
        steps: 0,
      });
      interrupted = false;
    }
  }
  return out;
}
