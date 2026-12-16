import fs from "node:fs";
import path from "node:path";

import { cleanHumanText, tail } from "../clean.js";
import type { AgentRequest } from "../types.js";
import { editorUserDir, projectFromUri } from "./vscode-paths.js";

/**
 * GitHub Copilot Chat in VS Code: workspaceStorage/<hash>/chatSessions/<id>.json, one file per
 * chat. Newer builds wrap the session as { kind, v }. workspace.json next to it names the folder.
 */
type CopilotRequest = {
  message?: { text?: string };
  timestamp?: number;
  response?: Array<{ value?: string; kind?: string }>;
  modelId?: string;
  isCanceled?: boolean;
};
type Session = { sessionId?: string; creationDate?: number; requests?: CopilotRequest[] };

export function copilotRoot(): string {
  return path.join(editorUserDir("Code"), "workspaceStorage");
}

export function readCopilot(): AgentRequest[] {
  const root = copilotRoot();
  if (!fs.existsSync(root)) return [];
  const out: AgentRequest[] = [];
  for (const ws of fs.readdirSync(root)) {
    const dir = path.join(root, ws, "chatSessions");
    if (!fs.existsSync(dir)) continue;
    let project = "unknown";
    try {
      const w = JSON.parse(fs.readFileSync(path.join(root, ws, "workspace.json"), "utf8")) as { folder?: string };
      project = projectFromUri(w.folder);
    } catch {
      // no workspace.json
    }
    for (const f of fs.readdirSync(dir)) {
      let raw: { kind?: unknown; v?: Session } & Session;
      try {
        raw = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      } catch {
        continue;
      }
      const s: Session = raw.v && typeof raw.v === "object" ? raw.v : raw;
      const sessionId = s.sessionId ?? f.replace(/\.json$/, "");
      let lastReply = "";
      let interrupted = false;
      let n = 0;
      for (const r of s.requests ?? []) {
        const human = cleanHumanText(r.message?.text ?? "");
        const ts = r.timestamp && r.timestamp > 1e12 ? r.timestamp : s.creationDate;
        if (human && ts) {
          out.push({
            id: `gh:${sessionId}:${n++}`,
            agent: "copilot",
            sessionId,
            project,
            ts: new Date(ts).toISOString(),
            text: human,
            prevReply: tail(lastReply, 400),
            afterInterrupt: interrupted,
            model: r.modelId ?? null,
            steps: (r.response ?? []).filter((x) => x.kind === "toolInvocationSerialized" || x.kind === "textEditGroup").length,
          });
        }
        lastReply = (r.response ?? []).map((x) => x.value ?? "").join("");
        interrupted = Boolean(r.isCanceled);
      }
    }
  }
  return out;
}
