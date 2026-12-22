import { useEffect, type RefObject } from "react";
import { rubberBandOffset } from "./motion";

/**
 * 120Hz GPU-composited rubber-band overscroll bounce for mobile WebViews / Android.
 * Mutates element `transform` directly in rAF (zero React re-renders during touch drag).
 * Respects `prefers-reduced-motion: reduce`.
 */
export function useOverscrollBounce(
  targetRef: RefObject<HTMLElement | null>,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const el = targetRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    let startY: number | null = null;
    let startX: number | null = null;
    let pulling = false;
    let currentOffset = 0;
    let rafId: number | null = null;
    let isAtTop = false;
    let isAtBottom = false;

    const applyOffset = (px: number, animate = false) => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (animate) {
          el.style.transition = "transform 380ms cubic-bezier(0.22, 1, 0.36, 1)";
        } else {
          el.style.transition = "none";
        }
        el.style.transform = px === 0 ? "" : `translate3d(0, ${px}px, 0)`;
      });
    };

    const canScrollAncestor = (node: EventTarget | null): boolean => {
      let cur = node as HTMLElement | null;
      while (cur && cur !== document.body && cur !== el) {
        const style = window.getComputedStyle(cur);
        const overflowY = style.overflowY;
        if (
          (overflowY === "auto" || overflowY === "scroll") &&
          cur.scrollHeight > cur.clientHeight + 2
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      if (canScrollAncestor(e.target)) {
        startY = null;
        return;
      }
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      pulling = false;
      currentOffset = 0;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      isAtTop = scrollTop <= 1;
      isAtBottom = scrollTop >= maxScroll - 2;
      el.style.transition = "none";
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startY === null || startX === null || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      const dx = e.touches[0].clientX - startX;

      if (!pulling && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
        startY = null;
        return;
      }

      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      if (scrollTop <= 1) isAtTop = true;
      if (scrollTop >= maxScroll - 2) isAtBottom = true;

      if (isAtTop && dy > 0 && scrollTop <= 1) {
        pulling = true;
        currentOffset = rubberBandOffset(dy * 0.85);
        applyOffset(currentOffset, false);
      } else if (isAtBottom && dy < 0 && scrollTop >= maxScroll - 2) {
        pulling = true;
        currentOffset = -rubberBandOffset(Math.abs(dy) * 0.85);
        applyOffset(currentOffset, false);
      } else if (pulling) {
        pulling = false;
        currentOffset = 0;
        applyOffset(0, false);
      }
    };

    const onTouchEnd = () => {
      startY = null;
      startX = null;
      if (pulling || currentOffset !== 0) {
        pulling = false;
        currentOffset = 0;
        applyOffset(0, true);
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      el.style.transition = "";
      el.style.transform = "";
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [targetRef, enabled]);
}
