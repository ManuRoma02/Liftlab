/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useCallback, useEffect, useMemo, type CSSProperties, type TouchEvent } from "react";
import { animate } from "motion/react";
import { triggerHaptic } from "./haptics";

const EMPTY_SWIPE_STYLE: CSSProperties = {};

export interface AndroidSwipeBackOptions {
  onDismiss: () => void;
  enabled?: boolean;
  threshold?: number;
  edgeOnly?: boolean;
  edgeWidth?: number;
}

export function useAndroidSwipeBack({
  onDismiss,
  enabled = true,
  threshold = 72,
  edgeOnly = true,
  edgeWidth = 48,
}: AndroidSwipeBackOptions) {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [isSnappingBack, setIsSnappingBack] = useState(false);

  const [releaseMs, setReleaseMs] = useState(165);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const isHorizontalSwipeRef = useRef(false);
  const dragXRef = useRef(0);
  const isDismissingRef = useRef(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapBackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const springAnimRef = useRef<{ stop: () => void } | null>(null);
  const isMountedRef = useRef(true);
  const onDismissRef = useRef(onDismiss);

  const clearTimers = useCallback(() => {
    if (springAnimRef.current !== null) {
      springAnimRef.current.stop();
      springAnimRef.current = null;
    }
    if (dismissTimerRef.current !== null) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (snapBackTimerRef.current !== null) {
      clearTimeout(snapBackTimerRef.current);
      snapBackTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!enabled) {
      clearTimers();
      startXRef.current = null;
      startYRef.current = null;
      isHorizontalSwipeRef.current = false;
      isDismissingRef.current = false;
      dragXRef.current = 0;
      setIsDismissing(false);
      setIsDragging(false);
      setIsSnappingBack(false);
      setDragX(0);
    }
  }, [enabled, clearTimers]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearTimers();
    };
  }, [clearTimers]);

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      if (!enabled || isDismissingRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0];

      // If edgeOnly, check that touch started near left edge
      if (edgeOnly && touch.clientX > edgeWidth) {
        startXRef.current = null;
        startYRef.current = null;
        return;
      }

      // Check if user is interacting with form controls or no-swipe areas
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          "input, textarea, select, [role='slider'], [contenteditable]:not([contenteditable='false'])"
        )
      ) {
        return;
      }
      if (
        !edgeOnly &&
        target?.closest("[data-no-swipe], .overflow-x-auto, canvas, button")
      ) {
        return;
      }

      if (springAnimRef.current !== null) {
        springAnimRef.current.stop();
        springAnimRef.current = null;
        setIsSnappingBack(false);
      }
      if (snapBackTimerRef.current !== null) {
        clearTimeout(snapBackTimerRef.current);
        snapBackTimerRef.current = null;
        setIsSnappingBack(false);
      }

      startXRef.current = touch.clientX;
      startYRef.current = touch.clientY;
      startTimeRef.current = Date.now();
      isHorizontalSwipeRef.current = false;
    },
    [enabled, edgeOnly, edgeWidth]
  );

  const onTouchMove = useCallback(
    (e: TouchEvent) => {
      if (startXRef.current === null || startYRef.current === null || isDismissingRef.current) return;
      if (e.touches.length !== 1) return;

      const touch = e.touches[0];
      const deltaX = touch.clientX - startXRef.current;
      const deltaY = Math.abs(touch.clientY - startYRef.current);

      // Abort immediately on vertical scroll dominance before any horizontal state updates
      if (!isHorizontalSwipeRef.current) {
        if (deltaY > 10 && deltaY >= deltaX) {
          startXRef.current = null;
          startYRef.current = null;
          return;
        }
        if (deltaX > 8 && deltaX > deltaY * 1.2) {
          isHorizontalSwipeRef.current = true;
          setIsDragging(true);
        } else {
          return;
        }
      }

      // Only allow dragging to the right (deltaX > 0)
      if (deltaX <= 0) {
        if (dragXRef.current > 0) {
          dragXRef.current = 0;
          setDragX(0);
        }
        return;
      }

      // Apply smooth asymptotic rubber-band resistance past 200px (no deadzone plateau); skip sub-pixel jitter
      const resistance =
        deltaX > 200
          ? 200 + 64 * ((deltaX - 200) / (deltaX - 200 + 150))
          : deltaX;
      const next = Math.round(Math.max(0, resistance));
      if (Math.abs(next - dragXRef.current) < 1) return;
      dragXRef.current = next;
      setDragX(next);
    },
    []
  );

  const triggerSnapBack = useCallback((velocityPxSec = 0) => {
    if (dragXRef.current <= 0) return;
    if (springAnimRef.current !== null) {
      springAnimRef.current.stop();
      springAnimRef.current = null;
    }
    if (snapBackTimerRef.current !== null) {
      clearTimeout(snapBackTimerRef.current);
      snapBackTimerRef.current = null;
    }
    setIsSnappingBack(true);
    setReleaseMs(0);
    let completed = false;
    const anim = animate(dragXRef.current, 0, {
      type: "spring",
      duration: 0.45,
      bounce: 0,
      velocity: velocityPxSec,
      onUpdate: (latest) => {
        if (!isMountedRef.current) return;
        const clamped = Math.max(0, Math.round(latest));
        if (clamped === dragXRef.current) return;
        dragXRef.current = clamped;
        setDragX(clamped);
      },
      onComplete: () => {
        completed = true;
        springAnimRef.current = null;
        if (!isMountedRef.current) return;
        dragXRef.current = 0;
        setDragX(0);
        setIsSnappingBack(false);
      },
    });
    if (!completed) {
      springAnimRef.current = anim;
    }
  }, []);

  const onTouchEnd = useCallback(
    (e: TouchEvent) => {
      if (startXRef.current === null || isDismissingRef.current) return;

      const touch = e.changedTouches[0];
      if (!touch) {
        startXRef.current = null;
        startYRef.current = null;
        if (isHorizontalSwipeRef.current) {
          setIsDragging(false);
        }
        isHorizontalSwipeRef.current = false;
        triggerSnapBack();
        return;
      }
      const deltaX = touch.clientX - startXRef.current;
      const deltaTime = Math.max(1, Date.now() - startTimeRef.current);
      const velocityX = (deltaX / deltaTime) * 1000; // px/sec

      startXRef.current = null;
      startYRef.current = null;
      if (isHorizontalSwipeRef.current) {
        setIsDragging(false);
      }

      if (isHorizontalSwipeRef.current && (deltaX >= threshold || velocityX >= 350)) {
        // Trigger velocity-inheriting spring dismiss animation
        clearTimers();
        setIsSnappingBack(false);
        isDismissingRef.current = true;
        setIsDismissing(true);
        const exitTarget = typeof window !== "undefined" ? window.innerWidth : 600;
        setReleaseMs(0);
        triggerHaptic("light");
        let completed = false;
        const anim = animate(dragXRef.current, exitTarget, {
          type: "spring",
          duration: 0.36,
          bounce: 0,
          velocity: Math.max(velocityX, 450),
          onUpdate: (latest) => {
            if (!isMountedRef.current) return;
            const clamped = Math.min(exitTarget, Math.max(0, Math.round(latest)));
            if (clamped === dragXRef.current) return;
            dragXRef.current = clamped;
            setDragX(clamped);
          },
          onComplete: () => {
            completed = true;
            springAnimRef.current = null;
            isDismissingRef.current = false;
            if (!isMountedRef.current) return;
            onDismissRef.current();
            if (!isMountedRef.current) return;
            setIsDismissing(false);
            dragXRef.current = 0;
            setDragX(0);
          },
        });
        if (!completed) {
          springAnimRef.current = anim;
        }
      } else {
        triggerSnapBack(velocityX);
      }
      isHorizontalSwipeRef.current = false;
    },
    [clearTimers, threshold, triggerSnapBack]
  );

  const onTouchCancel = useCallback(() => {
    startXRef.current = null;
    startYRef.current = null;
    if (isHorizontalSwipeRef.current) {
      setIsDragging(false);
    }
    isHorizontalSwipeRef.current = false;
    triggerSnapBack();
  }, [triggerSnapBack]);

  // Opacity of backdrop scrim fading as window is dragged away
  const scrimOpacity = dragX > 0 ? Math.max(0, 1 - (dragX / 300) * 0.7) : 1;

  // Return strictly `{}` at rest so App.tsx subviews and Framer Motion modals keep full transform ownership
  const swipeStyle = useMemo<CSSProperties>(() => {
    if (dragX === 0 && !isSnappingBack && !isDismissing) {
      return EMPTY_SWIPE_STYLE;
    }
    const style: CSSProperties = {
      willChange: "transform",
    };
    if (dragX > 0) {
      style.transform = `translateX(${dragX}px)`;
      style.boxShadow = "-16px 0 40px rgba(0, 0, 0, 0.65)";
    }
    if (!isDragging && (isDismissing || isSnappingBack) && releaseMs > 0) {
      style.transition = `transform ${releaseMs}ms cubic-bezier(0.32, 0.72, 0, 1)`;
    }
    return style;
  }, [dragX, isDragging, isDismissing, isSnappingBack, releaseMs]);

  return {
    dragX,
    isDragging,
    isDismissing,
    scrimOpacity,
    swipeStyle,
    swipeHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
    },
  };
}
