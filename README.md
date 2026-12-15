# hodman-retro

**Your agents repeat the same mistakes. Retro finds them, writes the rule, and measures next week whether it worked — locally, with your own model.**

```sh
npx hodman-retro
```

Retro reads the history your coding agents already keep on your machine, classifies every message you wrote with **your own model** (your Claude Code or Codex subscription, Ollama, or any OpenAI-compatible key), and opens a single HTML report:

- **Task character:** new features, small edits, debugging, review, architecture, environment & deploy, research, data, writing, steering the agent.
- **How much judgement:** routine (narrow, explicit, easy to check), scoped, or open-ended.
- **Frustration:** where you correct the agent, where you get irritated, where you stop it mid-run — with the moments themselves.
- **Over time:** week by week, per project, per agent, by hour.
- **Lessons for your agents:** 3–7 rules for `CLAUDE.md` / `AGENTS.md`, grounded in your own moments.
- **Experiments:** `hodman-retro adopt <id>` marks a rule as adopted; the next retros show whether corrections in that category went down.
- **Share card:** aggregates only (no messages, no project names), as a PNG for your post.

Then talk to your history:

```sh
npx hodman-retro chat
```

It starts your own Claude Code or Codex next to the classified dataset.

## Works with

| Agent | History it reads |
|---|---|
| Claude Code (CLI, IDE, desktop, Hodman Desktop) | `~/.claude/projects/**/*.jsonl` |
| Codex (CLI, IDE extension, desktop) | `~/.codex/sessions/**/*.jsonl[.zst]` |

Cursor, OpenCode, Gemini CLI and more are planned — see *Add your agent* below.

## Privacy

- Your transcripts stay on your machine. The only network calls go to the model **you** choose.
- Retro runs `claude -p` / `codex exec` as you, with no tools and without saving sessions. It never reads or reuses your login tokens.
- Obvious secrets (API keys, tokens, emails, `password=…`) are masked before anything is cached or sent.
- No telemetry. Cache and data live in `~/.hodman-retro`; delete the folder to forget everything.
- **Share mode** in the report hides quotes, examples and project names before you take screenshots.

## Weekly retro

```sh
npx hodman-retro --since 7d
```

Run it on Fridays (or schedule it). Classifications are cached, so only new messages hit the model.

## Options

```
--since <7d|30d|90d|YYYY-MM-DD|all>     period (default: all)
--lang <en|ru>                          report language
--analyzer <claude|codex|ollama|openai> default: the first one available
--model <name>                          claude: haiku · ollama: qwen3:8b
--base-url <url> --api-key-env <VAR>    for --analyzer openai, e.g. DeepSeek:
                                        --base-url https://api.deepseek.com/v1 --model deepseek-chat --api-key-env DEEPSEEK_API_KEY
--agents claude-code,codex              sources to read
--limit <n>                             only the latest n messages (quick try)
--no-rules  --no-open  -y
```

## The taxonomy is yours

Categories, levels and the classifier prompt live in [`src/taxonomy.ts`](src/taxonomy.ts). Change them, bump `TAXONOMY_VERSION`, and Retro re-classifies. Better taxonomies are the most welcome PRs.

## Add your agent

A source is one file in [`src/sources/`](src/sources/) that returns the human messages as `AgentRequest[]` (text, timestamp, project, session, previous agent reply, whether the human had just interrupted). Look at `claude-code.ts` and `codex.ts`, add yours, open a PR.

## Development

```sh
npm install
npm run build
node dist/cli.js scan          # what was found, no model calls
node dist/cli.js --limit 100   # quick end-to-end run
npm test
```

## License

Apache-2.0. Made by [Hodman](https://hodman.ai/?utm_source=github&utm_medium=readme&utm_campaign=retro): your agent builds it, Hodman runs it — database, preview, publishing and an agent that keeps your app alive.
