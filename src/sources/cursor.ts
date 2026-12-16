import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { cleanHumanText, tail } from "../clean.js";
import { sqlite } from "../sqlite.js";
import type { AgentRequest } from "../types.js";
import { editorUserDir } from "./vscode-paths.js";

/**
 * Cursor keeps Composer/Agent chats in globalStorage/state.vscdb (SQLite, table cursorDiskKV).
 * Older versions inline the bubbles in `composerData:<id>.conversation`; newer ones store
 * `bubbleId:<composerId>:<bubbleId>` rows. type 1 is the human, type 2 the agent.
 */
export function cursorDb(): string {
  return path.join(editorUserDir("Cursor"), "globalStorage", "state.vscdb");
}

type Bubble = { type?: number; bubbleId?: string; text?: string; createdAt?: string | number; toolFormerData?: unknown; modelInfo?: { modelName?: string } };
type Composer = { composerId?: string; createdAt?: number; conversation?: Bubble[]; fullConversationHeadersOnly?: Array<{ bubbleId: string; type: number }>; modelConfig?: { modelName?: string } };

export function readCursor(): AgentRequest[] {
  const file = cursorDb();
  if (!fs.existsSync(file)) return [];
  let db: DatabaseSync;
  try {
    db = new (sqlite().DatabaseSync)(file, { readOnly: true });
  } catch {
    return [];
  }
  const out: AgentRequest[] = [];
  try {
    const bubbleStmt = db.prepare("select value from cursorDiskKV where key = ?");
    for (const row of db.prepare("select key, value from cursorDiskKV where key like 'composerData:%'").all() as Array<{ key: string; value: string }>) {
      let c: Composer;
      try {
        c = JSON.parse(row.value);
      } catch {
        continue;
      }
      const composerId = c.composerId ?? row.key.slice("composerData:".length);
      let bubbles: Bubble[] = c.conversation ?? [];
      if (!bubbles.length && c.fullConversationHeadersOnly?.length) {
        bubbles = c.fullConversationHeadersOnly.map((h) => {
          const v = bubbleStmt.get(`bubbleId:${composerId}:${h.bubbleId}`) as { value?: string } | undefined;
          try {
            return v?.value ? (JSON.parse(v.value) as Bubble) : { type: h.type };
          } catch {
            return { type: h.type };
          }
        });
      }
      let lastReply = "";
      let n = 0;
      const base = c.createdAt ?? Date.now();
      for (const b of bubbles) {
        if (b.type === 2) {
          if (b.text) lastReply = b.text;
          if (b.toolFormerData) {
            const last = out[out.length - 1];
            if (last && last.sessionId === composerId) last.steps = (last.steps ?? 0) + 1;
          }
          continue;
        }
        if (b.type !== 1) continue;
        const human = cleanHumanText(b.text ?? "");
        if (!human) continue;
        const ts = b.createdAt ? new Date(b.createdAt) : new Date(base + n * 60_000);
        out.push({
          id: `cu:${composerId}:${n++}`,
          agent: "cursor",
          sessionId: composerId,
          project: "unknown",
          ts: ts.toISOString(),
          text: human,
          prevReply: tail(lastReply, 400),
          afterInterrupt: false,
          model: b.modelInfo?.modelName ?? c.modelConfig?.modelName ?? null,
          steps: 0,
        });
      }
    }
  } finally {
    db.close();
  }
  return out;
}
