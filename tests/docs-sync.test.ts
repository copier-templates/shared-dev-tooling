// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { join } from "node:path";
import { repoRoot, run, withTempDir, writeFiles } from "./helpers.ts";

const script = join(repoRoot, "scripts/docs-sync.sh");

function makeDocsRepo(dir) {
  writeFiles(dir, {
    "README.md": [
      "<div align=\"center\">",
      "<!-- docs-site-hero:start -->",
      "# Shared Dev Tooling",
      "Shared tools.",
      "<!-- docs-site-hero:end -->",
      "</div>",
      "",
      "Shared tools for **projects** with [links](GLOSSARY.md) and `code`.",
      "",
      "> [!IMPORTANT]",
      "> Read this first.",
      "",
      "See [Mise rules](docs/guidelines/mise.md) and [Agents](AGENTS.md).",
      "",
      "## Details",
      "",
      "[License](LICENSE)",
      "",
    ].join("\n"),
    "AGENTS.md": "# Agents\n\nAgent instructions.\n",
    "GLOSSARY.md": "# Glossary\n\nTerms.\n",
    "CHANGELOG.md": "# Changelog\n\nRelease notes.\n",
    "docs/404.md": [
      "# 404",
      "",
      "Not found.",
      "",
      "- [Back to the overview](../README.md)",
      "- [Start with mise](guidelines/mise.md)",
      "",
    ].join("\n"),
    "docs/guidelines/mise.md": [
      "# mise guidelines",
      "",
      "Rules for mise.",
      "",
      "> [!WARNING]",
      "> Keep versions in `[tools]`.",
      "",
      "See [shell rules](shell.md), [home](../../README.md#task-tags).",
      "",
    ].join("\n"),
    "docs/guidelines/shell.md": "# shell guidelines\n\nRules for shell.\n",
  });
}

describe("scripts/docs-sync.sh", () => {
  it("generates Starlight pages from Markdown sources", async () => {
    await withTempDir(async (dir) => {
      makeDocsRepo(dir);
      const result = run("bash", [script], dir);
      expect(result.stderr).toBe("");
      expect(result.exitCode).toBe(0);

      const index = await Bun.file(join(dir, "src/content/docs/index.md")).text();
      expect(index).toContain('title: "Shared Dev Tooling"');
      expect(index).toContain(
        'description: "Shared tools for projects with links and code."',
      );
      expect(index).toContain(
        'editUrl: "https://github.com/copier-templates/shared-dev-tooling/blob/main/README.md"',
      );
      expect(index).toContain("hero:\n  title: \"Shared Dev Tooling\"");
      expect(index).not.toContain("docs-site-hero");
      expect(index).not.toContain("# Shared Dev Tooling");
      expect(index).toContain(":::note[Important]\nRead this first.\n:::");
      expect(index).toContain("[links](./glossary/)");
      expect(index).toContain("[Mise rules](./guidelines/mise/)");
      expect(index).toContain("[Agents](./agents/)");
      expect(index).toContain(
        "[License](https://github.com/copier-templates/shared-dev-tooling/blob/main/LICENSE)",
      );

      const guide = await Bun.file(
        join(dir, "src/content/docs/guidelines/mise.md"),
      ).text();
      expect(guide).toContain('title: "mise guidelines"');
      expect(guide).not.toContain("# mise guidelines");
      expect(guide).toContain(":::caution\nKeep versions in `[tools]`.\n:::");
      expect(guide).toContain("[shell rules](../shell/)");
      expect(guide).toContain("[home](../../#task-tags)");

      const notFound = await Bun.file(
        join(dir, "src/content/docs/404.md"),
      ).text();
      expect(notFound).toContain('title: "404"');
      expect(notFound).not.toContain("editUrl:");
      expect(notFound).toContain("[Back to the overview](./)");
      expect(notFound).toContain("[Start with mise](./guidelines/mise/)");

      const agents = await Bun.file(join(dir, "src/content/docs/agents.md")).text();
      expect(agents).toContain('title: "Agents"');
      expect(agents).not.toContain("# Agents");
    });
  });

  it("accepts a custom output directory", async () => {
    await withTempDir(async (dir) => {
      makeDocsRepo(dir);
      const result = run("bash", [script, "generated"], dir);
      expect(result.stderr).toBe("");
      expect(result.exitCode).toBe(0);
      expect(await Bun.file(join(dir, "generated/index.md")).exists()).toBe(true);
      expect(await Bun.file(join(dir, "src/content/docs/index.md")).exists()).toBe(
        false,
      );
    });
  });

  it("prints help and rejects invalid arguments", async () => {
    await withTempDir(async (dir) => {
      const help = run("bash", [script, "--help"], dir);
      expect(help.exitCode).toBe(0);
      expect(help.stdout).toContain(
        "Usage: scripts/docs-sync.sh [OUT_DIR]",
      );

      const unknown = run("bash", [script, "--nope"], dir);
      expect(unknown.exitCode).toBe(1);
      expect(unknown.stderr).toContain("unknown option: --nope");

      const extra = run("bash", [script, "a", "b"], dir);
      expect(extra.exitCode).toBe(1);
      expect(extra.stderr).toContain("expected at most one output directory");

      const unsafe = run("bash", [script, "."], dir);
      expect(unsafe.exitCode).toBe(1);
      expect(unsafe.stderr).toContain("invalid output directory: .");
    });
  });

  it("fails clearly when a required source is missing", async () => {
    await withTempDir(async (dir) => {
      writeFiles(dir, {
        "README.md": "# Home\n\nHello.\n",
      });

      const result = run("bash", [script], dir);
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("missing docs/ directory");
    });
  });
});
