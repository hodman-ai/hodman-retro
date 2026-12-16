import { head } from "./clean.js";
import { CATEGORIES, LEVELS } from "./taxonomy.js";
import type { Story } from "./story.js";
import type { CategoryId, ClassifiedRequest, Experiment, LevelId, Rule } from "./types.js";
import type { YearStats } from "./yir.js";

export type Share = { id: string; count: number; share: number };

export type ExperimentResult = Experiment & {
  before: { requests: number; frustrated: number; rate: number };
  after: { requests: number; frustrated: number; rate: number };
};

export type ReportData = {
  generatedAt: string;
  lang: "en" | "ru";
  analyzer: string;
  period: { from: string; to: string; label: string };
  totals: { requests: number; sessions: number; projects: number; agents: number; activeDays: number };
  agents: Share[];
  categories: Share[];
  levels: Share[];
  /** Share of each level inside each category. */
  categoryLevels: Record<string, Record<LevelId, number>>;
  frustration: { corrections: number; irritations: number; rate: number; afterInterrupt: number; byCategory: Share[]; byAgent: Share[] };
  weekly: Array<{ week: string; total: number; byCategory: Record<string, number>; frustrated: number }>;
  projects: Array<{ id: string; count: number; top: CategoryId; frustrationRate: number }>;
  hours: number[];
  quotes: Array<{ id: string; agent: string; ts: string; text: string; prev: string; frustration: number; category: CategoryId; project: string }>;
  examples: Record<string, Array<{ text: string; topic: string; level: LevelId }>>;
  rules: Rule[];
  experiments: ExperimentResult[];
  yir?: YearStats;
  story?: Story;
};

function shares(counts: Map<string, number>, total: number): Share[] {
  return [...counts.entries()].map(([id, count]) => ({ id, count, share: total ? count / total : 0 })).sort((a, b) => b.count - a.count);
}

function count<T>(items: T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + 1);
  return m;
}

/** Monday of the ISO week, as YYYY-MM-DD. */
export function weekOf(ts: string): string {
  const d = new Date(ts);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

function rate(items: ClassifiedRequest[]) {
  const frustrated = items.filter((r) => r.frustration > 0).length;
  return { requests: items.length, frustrated, rate: items.length ? frustrated / items.length : 0 };
}

export function buildReport(
  items: ClassifiedRequest[],
  opts: { lang: "en" | "ru"; analyzer: string; periodLabel: string; rules: Rule[]; experiments: Experiment[]; allItems: ClassifiedRequest[] },
): ReportData {
  const sorted = [...items].sort((a, b) => a.ts.localeCompare(b.ts));
  const total = sorted.length;
  const frustrated = sorted.filter((r) => r.frustration > 0);

  const categoryLevels: ReportData["categoryLevels"] = {};
  for (const c of Object.keys(CATEGORIES)) {
    const inCat = sorted.filter((r) => r.category === c);
    const lv = { routine: 0, scoped: 0, open: 0 } as Record<LevelId, number>;
    for (const r of inCat) lv[r.level]++;
    for (const l of Object.keys(LEVELS) as LevelId[]) lv[l] = inCat.length ? lv[l] / inCat.length : 0;
    categoryLevels[c] = lv;
  }

  const weeks = new Map<string, ClassifiedRequest[]>();
  for (const r of sorted) {
    const w = weekOf(r.ts);
    if (!weeks.has(w)) weeks.set(w, []);
    weeks.get(w)!.push(r);
  }

  const byProject = new Map<string, ClassifiedRequest[]>();
  for (const r of sorted) {
    if (!byProject.has(r.project)) byProject.set(r.project, []);
    byProject.get(r.project)!.push(r);
  }

  const hours = new Array(24).fill(0);
  for (const r of sorted) hours[new Date(r.ts).getHours()]++;

  // Quotes: the most telling frustrated moments, irritation first, spread over time.
  const quotes = [...frustrated]
    .sort((a, b) => b.frustration - a.frustration || b.ts.localeCompare(a.ts))
    .filter((r) => r.text.length >= 12)
    .slice(0, 40)
    .map((r) => ({ id: r.id, agent: r.agent, ts: r.ts, text: head(r.text, 280), prev: head(r.prevReply, 200), frustration: r.frustration, category: r.category, project: r.project }));

  const examples: ReportData["examples"] = {};
  for (const c of Object.keys(CATEGORIES)) {
    examples[c] = sorted
      .filter((r) => r.category === c && r.topic)
      .slice(-200)
      .filter((_, i, arr) => i % Math.max(1, Math.floor(arr.length / 6)) === 0)
      .slice(0, 6)
      .map((r) => ({ text: head(r.text, 160), topic: r.topic, level: r.level }));
  }

  const experiments: ExperimentResult[] = opts.experiments.map((e) => {
    const inCat = opts.allItems.filter((r) => r.category === e.category);
    return { ...e, before: rate(inCat.filter((r) => r.ts < e.since)), after: rate(inCat.filter((r) => r.ts >= e.since)) };
  });

  const days = new Set(sorted.map((r) => r.ts.slice(0, 10)));
  return {
    generatedAt: new Date().toISOString(),
    lang: opts.lang,
    analyzer: opts.analyzer,
    period: { from: sorted[0]?.ts.slice(0, 10) ?? "", to: sorted[total - 1]?.ts.slice(0, 10) ?? "", label: opts.periodLabel },
    totals: {
      requests: total,
      sessions: new Set(sorted.map((r) => r.sessionId)).size,
      projects: byProject.size,
      agents: new Set(sorted.map((r) => r.agent)).size,
      activeDays: days.size,
    },
    agents: shares(count(sorted, (r) => r.agent), total),
    categories: shares(count(sorted, (r) => r.category), total),
    levels: shares(count(sorted, (r) => r.level), total),
    categoryLevels,
    frustration: {
      corrections: sorted.filter((r) => r.frustration === 1).length,
      irritations: sorted.filter((r) => r.frustration === 2).length,
      rate: total ? frustrated.length / total : 0,
      afterInterrupt: sorted.filter((r) => r.afterInterrupt).length,
      byCategory: [...count(sorted, (r) => r.category).entries()]
        .map(([id, n]) => {
          const f = frustrated.filter((r) => r.category === id).length;
          return { id, count: f, share: n ? f / n : 0 };
        })
        .sort((a, b) => b.share - a.share),
      byAgent: [...count(sorted, (r) => r.agent).entries()].map(([id, n]) => {
        const f = frustrated.filter((r) => r.agent === id).length;
        return { id, count: f, share: n ? f / n : 0 };
      }),
    },
    weekly: [...weeks.entries()].map(([week, list]) => ({
      week,
      total: list.length,
      byCategory: Object.fromEntries(count(list, (r) => r.category)),
      frustrated: list.filter((r) => r.frustration > 0).length,
    })),
    projects: [...byProject.entries()]
      .map(([id, list]) => ({
        id,
        count: list.length,
        top: (shares(count(list, (r) => r.category), list.length)[0]?.id ?? "build") as CategoryId,
        frustrationRate: rate(list).rate,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    hours,
    quotes,
    examples,
    rules: opts.rules,
    experiments,
  };
}
