import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useMotionValue, useTransform, animate } from "motion/react";
import { triggerHaptic } from "../../lib/haptics";
import { rubberBandOffset } from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";

export interface FoodLabPagerProps {
  activeIndex: number;
  onIndexChange: (nextIndex: number) => void;
  pages: React.ReactNode[];
  pageKeys: readonly string[];
  enabled?: boolean;
  /** True when the user prefers a flat monochrome look (scale=1, deeper alpha fade). */
  flatMonochrome?: boolean;
}

const FOODLAB_SPRING = {
  type: "spring" as const,
  stiffness: 650,
  damping: 44,
};

interface PagerSlideProps {
  children: React.ReactNode;
  position: -1 | 0 | 1;
  dragX: ReturnType<typeof useMotionValue<number>>;
  width: number;
  reduce: boolean;
  flatMonochrome: boolean;
  isHidden?: boolean;
}

const PagerSlide = React.memo(function PagerSlide({
  children,
  position,
  dragX,
  width,
  reduce,
  flatMonochrome,
  isHidden = false,
}: PagerSlideProps) {
  const safeWidth = Math.max(width, 1);

  const x = useTransform(dragX, (d) => position * safeWidth + d);
  const scale = useTransform(dragX, (d) => {
    if (reduce || flatMonochrome) return 1;
    const pageOffset = (position * safeWidth + d) / safeWidth;
    const clamped = Math.min(1, Math.abs(pageOffset));
    return 1 - clamped * 0.03; // 1.00 -> 0.97
  });
  const opacity = useTransform(dragX, (d) => {
    if (reduce) return position === 0 ? 1 : 0;
    const pageOffset = (position * safeWidth + d) / safeWidth;
    const clamped = Math.min(1, Math.abs(pageOffset));
    return flatMonochrome ? 1 - clamped * 0.25 : 1 - clamped * 0.15; // 1.00 -> 0.85
  });

  if (isHidden) {
    return (
      <div style={{ display: "none" }} aria-hidden="true">
        {children}
      </div>
    );
  }

  return (
    <motion.div
      style={
        reduce
          ? {
              position: position === 0 ? "relative" : "absolute",
              top: 0,
              left: 0,
              width: "100%",
              maxHeight: position === 0 ? undefined : "100dvh",
              overflow: position === 0 ? undefined : "hidden",
              opacity: position === 0 ? 1 : 0,
              pointerEvents: position === 0 ? "auto" : "none",
            }
          : {
              position: position === 0 ? "relative" : "absolute",
              top: 0,
              left: 0,
              width: "100%",
              maxHeight: position === 0 ? undefined : "100dvh",
              overflow: position === 0 ? undefined : "hidden",
              x,
              scale,
              opacity,
              transformOrigin: "center top",
              pointerEvents: position === 0 ? "auto" : "none",
            }
      }
      aria-hidden={position !== 0}
    >
      {children}
    </motion.div>
  );
});

/**
 * FoodLab-pattern horizontal pager with:
 * - Pre-mounted adjacent pages (`beyondViewportPageCount = 1`) for live 1:1 preview during drag.
 * - GPU-only depth interpolation (`scale: 1.00 -> 0.97`, `opacity: 1.00 -> 0.85`) driven by `useMotionValue` (zero React re-renders during drag).
 * - Responsive spring release (`stiffness: 650, damping: 44`) + selection haptic on settled page change.
 * - Conflict protection for nested horizontal scrollers, sliders, inputs, and drag handles.
 * - Exact `prefers-reduced-motion` instant switch support.
 */
