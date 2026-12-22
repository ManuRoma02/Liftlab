/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Standardized Apple iOS Spring Configurations.
 * Grounded in Apple HIG and WWDC Designing Fluid Interfaces guidelines:
 * - Critically damped (damping 1.0) eliminates distracting visual oscillations
 * - Bounce is reserved strictly for momentum-driven physical releases (sheets, flicks)
 */
export const APPLE_SPRINGS = {
  /**
   * Critically damped default: damping: 1.0, duration 0.20s, bounce 0 (zero overshoot).
   * Used for layout transitions, modal reveals, and cards.
   */
  criticallyDamped: {
    type: "spring" as const,
    duration: 0.20,
    bounce: 0,
  },
  /**
   * Sheet drag and dismiss: duration 0.22s, bounce 0.05.
   * Used for iOS bottom sheets, slide-overs, and drag-to-dismiss gestures.
   */
  sheet: {
    type: "spring" as const,
    duration: 0.22,
    bounce: 0.05,
  },
  /**
   * Snappy micro-interaction: damping: 1.0, duration 0.14s, bounce 0.
   * Used for toggles, steppers, segmented controls, and button presses.
   */
  snappy: {
    type: "spring" as const,
    duration: 0.14,
    bounce: 0,
  },
  /**
   * Bouncy celebration / badge reveal: duration 0.25s, bounce 0.16.
   * Used for trophies, achievement badges, and celebratory reveals.
   */
  bouncy: {
    type: "spring" as const,
    duration: 0.25,
    bounce: 0.16,
  },
} as const;

export type AppleSpringKey = keyof typeof APPLE_SPRINGS;

// Ergonomic named aliases
export const appleSpringDefault = APPLE_SPRINGS.criticallyDamped;
export const appleSpringSheet = APPLE_SPRINGS.sheet;
export const appleSpringSnappy = APPLE_SPRINGS.snappy;
export const appleSpringBouncy = APPLE_SPRINGS.bouncy;

/**
 * Cartoon & Juicy Spring Configurations.
 * Grounded in Emil Kowalski's micro-interaction physics + cartoon squash & stretch:
 * - High kinetic response on tap
 * - Organic bouncy overshoot on completion, rewards, and transitions
 * - Never scale from 0 (always 0.88-0.95 to 1)
 */
export const CARTOON_SPRINGS = {
  /**
   * Juicy Cartoon Bounce (playful, tactile, elastic).
   */
  bouncy: {
    type: "spring" as const,
    stiffness: 420,
    damping: 14,
    mass: 0.7,
  },
  /**
   * Snappy Pop (instant feedback on buttons and toggles).
   */
  pop: {
    type: "spring" as const,
    stiffness: 520,
    damping: 16,
    mass: 0.5,
  },
  /**
   * Cartoon Wobble (fun playful celebration on trophies and achievements).
   */
  wobble: {
    type: "spring" as const,
    stiffness: 320,
    damping: 11,
    mass: 0.8,
  },
  /**
   * Smooth Liquid View Transition (for tabs, sheets, and dialogs).
   */
  liquid: {
    type: "spring" as const,
    stiffness: 350,
    damping: 24,
    mass: 0.75,
  },
} as const;

export const cartoonSpringBouncy = CARTOON_SPRINGS.bouncy;
export const cartoonSpringPop = CARTOON_SPRINGS.pop;
export const cartoonSpringWobble = CARTOON_SPRINGS.wobble;
export const cartoonSpringLiquid = CARTOON_SPRINGS.liquid;

/**
 * Cartoon Keyframe Transition Curves.
 * Tuned for multi-step keyframe sequences (e.g. scale [1, 1.25, 0.92, 1.05, 1])
 * where Framer Motion requires explicit duration and easing curves.
 * Uses elastic overshoots (cubic-bezier) so animations remain clearly perceptible
 * and juicy to the human eye without feeling sluggish or jittery.
 */
export const CARTOON_KEYFRAMES = {
  /**
   * Elastic snap for checkmarks, badges, and toggle pops (200ms).
   */
  pop: {
    duration: 0.20,
    ease: [0.34, 1.56, 0.64, 1] as const,
  },
  /**
   * Full elastic bounce for completed set buttons and celebrate events (240ms).
   */
  elastic: {
    duration: 0.24,
    ease: [0.34, 1.6, 0.64, 1] as const,
  },
  /**
   * Playful cartoon wobble for stars, favorites, and trophies (240ms).
   */
  wobble: {
    duration: 0.24,
    ease: [0.34, 1.45, 0.64, 1] as const,
  },
  /**
   * Expanding celebration ripple ring (250ms).
   */
  ripple: {
    duration: 0.25,
    ease: "easeOut" as const,
  },
} as const;

/**
 * Micro-Interaction Gestures
 */
