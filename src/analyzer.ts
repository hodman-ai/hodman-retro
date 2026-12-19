import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { privateDir } from "./private.js";
import { stateDir } from "./store.js";

/**
 * An analyzer is "the user's own model": their Claude Code or Codex CLI (their subscription),
 * a local Ollama model, or any OpenAI-compatible endpoint with their key. Every analyzer gets a
 * system prompt, a user prompt and a JSON schema and must return an object matching the schema.
 */
export type AnalyzerKind = "claude" | "codex" | "ollama" | "openai";

export type AnalyzerConfig = {
  kind: AnalyzerKind;
  model?: string;
  /** Reasoning effort for claude (--effort) and codex (model_reasoning_effort). */
  effort?: string;
  /** Human-readable name for the wizard and the report. */
  label?: string;
  /** OpenAI-compatible base URL, e.g. https://api.deepseek.com/v1 */
  baseUrl?: string;
  /** Name of the env var holding the API key for the openai analyzer. */
  apiKeyEnv?: string;
};

export type Analyzer = {
  label: string;
  complete(system: string, user: string, schema: object): Promise<unknown>;
};

export function hasCommand(cmd: string): boolean {
  const r = spawnSync(process.platform === "win32" ? "where" : "which", [cmd], { stdio: "ignore" });
  return r.status === 0;
}

export async function detectAnalyzer(): Promise<AnalyzerKind | null> {
  if (hasCommand("claude")) return "claude";
  if (hasCommand("codex")) return "codex";
  try {
    const r = await fetch("http://127.0.0.1:11434/api/tags", { redirect: "error", signal: AbortSignal.timeout(1500) });
    if (r.ok) return "ollama";
  } catch {
    // no local Ollama
  }
  return null;
}

/** A scratch directory outside any project, so analyzer runs never show up in the user's history. */
function scratchDir(): string {
  const dir = path.join(stateDir(), "analyzer");
  return privateDir(dir);
}

function run(cmd: string, args: string[], input: string, cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const env: NodeJS.ProcessEnv = {};
    for (const key of ["PATH", "HOME", "USER", "USERPROFILE", "SystemRoot", "APPDATA", "LOCALAPPDATA", "TMP", "TEMP", "TMPDIR", "LANG", "SHELL", "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_EXTRA_CA_CERTS", ...(cmd === "claude" ? ["CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"] : ["CODEX_HOME", "OPENAI_API_KEY", "OPENAI_BASE_URL"])]) {
      if (process.env[key]) env[key] = process.env[key];
    }
    const child = spawn(cmd, args, { cwd, stdio: ["pipe", "pipe", "pipe"], env });
    let out = "";
    child.stdin.on("error", reject);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.resume();
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(`${cmd} exited with ${code}`));
    });
    child.stdin.end(input);
  });
}

function parseJsonLoose(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new Error("analyzer returned non-JSON output");
  }
}

function claudeAnalyzer(model = "haiku", effort?: string, label?: string): Analyzer {
  return {
    label: label ?? `Claude Code (${model}${effort ? `, ${effort}` : ""})`,
    async complete(system, user, schema) {
      const out = await run(
        "claude",
        [
          "-p",
          "--model", model,
          ...(effort ? ["--effort", effort] : []),
          "--output-format", "json",
          "--tools", "",
          "--no-session-persistence",
          "--strict-mcp-config",
          "--setting-sources", "",
          "--system-prompt", system,
          "--json-schema", JSON.stringify(schema),
        ],
        user,
        scratchDir(),
      );
      const res = parseJsonLoose(out) as { is_error?: boolean; structured_output?: unknown; result?: string };
      if (res.is_error) throw new Error("Claude analysis failed");
      return res.structured_output ?? parseJsonLoose(res.result ?? "");
    },
  };
}

