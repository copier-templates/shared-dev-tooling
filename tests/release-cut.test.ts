// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { join } from "node:path";
import { repoRoot, run, withTempDir, writeFiles } from "./helpers.ts";

const script = join(repoRoot, "tasks/release/cut.sh");

function callCutFunction(args, cwd = repoRoot) {
  return run(
    "bash",
    ["-c", 'source "$1"; shift; "$@"', "bash", script, ...args],
    cwd,
  );
}

describe("tasks/release/cut.sh", () => {
  it("validates semver versions", () => {
    expect(callCutFunction(["valid_version", "1.2.3"]).exitCode).toBe(0);
    expect(callCutFunction(["valid_version", "0.0.0"]).exitCode).toBe(0);
    expect(callCutFunction(["valid_version", "v1.2.3"]).exitCode).not.toBe(0);
    expect(callCutFunction(["valid_version", "1.2"]).exitCode).not.toBe(0);
  });

  it("bumps patch, minor, and major versions", () => {
    expect(callCutFunction(["bump_version", "1.2.3", "patch"]).stdout).toBe(
      "1.2.4\n",
    );
    expect(callCutFunction(["bump_version", "1.2.3", "minor"]).stdout).toBe(
      "1.3.0\n",
    );
    expect(callCutFunction(["bump_version", "1.2.3", "major"]).stdout).toBe(
      "2.0.0\n",
    );
    expect(callCutFunction(["bump_version", "0.0.0", "patch"]).stdout).toBe(
      "0.0.1\n",
    );
  });

  it("rejects invalid base versions and bump kinds", () => {
    expect(callCutFunction(["bump_version", "v1.2.3", "patch"]).exitCode).not.toBe(
      0,
    );
    expect(callCutFunction(["bump_version", "1.2.3", "minorish"]).exitCode).not.toBe(
      0,
    );
  });

  it("extracts only the requested release section from CHANGELOG.md", async () => {
    await withTempDir(async (dir) => {
      writeFiles(dir, {
        "CHANGELOG.md": [
          "# Changelog",
          "",
          "## [1.2.0] - 2026-01-02",
          "- Added feature",
          "### Fixed",
          "- Fixed bug",
          "",
          "## [1.1.0] - 2025-12-01",
          "- Old entry",
          "",
        ].join("\n"),
      });

      const current = callCutFunction(
        ["extract_release_notes", "1.2.0", "CHANGELOG.md"],
        dir,
      );
      expect(current.exitCode).toBe(0);
      expect(current.stdout.trim()).toBe(
        ["- Added feature", "### Fixed", "- Fixed bug"].join("\n"),
      );

      const missing = callCutFunction(
        ["extract_release_notes", "9.9.9", "CHANGELOG.md"],
        dir,
      );
      expect(missing.exitCode).toBe(0);
      expect(missing.stdout.trim()).toBe("");
    });
  });
});
