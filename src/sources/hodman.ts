import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { hasCommand } from "../analyzer.js";
import { cleanHumanText } from "../clean.js";
import type { AgentRequest } from "../types.js";

const run = promisify(execFile);

/**
 * Hodman threads (hodman.ai / dzun.ai) read through the user's own authenticated `hodman` CLI.
 * Threads run by Claude Code or Codex natively on the user's Mac are skipped: their full logs are
 * already read from ~/.claude and ~/.codex. Raw thread responses are never cached.
 */
type Project = { uuid: string; visibility?: string; ownerUserId?: string };
type Thread = { uuid: string; userId?: string; model?: string | null; updatedAt?: string; createdAt?: string; projectId?: string };
type Message = {
  role?: string;
  createdByUserId?: string | null;
  createdByType?: string | null;
  textContent?: string | null;
  toolName?: string | null;
  model?: string | null;
  createdAt?: string;
  contentType?: string | null;
};

export type HodmanOptions = { host?: string; tenant?: string; project?: string };
type Scope = HodmanOptions & { project: string; userId: string };

function env(o: HodmanOptions): NodeJS.ProcessEnv {
  return { ...process.env, ...(o.host ? { HODMAN_HOST: o.host } : {}), ...(o.tenant ? { HODMAN_TENANT: o.tenant } : {}) };
}

async function cli<T>(args: string[], o: HodmanOptions): Promise<T> {
  const { stdout } = await run("hodman", args, { env: env(o), timeout: args[0] === "auth" ? 10000 : 60000, maxBuffer: 256 * 1024 * 1024 });
  const data = JSON.parse(stdout) as T & { err?: string; status?: number };
  // The CLI exits 0 and prints {err, status} on API errors.
  if (data && typeof data === "object" && "err" in data && data.err) throw new Error(`hodman ${args.slice(0, 2).join(" ")}: ${data.err}`);
  return data;
}

// Never enumerate projects, regardless of the signed-in account's privileges.
export async function hodmanAvailable(o: HodmanOptions): Promise<Scope | null> {
  if (!hasCommand("hodman")) return null;
  try {
    const s = await cli<{ authenticated?: boolean; user?: { uuid?: string }; projectId?: string; host?: string; tenant?: string }>(["auth", "status"], o);
    const userId = s.user?.uuid;
    const project = o.project ?? s.projectId;
    if (s.authenticated !== true || !userId || !project) return null;
    const scope = { host: o.host ?? s.host, tenant: o.tenant ?? s.tenant, project, userId };
    const p = await cli<Project>(["project", "show", "--project", project], scope);
    if (p.uuid !== project) return null;
    if (!o.project && (p.visibility !== "personal" || p.ownerUserId !== userId)) {
      process.stderr.write("  Hodman: skipped project without verified personal ownership. Use --hodman-project <uuid> to select one explicitly.\n");
      return null;
    }
    return scope;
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

async function threadMessages(t: Thread, o: HodmanOptions): Promise<Message[]> {
  return paged<Message>(["thread", "messages", "--thread", t.uuid], o, 500);
}

function isNative(model: string | null | undefined): boolean {
  return Boolean(model && /^(claude-native|codex-native)/.test(model));
}

export async function readHodman(o: Scope, onProgress?: (done: number, total: number) => void): Promise<AgentRequest[]> {
  const tasks = await paged<Thread>(["task", "list", "--project", o.project], o, 200);
  const threads = tasks.filter(t => t.uuid && t.projectId === o.project && t.userId === o.userId && !isNative(t.model));
  const out: AgentRequest[] = [];
  let done = 0, skipped = 0;
  const queue = [...threads];
  const worker = async () => {
    while (queue.length) {
      const t = queue.shift()!;
      let messages: Message[] = [];
      try {
        messages = await threadMessages(t, o);
      } catch {
        skipped++;
      }
      let ownTurn = false;
      let n = 0;
      const local: AgentRequest[] = [];
      for (const m of messages) {
        if (m.role === "tool") {
          const last = local[local.length - 1];
          if (ownTurn && last) last.steps = (last.steps ?? 0) + 1;
          continue;
        }
        if (m.role !== "user") continue;
        ownTurn = false;
        if (m.createdByType !== "human" || m.createdByUserId !== o.userId || isNative(m.model)) continue;
        const human = cleanHumanText(m.textContent ?? "");
        if (!human) continue;
        ownTurn = true;
        local.push({
          id: `hd:${t.uuid}:${n++}`,
          agent: "hodman",
          sessionId: t.uuid,
          project: o.project,
          ts: m.createdAt ?? t.createdAt ?? new Date().toISOString(),
          text: human,
          prevReply: "", // Assistant context may quote a different workspace member.
          afterInterrupt: false,
          model: m.model ?? null,
          steps: 0,
        });
      }
      out.push(...local);
      onProgress?.(++done, threads.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (skipped) console.error(`Skipped ${skipped} unreadable Hodman threads.`);
  return out;
}
