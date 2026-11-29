/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { APPLE_SPRINGS } from "../../lib/motion";
import { triggerHaptic, hapticPress } from "../../lib/haptics";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";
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
  const dialogRef = useRef<HTMLDivElement>(null);
  const isNothing = useIsNothingTheme();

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
        <motion.div
          key="apple-sheet-wrapper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[9999] flex flex-col justify-end md:justify-center md:items-center p-0 md:p-6 pointer-events-none"
        >
          {/* Translucent Backdrop Dimming Scrim */}
          <motion.div
            key="apple-sheet-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ opacity: dragX > 0 ? scrimOpacity : undefined }}
            transition={{ duration: 0.2, ease: "easeOut" }}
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
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={isNothing ? NOTHING_TRANSITIONS.sheet : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              // Dismiss if dragged down beyond threshold or flicked downwards
              if (info.offset.y > 80 || info.velocity.y > 300) {
                triggerHaptic("light");
                onClose();
              }
            }}
            {...swipeHandlers}
            style={{
              ...swipeStyle,
              transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
            }}
            className={`nothing-bottom-sheet pointer-events-auto w-full ${maxWidth} ${maxHeight} flex flex-col overflow-hidden ${
              isNothing
                ? "bg-[#111111] border-t border-[#333333] rounded-t-2xl md:rounded-2xl md:border md:border-[#333333]"
                : "bg-[#24252c] border-t border-white/15 shadow-[0_-16px_48px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] rounded-t-[32px] md:rounded-3xl md:border md:border-white/15 md:shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)]"
            } pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] md:pb-6 relative ${className}`}
          >
            {/* Top Drag Handle Header (Interactive Direct Manipulation Area) */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="w-full shrink-0 select-none cursor-grab active:cursor-grabbing touch-none pt-3 pb-1"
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
                <div className="flex items-center justify-between px-6 pt-1 pb-2">
                  <div className="min-w-0 flex-1 pr-3">
                    {title && (
                      <h2
                        className={
                          isNothing
                            ? "text-xl sm:text-2xl font-bold text-white tracking-tight truncate"
                            : "text-xl sm:text-2xl font-extrabold text-white tracking-tight truncate"
                        }
                      >
                        {title}
                      </h2>
                    )}
                    {subtitle && (
                      <p
                        className={
                          isNothing
                            ? "font-space-mono text-[11px] uppercase tracking-[0.06em] text-[#999999] mt-0.5 truncate"
                            : "text-xs text-[#8E8E93] mt-0.5 truncate"
                        }
                      >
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
                            ? "w-11 h-11 rounded-full bg-[#161616] border border-[#333333] hover:border-[#666666] text-[#999999] hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            : "w-11 h-11 rounded-full bg-white/8 hover:bg-white/15 text-[#8E8E93] hover:text-white flex items-center justify-center transition-colors active:scale-95 cursor-pointer shrink-0"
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
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;
  return createPortal(sheetContent, document.body);
}
