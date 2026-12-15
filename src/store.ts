import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { Classification, ClassifiedRequest, Experiment, Rule } from "./types.js";

/** Everything Retro keeps lives here: classifications cache, rules, experiments, chat workspace. */
export function stateDir(): string {
  const dir = process.env.HODMAN_RETRO_HOME ?? path.join(os.homedir(), ".hodman-retro");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function cacheKey(id: string, text: string, version: number): string {
  return crypto.createHash("sha1").update(`${version}\n${id}\n${text}`).digest("hex");
}

const CACHE_FILE = () => path.join(stateDir(), "classifications.jsonl");

export function loadCache(): Map<string, Classification> {
  const map = new Map<string, Classification>();
  const file = CACHE_FILE();
  if (!fs.existsSync(file)) return map;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line) continue;
    try {
      const { key, ...c } = JSON.parse(line) as Classification & { key: string };
      map.set(key, c);
    } catch {
      // ignore a torn line
    }
  }
  return map;
}

export function appendCache(entries: Array<{ key: string } & Classification>): void {
  if (!entries.length) return;
  fs.appendFileSync(CACHE_FILE(), entries.map((e) => JSON.stringify(e)).join("\n") + "\n");
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

export function loadRules(): Rule[] {
  return readJson(path.join(stateDir(), "rules.json"), [] as Rule[]);
}

export function saveRules(rules: Rule[]): void {
  fs.writeFileSync(path.join(stateDir(), "rules.json"), JSON.stringify(rules, null, 2));
}

export function loadExperiments(): Experiment[] {
  return readJson(path.join(stateDir(), "experiments.json"), [] as Experiment[]);
}

export function saveExperiments(list: Experiment[]): void {
  fs.writeFileSync(path.join(stateDir(), "experiments.json"), JSON.stringify(list, null, 2));
}

/** Workspace for `hodman-retro chat`: the classified dataset plus instructions for the user's agent. */
export function chatDir(): string {
  const dir = path.join(stateDir(), "chat");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** The classified dataset, written for `hodman-retro chat` and for anyone who wants to query it. */
export function saveDataset(items: ClassifiedRequest[]): string {
  const file = path.join(chatDir(), "requests.jsonl");
  fs.writeFileSync(file, items.map((r) => JSON.stringify(r)).join("\n") + "\n");
  return file;
}