export const cartoonTapButton = {
  scale: 0.97,
  transition: { duration: 0.15, ease: "easeOut" as const },
};

export const cartoonTapCard = {
  scale: 0.97,
  transition: { duration: 0.15, ease: "easeOut" as const },
};

export const cartoonHoverButton = {
  scale: 1.02,
  transition: { duration: 0.15, ease: "easeOut" as const },
};

/**
 * Cartoon View & Modal Transition Variants
 */
export const cartoonPopInVariants = {
  initial: { opacity: 0, scale: 0.9, y: 12 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.92, y: -8 },
  transition: CARTOON_SPRINGS.bouncy,
};

export const appleTabVariants = {
  initial: { opacity: 0.88 },
  animate: {
    opacity: 1,
    transition: { duration: 0.10, ease: "easeOut" },
  },
  exit: {
    opacity: 0.88,
    transition: { duration: 0.08, ease: "easeOut" },
  },
};

export const directionalTabVariants = {
  initial: (direction = 0) => ({
    opacity: 0,
    x: direction > 0 ? 12 : direction < 0 ? -12 : 0,
  }),
  animate: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.10,
      ease: [0.25, 1, 0.5, 1],
    },
  },
  exit: (direction = 0) => ({
    opacity: 0,
    x: direction > 0 ? -12 : direction < 0 ? 12 : 0,
    transition: {
      duration: 0.06,
      ease: [0.25, 1, 0.5, 1],
    },
  }),
};

export const cartoonTabVariants = directionalTabVariants;

/** Press feedback. 100ms strong ease-out. Scale target is 0.97. */
export const pressTransition = {
  duration: 0.10,
  ease: [0.23, 1, 0.32, 1] as const,
};

/** Reduced motion: opacity only, no travel. */
export const reducedFade = {
  duration: 0.12,
  ease: [0.23, 1, 0.32, 1] as const,
};

export const reducedTabVariants = {
  initial: { opacity: 0.88 },
  animate: {
    opacity: 1,
    transition: reducedFade,
  },
  exit: {
    opacity: 0.88,
    transition: reducedFade,
  },
};

/**
 * Unified UI/Motion Craft Primitives (Pillars 5 & 6)
 */
export const MODAL_EASE = [0.32, 0.72, 0, 1] as const;

export const MODAL_TRANSITION = {
  duration: 0.25,
  ease: MODAL_EASE,
} as const;

export const MODAL_SCALE_VARIANTS = {
  initial: { opacity: 0, scale: 0.97 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.97 },
};

export const STEPPER_EASE = [0.77, 0, 0.175, 1] as const;

export const STEPPER_TRANSITION = {
  duration: 0.35,
  ease: STEPPER_EASE,
} as const;

export const STEPPER_SLIDE_VARIANTS = {
  initial: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? "100%" : "-100%",
  }),
  animate: {
    opacity: 1,
    x: "0%",
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? "-100%" : "100%",
  }),
};

export const ERROR_SHAKE_X = [0, -10, 10, -6, 6, -3, 0];

export const ERROR_SHAKE_TRANSITION = {
  duration: 0.36,
  ease: "easeOut" as const,
} as const;

export const PRESS_TAP = {
  scale: 0.97,
  transition: { duration: 0.15, ease: "easeOut" as const },
};

export function rubberBandOffset(pull: number): number {
  const over = Math.max(0, pull - 12);
  if (over <= 0) return 0;
  return 64 * (over / (over + 150));
}

/**
 * Geometry-Matched Curtain Motion & Swipe-to-Dismiss Primitives.
 * - Bottom-anchored (dir = 1): bottom -> top open, top -> bottom close, swipe down to dismiss.
 * - Top-anchored / dropdown (dir = -1): top -> bottom open, bottom -> top close, swipe up to dismiss.
 */
export type CurtainDirection = 1 | -1;

export const CURTAIN_EASE = [0.32, 0.72, 0, 1] as const;

export const CURTAIN_TRANSITION = {
  duration: 0.25,
  ease: CURTAIN_EASE,
} as const;

export function getCurtainVariants(dir: CurtainDirection) {
  const offset = dir === 1 ? "100%" : "-100%";
  return {
    initial: { y: offset, opacity: 0.96 },
    animate: { y: 0, opacity: 1 },
    exit: { y: offset, opacity: 0.96 },
  };
}

export function getCurtainDragElastic(dir: CurtainDirection) {
  return dir === 1 ? { top: 0.05, bottom: 0.6 } : { top: 0.6, bottom: 0.05 };
}

export function shouldDismissCurtain(
  dir: CurtainDirection,
  offsetY: number,
  velocityY: number,
  thresholdPx = 72,
  thresholdVelocity = 400,
): boolean {
  return offsetY * dir > thresholdPx || velocityY * dir > thresholdVelocity;
}


