import { createRequire } from "node:module";

type SqliteModule = typeof import("node:sqlite");

const require = createRequire(import.meta.url);
let mod: SqliteModule | null = null;

/** node:sqlite without the "experimental feature" warning on every run. */
export function sqlite(): SqliteModule {
  if (mod) return mod;
  const emit = process.emitWarning;
  process.emitWarning = (() => undefined) as typeof process.emitWarning;
  try {
    mod = require("node:sqlite") as SqliteModule;
  } finally {
    process.emitWarning = emit;
  }
  return mod;
}
