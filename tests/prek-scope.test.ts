// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { join } from "node:path";
import { loadMiseTasks, repoRoot } from "./helpers.ts";

const manifest = Bun.YAML.parse(
  await Bun.file(join(repoRoot, ".pre-commit-hooks.yaml")).text(),
);

const samplePaths = [
  "README.md",
  "CHANGELOG.md",
  "docs/guidelines/mise.md",
  "nested/notes.md",
  "scripts/docs-sync.sh",
  "scripts/docs-check-links.sh",
  "scripts/other.sh",
  "nested/script.sh",
  "scripts/script.bash",
  "astro.config.mjs",
  "package.json",
  "src/foo.ts",
  "src/styles/custom.css",
  "LICENSE",
  ".shellcheckrc",
  ".editorconfig",
  "foo.toml",
  "nested/foo.toml",
  "taplo.toml",
  ".taplo.toml",
  "mise.toml",
  "mise.local.toml",
  "mise.lock",
  "mise.local.lock",
  "nested/mise.toml",
  "nested/mise.local.toml",
  "nested/mise.lock",
  "tasks/a/b.tasks.toml",
  "tasks/other.toml",
  "tasks/docs/starlight.tasks.toml",
  "tasks/docs/extra.txt",
];

const typeMatchers = {
  toml: (path) => path.endsWith(".toml"),
  shell: (path) => /\.(sh|bash|zsh|ksh)$/.test(path),
};

function matchesTypes(types, path) {
  return types.every((type) => typeMatchers[type](path));
}

function inHookTargetDomain(hook, path) {
  if (hook.types && !matchesTypes(hook.types, path)) return false;
  if (hook.files && !new RegExp(hook.files).test(path)) return false;
  return true;
}

function hookMatches(hook, path) {
  if (!inHookTargetDomain(hook, path)) return false;
  if (hook.exclude && new RegExp(hook.exclude).test(path)) return false;
  return true;
}

function matchesSources(sources, path) {
  const positive = sources.filter((pattern) => !pattern.startsWith("!"));
  const negative = sources
    .filter((pattern) => pattern.startsWith("!"))
    .map((pattern) => pattern.slice(1));
  if (!positive.some((pattern) => new Bun.Glob(pattern).match(path))) return false;
  if (negative.some((pattern) => new Bun.Glob(pattern).match(path))) return false;
  return true;
}

function hookTask(hook) {
  return /^mise run (\S+)$/.exec(hook.entry)[1];
}

describe("hook and task scope parity", () => {
  it("declares task sources for every hook-backed task", async () => {
    const tasks = await loadMiseTasks();
    for (const hook of manifest) {
      const task = tasks.get(hookTask(hook));
      expect(Array.isArray(task.sources)).toBe(true);
      expect(task.sources.length).toBeGreaterThan(0);
    }
  });

  it("keeps hook filters and task sources aligned on target files", async () => {
    const tasks = await loadMiseTasks();
    for (const hook of manifest) {
      const task = tasks.get(hookTask(hook));
      for (const path of samplePaths) {
        const hookResult = hookMatches(hook, path);
        const taskResult = matchesSources(task.sources, path);

        if (hookResult) {
          expect(taskResult).toBe(true);
        }
        if (inHookTargetDomain(hook, path)) {
          expect(taskResult).toBe(hookResult);
        }
      }
    }
  });
});