function codexAnalyzer(model?: string, effort?: string, label?: string): Analyzer {
  return {
    label: label ?? `Codex${model ? ` (${model}${effort ? `, ${effort}` : ""})` : ""}`,
    async complete(system, user, schema) {
      const dir = fs.mkdtempSync(path.join(scratchDir(), "codex-"));
      const schemaFile = path.join(dir, "schema.json");
      const outFile = path.join(dir, "out.json");
      fs.writeFileSync(schemaFile, JSON.stringify(schema));
      const args = ["exec", "--ephemeral", "--ignore-user-config", "--ignore-rules",
        "--disable", "shell_tool", "--disable", "apps", "--disable", "plugins", "-c", 'web_search="disabled"',
        "-c", "project_doc_max_bytes=0", "--skip-git-repo-check", "-s", "read-only", "-C", dir, "--output-schema", schemaFile, "-o", outFile];
      if (model) args.push("-m", model);
      if (effort) args.push("-c", `model_reasoning_effort="${effort}"`);
      args.push("-");
      try {
        await run("codex", args, `${system}\n\n${user}`, dir);
        return parseJsonLoose(fs.readFileSync(outFile, "utf8"));
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}

function ollamaAnalyzer(model = "qwen3:8b"): Analyzer {
  return {
    label: `Ollama (${model})`,
    async complete(system, user, schema) {
      const r = await fetch("http://127.0.0.1:11434/api/chat", {
        redirect: "error",
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          format: schema,
          options: { temperature: 0 },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (!r.ok) throw new Error(`ollama: HTTP ${r.status}`);
      const data = (await r.json()) as { message?: { content?: string } };
      return parseJsonLoose(data.message?.content ?? "");
    },
  };
}

function openaiAnalyzer(cfg: AnalyzerConfig): Analyzer {
  const baseUrl = (cfg.baseUrl ?? process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
  const endpoint = new URL(baseUrl);
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
    !(endpoint.protocol === "https:" || (endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)))) {
    throw new Error("Use an HTTPS API endpoint without credentials or query parameters (HTTP only on loopback)");
  }
  const keyEnv = cfg.apiKeyEnv ?? "OPENAI_API_KEY";
  if (endpoint.origin !== "https://api.openai.com" && !cfg.apiKeyEnv) throw new Error("Custom endpoint requires explicit --api-key-env VAR");
  const model = cfg.model ?? "gpt-4o-mini";
  return {
    label: `${new URL(baseUrl).host} (${model})`,
    async complete(system, user, schema) {
      const key = process.env[keyEnv];
      if (!key) throw new Error(`set ${keyEnv} for the openai analyzer`);
      const r = await fetch(`${baseUrl}/chat/completions`, {
        redirect: "error",
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          temperature: 0,
          // json_object is the widest-supported mode (DeepSeek, OpenRouter, LiteLLM); the schema goes into the prompt.
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: `${system}\nReply with JSON matching this schema: ${JSON.stringify(schema)}` },
            { role: "user", content: user },
          ],
        }),
      });
      if (!r.ok) throw new Error(`${baseUrl}: HTTP ${r.status}`);
      const data = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
      return parseJsonLoose(data.choices?.[0]?.message?.content ?? "");
    },
  };
}

/** One tiny call before a long run: catches a missing login or a model the account cannot use. */
export async function checkAccess(analyzer: Analyzer): Promise<string | null> {
  try {
    await analyzer.complete("Reply with JSON only.", 'Return {"ok": true}.', {
      type: "object",
      properties: { ok: { type: "boolean" } },
      required: ["ok"],
      additionalProperties: false,
    });
    return null;
  } catch (e) {
    const msg = e instanceof SyntaxError ? "Invalid model output" : (e as Error).message;
    const m = /"message":"([^"]+)"/.exec(msg);
    return (m ? m[1] : msg).slice(0, 240);
  }
}

export function createAnalyzer(cfg: AnalyzerConfig): Analyzer {
  switch (cfg.kind) {
    case "claude":
      return claudeAnalyzer(cfg.model, cfg.effort, cfg.label);
    case "codex":
      return codexAnalyzer(cfg.model, cfg.effort, cfg.label);
    case "ollama":
      return ollamaAnalyzer(cfg.model);
    case "openai":
      return openaiAnalyzer(cfg);
  }
}

export function homeRelative(p: string): string {
  const home = os.homedir();
  return p.startsWith(home) ? "~" + p.slice(home.length) : p;
}
