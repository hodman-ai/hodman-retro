# hodman retro

**What changed in the work you gave AI this year?** Explore your mix of work week by week, how you briefed agents, when you corrected them, and which models you used. Export a slide or a vertical video. No Retro account, telemetry, install scripts or runtime npm dependencies.

Requires Node.js 22.15+ (tested on macOS with Node 24). Install your own analyzer separately.

```sh
npx hodman-retro scan                # local discovery, no inference
npx hodman-retro --limit 100         # try the wizard on a small sample
npx hodman-retro                     # interactive Year in Review
```

**Before you analyze:** Retro runs on your computer, but the model you choose may run elsewhere. Classification sends excerpts to that model. Use a trusted local Ollama server and a local model for sensitive work. Never process someone else's messages without permission.

## How it works

1. Choose a period and sources. Local discovery reads supported logs in memory to count messages and detect the language. Use `--sources` to restrict discovery before it starts.
2. Choose Claude Code, Codex, or Ollama and confirm analysis. Availability, billing and limits depend on your provider. An OpenAI-compatible API is also supported via flags.
3. Open the self-contained HTML report. Chrome, Chromium, Edge or Brave can also record a 9:16 video locally (MP4 or WebM depending on browser support). No browser is downloaded. No automatic posting.

Reports and video default to `~/.hodman-retro/`. Re-running a period replaces the same output; use `--out` for a different filename.

## Sources

| Source ID | What is read |
|---|---|
| `claude-code` | `~/.claude/projects/**/*.jsonl`, including native runs from other apps |
| `codex` | `~/.codex/sessions/**/*.jsonl[.zst]`, including IDE and desktop sessions |
| `cline` | Cline, Roo and Kilo task logs in editor global storage |
| `cursor` | Cursor Composer data in `state.vscdb`, opened read-only |
| `copilot` | VS Code workspace `chatSessions` |
| `chatgpt`, `claude-ai` | Only exports you provide via `--import` (unzipped directory or JSON) |
| `hodman` | **Off by default.** `--hodman` uses your authenticated `hodman` CLI to read accessible projects, tasks and threads in the selected workspace, including shared work. Use only with permission. |

Hodman is optional. Retro does not sign you in or post results to Hodman. `--hodman` reads the workspace **before** period and source selection, including during `scan`. It uses `auth status`, `project list`, `task list` and `thread messages`. To override CLI context, add `--hodman-host` and `--hodman-tenant`. Only explicitly human-labeled user turns count; that is not proof of individual authorship. Native threads and native turns are skipped to reduce overlap with local logs. Mixed-model threads, missing metadata and duplicated exports can still cause omissions or double counting. No source gets a ranking boost.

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
npx hodman-retro --analyzer claude --model haiku --since 7d --yes --no-open --no-video
# Custom API: specify the environment variable NAME, not a key
npx hodman-retro --analyzer openai --base-url https://api.deepseek.com/v1 --api-key-env DEEPSEEK_API_KEY --model deepseek-chat --yes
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
