import os from "node:os";
import path from "node:path";

/** User-data directory of a VS Code–family editor ("Code", "Cursor", "Windsurf"…) on this OS. */
export function editorUserDir(app: string): string {
  const home = os.homedir();
  if (process.platform === "darwin") return path.join(home, "Library", "Application Support", app, "User");
  if (process.platform === "win32") return path.join(process.env.APPDATA ?? path.join(home, "AppData", "Roaming"), app, "User");
  return path.join(process.env.XDG_CONFIG_HOME ?? path.join(home, ".config"), app, "User");
}

export function projectFromUri(uri: string | undefined): string {
  if (!uri) return "unknown";
  try {
    return path.basename(decodeURIComponent(new URL(uri).pathname)) || "unknown";
  } catch {
    return path.basename(uri) || "unknown";
  }
}
