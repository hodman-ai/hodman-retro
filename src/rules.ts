import crypto from "node:crypto";

import { head } from "./clean.js";
import type { Analyzer } from "./analyzer.js";
import { RULES_SCHEMA, TYPES as CATEGORIES, rulesSystemPrompt } from "./taxonomy.js";
import type { CategoryId, ClassifiedRequest, Rule } from "./types.js";

/** Ask the analyzer for rules grounded in the frustrated moments of the period. */
export async function suggestRules(items: ClassifiedRequest[], analyzer: Analyzer, lang: string): Promise<Rule[]> {
  const moments = items
    .filter((r) => r.frustration > 0)
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .slice(0, 120);
  if (moments.length < 3) return [];
  const idMap = new Map<string, string>();
  const lines = moments.map((r, i) => {
    const id = `m${i}`;
    idMap.set(id, r.id);
    return JSON.stringify({ id, category: r.category, text: head(r.text, 400), prev: head(r.prevReply, 250) });
  });
  const user = `Category ids: ${Object.keys(CATEGORIES).join(", ")}\nMoments:\n${lines.join("\n")}`;
  const out = (await analyzer.complete(rulesSystemPrompt(lang), user, RULES_SCHEMA)) as {
    rules?: Array<{ rule?: string; why?: string; category?: string; evidence?: string[] }>;
  };
  return (out.rules ?? [])
    .filter((r) => r.rule && r.category && r.category in CATEGORIES)
    .slice(0, 7)
    .map((r) => ({
      id: crypto.createHash("sha1").update(r.rule!).digest("hex").slice(0, 8),
      rule: r.rule!.trim(),
      why: (r.why ?? "").trim(),
      category: r.category as CategoryId,
      evidence: (r.evidence ?? []).map((e) => idMap.get(e)).filter((e): e is string => Boolean(e)),
    }));
}
