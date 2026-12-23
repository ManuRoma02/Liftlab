import { useEffect, type RefObject } from "react";
import { rubberBandOffset } from "./motion";

/**
 * 120Hz GPU-composited iOS-style elastic overscroll bounce for mobile WebViews / Android.
 *
 * Features:
 * 1. Continuous momentum velocity tracking via passive `scroll` listener:
 *    When a fast flick coasts into the top or bottom boundary after lifting the finger,
 *    it fires a velocity-scaled damped elastic spring impulse (proportional to impact speed).
 * 2. Smooth 1:1 rubber-band resistance while actively pulling past either boundary with a finger.
 * 3. Real damped harmonic oscillator (semi-implicit Euler in rAF) for natural elastic snap-back
 *    that inherits release velocity, is 100% interruptible on touch, and runs with zero React re-renders.
 * 4. Respects `prefers-reduced-motion: reduce`.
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

    // Spring state (px and px/s)
    let offset = 0;
    let velocity = 0;
    let springRaf: number | null = null;
    let lastFrameTime = 0;

    // Touch drag state
    let isTouching = false;
    let startY: number | null = null;
    let startX: number | null = null;
    let pulling = false;
    let lastTouchY = 0;
    let lastTouchTime = 0;
    let dragVelocity = 0;
    let isAtTop = false;
    let isAtBottom = false;

    // Scroll momentum state
    let lastScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    let lastScrollTime = performance.now();
    let scrollVelocity = 0; // px/s (positive = scrolling down toward bottom)
    let lastImpactTime = 0;
    let wasInMiddle = lastScrollY > 2;

    // Critically-underdamped spring constants for authentic elastic iOS feel
    const STIFFNESS = 280;
    const DAMPING = 24;
    const MAX_BOUNCE_PX = 56;
    const MIN_IMPACT_VELOCITY = 320; // px/s

    const renderTransform = (px: number) => {
      if (Math.abs(px) < 0.08) {
        el.style.transform = "";
        el.style.willChange = "";
      } else {
        el.style.willChange = "transform";
        el.style.transform = `translate3d(0, ${px.toFixed(2)}px, 0)`;
      }
    };

    const stopSpring = () => {
      if (springRaf !== null) {
        cancelAnimationFrame(springRaf);
        springRaf = null;
      }
    };

    const stepSpring = (now: number) => {
      // Clamp dt to <= 32ms to stay rock-solid even after frame drops
      const dt = Math.min(0.032, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      // Semi-implicit Euler spring integration toward 0
      const force = -STIFFNESS * offset;
      const dampingForce = -DAMPING * velocity;
      const acceleration = force + dampingForce;

      velocity += acceleration * dt;
      offset += velocity * dt;

      if (Math.abs(offset) < 0.15 && Math.abs(velocity) < 8) {
        offset = 0;
        velocity = 0;
        springRaf = null;
        renderTransform(0);
        return;
      }

      renderTransform(offset);
      springRaf = requestAnimationFrame(stepSpring);
    };

    const startSpring = (initialVelocity = 0) => {
      stopSpring();
      velocity = initialVelocity;
      lastFrameTime = performance.now();
      springRaf = requestAnimationFrame(stepSpring);
    };

    const fireBoundaryImpulse = (direction: 1 | -1, impactSpeedPxPerSec: number) => {
      const now = performance.now();
      if (now - lastImpactTime < 140) return;
      lastImpactTime = now;

      // Map speed (320..4000 px/s) to elastic impulse velocity using soft compression
      const normalized = Math.max(0, Math.min(1, (impactSpeedPxPerSec - MIN_IMPACT_VELOCITY) / 2800));
      const curved = Math.pow(normalized, 0.72);
      // Initial kick velocity that naturally peaks near 8..48px before springing cleanly back
      const kickVelocity = Math.min(MAX_BOUNCE_PX * 16, 160 + curved * 720) * direction;

      // Do not overwrite a stronger opposite drag
      if (Math.abs(offset) < 4) {
        offset = direction * (1 + curved * 3);
      }
      startSpring(kickVelocity);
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

    const onScroll = () => {
      const now = performance.now();
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const dtMs = now - lastScrollTime;

      if (dtMs >= 4 && dtMs < 250) {
        const instantVel = ((scrollY - lastScrollY) / dtMs) * 1000;
        // EMA smoothing avoids erratic single-frame spikes
        scrollVelocity = scrollVelocity * 0.45 + instantVel * 0.55;
      } else if (dtMs >= 250) {
        scrollVelocity = 0;
      }

      const atTop = scrollY <= 1;
      const atBottom = maxScroll > 4 && scrollY >= maxScroll - 2;

      if (!atTop && !atBottom) {
        wasInMiddle = true;
      }

      // Trigger momentum impact bounce when coasting into an edge (finger lifted)
      if (!isTouching && wasInMiddle && Math.abs(scrollVelocity) >= MIN_IMPACT_VELOCITY) {
        if (atTop && scrollVelocity < 0) {
          wasInMiddle = false;
          fireBoundaryImpulse(1, Math.abs(scrollVelocity));
          scrollVelocity = 0;
        } else if (atBottom && scrollVelocity > 0) {
          wasInMiddle = false;
          fireBoundaryImpulse(-1, Math.abs(scrollVelocity));
          scrollVelocity = 0;
        }
      }

      lastScrollY = scrollY;
      lastScrollTime = now;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      if (canScrollAncestor(e.target)) {
        startY = null;
        return;
      }
      isTouching = true;
      stopSpring(); // Interruptible immediately on touch
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      lastTouchY = startY;
      lastTouchTime = performance.now();
      dragVelocity = 0;
      pulling = false;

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
      const now = performance.now();
      const touchY = e.touches[0].clientY;
      const dy = touchY - startY;
      const dx = e.touches[0].clientX - startX;

      const dtMs = now - lastTouchTime;
      if (dtMs > 0) {
        const instantDragVel = ((touchY - lastTouchY) / dtMs) * 1000;
        dragVelocity = dragVelocity * 0.4 + instantDragVel * 0.6;
        lastTouchY = touchY;
        lastTouchTime = now;
      }

      if (!pulling) {
        if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(dx) > 6) {
          startY = null;
          return;
        }
        if (Math.abs(dy) <= 12 || Math.abs(dy) <= Math.abs(dx) * 1.15) {
          return;
        }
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
        offset = rubberBandOffset(dy * 0.9);
        renderTransform(offset);
      } else if (isAtBottom && dy < 0 && scrollTop >= maxScroll - 2) {
        pulling = true;
        offset = -rubberBandOffset(Math.abs(dy) * 0.9);
        renderTransform(offset);
      } else if (pulling) {
        pulling = false;
        offset = 0;
        renderTransform(0);
      }
    };

    const onTouchEnd = () => {
      isTouching = false;
      startY = null;
      startX = null;
      if (pulling || Math.abs(offset) > 0.2) {
        pulling = false;
        // Release spring inheriting a gentle fraction of finger velocity
        startSpring(Math.max(-600, Math.min(600, dragVelocity * 0.18)));
      }
      dragVelocity = 0;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      stopSpring();
      el.style.transition = "";
      el.style.transform = "";
      el.style.willChange = "";
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [targetRef, enabled]);
}
