import type { RoleId, StartId, TypeId } from "./taxonomy.js";

/** One message a human sent to a coding agent, normalized across agents. */
export type AgentRequest = {
  /** Stable id: agent + session + position; used as the cache key together with the text hash. */
  id: string;
  agent: AgentId;
  sessionId: string;
  /** Last path segment of the working directory, or "unknown". */
  project: string;
  /** ISO timestamp. */
  ts: string;
  /** What the human wrote, cleaned of wrappers injected by IDEs and harnesses. */
  text: string;
  /** Tail of the agent's previous reply in the same session, for context (frustration is often a reaction). */
  prevReply: string;
  /** The human stopped the agent right before this message. */
  afterInterrupt: boolean;
  model: string | null;
  /** Actions (tool calls, commands, edits) the agent took in response, until the next human message. Null when the source does not record them. */
  steps: number | null;
};

export type AgentId = "claude-code" | "codex" | "cline" | "cursor" | "copilot" | "chatgpt" | "claude-ai" | "hodman";

/** The kind of work (one broad flat table, see taxonomy.ts). */
export type CategoryId = TypeId;

/** 0 — neutral, 1 — correction, 2 — irritation. */
export type Frustration = 0 | 1 | 2;

export type Classification = {
  /** Kind of work. */
  category: CategoryId;
  /** What the message does in the conversation. */
  role: RoleId;
  /** How a new task was set; null unless role is new_task. */
  start: StartId | null;
  frustration: Frustration;
  /** The person praised or thanked the agent. */
  praise: 0 | 1;
  /** Short neutral description of what the human asked for, in the language of the message. */
  topic: string;
};

export type ClassifiedRequest = AgentRequest & Classification;

export type Rule = {
  id: string;
  /** Text to paste into CLAUDE.md / AGENTS.md. */
  rule: string;
  why: string;
  category: CategoryId;
  /** Request ids this rule is grounded in. */
  evidence: string[];
};

export type Experiment = {
  ruleId: string;
  rule: string;
  category: CategoryId;
  /** ISO date when the rule was adopted. */
  since: string;
};
