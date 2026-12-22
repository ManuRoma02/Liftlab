/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { motion, AnimatePresence, useDragControls, useMotionValue, animate } from "motion/react";
import { triggerHaptic, hapticPress } from "../../lib/haptics";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";
import { MODAL_TRANSITION } from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { NOTHING_TRANSITIONS, useIsNothingTheme } from "../../lib/theme";

export interface AppleBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  maxHeight?: string; // default: "max-h-[85vh]"
  maxWidth?: string;  // default: "max-w-xl"
  className?: string;
  showCloseButton?: boolean;
  showDragHandle?: boolean;
  headerAction?: React.ReactNode;
}

/**
 * AppleBottomSheet — Unified Apple HIG Bottom Sheet & Dialog Component.
 *
 * Implements Apple Design WWDC guidelines:
 * - Mobile (< md): Anchored to bottom, rounded-t-[32px], drag handle pill, direct manipulation drag-to-dismiss.
 * - Desktop/Tablet (>= md): Ergonomic centered modal with rounded-3xl and subtle glass border.
 * - Portal isolation: mounts to document.body, escaping CSS transforms and stacking contexts.
 * - Critically damped spring enter/exit transitions (APPLE_SPRINGS.sheet).
 * - Full integration with useBackDismiss for Android hardware back button and iOS back swipe.
 * - Full safe-area inset compliance (env(safe-area-inset-bottom)).
 * - 44x44pt accessible touch targets on close actions.
 */
