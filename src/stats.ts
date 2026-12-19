import { head } from "./clean.js";
import { AGENT_LABELS } from "./sources/index.js";
import type { Story } from "./story.js";
import { STARTS, type StartId } from "./taxonomy.js";
import type { AgentId, ClassifiedRequest } from "./types.js";
import { prettyModel, type YearStats } from "./yir.js";

/**
 * Everything the report draws, computed locally from classified messages. Shares always come
 * with their n; examples are short and only shown on click (hidden in share mode).
 */
export type Outcome = "first" | "second" | "long" | "unknown";
type Counts = Record<string, number>;
type MoodRow = { name: string; n: number; corrections: number; praise: number; from: string; to: string };

export type ReportData = {
  generatedAt: string;
  lang: "en" | "ru";
  analyzer: string;
  period: { from: string; to: string; label: string };
  totals: { messages: number; sessions: number; episodes: number; projects: number; activeDays: number; agents: string[]; models: number };
  /** Most frequent types first; charts use the first 8 and fold the rest into "other". */
  topTypes: string[];
  weekly: Array<{ week: string; total: number; byType: Counts; model: string | null }>;
  months: Array<{ month: string; total: number; byType: Counts; corrections: number; praise: number; model: string | null }>;
  changes: Array<{ type: string; from: number; to: number; series: number[] }>;
  changeWindow: { from: string; to: string };
  byModel: Array<{ name: string; n: number; byType: Counts; from: string; to: string }>;
  starts: {
    overall: Counts;
    byQuarter: Array<{ quarter: string; counts: Counts }>;
    byModel: Array<{ name: string; counts: Counts }>;
  };
  target: {
    overall: Record<Outcome, number>;
    byStart: Record<string, Record<Outcome, number>>;
    byQuarter: Array<{ quarter: string; counts: Record<Outcome, number> }>;
    byModel: Array<{ name: string; counts: Record<Outcome, number> }>;
  };
  mood: { byModel: MoodRow[]; byMonth: Array<{ month: string; n: number; corrections: number; praise: number; model: string | null }> };
  time: {
    hours: Array<{ all: number; weekday: number; weekend: number; byType: Counts; byTypeWeekend: Counts }>;
    weekdays: number[];
    weekendShare: number;
    nightShare: number;
  };
  examples: {
    byWeek: Record<string, Array<{ text: string; type: string }>>;
    byType: Record<string, string[]>;
    corrections: Record<string, string[]>;
    praise: Record<string, string[]>;
  };
  yir?: YearStats;
  story?: Story;
};

function inc(c: Counts, k: string, by = 1) {
  c[k] = (c[k] ?? 0) + by;
}

