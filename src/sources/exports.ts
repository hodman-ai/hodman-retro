import fs from "node:fs";
import path from "node:path";

import { cleanHumanText, tail } from "../clean.js";
import type { AgentRequest } from "../types.js";

/**
 * Browser chats have no local history; their official exports do. Both ChatGPT
 * (Settings → Data controls → Export) and Claude.ai (Settings → Privacy → Export) mail a zip with
 * conversations.json. Pass the unzipped folder or the file with --import.
 */
type ChatGptNode = {
  message?: {
    author?: { role?: string };
    content?: { parts?: unknown[] };
    create_time?: number;
    metadata?: { model_slug?: string };
  };
  parent?: string;
  children?: string[];
};
type ChatGptConversation = { id?: string; conversation_id?: string; title?: string; create_time?: number; mapping?: Record<string, ChatGptNode>; current_node?: string };
type ClaudeConversation = { uuid?: string; name?: string; created_at?: string; chat_messages?: Array<{ sender?: string; text?: string; created_at?: string; content?: Array<{ type?: string; text?: string }> }> };

export function resolveExport(p: string): string | null {
  const abs = path.resolve(p.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
  if (!fs.existsSync(abs)) return null;
  if (fs.statSync(abs).isDirectory()) {
    const f = path.join(abs, "conversations.json");
    return fs.existsSync(f) ? f : null;
  }
  return abs.endsWith(".json") ? abs : null;
}

/** Walks a ChatGPT conversation from the current node back to the root. */
function chatGptThread(c: ChatGptConversation): ChatGptNode[] {
  const nodes: ChatGptNode[] = [];
  const map = c.mapping ?? {};
  let id = c.current_node;
  const seen = new Set<string>();
  while (id && map[id] && !seen.has(id)) {
    seen.add(id);
    nodes.push(map[id]);
    id = map[id].parent;
  }
  return nodes.reverse();
}

export function readExport(file: string): AgentRequest[] {
  let data: unknown;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: AgentRequest[] = [];
  for (const conv of data as Array<ChatGptConversation & ClaudeConversation>) {
    if (conv.mapping) {
      const sessionId = conv.conversation_id ?? conv.id ?? String(conv.create_time);
      let lastReply = "";
      let n = 0;
      for (const node of chatGptThread(conv)) {
        const m = node.message;
        if (!m) continue;
        const text = (m.content?.parts ?? []).filter((x): x is string => typeof x === "string").join("\n");
        if (m.author?.role === "assistant") {
          if (text) lastReply = text;
          continue;
        }
        if (m.author?.role !== "user") continue;
        const human = cleanHumanText(text);
        if (!human) continue;
        out.push({
          id: `gpt:${sessionId}:${n++}`,
          agent: "chatgpt",
          sessionId,
          project: "ChatGPT",
          ts: new Date((m.create_time ?? conv.create_time ?? 0) * 1000).toISOString(),
          text: human,
          prevReply: tail(lastReply, 400),
          afterInterrupt: false,
          model: m.metadata?.model_slug ?? null,
          steps: null,
        });
      }
    } else if (conv.chat_messages) {
      const sessionId = conv.uuid ?? String(conv.created_at);
      let lastReply = "";
      let n = 0;
      for (const m of conv.chat_messages) {
        const text = m.text || (m.content ?? []).map((c) => c.text ?? "").join("\n");
        if (m.sender === "assistant") {
          if (text) lastReply = text;
          continue;
        }
        if (m.sender !== "human") continue;
        const human = cleanHumanText(text);
        if (!human) continue;
        out.push({
          id: `cai:${sessionId}:${n++}`,
          agent: "claude-ai",
          sessionId,
          project: "Claude.ai",
          ts: new Date(m.created_at ?? conv.created_at ?? 0).toISOString(),
          text: human,
          prevReply: tail(lastReply, 400),
          afterInterrupt: false,
          model: null,
          steps: null,
        });
      }
    }
  }
  return out;
}
