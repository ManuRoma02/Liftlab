import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { isNothingThemeActive, useIsNothingTheme } from "./theme";

describe("Theme System Tests", () => {
  it("uses only the primary default theme", () => {
    assert.strictEqual(isNothingThemeActive(), false);
    assert.strictEqual(useIsNothingTheme(), false);
  });

  it("verifies Nothing OS CSS overrides were completely removed from src/index.css", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    assert.strictEqual(css.includes('[data-theme="nothing"]'), false, "Nothing theme CSS must be removed");
    assert.strictEqual(css.includes("--font-doto"), false, "Doto font token must be removed");
  });
});
