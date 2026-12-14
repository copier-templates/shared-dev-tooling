// @ts-nocheck
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export async function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "sdt-test-"));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function writeFiles(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

export function run(command, args, cwd = repoRoot) {
  const result = Bun.spawnSync([command, ...args], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    exitCode: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

export async function loadMiseTasks() {
  const tasks = new Map();
  const glob = new Bun.Glob("tasks/**/*.tasks.toml");
  for (const file of glob.scanSync({ cwd: repoRoot })) {
    const parsed = Bun.TOML.parse(await Bun.file(join(repoRoot, file)).text());
    for (const [name, task] of Object.entries(parsed)) {
      if (name === "tasks") {
        for (const [nestedName, nestedTask] of Object.entries(task)) {
          tasks.set(nestedName, nestedTask);
        }
      } else if (task && typeof task === "object") {
        tasks.set(name, task);
      }
    }
  }
  return tasks;
}
