// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { repoRoot, run, withTempDir, writeFiles } from "./helpers.ts";

const script = join(repoRoot, "scripts/docs-check-links.sh");

function makeSite(dir) {
  writeFiles(dir, {
    "astro.config.mjs": [
      "export default {",
      "  base: '/shared-dev-tooling/',",
      "};",
      "",
    ].join("\n"),
  });
}

describe("scripts/docs-check-links.sh", () => {
  it("accepts valid relative, absolute, directory, and srcset links", async () => {
    await withTempDir(async (dir) => {
      makeSite(dir);
      writeFiles(dir, {
        "site/index.html": `
          <a href="./guide/">Guide</a>
          <a href="/shared-dev-tooling/assets/app.css">CSS</a>
          <a href="/shared-dev-tooling/">Home</a>
          <a href="https://example.com/">External</a>
          <a href="mailto:test@example.com">Mail</a>
          <a href="#top">Top</a>
          <img src="/shared-dev-tooling/assets/logo.svg"
               srcset="/shared-dev-tooling/assets/logo.svg 1x, /shared-dev-tooling/assets/logo@2x.svg 2x">
          <a href="./page">Page</a>
        `,
        "site/guide/index.html": `<a href="../">Home</a><a href="./">Self</a>`,
        "site/assets/app.css": "",
        "site/assets/logo.svg": "",
        "site/assets/logo@2x.svg": "",
        "site/page.html": "",
      });

      const result = run("bash", [script, "site"], dir);
      expect(result.stderr).toBe("");
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain(`all internal links resolve in site/`);
    });
  });

  it("rejects broken relative and absolute links", async () => {
    await withTempDir(async (dir) => {
      makeSite(dir);
      writeFiles(dir, {
        "dist/index.html": `
          <a href="./missing/">Missing</a>
          <img src="/shared-dev-tooling/assets/nope.png">
        `,
      });

      const result = run("bash", [script, "dist"], dir);
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("broken: index.html -> ./missing/");
      expect(result.stderr).toContain(
        "broken: index.html -> /shared-dev-tooling/assets/nope.png",
      );
    });
  });

  it("rejects a directory route without index.html", async () => {
    await withTempDir(async (dir) => {
      makeSite(dir);
      writeFiles(dir, {
        "dist/index.html": `<a href="./empty/">Empty</a>`,
      });
      mkdirSync(join(dir, "dist/empty"), { recursive: true });

      const result = run("bash", [script, "dist"], dir);
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("broken: index.html -> ./empty/");
    });
  });

  it("fails with a clear message when the dist directory is missing", async () => {
    await withTempDir(async (dir) => {
      makeSite(dir);
      const result = run("bash", [script, "dist"], dir);
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("missing dist/ directory");
    });
  });

  it("prints help and rejects invalid arguments", async () => {
    await withTempDir(async (dir) => {
      makeSite(dir);

      const help = run("bash", [script, "--help"], dir);
      expect(help.exitCode).toBe(0);
      expect(help.stdout).toContain(
        "Usage: scripts/docs-check-links.sh [DIST_DIR]",
      );

      const unknown = run("bash", [script, "--nope"], dir);
      expect(unknown.exitCode).toBe(1);
      expect(unknown.stderr).toContain("unknown option: --nope");

      const extra = run("bash", [script, "a", "b"], dir);
      expect(extra.exitCode).toBe(1);
      expect(extra.stderr).toContain("expected at most one dist directory");

      const empty = run("bash", [script, ""], dir);
      expect(empty.exitCode).toBe(1);
      expect(empty.stderr).toContain("invalid dist directory: <empty>");
    });
  });
});
