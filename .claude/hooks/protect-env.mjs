// PreToolUse hook: block any change to .env (and .env.local and the like), where the person keeps
// their own keys. .env.example is allowed. File tools are checked by path; a shell command is
// blocked if it names a .env file at all, since there's no safe way to tell a read from a write.
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const tool = input.tool_input ?? {};
const isEnvName = (name) => /^\.env(\..+)?$/.test(name) && name !== ".env.example";

let blocked = false;
if (input.tool_name === "Bash") {
  // A file name starts a word or follows a path separator, a quote or a redirect; so `process.env.X` isn't one.
  const command = String(tool.command ?? "");
  const names = [...command.matchAll(/(?:^|[\s/'"=<>|;&(`])(\.env(?:\.[\w.-]+)?)/g)].map((m) => m[1]);
  blocked = names.some(isEnvName);
} else {
  const path = tool.file_path ?? tool.notebook_path ?? tool.path ?? "";
  blocked = path !== "" && isEnvName(basename(String(path)));
}

if (blocked) {
  process.stderr.write(
    "Changing .env is blocked: it holds the person's own keys. Tell them what to add or change, and they'll edit it themselves.\n",
  );
  process.exit(2);
}
process.exit(0);
