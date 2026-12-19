import fs from "node:fs";
import path from "node:path";

export function walkFiles(dir: string, accept: (file: string) => boolean, out: string[] = []): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, accept, out);
    else if (e.isFile() && accept(p)) out.push(p);
  }
  return out;
}
