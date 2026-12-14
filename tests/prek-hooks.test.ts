// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { join } from "node:path";
import { repoRoot } from "./helpers.ts";

const manifest = Bun.YAML.parse(
  await Bun.file(join(repoRoot, ".pre-commit-hooks.yaml")).text(),
);
const prek = Bun.TOML.parse(await Bun.file(join(repoRoot, "prek.toml")).text());
const localHooks = prek.repos.find((repo) => repo.repo === "local").hooks;

function filterFields(hook) {
  return {
    entry: hook.entry,
    language: hook.language,
    pass_filenames: hook.pass_filenames,
    files: hook.files,
    types: hook.types,
    exclude: hook.exclude,
  };
}

async function loadTasks() {
  const tasks = new Map();
  const glob = new Bun.Glob("tasks/**/*.tasks.toml");
  for (const file of glob.scanSync({ cwd: repoRoot })) {
    const parsed = Bun.TOML.parse(
      await Bun.file(join(repoRoot, file)).text(),
    );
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

describe("prek hook manifest", () => {
  it("has a local mirror entry for every published hook", () => {
    const manifestIds = manifest.map((hook) => hook.id);
    const localIds = localHooks.map((hook) => hook.id);
    expect(new Set(manifestIds).size).toBe(manifestIds.length);
    expect(new Set(localIds).size).toBe(localIds.length);
    expect(localIds.sort()).toEqual(manifestIds.sort());

    for (const hook of manifest) {
      const local = localHooks.find((entry) => entry.id === hook.id);
      expect(filterFields(local)).toEqual(filterFields(hook));
      expect(local.name).toBe(`[local] ${hook.name}`);
    }
  });

  it("points every hook at a defined mise task", async () => {
    const tasks = await loadTasks();
    for (const hook of manifest) {
      const match = /^mise run (\S+)$/.exec(hook.entry);
      expect(match).not.toBeNull();
      const task = match[1];
      expect(tasks.has(task)).toBe(true);
      expect(hook.description).toContain(`(runs ${task})`);
    }
  });
});
