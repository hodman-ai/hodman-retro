// Makes the CLI entry executable after tsc (npm sets +x on install, local runs need it too).
import fs from "node:fs";
fs.chmodSync(new URL("../dist/cli.js", import.meta.url), 0o755);
