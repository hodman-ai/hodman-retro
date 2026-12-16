import type { Analyzer } from "./analyzer.js";
import { languageName, uiLang } from "./lang.js";
import { CATEGORIES } from "./taxonomy.js";
import type { YearStats } from "./yir.js";

export const SLIDE_IDS = ["intro", "volume", "rhythm", "agents", "tasks", "autonomy", "models", "corrections", "archetype", "outro"] as const;
export type SlideId = (typeof SLIDE_IDS)[number];

export type Story = {
  archetype: string;
  archetypeLine: string;
  slides: Array<{ id: SlideId; headline: string; sub: string }>;
  video: { scenes: Array<{ slide: SlideId; seconds: number; caption: string }> };
  /** Who wrote it: a model label, or "template". */
  author: string;
};

const SCHEMA = {
  type: "object",
  properties: {
    archetype: { type: "string" },
    archetypeLine: { type: "string" },
    slides: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string", enum: [...SLIDE_IDS] }, headline: { type: "string" }, sub: { type: "string" } },
        required: ["id", "headline", "sub"],
        additionalProperties: false,
      },
    },
    video: {
      type: "object",
      properties: {
        scenes: {
          type: "array",
          items: {
            type: "object",
            properties: { slide: { type: "string", enum: [...SLIDE_IDS] }, seconds: { type: "number" }, caption: { type: "string" } },
            required: ["slide", "seconds", "caption"],
            additionalProperties: false,
          },
        },
      },
      required: ["scenes"],
      additionalProperties: false,
    },
  },
  required: ["archetype", "archetypeLine", "slides", "video"],
  additionalProperties: false,
} as const;

function system(lang: string, direct: boolean): string {
  return [
    "You write a 'Year in Review' story, like Spotify Wrapped, about how a person worked with AI coding agents.",
    "You get only aggregate facts as JSON. Every number you mention must come from the facts; never invent numbers, names or projects.",
    "Tone: warm, witty, a little self-ironic, never mean. Short lines that work on a phone screen.",
    `Slides (one entry each, in this order): ${SLIDE_IDS.join(", ")}. headline ≤ 60 characters, sub ≤ 120 characters.`,
    "archetype: a 2–4 word persona title for this person (e.g. 'The Night Architect'); archetypeLine: one sentence why, based on the facts.",
    direct
      ? "video: you are also the editor of a 20–30 second vertical Instagram video built from these slides. Pick 6–9 scenes in the most engaging order (hook first), 2–4 seconds each, and a caption ≤ 50 characters for each that lands the point."
      : "video: 8 scenes in slide order, 3 seconds each, caption = a short version of the headline.",
    `Write in ${languageName(lang)}.`,
  ].join("\n");
}

function facts(s: YearStats) {
  return {
    period: `${s.from} — ${s.to}`,
    messages: s.messages,
    sessions: s.sessions,
    activeDays: s.activeDays,
    messagesPerActiveDay: Math.round(s.perActiveDay),
    longestStreakDays: s.longestStreak,
    busiestDay: s.busiestDay,
    topMonth: s.topMonth,
    topWeekday: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][s.topWeekday],
    peakHour: s.peakHour,
    nightShare: Math.round(s.nightShare * 100) + "%",
    agents: s.agents.map((a) => ({ agent: a.label, messages: a.count })),
    agentSwitches: s.switches,
    models: s.models,
    taskCharacter: s.categories.map((c) => ({ category: CATEGORIES[c.id as keyof typeof CATEGORIES]?.en ?? c.id, share: Math.round(c.share * 100) + "%" })),
    agentAutonomy: {
      note: "actions (tool calls, commands, edits) the agent took per human message",
      firstMonths: +s.autonomy.first.toFixed(1),
      lastMonths: +s.autonomy.last.toFixed(1),
      growth: +s.autonomy.growth.toFixed(1),
      longestRunActions: s.autonomy.longestRun,
      byModel: s.autonomy.byModel.map((m) => ({ model: m.name, actionsPerMessage: +m.stepsPerMessage.toFixed(1) })),
    },
    corrections: s.corrections,
    correctionRate: Math.round(s.correctionRate * 100) + "%",
    mostCorrectedCategory: s.topCorrectionCategory,
    interruptions: s.interrupts,
    projects: s.projects,
  };
}

