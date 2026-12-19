import { head } from "./clean.js";
import type { Analyzer } from "./analyzer.js";
import { appendCache, cacheKey, loadCache } from "./store.js";
import { CLASSIFIER_SCHEMA, ROLES, STARTS, TAXONOMY_VERSION, TYPES, classifierSystemPrompt, type RoleId, type StartId, type TypeId } from "./taxonomy.js";
import type { AgentRequest, Classification, ClassifiedRequest, Frustration } from "./types.js";

const SHORT_GO_AHEAD = /^(да|ага|ок|окей|ok|okay|yes|yep|go|go on|давай|продолжай|continue|согласен|отлично|супер|great|👍|\+)[\s.!,)]*$/i;

/** Obvious go-aheads do not need a model call. */
function heuristic(r: AgentRequest): Classification | null {
  if (r.text.length <= 24 && SHORT_GO_AHEAD.test(r.text.trim())) {
    return { category: "steering", role: "steer", start: null, frustration: 0, praise: /отлич|супер|great|👍/i.test(r.text) ? 1 : 0, topic: "" };
  }
  return null;
}

function normalize(raw: (Partial<Classification> & { type?: string }) | undefined): Classification | null {
  if (!raw) return null;
  const category = (raw.type ?? raw.category) as TypeId;
  const role = raw.role as RoleId;
  if (typeof category !== "string" || typeof role !== "string" || !Object.hasOwn(TYPES, category) || !Object.hasOwn(ROLES, role)) return null;
  const start = role === "new_task" && typeof raw.start === "string" && Object.hasOwn(STARTS, raw.start) ? (raw.start as StartId) : null;
  const f = Number(raw.frustration);
  const frustration = (f === 1 || f === 2 ? f : 0) as Frustration;
  return { category, role, start, frustration, praise: Number(raw.praise) === 1 ? 1 : 0, topic: String(raw.topic ?? "").slice(0, 120) };
}

type BatchItem = Partial<Classification> & { id?: string; type?: string };

export type ClassifyOptions = {
  analyzer: Analyzer;
  batchSize?: number;
  concurrency?: number;
  onProgress?: (done: number, total: number) => void;
};

export async function classifyAll(requests: AgentRequest[], opts: ClassifyOptions): Promise<{ items: ClassifiedRequest[]; calls: number; failed: number }> {
  const cache = loadCache();
  const result = new Map<string, Classification>();
  const pending: AgentRequest[] = [];
  for (const r of requests) {
    const key = cacheKey(r.id, r.text, TAXONOMY_VERSION);
    const cached = cache.get(key);
    if (cached) result.set(r.id, cached);
    else {
      const h = heuristic(r);
      if (h) result.set(r.id, h);
      else pending.push(r);
    }
  }

  const batchSize = opts.batchSize ?? 40;
  const batches: AgentRequest[][] = [];
  for (let i = 0; i < pending.length; i += batchSize) batches.push(pending.slice(i, i + batchSize));

  const system = classifierSystemPrompt();
  const total = batches.length;
  let done = 0;
  let calls = 0;
  let failed = 0;
  opts.onProgress?.(0, total);

  const worker = async () => {
    while (batches.length) {
      const batch = batches.shift()!;
      const payload = batch.map((r, i) => ({
        id: `i${i}`,
        text: head(r.text, 700),
        prev: r.prevReply ? head(r.prevReply, 300) : undefined,
        interrupted: r.afterInterrupt || undefined,
      }));
      const user = `Classify these ${payload.length} messages:\n${payload.map((p) => JSON.stringify(p)).join("\n")}`;
      let items: BatchItem[] = [];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          calls++;
          const out = (await opts.analyzer.complete(system, user, CLASSIFIER_SCHEMA)) as { items?: BatchItem[] };
          if (!Array.isArray(out.items)) throw new Error("Invalid classification");
          items = out.items.filter((x) => x && typeof x.id === "string");
          break;
        } catch (e) {
          if (attempt === 1) process.stderr.write(`\n  batch failed; check analyzer access\n`);
        }
      }
      const byId = new Map(items.map((it) => [String(it.id), it]));
      const toCache: Array<{ key: string } & Classification> = [];
      batch.forEach((r, i) => {
        const c = normalize(byId.get(`i${i}`));
        if (!c) {
          failed++;
          return;
        }
        result.set(r.id, c);
        toCache.push({ key: cacheKey(r.id, r.text, TAXONOMY_VERSION), ...c });
      });
      appendCache(toCache, opts.analyzer.label);
      opts.onProgress?.(++done, total);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, opts.concurrency ?? 4) }, worker));

  const items = requests.filter((r) => result.has(r.id)).map((r) => ({ ...r, ...result.get(r.id)! }));
  return { items, calls, failed };
}

export function pendingCount(requests: AgentRequest[]): number {
  const cache = loadCache();
  return requests.filter((r) => !cache.has(cacheKey(r.id, r.text, TAXONOMY_VERSION)) && !heuristic(r)).length;
}
