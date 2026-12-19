import { AGENT_LABELS } from "./sources/index.js";
import type { AgentId, ClassifiedRequest } from "./types.js";

/** Facts for the Year in Review slides and video: only aggregates, nothing the user typed. */
export type YearStats = {
  label: string;
  from: string;
  to: string;
  messages: number;
  sessions: number;
  activeDays: number;
  perActiveDay: number;
  longestStreak: number;
  busiestDay: { date: string; count: number };
  months: Array<{ month: string; count: number; byAgent: Record<string, number> }>;
  topMonth: { month: string; count: number };
  weekdays: number[];
  topWeekday: number;
  hours: number[];
  peakHour: number;
  nightShare: number;
  agents: Array<{ id: string; label: string; count: number; share: number }>;
  /** Month when a different agent became the main one, if that happened. */
  switches: Array<{ month: string; from: string; to: string }>;
  models: Array<{ name: string; count: number }>;
  categories: Array<{ id: string; count: number; share: number }>;
  autonomy: {
    months: Array<{ month: string; stepsPerMessage: number; messages: number }>;
    first: number;
    last: number;
    growth: number;
    longestRun: number;
    byModel: Array<{ name: string; stepsPerMessage: number; messages: number }>;
  };
  /** Corrections and praise per model, in the order the models were used. */
  mood: Array<{ name: string; n: number; correctionRate: number; praiseRate: number }>;
  praise: number;
  corrections: number;
  interrupts: number;
  correctionRate: number;
  topCorrectionCategory: string | null;
  projects: number;
};

const WORKING_AGENTS: AgentId[] = ["claude-code", "codex", "cline", "copilot", "cursor"];

export function prettyModel(m: string | null): string | null {
  if (!m) return null;
  const s = m.replace(/^claude-/, "").replace(/-\d{8}$/, "");
  const map: Array<[RegExp, string]> = [
    [/^opus-(\d+)-(\d+)/, "Claude Opus $1.$2"],
    [/^sonnet-(\d+)-(\d+)/, "Claude Sonnet $1.$2"],
    [/^haiku-(\d+)-(\d+)/, "Claude Haiku $1.$2"],
    [/^fable-(\d+)-(\d+)/, "Claude Fable $1.$2"],
    [/^gpt-/, "GPT-"],
  ];
  for (const [re, rep] of map) if (re.test(s)) return s.replace(re, rep).replace(/-(sol|luna|terra|astra|codex)/i, (_x, w: string) => " " + w[0].toUpperCase() + w.slice(1));
  return s;
}

