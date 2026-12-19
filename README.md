# hodman retro

**What changed in the work you gave AI this year?** Explore your mix of work week by week, how you briefed agents, when you corrected them, and which models you used. Export a slide or a vertical video. No Retro account, telemetry, install scripts or runtime npm dependencies.

![A year of 7,613 messages to AI agents, broken down by week and type of work](docs/screenshots/01-year.png)

## Quick start

Requires Node.js 22.15+ (tested on macOS with Node 24). Install your own analyzer separately.

```sh
npx hodman-retro scan                # discover sources, no inference
npx hodman-retro --limit 100         # try the wizard on a small sample
npx hodman-retro                     # interactive Year in Review
```

**Before you scan:** A signed-in `hodman` CLI automatically checks only your current personal project. Use `--no-hodman` to skip the CLI entirely.

**Before you analyze:** Retro runs on your computer, but the model you choose may run elsewhere. Classification sends excerpts to that model. Use a trusted local Ollama server and a local model for sensitive work. Never process someone else's messages without permission.

## Inside the report

### How often did you need another round of edits?

Compare tasks that started with a spec, a ready-made prompt or a conversation. Each dot represents a task. The closer it is to the center, the fewer follow-up edits were observed.

![Task briefs and follow-up edits, with a target chart for each model](docs/screenshots/02-tasks.png)

### What did you work on after hours?

Switch between weekdays and weekends to see when you were debugging, planning or shipping. The clock shows when you sent messages, not hours worked.

![A 24-hour chart of work categories alongside a weekday breakdown](docs/screenshots/04-time.png)

### Which model did you turn to for each kind of work?

Hover over a category to highlight it across models. Click it to compare just that category as a share of each model’s messages.

![Stacked bars comparing the mix of work across GPT and Claude models](docs/screenshots/06-models.png)

## How it works

**Bring your own model.** Already signed in to Claude Code or Codex with a subscription? Retro can run the analysis through that same CLI on your computer, using the access you already have. You don't need a Hodman account or a separate Retro subscription.

**The history you read and the model you ask are independent.** For example, you can ask Claude Code to analyze your Codex sessions, or have a local Ollama model analyze both.

### 1. Find your conversations

Start with `npx hodman-retro scan` to see which histories Retro can read without calling a model. The wizard reads supported local logs in memory, counts messages and detects your writing language. Pick a date range and the sources to include. To limit what Retro reads *before* discovery, pass `--sources claude-code,codex`. To get an English report regardless of your chat language, add `--lang en`.

### 2. Choose who does the analysis

The wizard checks for installed agent CLIs and a running Ollama server. Choose a model and confirm before analysis starts.

| Choice | What Retro runs on your machine | Where inference happens |
|---|---|---|
| Claude Code | Your installed `claude` CLI, with tools disabled | Through the provider configured for Claude Code |
| Codex | Your installed `codex exec` in an ephemeral, read-only session | Through Codex, using your CLI credentials |
| Ollama | Requests to your Ollama server on `127.0.0.1:11434` | On your machine **if you select a locally hosted model** |

**A local CLI is not the same as a local model.** With a subscription-backed CLI, analysis can use your plan's allowance. Model access and usage limits still apply. If your CLI uses an API key instead, the provider may bill you separately. Retro does not proxy model requests through Hodman. You can also explicitly configure a direct OpenAI-compatible API using flags.

For a private run, use a trusted local Ollama model with local logs only. For a first look on a subscription, try `npx hodman-retro --limit 100` before committing a year's worth of messages.

### 3. Turn conversations into patterns

Retro sends the selected analyzer short excerpts of uncached messages in batches of up to 40. The model labels the kind of work, how you framed the request, and signs of praise or correction. Retro then calculates the charts locally. A separate model request uses aggregate statistics to write the story behind your slides.

