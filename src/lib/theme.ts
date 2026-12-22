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

export type AppTheme = "default" | "nothing";

let themeSwitchToken = 0;
let themeSwitchRaf1: number | null = null;
let themeSwitchRaf2: number | null = null;

export function applyTheme(theme: AppTheme, options?: { skipTransitionSuppression?: boolean }): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (!root) return;
  const suppressTransitions = !options?.skipTransitionSuppression;
  if (suppressTransitions) {
    themeSwitchToken += 1;
    if (typeof cancelAnimationFrame === "function") {
      if (themeSwitchRaf1 !== null) {
        cancelAnimationFrame(themeSwitchRaf1);
        themeSwitchRaf1 = null;
      }
      if (themeSwitchRaf2 !== null) {
        cancelAnimationFrame(themeSwitchRaf2);
        themeSwitchRaf2 = null;
      }
    }
    root.classList?.add("theme-switching");
  }
  if (theme === "nothing") {
    root.setAttribute?.("data-theme", "nothing");
    root.classList?.add("theme-nothing");
    if (root.style) root.style.backgroundColor = "#000000";
  } else {
    root.setAttribute?.("data-theme", "default");
    root.classList?.remove("theme-nothing");
    if (root.style) root.style.backgroundColor = "#05090d";
  }
  const metaTheme = typeof document.querySelector === "function"
    ? document.querySelector('meta[name="theme-color"]')
    : null;
  if (metaTheme) {
    metaTheme.setAttribute("content", theme === "nothing" ? "#000000" : "#05090d");
  }
  if (suppressTransitions && typeof requestAnimationFrame === "function") {
    const token = themeSwitchToken;
    themeSwitchRaf1 = requestAnimationFrame(() => {
      themeSwitchRaf1 = null;
      if (token !== themeSwitchToken) return;
      themeSwitchRaf2 = requestAnimationFrame(() => {
        themeSwitchRaf2 = null;
        if (token !== themeSwitchToken) return;
        root.classList?.remove("theme-switching");
      });
    });
  }
}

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

const OPTIONAL_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Doto:wght@400..900&family=Space+Grotesk:wght@300..700&family=Space+Mono:ital,wght@0,400;0,700;1,400;1,700&display=swap";

/** Dynamically injects optional Google Fonts only after explicit user consent. */
export function loadOptionalGoogleFonts(): void {
  if (typeof document === "undefined") return;
  if (document.getElementById("liftlab-optional-fonts")) return;
  const link = document.createElement("link");
  link.id = "liftlab-optional-fonts";
  link.rel = "stylesheet";
  link.href = OPTIONAL_FONTS_HREF;
  document.head.appendChild(link);
}