export function FoodLabPager({
  activeIndex,
  onIndexChange,
  pages,
  pageKeys,
  enabled = true,
  flatMonochrome = false,
}: FoodLabPagerProps) {
  const { reduce } = useLiftMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const dragX = useMotionValue(0);
  const animRef = useRef<ReturnType<typeof animate> | null>(null);

  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 390,
  );
  const [visitedIndices, setVisitedIndices] = useState<Set<number>>(
    () => new Set([activeIndex]),
  );

  const prevIndexRef = useRef(activeIndex);
  const isSwipingCommitRef = useRef(false);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchLastXRef = useRef(0);
  const touchLastTimeRef = useRef(0);
  const dragVelocityRef = useRef(0);
  const axisLockedRef = useRef<"none" | "x" | "y">("none");
  const isDraggingRef = useRef(false);

  // Measure viewport width for pixel-accurate adjacent placement
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setContainerWidth(w);
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure, { passive: true });
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Pre-mount active + immediate neighbors (`beyondViewportPageCount = 1`)
  useEffect(() => {
    setVisitedIndices((prev) => {
      const next = new Set(prev);
      next.add(activeIndex);
      if (activeIndex - 1 >= 0) next.add(activeIndex - 1);
      if (activeIndex + 1 < pages.length) next.add(activeIndex + 1);
      if (next.size === prev.size) return prev;
      return next;
    });
  }, [activeIndex, pages.length]);

  // Animate tab-button / external index changes smoothly from the incoming side
  useEffect(() => {
    const prevIdx = prevIndexRef.current;
    if (prevIdx === activeIndex) return;
    prevIndexRef.current = activeIndex;

    if (isSwipingCommitRef.current) {
      isSwipingCommitRef.current = false;
      triggerHaptic("selection");
      return;
    }

    animRef.current?.stop();
    if (reduce) {
      dragX.set(0);
      return;
    }

    const dir = activeIndex > prevIdx ? 1 : -1;
    const w = containerWidth || (typeof window !== "undefined" ? window.innerWidth : 390);
    // Start slightly offset in the travel direction so adjacent screen visibly glides in
    dragX.set(dir * Math.min(w * 0.35, 160));
    animRef.current = animate(dragX, 0, {
      ...FOODLAB_SPRING,
      onComplete: () => {
        animRef.current = null;
      },
    });
  }, [activeIndex, containerWidth, dragX, reduce]);

  useEffect(() => {
    return () => {
      animRef.current?.stop();
    };
  }, []);

  const canIgnoreTarget = (target: EventTarget | null): boolean => {
    const el = target as HTMLElement | null;
    if (!el || typeof el.closest !== "function") return false;
    return Boolean(
      el.closest(
        "input, textarea, select, [data-no-swipe], [data-dragging='true'], .overflow-x-auto, canvas, [role='slider'], [aria-grabbed='true']",
      ),
    );
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!enabled || e.touches.length !== 1) return;
    if (canIgnoreTarget(e.target)) {
      touchStartXRef.current = null;
      return;
    }
    animRef.current?.stop();
    animRef.current = null;
    const x = e.touches[0].clientX;
    const y = e.touches[0].clientY;
    touchStartXRef.current = x;
    touchStartYRef.current = y;
    touchLastXRef.current = x;
    touchLastTimeRef.current = performance.now();
    dragVelocityRef.current = 0;
    axisLockedRef.current = "none";
    isDraggingRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!enabled || touchStartXRef.current === null || touchStartYRef.current === null) return;
    if (e.touches.length !== 1) return;

    const x = e.touches[0].clientX;
    const y = e.touches[0].clientY;
    const dx = x - touchStartXRef.current;
    const dy = y - touchStartYRef.current;

    if (axisLockedRef.current === "none") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      axisLockedRef.current = Math.abs(dx) > Math.abs(dy) * 1.15 ? "x" : "y";
    }

    if (axisLockedRef.current !== "x") return;

    isDraggingRef.current = true;
    const now = performance.now();
    const dt = now - touchLastTimeRef.current;
    if (dt > 0) {
      const instVel = ((x - touchLastXRef.current) / dt) * 1000;
      dragVelocityRef.current = dragVelocityRef.current * 0.4 + instVel * 0.6;
      touchLastXRef.current = x;
      touchLastTimeRef.current = now;
    }

    if (reduce) return;

    const atStart = activeIndex === 0 && dx > 0;
    const atEnd = activeIndex === pages.length - 1 && dx < 0;
    if (atStart) {
      dragX.set(rubberBandOffset(dx));
    } else if (atEnd) {
      dragX.set(-rubberBandOffset(Math.abs(dx)));
    } else {
      dragX.set(dx);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || axisLockedRef.current !== "x") {
      touchStartXRef.current = null;
      touchStartYRef.current = null;
      axisLockedRef.current = "none";
      isDraggingRef.current = false;
      return;
    }

    const dx = e.changedTouches[0].clientX - touchStartXRef.current;
    const vx = dragVelocityRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    axisLockedRef.current = "none";
    isDraggingRef.current = false;

    const w = containerWidth || (typeof window !== "undefined" ? window.innerWidth : 390);
    const thresholdPx = Math.min(w * 0.24, 96);
    const thresholdVel = 360;

    let targetIndex = activeIndex;
    if ((dx < -thresholdPx || vx < -thresholdVel) && activeIndex < pages.length - 1) {
      targetIndex = activeIndex + 1;
    } else if ((dx > thresholdPx || vx > thresholdVel) && activeIndex > 0) {
      targetIndex = activeIndex - 1;
    }

    if (reduce) {
      dragX.set(0);
      if (targetIndex !== activeIndex) {
        isSwipingCommitRef.current = true;
        onIndexChange(targetIndex);
      }
      return;
    }

    if (targetIndex !== activeIndex) {
      const dir = targetIndex > activeIndex ? 1 : -1;
      // Smoothly finish sliding to the target edge, then swap activeIndex seamlessly at x=0
      animRef.current = animate(dragX, -dir * w, {
        ...FOODLAB_SPRING,
        velocity: vx,
        onComplete: () => {
          animRef.current = null;
          isSwipingCommitRef.current = true;
          onIndexChange(targetIndex);
          dragX.set(0);
        },
      });
    } else {
      animRef.current = animate(dragX, 0, {
        ...FOODLAB_SPRING,
        velocity: vx,
        onComplete: () => {
          animRef.current = null;
        },
      });
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-x-clip touch-pan-y"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {pages.map((page, idx) => {
        const delta = idx - activeIndex;
        const isAdjacentOrActive = delta === -1 || delta === 0 || delta === 1;
        const isMounted = isAdjacentOrActive || visitedIndices.has(idx);
        if (!isMounted) return null;

        const position: -1 | 0 | 1 = delta <= -1 ? -1 : delta >= 1 ? 1 : 0;

        return (
          <PagerSlide
            key={pageKeys[idx]}
            position={position}
            dragX={dragX}
            width={containerWidth}
            reduce={reduce}
            flatMonochrome={flatMonochrome}
            isHidden={!isAdjacentOrActive}
          >
            {page}
          </PagerSlide>
        );
      })}
    </div>
  );
}
