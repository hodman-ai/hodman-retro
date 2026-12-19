import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { writePrivate } from "./private.js";
import { hasCommand } from "./analyzer.js";

/**
 * Exports the Instagram video without a browser window: opens the report in the user's own
 * headless Chrome (or Chromium/Brave/Edge), calls the page's recorder over the DevTools
 * protocol and saves the file. No browser is downloaded; if none is found, the report still
 * has a "Download video" button.
 */
export function findChrome(): string | null {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const mac = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  ];
  const win = [
    path.join(process.env["PROGRAMFILES"] ?? "C:\\Program Files", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)", "Microsoft", "Edge", "Application", "msedge.exe"),
  ];
  for (const p of process.platform === "darwin" ? mac : process.platform === "win32" ? win : []) if (fs.existsSync(p)) return p;
  for (const cmd of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) if (hasCommand(cmd)) return cmd;
  return null;
}

type Cdp = { send(method: string, params?: object): Promise<any>; close(): void };

function connect(url: string): Promise<Cdp> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data)) as { id?: number; result?: unknown; error?: { message: string } };
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id)!;
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      }
    };
    ws.onerror = () => reject(new Error("cannot connect to the browser"));
    ws.onopen = () =>
      resolve({
        send(method, params = {}) {
          const msgId = ++id;
          ws.send(JSON.stringify({ id: msgId, method, params }));
          return new Promise((res, rej) => pending.set(msgId, { resolve: res, reject: rej }));
        },
        close: () => ws.close(),
      });
  });
}

export async function exportVideo(reportFile: string, outBase: string, onStatus: (s: string) => void): Promise<string> {
  const chrome = findChrome();
  if (!chrome) throw new Error("no Chrome, Chromium, Brave or Edge found — use the “Download video” button in the report");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "hodman-retro-chrome-"));
  const child = spawn(
    chrome,
    [
      "--headless=new", "--disable-background-networking", "--disable-extensions", "--disable-sync",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--autoplay-policy=no-user-gesture-required",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--window-size=1280,900",
      pathToFileURL(reportFile).href,
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  try {
    const port = await new Promise<string>((resolve, reject) => {
      let buf = "";
      const timer = setTimeout(() => reject(new Error("browser did not start")), 20_000);
      child.stderr.on("data", (d) => {
        buf += d;
        const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(buf);
        if (m) {
          clearTimeout(timer);
          resolve(m[1]);
        }
      });
      child.on("exit", () => reject(new Error("browser exited")));
    });
    const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`, { redirect: "error" })).json()) as Array<{ type: string; webSocketDebuggerUrl: string }>;
    const page = targets.find((t) => t.type === "page");
    if (!page) throw new Error("no page in the browser");
    const cdp = await connect(page.webSocketDebuggerUrl);
    try {
      for (let i = 0; i < 50; i++) {
        const r = await cdp.send("Runtime.evaluate", { expression: "typeof window.__hodmanRetroVideo", returnByValue: true });
        if (r.result?.value === "function") break;
        await new Promise((res) => setTimeout(res, 200));
      }
      onStatus("recording the video in your browser (real time, ~30 s)…");
      const r = await cdp.send("Runtime.evaluate", { expression: "window.__hodmanRetroVideo()", awaitPromise: true, returnByValue: true, timeout: 180_000 });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "recording failed");
      const { mime, data } = r.result.value as { mime: string; data: string };
      const file = `${outBase}${mime.includes("mp4") ? ".mp4" : ".webm"}`;
      writePrivate(file, Buffer.from(data, "base64"));
      return file;
    } finally {
      cdp.close();
    }
  } finally {
    await new Promise<void>((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", () => resolve());
      child.kill();
      setTimeout(resolve, 3000);
    });
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    } catch {
      // the OS cleans temp folders; never fail the export because of the browser profile
    }
  }
}
