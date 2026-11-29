import { useSyncExternalStore } from "react";

export const NOTHING_TOKENS = {
  black: "#000000",
  surface: "#111111",
  surfaceRaised: "#161616",
  surfaceRecessed: "#080808",
  border: "#262626",
  borderVisible: "#333333",
  textDisplay: "#FFFFFF",
  textPrimary: "#E8E8E8",
  textSecondary: "#999999",
  textDisabled: "#666666",
  accent: "#D71921",
  accentSubtle: "rgba(215, 25, 33, 0.15)",
  success: "#4A9E5C",
  warning: "#D4A843",
  displayFont: "Doto",
  bodyFont: "Space Grotesk",
  labelFont: "Space Mono",
} as const;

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

export function isNothingThemeActive(): boolean {
  if (typeof document === "undefined") return false;
  const root = document.documentElement;
  return root.dataset.theme === "nothing" || root.classList.contains("theme-nothing");
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(() => onStoreChange());
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "class"],
  });
  return () => observer.disconnect();
}

export function useIsNothingTheme(): boolean {
  return useSyncExternalStore(subscribeTheme, isNothingThemeActive, () => false);
}
