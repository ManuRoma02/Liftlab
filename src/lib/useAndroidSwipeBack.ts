/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useCallback, useEffect, useMemo, type CSSProperties, type TouchEvent } from "react";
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

  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const isHorizontalSwipeRef = useRef(false);
  const dragXRef = useRef(0);
  const isDismissingRef = useRef(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapBackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDismissRef = useRef(onDismiss);

  const clearTimers = useCallback(() => {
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
    return () => {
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

      // Apply slight resistance for fluid native feel; skip sub-pixel jitter
      const resistance = deltaX > 200 ? 200 + (deltaX - 200) * 0.6 : deltaX;
      const next = Math.round(Math.max(0, resistance));
      if (Math.abs(next - dragXRef.current) < 1) return;
      dragXRef.current = next;
      setDragX(next);
    },
    []
  );

  const triggerSnapBack = useCallback(() => {
    if (dragXRef.current <= 0) return;
    if (snapBackTimerRef.current !== null) {
      clearTimeout(snapBackTimerRef.current);
    }
    setIsSnappingBack(true);
    dragXRef.current = 0;
    setDragX(0);
    snapBackTimerRef.current = setTimeout(() => {
      snapBackTimerRef.current = null;
      setIsSnappingBack(false);
    }, 165);
  }, []);

  const onTouchEnd = useCallback(
    (e: TouchEvent) => {
      if (startXRef.current === null || isDismissingRef.current) return;

      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - startXRef.current;
      const deltaTime = Math.max(1, Date.now() - startTimeRef.current);
      const velocityX = (deltaX / deltaTime) * 1000; // px/sec

      startXRef.current = null;
      startYRef.current = null;
      if (isHorizontalSwipeRef.current) {
        setIsDragging(false);
      }

      if (isHorizontalSwipeRef.current && (deltaX >= threshold || velocityX >= 350)) {
        // Trigger dismiss animation
        clearTimers();
        setIsSnappingBack(false);
        isDismissingRef.current = true;
        setIsDismissing(true);
        const exitTarget = typeof window !== "undefined" ? window.innerWidth : 600;
        dragXRef.current = exitTarget;
        setDragX(exitTarget);
        triggerHaptic("light");
        dismissTimerRef.current = setTimeout(() => {
          dismissTimerRef.current = null;
          isDismissingRef.current = false;
          onDismissRef.current();
          setIsDismissing(false);
          dragXRef.current = 0;
          setDragX(0);
        }, 165);
      } else {
        triggerSnapBack();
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
    if (!isDragging && (isDismissing || isSnappingBack)) {
      style.transition = "transform 0.16s cubic-bezier(0.16, 1, 0.3, 1)";
    }
    return style;
  }, [dragX, isDragging, isDismissing, isSnappingBack]);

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
