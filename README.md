# Your year with AI agents

What did you delegate to AI this year? See how your work changed week by week, which models you turned to for different tasks, and how often you had to ask for another edit.

```sh
npx hodman-retro
```

Requires Node.js 22.15 or later.

## How it works

1. **Discover your history.** Retro looks for supported chat logs and agent tools on your computer.
2. **Pick your sources.** Choose a date range, review the message count for each source and uncheck any you want to leave out.
3. **Choose who analyzes your history.** In the wizard, choose Claude (Haiku + Opus) or Codex (Luna + Astra, when both are detected). Haiku or Luna classifies uncached message excerpts. Opus or Astra receives only aggregate stats to write the recap and plan the video. Cached labels are reused across models. A hosted classifier receives excerpts even if the chats came from another provider. Ollama and single-model Codex options use one model for both steps. For a specific single model, use `--analyzer` and `--model` with `--yes`.
4. **Explore your year.** Retro builds the interactive HTML report on your computer. Compare categories, save individual slides or export a vertical video.

## Supported sources

| Source | Where Retro looks |
| --- | --- |
| Claude Code | Local session logs |
| Codex | Local CLI, desktop and IDE sessions |
| Cursor | Composer history |
| GitHub Copilot | VS Code chat sessions |
| Cline, Roo Code and Kilo Code | Local editor task logs |
| ChatGPT and Claude.ai | Chat exports you provide with `--import` |
| Hodman | Your own messages in your threads in the current personal project, if the CLI is installed and signed in. Skip with `--no-hodman`. |

## Inside the report

### Would your AI agents work for you again?

Open **Agent review** after **Mood** for a 10-second mock performance review. The race uses cumulative counts of messages tagged as praise or corrections; the verdict is a joke, not a performance score. **Share review** lets you save the final PNG or prepare a separate vertical video (MP4 or WebM). Supported browsers can share the file directly. Neither export includes chat text, project names or the HTML report.

### How did your work change week by week?

![A year of 7,613 messages to AI agents broken down by week and type of work](docs/screenshots/01-year.png)

### Which briefs needed the fewest follow-up edits?

![Follow-up edits by type of brief, with a target chart for each model](docs/screenshots/02-tasks.png)

### What did you work on after hours?

![Work categories by hour of day and day of the week](docs/screenshots/04-time.png)

### Which model did you turn to for each kind of work?

![The mix of work across GPT and Claude models](docs/screenshots/06-models.png)
