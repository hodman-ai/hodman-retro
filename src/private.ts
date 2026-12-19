import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

// Replace rather than truncate: an existing symlink or hard link must not redirect output.
export function writePrivate(file: string, data: string | Buffer): void {
  const temp = path.join(path.dirname(file), `.retro-${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temp, data, { mode: 0o600, flag: "wx" });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

export function privateDir(dir: string): string {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory()) throw new Error("Expected a private directory, not a link");
  if (process.platform !== "win32" && (stat.mode & 0o077)) {
    if (process.env.HODMAN_RETRO_HOME && path.resolve(process.env.HODMAN_RETRO_HOME) === path.resolve(dir)) {
      throw new Error("Use a dedicated HODMAN_RETRO_HOME with permissions 0700");
    }
    fs.chmodSync(dir, 0o700);
  }
  return dir;
}
