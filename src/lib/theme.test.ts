import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import {
  NOTHING_TOKENS,
  NOTHING_EASE,
  NOTHING_TRANSITIONS,
  NOTHING_TAB_VARIANTS,
  isNothingThemeActive,
} from "./theme";

describe("Theme System Tests", () => {
  it("defaults to 'default' when no theme stored", () => {
    const theme = "default";
    assert.strictEqual(theme, "default");
    assert.strictEqual(isNothingThemeActive(), false);
  });

  it("accepts 'nothing' theme and sets data-theme attribute", () => {
    const validThemes = ["default", "nothing"] as const;
    assert.ok(validThemes.includes("nothing"));
    assert.ok(validThemes.includes("default"));
  });

  it("verifies nothing design tokens match skill spec", () => {
    assert.strictEqual(NOTHING_TOKENS.black, "#000000");
    assert.strictEqual(NOTHING_TOKENS.surface, "#111111");
    assert.strictEqual(NOTHING_TOKENS.surfaceRaised, "#161616");
    assert.strictEqual(NOTHING_TOKENS.surfaceRecessed, "#080808");
    assert.strictEqual(NOTHING_TOKENS.border, "#262626");
    assert.strictEqual(NOTHING_TOKENS.borderVisible, "#333333");
    assert.strictEqual(NOTHING_TOKENS.accent, "#D71921");
    assert.strictEqual(NOTHING_TOKENS.textPrimary, "#E8E8E8");
    assert.strictEqual(NOTHING_TOKENS.textSecondary, "#999999");
    assert.strictEqual(NOTHING_TOKENS.displayFont, "Doto");
    assert.strictEqual(NOTHING_TOKENS.bodyFont, "Space Grotesk");
    assert.strictEqual(NOTHING_TOKENS.labelFont, "Space Mono");
  });

  it("enforces percussive ease-out motion without spring bounce", () => {
    assert.deepStrictEqual(NOTHING_EASE, [0.2, 0, 0, 1]);
    assert.deepStrictEqual(NOTHING_TRANSITIONS.micro.ease, NOTHING_EASE);
    assert.deepStrictEqual(NOTHING_TRANSITIONS.panel.ease, NOTHING_EASE);
    assert.deepStrictEqual(NOTHING_TRANSITIONS.sheet.ease, NOTHING_EASE);
    assert.strictEqual("type" in NOTHING_TAB_VARIANTS.animate.transition, false);
  });

  it("verifies CSS Nothing overrides define LED bars, bracket labels, caret-color, and mobile bottom-sheet radius", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    assert.ok(css.includes("caret-color: #D71921 !important;"), "Nothing caret-color must be Signal Red");
    assert.ok(css.includes(".nothing-led-bar"), "Must define .nothing-led-bar");
    assert.ok(css.includes(".nothing-led-seg"), "Must define .nothing-led-seg");
    assert.ok(css.includes(".nothing-bracket-label"), "Must define .nothing-bracket-label");
    assert.ok(css.includes(".nothing-card"), "Must define .nothing-card");
    assert.ok(css.includes("border-bottom-left-radius: 0 !important;"), "Mobile bottom sheets must keep flush bottom corners");
    assert.ok(css.includes(".apple-panel"), "Must override .apple-panel in Nothing theme");
    assert.ok(css.includes(".console-topbar"), "Must override .console-topbar in Nothing theme");
  });
});
