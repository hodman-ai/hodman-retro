import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import { hasCommand } from "../analyzer.js";
import { cleanHumanText, tail } from "../clean.js";
import { stateDir } from "../store.js";
import type { AgentRequest } from "../types.js";

const run = promisify(execFile);

/**
 * Hodman threads (hodman.ai / dzun.ai) read through the user's own authenticated `hodman` CLI.
 * Threads run by Claude Code or Codex natively on the user's Mac are skipped: their full logs are
 * already read from ~/.claude and ~/.codex. Each thread is cached by its updatedAt, so re-runs
 * only fetch threads that changed.
 */
type Project = { uuid: string; slug?: string; title?: string };
type Thread = { uuid: string; name?: string; model?: string | null; updatedAt?: string; createdAt?: string; projectId?: string };
type Message = {
  role?: string;
  createdByType?: string | null;
  textContent?: string | null;
  toolName?: string | null;
  model?: string | null;
  createdAt?: string;
  contentType?: string | null;
};

export type HodmanOptions = { host?: string; tenant?: string };

function env(o: HodmanOptions): NodeJS.ProcessEnv {
  return { ...process.env, ...(o.host ? { HODMAN_HOST: o.host } : {}), ...(o.tenant ? { HODMAN_TENANT: o.tenant } : {}) };
}

async function cli<T>(args: string[], o: HodmanOptions): Promise<T> {
  const { stdout } = await run("hodman", args, { env: env(o), maxBuffer: 256 * 1024 * 1024 });
  const data = JSON.parse(stdout) as T & { err?: string; status?: number };
  // The CLI exits 0 and prints {err, status} on API errors.
  if (data && typeof data === "object" && "err" in data && data.err) throw new Error(`hodman ${args.slice(0, 2).join(" ")}: ${data.err}`);
  return data;
}

export async function hodmanAvailable(o: HodmanOptions): Promise<string | null> {
  if (!hasCommand("hodman")) return null;
  try {
    const s = await cli<{ authenticated?: boolean; host?: string; tenant?: string }>(["auth", "status"], o);
    return s.authenticated ? `${o.host ?? s.host} · ${o.tenant ?? s.tenant}` : null;
  } catch {
    return null;
  }
}

async function paged<T>(args: string[], o: HodmanOptions, pageSize: number): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await cli<{ result?: T[]; total?: number }>([...args, "--limit", String(pageSize), "--offset", String(offset)], o);
    out.push(...(page.result ?? []));
    if (!page.result?.length || out.length >= (page.total ?? 0)) break;
  }
  return out;
}

function cacheDir(o: HodmanOptions): string {
  const key = `${o.host ?? "default"}-${o.tenant ?? "default"}`.replace(/[^a-z0-9.-]+/gi, "_");
  const dir = path.join(stateDir(), "hodman-cache", key);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function threadMessages(t: Thread, o: HodmanOptions, dir: string): Promise<Message[]> {
  const file = path.join(dir, `${t.uuid}.json`);
  try {
    const cached = JSON.parse(fs.readFileSync(file, "utf8")) as { updatedAt?: string; messages: Message[] };
    if (cached.updatedAt === t.updatedAt) return cached.messages;
  } catch {
    // not cached yet
  }
  const all = await paged<Message & Record<string, unknown>>(["thread", "messages", "--thread", t.uuid], o, 500);
  // Keep only what Retro needs: tool payloads are large and may hold secrets.
  const messages: Message[] = all.map((m) => ({
    role: m.role,
    createdByType: m.createdByType ?? null,
    textContent: m.role === "user" || m.role === "assistant" ? (m.textContent ?? null) : null,
    toolName: m.toolName ?? null,
    model: m.model ?? null,
    createdAt: m.createdAt,
    contentType: m.contentType ?? null,
  }));
  fs.writeFileSync(file, JSON.stringify({ updatedAt: t.updatedAt, messages }));
  return messages;
}

function isNative(model: string | null | undefined): boolean {
  return Boolean(model && /^(claude-native|codex-native)/.test(model));
}

export async function readHodman(o: HodmanOptions, onProgress?: (done: number, total: number) => void): Promise<AgentRequest[]> {
  const projects = await paged<Project>(["project", "list"], o, 100);
  const threads: Array<Thread & { project: string }> = [];
  for (const p of projects) {
    const list = await paged<Thread>(["task", "list", "--project", p.uuid], o, 200);
    for (const t of list) if (!isNative(t.model)) threads.push({ ...t, project: p.slug ?? p.title ?? "unknown" });
  }
  const dir = cacheDir(o);
  const out: AgentRequest[] = [];
  let done = 0;
  const queue = [...threads];
  const worker = async () => {
    while (queue.length) {
      const t = queue.shift()!;
      let messages: Message[] = [];
      try {
        messages = await threadMessages(t, o, dir);
      } catch {
        // a thread we cannot read is skipped, not fatal
      }
      let lastReply = "";
      let n = 0;
      const local: AgentRequest[] = [];
      for (const m of messages) {
        if (m.role === "tool") {
          const last = local[local.length - 1];
          if (last) last.steps = (last.steps ?? 0) + 1;
          continue;
        }
        if (m.role === "assistant") {
          if (m.textContent) lastReply = m.textContent;
          continue;
        }
        // Agent-written task briefs (createdByType "project") and system inputs are not the human's words.
        if (m.role !== "user" || (m.createdByType && m.createdByType !== "human")) continue;
        // Turns run natively by Claude Code / Codex are already read from their local logs.
        if (isNative(m.model)) continue;
        const human = cleanHumanText(m.textContent ?? "");
        if (!human) continue;
        local.push({
          id: `hd:${t.uuid}:${n++}`,
          agent: "hodman",
          sessionId: t.uuid,
          project: t.project,
          ts: m.createdAt ?? t.createdAt ?? new Date().toISOString(),
          text: human,
          prevReply: tail(lastReply, 400),
          afterInterrupt: false,
          model: m.model ?? t.model ?? null,
          steps: 0,
        });
      }
      out.push(...local);
      onProgress?.(++done, threads.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}