That distinction matters: the model interprets the conversation, but code counts the labels. You can see whether debugging gave way to architecture, which models got which kinds of work, and how often a request led to another round of edits. See [Reading the charts](#reading-the-charts) for what those signals can and cannot tell you.

Classifications are cached in local SQLite. A repeat run can reuse them, even if you switch models. The access check and story request still run. See [Privacy and data flow](#privacy-and-data-flow) for exactly what leaves your machine when you choose a hosted model.

### 4. Explore and share

Open the self-contained HTML report in your browser. Hover over a work category to highlight it across models, weeks or hours. Click to isolate it, then click again or press Escape to reset. Model percentages use the original message totals. You can also download a slide as a PNG. Chrome, Chromium, Edge or Brave can also record a vertical 9:16 video locally (MP4 or WebM depending on browser support). Retro doesn't download a browser or post anything for you.

Reports and video default to `~/.hodman-retro/`. Re-running a period replaces the same output; use `--out` for a different filename. Message examples are excluded by default. Review the report before sharing it.

## Sources

| Source ID | What is read |
|---|---|
| `claude-code` | `~/.claude/projects/**/*.jsonl`, including native runs from other apps |
| `codex` | `~/.codex/sessions/**/*.jsonl[.zst]`, including IDE and desktop sessions |
| `cline` | Cline, Roo and Kilo task logs in editor global storage |
| `cursor` | Cursor Composer data in `state.vscdb`, opened read-only |
| `copilot` | VS Code workspace `chatSessions` |
| `chatgpt`, `claude-ai` | Only exports you provide via `--import` (unzipped directory or JSON) |
| `hodman` | **Automatic when installed and signed in.** Reads only your messages in your own threads in the current personal project. Use only with permission. Disable with `--no-hodman`. |

Hodman is optional. Retro never installs the CLI, signs you in or posts results to Hodman. It never lists projects, even for admins. During discovery (including `scan`), `auth status` and `project show` must confirm the current project is personal and owned by you. To explicitly select one project, including a shared one, use `--hodman-project <uuid>` with permission. `--no-hodman` or a `--sources` list without `hodman` skips even the authentication check. `task list` must confirm both the project and thread user before `thread messages` runs. The CLI returns whole pages, which can include other people’s messages. Retro keeps only human turns with your exact author ID, omits assistant context and skips unverified authors. This can undercount older history. To override CLI context, add `--hodman-host` and `--hodman-tenant`. Native threads and native turns are skipped to reduce overlap with local logs. Mixed-model threads, missing metadata and duplicated exports can still cause omissions or double counting. No source gets a ranking boost.

## Privacy and data flow

- Classification sends up to 700 characters of each uncached request, up to 300 of a preceding assistant reply, a batch ID and interruption flag. Up to 40 messages per batch. A separate story request sends aggregate statistics (including dates and model names), even on a cache hit. There is also a small access check. **Redaction is best effort**, not anonymization. Names, business information, code and secrets may remain.
- Claude Code runs with tools disabled and session persistence off. Codex runs in ephemeral read-only mode with user config, shell, plugins, apps and web search disabled; use a recent compatible CLI. These programs have their own authentication, policies, network behavior and logs. Use trusted binaries and review your provider configuration. The wizard also checks the local Ollama endpoint on `127.0.0.1:11434`; not every Ollama model is local.
- SQLite caches classifications by message ID, text and taxonomy version, plus generated stories. Changing analyzer does not invalidate existing classifications. The database is **not encrypted**. On POSIX, the state folder is owner-only (0700) and new outputs are 0600. On Windows check your profile ACLs. Use a dedicated, private `HODMAN_RETRO_HOME` for separate histories. Delete the state folder to clear Retro data, including any legacy caches and reports there. External output files, original logs, provider records and backups are separate.
- HTML excludes message examples by default. **`--examples` embeds private excerpts in the file.** Hiding them visually is not redaction. Review model-generated text, model names, statistics and media before sharing. The footer has ordinary links to GitHub and Hodman; the report loads no external assets.
- `--save-chat` explicitly saves a separate plaintext `chat/requests.jsonl` containing classified messages, project names and reply excerpts. `hodman-retro chat --with claude --yes` (or `codex`) starts your agent in that folder and may transmit the last saved dataset to its provider. A report without `--save-chat` does not replace that dataset.

## Examples

```sh
# Restrict discovery, analyze with a local model you have installed
npx hodman-retro --sources claude-code,codex --analyzer ollama --model qwen3:8b --yes --no-video
# Use only an unzipped browser export
npx hodman-retro --sources chatgpt,claude-ai --import ./export --lang en
# Non-interactive analysis explicitly consents to sharing excerpts
npx hodman-retro --no-hodman --analyzer claude --model haiku --since 7d --yes --no-open --no-video
# Custom API: specify the environment variable NAME, not a key
npx hodman-retro --no-hodman --analyzer openai --base-url https://api.deepseek.com/v1 --api-key-env DEEPSEEK_API_KEY --model deepseek-chat --yes
npx hodman-retro help
```

## Reading the charts

The [taxonomy](src/taxonomy.ts) classifies **messages**, not hours or completed work. Tasks are approximate episodes between new requests. No observed follow-up edit is not proof of success. A final request with no follow-up has unknown outcome. Praise and corrections are model estimates, not satisfaction scores. Small samples are omitted in some views (50 messages per model, 30 known outcomes per target, 10 messages per mood month). Unknown models are excluded from model comparisons. The mix of projects, human behavior and dates can explain apparent differences between models.

## Development

```sh
npm ci
npm test
node dist/cli.js help
```

Add source adapters under `src/sources/`. Use synthetic fixtures only. Do not attach private reports or logs to issues.

Apache-2.0 · Made by [Hodman](https://hodman.ai/)
