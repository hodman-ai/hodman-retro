import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { sqlite } from "./sqlite.js";
import type { AgentRequest, Classification, ClassifiedRequest, Experiment, Rule } from "./types.js";

/**
 * Everything Retro keeps lives in ~/.hodman-retro/retro.db (SQLite): the messages found on this
 * machine, their classifications (so re-runs only analyze new messages), rules, experiments and
 * the stories written for each run. The database is the base for later reflection loops.
 */
export function stateDir(): string {
  const dir = process.env.HODMAN_RETRO_HOME ?? path.join(os.homedir(), ".hodman-retro");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

let db: DatabaseSync | null = null;

export function database(): DatabaseSync {
  if (db) return db;
  const { DatabaseSync } = sqlite();
  db = new DatabaseSync(path.join(stateDir(), "retro.db"));
  db.exec(`
    pragma journal_mode = wal;
    create table if not exists messages (
      id text primary key, agent text not null, session_id text not null, project text not null,
      ts text not null, text text not null, prev_reply text not null, after_interrupt integer not null,
      model text, steps integer, seen_at text not null
    );
    create index if not exists messages_ts on messages(ts);
    create table if not exists classifications (
      key text primary key, category text not null, level text not null, frustration integer not null,
      topic text not null, analyzer text, created_at text not null
    );
    create table if not exists rules (id text primary key, json text not null, created_at text not null);
    create table if not exists experiments (rule_id text primary key, json text not null);
    create table if not exists stories (id integer primary key autoincrement, created_at text not null, analyzer text, period text, json text not null);
  `);
  migrateLegacyFiles(db);
  return db;
}

/** v0.1 kept JSON files next to the database; import them once so nothing is re-analyzed. */
function migrateLegacyFiles(d: DatabaseSync) {
  const dir = stateDir();
  const legacy = path.join(dir, "classifications.jsonl");
  if (fs.existsSync(legacy)) {
    const insert = d.prepare("insert or ignore into classifications (key, category, level, frustration, topic, analyzer, created_at) values (?, ?, ?, ?, ?, ?, ?)");
    d.exec("begin");
    for (const line of fs.readFileSync(legacy, "utf8").split("\n")) {
      if (!line) continue;
      try {
        const c = JSON.parse(line) as Classification & { key: string };
        insert.run(c.key, c.category, c.level, c.frustration, c.topic ?? "", "legacy", new Date().toISOString());
      } catch {
        // torn line
      }
    }
    d.exec("commit");
    fs.renameSync(legacy, legacy + ".imported");
  }
  for (const [file, table] of [
    ["rules.json", "rules"],
    ["experiments.json", "experiments"],
  ] as const) {
    const p = path.join(dir, file);
    if (!fs.existsSync(p)) continue;
    try {
      const list = JSON.parse(fs.readFileSync(p, "utf8")) as Array<Rule & Experiment>;
      for (const item of list) {
        if (table === "rules") d.prepare("insert or ignore into rules (id, json, created_at) values (?, ?, ?)").run(item.id, JSON.stringify(item), new Date().toISOString());
        else d.prepare("insert or ignore into experiments (rule_id, json) values (?, ?)").run(item.ruleId, JSON.stringify(item));
      }
      fs.renameSync(p, p + ".imported");
    } catch {
      // keep the file if it cannot be parsed
    }
  }
}

export function cacheKey(id: string, text: string, version: number): string {
  return crypto.createHash("sha1").update(`${version}\n${id}\n${text}`).digest("hex");
}

export function loadCache(): Map<string, Classification> {
  const map = new Map<string, Classification>();
  for (const r of database().prepare("select key, category, level, frustration, topic from classifications").all() as Array<Classification & { key: string }>) {
    map.set(r.key, { category: r.category, level: r.level, frustration: r.frustration, topic: r.topic });
  }
  return map;
}

export function appendCache(entries: Array<{ key: string } & Classification>, analyzer = ""): void {
  if (!entries.length) return;
  const d = database();
  const insert = d.prepare("insert or replace into classifications (key, category, level, frustration, topic, analyzer, created_at) values (?, ?, ?, ?, ?, ?, ?)");
  const now = new Date().toISOString();
  d.exec("begin");
  for (const e of entries) insert.run(e.key, e.category, e.level, e.frustration, e.topic, analyzer, now);
  d.exec("commit");
}

export function saveMessages(items: AgentRequest[]): void {
  const d = database();
  const upsert = d.prepare(
    `insert into messages (id, agent, session_id, project, ts, text, prev_reply, after_interrupt, model, steps, seen_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     on conflict(id) do update set text = excluded.text, prev_reply = excluded.prev_reply, steps = excluded.steps, model = excluded.model, seen_at = excluded.seen_at`,
  );
  const now = new Date().toISOString();
  d.exec("begin");
  for (const r of items) upsert.run(r.id, r.agent, r.sessionId, r.project, r.ts, r.text, r.prevReply, r.afterInterrupt ? 1 : 0, r.model, r.steps, now);
  d.exec("commit");
}

export function loadRules(): Rule[] {
  return (database().prepare("select json from rules order by created_at").all() as Array<{ json: string }>).map((r) => JSON.parse(r.json) as Rule);
}

export function saveRules(rules: Rule[]): void {
  const insert = database().prepare("insert or replace into rules (id, json, created_at) values (?, ?, ?)");
  for (const r of rules) insert.run(r.id, JSON.stringify(r), new Date().toISOString());
}

export function loadExperiments(): Experiment[] {
  return (database().prepare("select json from experiments").all() as Array<{ json: string }>).map((r) => JSON.parse(r.json) as Experiment);
}

export function saveExperiments(list: Experiment[]): void {
  const d = database();
  d.exec("delete from experiments");
  const insert = d.prepare("insert into experiments (rule_id, json) values (?, ?)");
  for (const e of list) insert.run(e.ruleId, JSON.stringify(e));
}

export function saveStory(analyzer: string, period: string, story: unknown): void {
  database().prepare("insert into stories (created_at, analyzer, period, json) values (?, ?, ?, ?)").run(new Date().toISOString(), analyzer, period, JSON.stringify(story));
}

/** Workspace for `hodman-retro chat`: the classified dataset plus instructions for the user's agent. */
export function chatDir(): string {
  const dir = path.join(stateDir(), "chat");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** The classified dataset as JSONL, for `hodman-retro chat` and anyone who prefers files to SQL. */
export function saveDataset(items: ClassifiedRequest[]): string {
  const file = path.join(chatDir(), "requests.jsonl");
  fs.writeFileSync(file, items.map((r) => JSON.stringify(r)).join("\n") + "\n");
  return file;
}