function countBy<T>(items: T[], key: (t: T) => string | null): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function yearStats(items: ClassifiedRequest[], label: string): YearStats {
  const sorted = [...items].sort((a, b) => a.ts.localeCompare(b.ts));
  const n = sorted.length || 1;
  const days = [...new Set(sorted.map((r) => r.ts.slice(0, 10)))].sort();

  let longestStreak = days.length ? 1 : 0;
  let streak = 1;
  for (let i = 1; i < days.length; i++) {
    const gap = (Date.parse(days[i]) - Date.parse(days[i - 1])) / 864e5;
    streak = gap === 1 ? streak + 1 : 1;
    longestStreak = Math.max(longestStreak, streak);
  }
  const byDay = countBy(sorted, (r) => r.ts.slice(0, 10));
  const busiest = [...byDay.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];

  const monthKeys = [...new Set(sorted.map((r) => r.ts.slice(0, 7)))].sort();
  const months = monthKeys.map((month) => {
    const list = sorted.filter((r) => r.ts.startsWith(month));
    return { month, count: list.length, byAgent: Object.fromEntries(countBy(list, (r) => r.agent)) };
  });
  const topMonth = [...months].sort((a, b) => b.count - a.count)[0] ?? { month: "", count: 0 };

  const weekdays = new Array(7).fill(0);
  const hours = new Array(24).fill(0);
  for (const r of sorted) {
    const d = new Date(r.ts);
    weekdays[(d.getDay() + 6) % 7]++;
    hours[d.getHours()]++;
  }

  const agents = [...countBy(sorted, (r) => r.agent).entries()]
    .map(([id, count]) => ({ id, label: AGENT_LABELS[id as AgentId] ?? id, count, share: count / n }))
    .sort((a, b) => b.count - a.count);

  const switches: YearStats["switches"] = [];
  let main: string | null = null;
  for (const m of months) {
    const top = Object.entries(m.byAgent).sort((a, b) => b[1] - a[1])[0];
    if (!top || m.count < 20) continue;
    if (main && top[0] !== main) switches.push({ month: m.month, from: AGENT_LABELS[main as AgentId] ?? main, to: AGENT_LABELS[top[0] as AgentId] ?? top[0] });
    main = top[0];
  }

  const working = sorted.filter((r) => r.steps !== null && WORKING_AGENTS.includes(r.agent));
  const autonomyMonths = monthKeys
    .map((month) => {
      const list = working.filter((r) => r.ts.startsWith(month));
      const steps = list.reduce((s, r) => s + (r.steps ?? 0), 0);
      return { month, stepsPerMessage: list.length ? steps / list.length : 0, messages: list.length };
    })
    .filter((m) => m.messages >= 15);
  const avg = (list: typeof autonomyMonths) => (list.length ? list.reduce((s, m) => s + m.stepsPerMessage, 0) / list.length : 0);
  const first = avg(autonomyMonths.slice(0, 2));
  const last = avg(autonomyMonths.slice(-2));
  const byModelMap = new Map<string, { steps: number; messages: number }>();
  for (const r of working) {
    const name = prettyModel(r.model);
    if (!name) continue;
    const e = byModelMap.get(name) ?? { steps: 0, messages: 0 };
    e.steps += r.steps ?? 0;
    e.messages++;
    byModelMap.set(name, e);
  }

  const corrections = sorted.filter((r) => r.frustration > 0);
  const corrByCat = [...countBy(corrections, (r) => r.category).entries()]
    .map(([id, c]) => ({ id, rate: c / (sorted.filter((r) => r.category === id).length || 1), c }))
    .filter((x) => x.c >= 5)
    .sort((a, b) => b.rate - a.rate);

  return {
    label,
    from: sorted[0]?.ts.slice(0, 10) ?? "",
    to: sorted[sorted.length - 1]?.ts.slice(0, 10) ?? "",
    messages: sorted.length,
    sessions: new Set(sorted.map((r) => r.sessionId)).size,
    activeDays: days.length,
    perActiveDay: days.length ? sorted.length / days.length : 0,
    longestStreak,
    busiestDay: { date: busiest[0], count: busiest[1] },
    months,
    topMonth: { month: topMonth.month, count: topMonth.count },
    weekdays,
    topWeekday: weekdays.indexOf(Math.max(...weekdays)),
    hours,
    peakHour: hours.indexOf(Math.max(...hours)),
    nightShare: hours.slice(0, 6).reduce((a, b) => a + b, 0) / n,
    agents,
    switches,
    models: [...countBy(sorted, (r) => prettyModel(r.model)).entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    categories: [...countBy(sorted, (r) => r.category).entries()].map(([id, count]) => ({ id, count, share: count / n })).sort((a, b) => b.count - a.count),
    autonomy: {
      months: autonomyMonths,
      first,
      last,
      growth: first ? last / first : 0,
      longestRun: Math.max(0, ...working.map((r) => r.steps ?? 0)),
      byModel: [...byModelMap.entries()]
        .filter(([, v]) => v.messages >= 30)
        .map(([name, v]) => ({ name, stepsPerMessage: v.steps / v.messages, messages: v.messages }))
        .sort((a, b) => b.stepsPerMessage - a.stepsPerMessage)
        .slice(0, 6),
    },
    mood: [...countBy(sorted, (r) => prettyModel(r.model) ?? AGENT_LABELS[r.agent as AgentId] ?? r.agent).entries()]
      .filter(([, c]) => c >= 50)
      .map(([name]) => {
        const list = sorted.filter((r) => (prettyModel(r.model) ?? AGENT_LABELS[r.agent as AgentId] ?? r.agent) === name);
        return {
          name,
          n: list.length,
          correctionRate: list.filter((r) => r.frustration > 0).length / list.length,
          praiseRate: list.filter((r) => r.praise === 1).length / list.length,
          median: list[Math.floor(list.length / 2)].ts,
        };
      })
      .sort((a, b) => a.median.localeCompare(b.median))
      .map(({ median: _m, ...rest }) => rest),
    praise: sorted.filter((r) => r.praise === 1).length,
    corrections: corrections.length,
    interrupts: sorted.filter((r) => r.afterInterrupt).length,
    correctionRate: corrections.length / n,
    topCorrectionCategory: corrByCat[0]?.id ?? null,
    projects: new Set(sorted.map((r) => r.project)).size,
  };
}
