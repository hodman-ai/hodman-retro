import assert from "node:assert/strict";
import { test } from "node:test";

import { cleanHumanText, maskSecrets } from "../dist/clean.js";

test("drops harness-injected messages", () => {
  assert.equal(cleanHumanText("<task-notification>done</task-notification>"), null);
  assert.equal(cleanHumanText("# AGENTS.md instructions for /repo"), null);
  assert.equal(cleanHumanText("[Request interrupted by user]"), null);
});

test("unwraps Codex IDE context and Hodman prefix", () => {
  assert.equal(cleanHumanText("# Context from my IDE setup:\n## Open tabs:\n- a.ts\n## My request for Codex:\nfix the header"), "fix the header");
  assert.equal(cleanHumanText("user: сделай кнопку синей"), "сделай кнопку синей");
});

test("masks secrets", () => {
  const out = maskSecrets("key sk-abcdefghijklmnopqrstuv mail me@example.com password=hunter2");
  assert.ok(!out.includes("sk-abc"));
  assert.ok(!out.includes("me@example.com"));
  assert.ok(out.includes("password=•••"));
});
