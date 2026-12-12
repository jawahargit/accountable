// Stop hook: when Claude finishes a turn, run `npm run check:quick`. If it fails, block the stop once
// and send the end of the output back to Claude to fix. If Claude is already continuing because of
// this hook (stop_hook_active), let it stop, so the hook can never loop.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
if (input.stop_hook_active) process.exit(0);

const run = spawnSync("npm run check:quick", {
  cwd: input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd(),
  encoding: "utf8",
  shell: true,
  maxBuffer: 64 * 1024 * 1024,
});
if (run.status === 0) process.exit(0);

const output = `${run.stdout ?? ""}${run.stderr ?? ""}`.replace(/\x1b\[[0-9;]*m/g, "");
const tail = output.trimEnd().split("\n").slice(-120).join("\n");
process.stderr.write(
  `npm run check:quick failed. Find the root cause and fix it without weakening any check, then run it again.\n\n${tail}\n`,
);
process.exit(2);