/** Monday of the ISO week, as YYYY-MM-DD. */
export function weekOf(ts: string): string {
  const d = new Date(ts);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

function quarterOf(ts: string): string {
  return `${ts.slice(0, 4)} Q${Math.floor((Number(ts.slice(5, 7)) - 1) / 3) + 1}`;
}

/** Model name for display; null when the source did not record a model (such messages stay out of model views). */
export function modelName(r: ClassifiedRequest): string | null {
  return prettyModel(r.model);
}

function dominant(c: Counts): string | null {
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * An episode is one goal: it starts at a new task (or at the start of a session) and runs until
 * the next new task. Refinements and corrections inside it are "rounds" of getting to the
 * person's vision: 0 rounds — first try, 1 — second try, 2+ — long alignment. An episode with
 * nothing after its first message is "unknown": silence is not acceptance.
 */
export function episodes(items: ClassifiedRequest[]) {
  const bySession = new Map<string, ClassifiedRequest[]>();
  for (const r of items) {
    if (!bySession.has(r.sessionId)) bySession.set(r.sessionId, []);
    bySession.get(r.sessionId)!.push(r);
  }
  const out: Array<{ first: ClassifiedRequest; start: StartId | null; rounds: number; followed: boolean; outcome: Outcome }> = [];
  for (const list of bySession.values()) {
    list.sort((a, b) => a.ts.localeCompare(b.ts));
    let cur: ClassifiedRequest[] = [];
    const flush = (followedByNext: boolean) => {
      if (!cur.length) return;
      const rounds = cur.slice(1).filter((m) => m.role === "refine" || m.role === "correct").length;
      const followed = cur.length > 1 || followedByNext;
      const outcome: Outcome = rounds >= 2 ? "long" : rounds === 1 ? "second" : followed ? "first" : "unknown";
      out.push({ first: cur[0], start: cur[0].role === "new_task" ? cur[0].start : null, rounds, followed, outcome });
    };
    for (const m of list) {
      if (m.role === "new_task" && cur.length) {
        flush(true);
        cur = [];
      }
      cur.push(m);
    }
    flush(false);
  }
  return out;
}

const emptyOutcomes = (): Record<Outcome, number> => ({ first: 0, second: 0, long: 0, unknown: 0 });

export function buildReport(items: ClassifiedRequest[], opts: { lang: "en" | "ru"; analyzer: string; periodLabel: string }): ReportData {
  const sorted = [...items].sort((a, b) => a.ts.localeCompare(b.ts));
  const n = sorted.length;

  const typeTotals: Counts = {};
  for (const r of sorted) inc(typeTotals, r.category);
  const topTypes = Object.entries(typeTotals)
    .filter(([id]) => id !== "other")
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);

  // Weeks and months
  const weekMap = new Map<string, ClassifiedRequest[]>();
  const monthMap = new Map<string, ClassifiedRequest[]>();
  for (const r of sorted) {
    const w = weekOf(r.ts);
    const m = r.ts.slice(0, 7);
    if (!weekMap.has(w)) weekMap.set(w, []);
    if (!monthMap.has(m)) monthMap.set(m, []);
    weekMap.get(w)!.push(r);
    monthMap.get(m)!.push(r);
  }
  const modelCounts = (list: ClassifiedRequest[]) => {
    const c: Counts = {};
    for (const r of list) {
      const m = modelName(r);
      if (m) inc(c, m);
    }
    return c;
  };
  const weekly = [...weekMap.entries()].map(([week, list]) => {
    const byType: Counts = {};
    for (const r of list) inc(byType, r.category);
    return { week, total: list.length, byType, model: dominant(modelCounts(list)) };
  });
  const months = [...monthMap.entries()].map(([month, list]) => {
    const byType: Counts = {};
    for (const r of list) inc(byType, r.category);
    return {
      month,
      total: list.length,
      byType,
      corrections: list.filter((r) => r.frustration > 0).length,
      praise: list.filter((r) => r.praise === 1).length,
      model: dominant(modelCounts(list)),
    };
  });

  // What changed: share of each type in the first vs the last three months with enough data.
  const solid = months.filter((m) => m.total >= 30);
  const firstWin = solid.slice(0, 3);
  const lastWin = solid.slice(-3);
  const share = (win: typeof months, t: string) => {
    const tot = win.reduce((s, m) => s + m.total, 0);
    return tot ? win.reduce((s, m) => s + (m.byType[t] ?? 0), 0) / tot : 0;
  };
  const changes = (solid.length >= 6 ? topTypes : [])
    .slice(0, 12)
    .map((t) => ({ type: t, from: share(firstWin, t), to: share(lastWin, t), series: months.map((m) => (m.total ? (m.byType[t] ?? 0) / m.total : 0)) }))
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));

  // Models
  const modelMap = new Map<string, ClassifiedRequest[]>();
  for (const r of sorted) {
    const name = modelName(r);
    if (!name) continue;
    if (!modelMap.has(name)) modelMap.set(name, []);
    modelMap.get(name)!.push(r);
  }
  const models = [...modelMap.entries()].filter(([, list]) => list.length >= 50);
  // Order models by when they were used (median date): reads as a relay of generations.
  const median = (list: ClassifiedRequest[]) => list[Math.floor(list.length / 2)].ts;
  models.sort((a, b) => median(a[1]).localeCompare(median(b[1])));
  const byModel = models.map(([name, list]) => {
    const byType: Counts = {};
    for (const r of list) inc(byType, r.category);
    return { name, n: list.length, byType, from: list[0].ts.slice(0, 10), to: list[list.length - 1].ts.slice(0, 10) };
  });

  // Episodes: how tasks were set and how fast the agent hit the vision
  const eps = episodes(sorted);
  const startsOverall: Counts = {};
  const startsQ = new Map<string, Counts>();
  const startsM = new Map<string, Counts>();
  const target = { overall: emptyOutcomes(), byStart: {} as Record<string, Record<Outcome, number>>, byQuarter: new Map<string, Record<Outcome, number>>(), byModel: new Map<string, Record<Outcome, number>>() };
  for (const id of Object.keys(STARTS)) target.byStart[id] = emptyOutcomes();
  for (const e of eps) {
    const q = quarterOf(e.first.ts);
    const m = modelName(e.first) ?? "—";
    if (e.start) {
      inc(startsOverall, e.start);
      if (!startsQ.has(q)) startsQ.set(q, {});
      inc(startsQ.get(q)!, e.start);
      if (!startsM.has(m)) startsM.set(m, {});
      inc(startsM.get(m)!, e.start);
      target.byStart[e.start][e.outcome]++;
    }
    // Steering-only episodes (a lone "go on") are not tasks.
    if (e.first.category === "steering" && e.first.role !== "new_task") continue;
    target.overall[e.outcome]++;
    if (!target.byQuarter.has(q)) target.byQuarter.set(q, emptyOutcomes());
    target.byQuarter.get(q)![e.outcome]++;
    if (!target.byModel.has(m)) target.byModel.set(m, emptyOutcomes());
    target.byModel.get(m)![e.outcome]++;
  }
  const modelOrder = byModel.map((b) => b.name);
  const orderByModel = <T extends { name: string }>(list: T[]) => list.filter((x) => modelOrder.includes(x.name)).sort((a, b) => modelOrder.indexOf(a.name) - modelOrder.indexOf(b.name));

  // Mood
  const moodByModel: MoodRow[] = models.map(([name, list]) => ({
    name,
    n: list.length,
    corrections: list.filter((r) => r.frustration > 0).length,
    praise: list.filter((r) => r.praise === 1).length,
    from: list[0].ts.slice(0, 7),
    to: list[list.length - 1].ts.slice(0, 7),
  }));

  // Time
  const hours = Array.from({ length: 24 }, () => ({ all: 0, weekday: 0, weekend: 0, byType: {} as Counts, byTypeWeekend: {} as Counts }));
  const weekdays = new Array(7).fill(0);
  let weekend = 0;
  let night = 0;
  for (const r of sorted) {
    const d = new Date(r.ts);
    const h = d.getHours();
    const wd = (d.getDay() + 6) % 7;
    const isWeekend = wd >= 5;
    weekdays[wd]++;
    hours[h].all++;
    inc(hours[h].byType, r.category);
    if (isWeekend) {
      weekend++;
      hours[h].weekend++;
      inc(hours[h].byTypeWeekend, r.category);
    } else hours[h].weekday++;
    if (h < 6) night++;
  }

  // Examples (on click only)
  const byWeek: ReportData["examples"]["byWeek"] = {};
  for (const [w, list] of weekMap) {
    byWeek[w] = list
      .filter((r) => r.role === "new_task" && r.text.length > 25)
      .slice(0, 4)
      .map((r) => ({ text: head(r.text, 180), type: r.category }));
  }
  const byType: Record<string, string[]> = {};
  for (const t of topTypes.slice(0, 12)) {
    const list = sorted.filter((r) => r.category === t && r.role === "new_task" && r.text.length > 25);
    const step = Math.max(1, Math.floor(list.length / 5));
    byType[t] = list.filter((_, i) => i % step === 0).slice(0, 5).map((r) => head(r.text, 180));
  }
  const corrections: Record<string, string[]> = {};
  const praise: Record<string, string[]> = {};
  for (const [m, list] of monthMap) {
    corrections[m] = list.filter((r) => r.frustration > 0 && r.text.length > 12).slice(-3).map((r) => head(r.text, 160));
    praise[m] = list.filter((r) => r.praise === 1 && r.text.length > 8).slice(-3).map((r) => head(r.text, 160));
  }

  const days = new Set(sorted.map((r) => r.ts.slice(0, 10)));
  return {
    generatedAt: new Date().toISOString(),
    lang: opts.lang,
    analyzer: opts.analyzer,
    period: { from: sorted[0]?.ts.slice(0, 10) ?? "", to: sorted[n - 1]?.ts.slice(0, 10) ?? "", label: opts.periodLabel },
    totals: {
      messages: n,
      sessions: new Set(sorted.map((r) => r.sessionId)).size,
      episodes: Object.values(target.overall).reduce((a, b) => a + b, 0),
      projects: new Set(sorted.map((r) => r.project)).size,
      activeDays: days.size,
      agents: [...new Set(sorted.map((r) => AGENT_LABELS[r.agent as AgentId] ?? r.agent))],
      models: modelMap.size,
    },
    topTypes,
    weekly,
    months,
    changes,
    changeWindow: { from: firstWin.map((m) => m.month).join(", "), to: lastWin.map((m) => m.month).join(", ") },
    byModel,
    starts: {
      overall: startsOverall,
      byQuarter: [...startsQ.entries()].sort().map(([quarter, counts]) => ({ quarter, counts })),
      byModel: orderByModel([...startsM.entries()].map(([name, counts]) => ({ name, counts }))),
    },
    target: {
      overall: target.overall,
      byStart: target.byStart,
      byQuarter: [...target.byQuarter.entries()].sort().map(([quarter, counts]) => ({ quarter, counts })),
      byModel: orderByModel([...target.byModel.entries()].map(([name, counts]) => ({ name, counts }))),
    },
    mood: {
      byModel: moodByModel,
      byMonth: months.map((m) => ({ month: m.month, n: m.total, corrections: m.corrections, praise: m.praise, model: m.model })),
    },
    time: { hours, weekdays, weekendShare: n ? weekend / n : 0, nightShare: n ? night / n : 0 },
    examples: { byWeek, byType, corrections, praise },
  };
}
