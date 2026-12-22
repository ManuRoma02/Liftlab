/**
 * Single-theme module — LiftLab now uses exclusively the primary dark theme.
 * Legacy exports are kept as lightweight constants/no-ops so callers stay clean.
 */

export type AppTheme = "default";

export const NOTHING_EASE = [0.2, 0, 0, 1] as const;

export const NOTHING_TRANSITIONS = {
  micro: { duration: 0.12, ease: NOTHING_EASE },
  panel: { duration: 0.16, ease: NOTHING_EASE },
  sheet: { duration: 0.2, ease: NOTHING_EASE },
} as const;

export const NOTHING_TAB_VARIANTS = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: 0.14, ease: NOTHING_EASE },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.08, ease: NOTHING_EASE },
  },
};

export function applyTheme(_theme?: string, _options?: { skipTransitionSuppression?: boolean }): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (!root) return;
  root.setAttribute?.("data-theme", "default");
  root.classList?.remove("theme-nothing");
  if (root.style) root.style.backgroundColor = "#05090d";
  const metaTheme = typeof document.querySelector === "function"
    ? document.querySelector('meta[name="theme-color"]')
    : null;
  if (metaTheme) {
    metaTheme.setAttribute("content", "#05090d");
  }
}

export function isNothingThemeActive(): boolean {
  return false;
}

export function useIsNothingTheme(): boolean {
  return false;
}

export function loadOptionalGoogleFonts(): void {
  // Removed secondary theme fonts (Doto, Space Grotesk, Space Mono) — zero external font downloads.
}
