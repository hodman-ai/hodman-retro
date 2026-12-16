# hodman retro

**Your year with AI agents — a Year in Review story, slides and an Instagram video, analyzed locally by your own model.**

```sh
npx hodman-retro
```

A short wizard:

1. **Period** — this year (Year in Review), the last 12 months, or all time.
2. **Sources** — everything found on your computer: Claude Code, Codex, Cline / Roo / Kilo, Cursor, GitHub Copilot; plus ChatGPT and Claude.ai exports with `--import`.
3. **Model** — your own: Claude Opus 5.5 / Sonnet / Haiku through your Claude Code, GPT-6.3 Astra / Luna through your Codex (ChatGPT subscription), or a local Ollama model. Strong models also write the story and edit the video.
4. **Video** — a 9:16 MP4 for Instagram, recorded in your own headless Chrome.

You get a single HTML file with the **Year in Review** player (slides, archetype, download video / slide PNG) and the detailed retro below it:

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
| Claude Code (CLI, IDE, desktop app, Hodman Desktop) | `~/.claude/projects/**/*.jsonl` |
| Codex (CLI, VS Code extension, desktop app) | `~/.codex/sessions/**/*.jsonl[.zst]` |
| Cline, Roo Code, Kilo Code (VS Code, Cursor, Windsurf) | `<editor>/User/globalStorage/<extension>/tasks` |
| Cursor (Composer / Agent) | `Cursor/User/globalStorage/state.vscdb` |
| GitHub Copilot Chat (VS Code) | `Code/User/workspaceStorage/*/chatSessions` |
| ChatGPT, Claude.ai (browser) | official data export, `--import <folder>` |

OpenCode, Gemini CLI, Antigravity, Windsurf and Aider are next — see *Add your agent* below.

**Agent autonomy** — how many actions (tool calls, commands, edits) the agent took per message you wrote — is measured straight from the logs, without any model, and shown month by month and per model.

## Privacy

- Your transcripts stay on your machine. The only network calls go to the model **you** choose.
- Retro runs `claude -p` / `codex exec` as you, with no tools and without saving sessions. It never reads or reuses your login tokens.
- Obvious secrets (API keys, tokens, emails, `password=…`) are masked before anything is cached or sent.
- No telemetry. Messages, classifications, rules and stories live in a local SQLite database, `~/.hodman-retro/retro.db`; re-runs only analyze new messages. Delete the folder to forget everything.
- The Year in Review slides, share card and video use only aggregates — no messages, no project names. Every frame carries a small © hodman retro mark.
- **Share mode** in the report hides quotes, examples and project names before you take screenshots.

## Weekly retro

```sh
npx hodman-retro --since 7d
```

Run it on Fridays (or schedule it). Classifications are cached, so only new messages hit the model.

## Options (skip the wizard with `-y`)

```
--period <year|12m|all>                 default: year
--since <7d|30d|YYYY-MM-DD>             custom period
--sources claude-code,codex,cline,cursor,copilot,chatgpt,claude-ai
--import <path>                         ChatGPT / Claude.ai export (folder or conversations.json), repeatable
--analyzer <claude|codex|ollama|openai> --model <name> --effort <low|medium|high>
                                        e.g. --analyzer codex --model gpt-6.3-astra --effort medium
--base-url <url> --api-key-env <VAR>    for --analyzer openai, e.g. DeepSeek:
                                        --base-url https://api.deepseek.com/v1 --model deepseek-chat --api-key-env DEEPSEEK_API_KEY
--lang <code>                           report language (default: the language you write to agents in)
--no-video                              skip the MP4 export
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