export async function writeStory(stats: YearStats, analyzer: Analyzer, lang: string, direct: boolean): Promise<Story> {
  const ui = uiLang(lang);
  const out = (await analyzer.complete(system(lang, direct), JSON.stringify(facts(stats), null, 1), SCHEMA)) as Omit<Story, "author">;
  const slides = SLIDE_IDS.map((id) => out.slides?.find((s) => s.id === id) ?? templateStory(stats, ui).slides.find((s) => s.id === id)!);
  const scenes = (out.video?.scenes ?? []).filter((sc) => SLIDE_IDS.includes(sc.slide)).map((sc) => ({ ...sc, seconds: Math.min(5, Math.max(2, Number(sc.seconds) || 3)) }));
  return {
    archetype: out.archetype || templateStory(stats, ui).archetype,
    archetypeLine: out.archetypeLine || "",
    slides,
    video: { scenes: scenes.length >= 4 ? scenes : templateStory(stats, ui).video.scenes },
    author: analyzer.label,
  };
}

/** Used when no model is available or the model fails: plain, factual lines. */
export function templateStory(s: YearStats, lang: "en" | "ru"): Story {
  const ru = lang === "ru";
  const T = (en: string, r: string) => (ru ? r : en);
  const top = s.categories[0];
  const topName = top ? (ru ? CATEGORIES[top.id as keyof typeof CATEGORIES]?.ru : CATEGORIES[top.id as keyof typeof CATEGORIES]?.en) ?? top.id : "";
  const slides: Story["slides"] = [
    { id: "intro", headline: T("Your year with AI agents", "Ваш год с ИИ-агентами"), sub: `${s.from} — ${s.to}` },
    { id: "volume", headline: T(`${s.messages.toLocaleString("en-US")} messages to agents`, `${s.messages.toLocaleString("ru-RU")} сообщений агентам`), sub: T(`${s.activeDays} active days, about ${Math.round(s.perActiveDay)} a day`, `${s.activeDays} активных дней, около ${Math.round(s.perActiveDay)} в день`) },
    { id: "rhythm", headline: T(`Peak hour: ${s.peakHour}:00`, `Пиковый час: ${s.peakHour}:00`), sub: T(`Longest streak: ${s.longestStreak} days in a row`, `Самая длинная серия: ${s.longestStreak} дней подряд`) },
    { id: "agents", headline: s.agents.map((a) => a.label).slice(0, 3).join(" · "), sub: s.switches.length ? T(`Switched to ${s.switches[s.switches.length - 1].to} in ${s.switches[s.switches.length - 1].month}`, `В ${s.switches[s.switches.length - 1].month} перешли на ${s.switches[s.switches.length - 1].to}`) : "" },
    { id: "tasks", headline: T(`Mostly: ${topName}`, `Чаще всего: ${topName}`), sub: "" },
    { id: "autonomy", headline: T(`Agents did ${s.autonomy.growth.toFixed(1)}× more on their own`, `Агенты стали делать сами в ${s.autonomy.growth.toFixed(1)} раза больше`), sub: T(`${s.autonomy.first.toFixed(1)} → ${s.autonomy.last.toFixed(1)} actions per message`, `${s.autonomy.first.toFixed(1)} → ${s.autonomy.last.toFixed(1)} действий на сообщение`) },
    { id: "models", headline: s.models[0]?.name ?? "", sub: s.models.slice(1, 4).map((m) => m.name).join(" · ") },
    { id: "corrections", headline: T(`You corrected agents ${s.corrections} times`, `Вы поправляли агентов ${s.corrections} раз`), sub: T(`and stopped them ${s.interrupts} times`, `и останавливали ${s.interrupts} раз`) },
    { id: "archetype", headline: T("The Builder", "Строитель"), sub: "" },
    { id: "outro", headline: T("See you next year", "До встречи через год"), sub: "hodman retro" },
  ];
  return {
    archetype: T("The Builder", "Строитель"),
    archetypeLine: "",
    slides,
    video: { scenes: ["intro", "volume", "agents", "tasks", "autonomy", "corrections", "archetype", "outro"].map((slide) => ({ slide: slide as SlideId, seconds: 3, caption: slides.find((x) => x.id === slide)!.headline })) },
    author: "template",
  };
}
