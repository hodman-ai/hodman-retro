import fs from "node:fs";
import path from "node:path";

import { cleanHumanText, tail } from "../clean.js";
import type { AgentId, AgentRequest } from "../types.js";
import { editorUserDir } from "./vscode-paths.js";

/**
 * Cline and its forks (Roo Code, Kilo Code) keep one folder per task in the editor's global
 * storage. ui_messages.json is the chat as the user saw it: the first "text" entry is the task,
 * later human turns are "user_feedback"; "tool" and "command" entries are the agent's actions.
 */
const EXTENSIONS: Array<{ id: string; label: string }> = [
  { id: "saoudrizwan.claude-dev", label: "Cline" },
  { id: "rooveterinaryinc.roo-cline", label: "Roo Code" },
  { id: "kilocode.kilo-code", label: "Kilo Code" },
];

const EDITORS = ["Code", "Cursor", "Windsurf", "VSCodium", "Code - Insiders"];

type UiMessage = { ts?: number; type?: string; say?: string; ask?: string; text?: string };
type HistoryItem = { id?: string; cwdOnTaskInitialization?: string; modelId?: string };

export function clineRoots(): string[] {
  const roots: string[] = [];
  for (const editor of EDITORS)
    for (const ext of EXTENSIONS) {
      const dir = path.join(editorUserDir(editor), "globalStorage", ext.id);
      if (fs.existsSync(path.join(dir, "tasks"))) roots.push(dir);
    }
  return roots;
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

/** The working directory is in the environment details of the first API request. */
function cwdFromApiHistory(taskDir: string): string | null {
  const file = path.join(taskDir, "api_conversation_history.json");
  if (!fs.existsSync(file)) return null;
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(200_000);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    const m = /Current Working Directory \(([^)]+)\)/.exec(buf.subarray(0, n).toString("utf8"));
    return m ? m[1] : null;
  } finally {
    fs.closeSync(fd);
  }
}

export function readCline(): AgentRequest[] {
  const out: AgentRequest[] = [];
  for (const root of clineRoots()) {
    const history = new Map<string, HistoryItem>();
    for (const h of readJson<HistoryItem[]>(path.join(root, "state", "taskHistory.json")) ?? []) if (h.id) history.set(h.id, h);
    const tasksDir = path.join(root, "tasks");
    for (const taskId of fs.readdirSync(tasksDir)) {
      const dir = path.join(tasksDir, taskId);
      const ui = readJson<UiMessage[]>(path.join(dir, "ui_messages.json"));
      if (!ui?.length) continue;
      const meta = history.get(taskId);
      const cwd = meta?.cwdOnTaskInitialization ?? cwdFromApiHistory(dir);
      const project = cwd ? path.basename(cwd) : "unknown";
      let lastReply = "";
      let n = 0;
      ui.forEach((m, i) => {
        const kind = m.say ?? m.ask;
        const isHuman = (i === 0 && kind === "text") || kind === "user_feedback" || kind === "user_feedback_diff";
        if (!isHuman) {
          if (kind === "tool" || kind === "command" || kind === "browser_action") {
            const last = out[out.length - 1];
            if (last && last.sessionId === taskId) last.steps = (last.steps ?? 0) + 1;
          }
          if ((kind === "text" || kind === "completion_result") && m.text) lastReply = m.text;
          return;
        }
        const human = cleanHumanText(m.text ?? "");
        if (!human) return;
        out.push({
          id: `cl:${taskId}:${n++}`,
          agent: "cline" as AgentId,
          sessionId: taskId,
          project,
          ts: new Date(m.ts ?? (Number(taskId) || Date.now())).toISOString(),
          text: human,
          prevReply: tail(lastReply, 400),
          afterInterrupt: false,
          model: meta?.modelId ?? null,
          steps: 0,
        });
      });
    }
  }
  return out;
}