export function AppleBottomSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxHeight = "max-h-[85vh]",
  maxWidth = "max-w-xl",
  className = "",
  showCloseButton = true,
  showDragHandle = true,
  headerAction,
}: AppleBottomSheetProps) {
  const dragControls = useDragControls();
  const y = useMotionValue(0);
  const yAnimRef = useRef<ReturnType<typeof animate> | null>(null);
  const isDismissingRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const isNothing = useIsNothingTheme();
  const { reduce, reducedFade } = useLiftMotion();
  const offscreenY = typeof window !== "undefined" ? Math.max(window.innerHeight, 640) : 640;
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 768px)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(min-width: 768px)");
    const onChange = () => setIsDesktop(mql.matches);
    onChange();
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    }
    mql.addListener?.(onChange);
    return () => mql.removeListener?.(onChange);
  }, []);

  useEffect(() => {
    if (isDesktop) {
      yAnimRef.current?.stop();
      yAnimRef.current = null;
      y.set(0);
    }
  }, [isDesktop, y]);

  useEffect(() => {
    if (isOpen) {
      isDismissingRef.current = false;
      yAnimRef.current?.stop();
      yAnimRef.current = null;
      y.set(0);
    }
  }, [isOpen, y]);

  useEffect(() => {
    return () => {
      yAnimRef.current?.stop();
      yAnimRef.current = null;
    };
  }, []);

  // Coordinated LIFO keyboard Escape and hardware back dismiss integration
  useModalDismiss(isOpen, onClose);
  useModalFocusTrap(isOpen, dialogRef);

  // Android system horizontal swipe-back gesture to reveal underlying view
  const { dragX, scrimOpacity, swipeStyle, swipeHandlers } = useAndroidSwipeBack({
    onDismiss: onClose,
    enabled: isOpen,
    edgeOnly: true,
  });

  const sheetContent = (
    <AnimatePresence>
      {isOpen && (
        <div
          key="apple-sheet-wrapper"
          className="fixed inset-0 z-[9999] flex flex-col justify-end md:justify-center md:items-center p-0 md:p-6 pointer-events-none"
        >
          {/* Translucent Backdrop Dimming Scrim */}
          <motion.div
            key="apple-sheet-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={dragX > 0 ? { opacity: scrimOpacity } : undefined}
            transition={{ duration: 0.14, ease: "easeOut" }}
            onPointerDown={hapticPress("light")}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 opacity-100 pointer-events-auto"
            aria-hidden="true"
          />

          {/* Modal Sheet Container */}
          <motion.div
            ref={dialogRef}
            key="apple-sheet-container"
            role="dialog"
            aria-modal="true"
            aria-label={title || "Modal sheet"}
            initial={
              reduce
                ? { opacity: 0 }
                : isDesktop
                  ? { opacity: 0, scale: 0.97 }
                  : { y: offscreenY }
            }
            animate={
              reduce
                ? { opacity: 1 }
                : isDesktop
                  ? { opacity: 1, scale: 1 }
                  : { y: 0 }
            }
            exit={
              reduce
                ? { opacity: 0 }
                : isDesktop
                  ? { opacity: 0, scale: 0.97 }
                  : { y: offscreenY }
            }
            transition={
              reduce
                ? reducedFade
                : isNothing
                  ? NOTHING_TRANSITIONS.sheet
                  : isDesktop
                    ? MODAL_TRANSITION
                    : { type: "spring", duration: 0.34, bounce: 0 }
            }
            drag={isDesktop ? false : "y"}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              // Dismiss if dragged down beyond threshold or flicked downwards
              const velocity = y.getVelocity() || info.velocity.y;
              yAnimRef.current?.stop();
              yAnimRef.current = null;
              if (info.offset.y > 80 || velocity > 300) {
                if (isDismissingRef.current) return;
                isDismissingRef.current = true;
                triggerHaptic("light");
                if (reduce) {
                  onClose();
                } else {
                  const anim = animate(y, offscreenY, {
                    type: "spring",
                    duration: 0.34,
                    bounce: 0,
                    velocity: Math.max(velocity, 0),
                  });
                  yAnimRef.current = anim;
                  anim.then(() => {
                    if (yAnimRef.current === anim && isDismissingRef.current) {
                      yAnimRef.current = null;
                      onClose();
                    }
                  });
                }
              } else {
                yAnimRef.current = animate(y, 0, {
                  type: "spring",
                  duration: 0.42,
                  bounce: 0,
                  velocity,
                });
              }
            }}
            {...swipeHandlers}
            style={isDesktop || reduce ? swipeStyle : { ...swipeStyle, y }}
            className={`nothing-bottom-sheet pointer-events-auto w-full ${maxWidth} ${maxHeight} flex flex-col overflow-hidden ${
              isNothing
                ? "bg-[var(--surface-modal)] border-t border-[#333333] rounded-t-2xl md:rounded-2xl md:border md:border-[#333333]"
                : "bg-[var(--surface-modal)] border-t border-white/16 shadow-[0_-16px_48px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] rounded-t-[32px] md:rounded-3xl md:border md:border-white/16 md:shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)]"
            } pb-[calc(max(env(safe-area-inset-bottom,0px),24px)+16px)] md:pb-6 relative ${className}`}
          >
            {/* Top Drag Handle Header (Interactive Direct Manipulation Area) */}
            <div
              onPointerDown={(e) => {
                if (!isDesktop) dragControls.start(e);
              }}
              className="w-full shrink-0 select-none md:cursor-default cursor-grab active:cursor-grabbing touch-none pt-4 pb-2"
            >
              {showDragHandle && (
                <div
                  className={
                    isNothing
                      ? "w-10 h-0.5 bg-[#333333] mx-auto mb-2 md:hidden"
                      : "w-9 h-1 bg-white/20 rounded-full mx-auto mb-2 md:hidden"
                  }
                />
              )}

              {/* Title & Action Bar */}
              {(title || showCloseButton || headerAction) && (
                <div className="flex items-center justify-between px-6 pt-2 pb-2 gap-4">
                  <div className="min-w-0 flex-1">
                    {title && (
                      <h2
                        className={
                          isNothing
                            ? "text-2xl font-bold text-white tracking-tight card-title-clamp text-balance"
                            : "text-2xl font-extrabold text-white tracking-tight card-title-clamp text-balance"
                        }
                      >
                        {title}
                      </h2>
                    )}
                    {subtitle && (
                      <p className="text-[13px] text-[var(--text-muted)] mt-1 text-pretty">
                        {subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {headerAction}
                    {showCloseButton && (
                      <button
                        type="button"
                        onPointerDown={hapticPress("light")}
                        onClick={onClose}
                        aria-label="Close"
                        className={
                          isNothing
                            ? "w-11 h-11 rounded-full bg-[#111111] border border-[#333333] hover:border-[#666666] text-[#999999] hover:text-white flex items-center justify-center transition-[border-color,color,transform] duration-150 ease-out cursor-pointer shrink-0 active:scale-[0.97]"
                            : "w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 text-[var(--text-muted)] hover:text-white flex items-center justify-center transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer shrink-0"
                        }
                      >
                        <X className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Scrollable Sheet Content */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-6 pt-1 text-on-surface">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;
  return createPortal(sheetContent, document.body);
}
