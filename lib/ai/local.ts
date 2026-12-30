import "server-only";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

// Asks the Claude command line on this computer (lib/ai/engine.ts, "local"). It runs hidden, with no tools, no settings
// and an empty folder, so all it can do is answer.

const TIMEOUT_MS = 150_000;

/** LOCAL_CLAUDE_PATH, then an installed one, then the copy inside the newest VS Code extension. */
function claudePath(): string {
  if (process.env.LOCAL_CLAUDE_PATH) return process.env.LOCAL_CLAUDE_PATH;
  const file = process.platform === "win32" ? "claude.exe" : "claude";
  const installed = join(homedir(), ".local", "bin", file);
  if (existsSync(installed)) return installed;
  const extensions = join(homedir(), ".vscode", "extensions");
  const version = (name: string) => name.match(/^anthropic\.claude-code-(\d+)\.(\d+)\.(\d+)/)?.slice(1).map(Number);
  const newest = (existsSync(extensions) ? readdirSync(extensions) : [])
    .flatMap((name) => {
      const v = version(name);
      const path = join(extensions, name, "resources", "native-binary", file);
      return v && existsSync(path) ? [{ v, path }] : [];
    })
    .sort((a, b) => b.v[0]! - a.v[0]! || b.v[1]! - a.v[1]! || b.v[2]! - a.v[2]!)[0];
  return newest?.path ?? "claude";
}

/** Without the API's keys, so it uses the plan sign-in and never bills the API; nor a surrounding Claude session's settings. */
function cleanEnv(): NodeJS.ProcessEnv {
  const keep = (key: string) => !/^(ANTHROPIC_|CLAUDE)/i.test(key) || /^(CLAUDE_CONFIG_DIR|CLAUDE_CODE_OAUTH_TOKEN)$/i.test(key);
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => keep(key))) as NodeJS.ProcessEnv;
}

export async function askLocalClaude(o: { system: string; prompt: string; schema: object; model: string; effort: string }): Promise<unknown> {
  const args = ["-p", "--output-format", "json", "--model", o.model, "--effort", o.effort, "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence"];
  args.push("--system-prompt", o.system, "--json-schema", JSON.stringify(o.schema));
  const cwd = join(tmpdir(), "planhr-local-claude");
  mkdirSync(cwd, { recursive: true });

  const out = await new Promise<string>((resolve, reject) => {
    const child = spawn(claudePath(), args, { cwd, env: cleanEnv(), windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("timeout"));
    }, TIMEOUT_MS);
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.stdin.on("error", () => {});
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (stdout.trim()) resolve(stdout);
      else reject(new Error(`exited ${code}: ${stderr.slice(0, 400)}`));
    });
    // The question goes in here, not on the command line, which Windows limits.
    child.stdin.end(o.prompt);
  });

  const answer = JSON.parse(out) as { is_error?: boolean; subtype?: string; result?: unknown; structured_output?: unknown };
  if (answer.is_error || answer.subtype !== "success") throw new Error(String(answer.result ?? answer.subtype).slice(0, 400));
  return answer.structured_output;
}
