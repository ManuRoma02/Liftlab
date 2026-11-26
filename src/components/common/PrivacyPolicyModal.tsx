import React, { useRef } from "react";
import { Shield, X } from "lucide-react";
import { motion } from "motion/react";
import { triggerHaptic, hapticPress } from "../../lib/haptics";
import { APPLE_SPRINGS } from "../../lib/motion";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";

export function PrivacyPolicyModal({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDismiss(true, onClose);
  useModalFocusTrap(true, dialogRef);

  const {
    dragX,
    scrimOpacity,
    swipeStyle,
    swipeHandlers,
  } = useAndroidSwipeBack({
    onDismiss: onClose,
    enabled: true,
    edgeOnly: true,
    edgeWidth: 50,
  });

  const modalElement = (
    <motion.div
      key="privacy-policy-scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{ opacity: dragX > 0 ? scrimOpacity : undefined }}
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/80 "
      onPointerDown={hapticPress("light")}
      onClick={onClose}
    >
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Privacy Policy"
          {...swipeHandlers}
          initial={{ opacity: 0, scale: 0.94, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 15 }}
          transition={APPLE_SPRINGS.criticallyDamped}
          style={{
            ...swipeStyle,
            willChange: "transform",
            transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
          }}
          onClick={(e) => e.stopPropagation()}
          className="bg-[#24252c] border border-white/16 rounded-3xl w-full max-w-2xl max-h-[85vh] relative flex flex-col shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] select-none"
        >
          <div className="flex justify-between items-center p-6 md:p-7 border-b border-white/8 shrink-0">
            <div>
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-[#5E5CE6]/15 text-[#5E5CE6] border border-[#5E5CE6]/25 mb-3">
                <Shield className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-bold text-white tracking-tight leading-tight">
                Privacy Policy
              </h2>
              <p className="text-[#8E8E93] text-xs mt-0.5">
                Written in plain English, for a personal fitness app.
              </p>
            </div>
            <button
              onPointerDown={hapticPress("light")}
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 active:scale-95 transition-all flex items-center justify-center text-[#8E8E93] hover:text-white self-start cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar text-[#8E8E93] space-y-7 text-sm leading-relaxed">
            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[#30D158]">1.</span> Who I Am
              </h3>
              <p>
                I am an independent developer building LiftLab as a personal
                project. This is not a corporation. I don't sell your data, I
                don't run ads, and I don't track you across the web. I just want
                to build a great workout tracker.
              </p>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[#30D158]">2.</span> What I Collect
              </h3>
              <p>
                LiftLab operates entirely offline. No sign-up or registration is required. All data stays on your device:
              </p>
              <ul className="list-disc pl-5 mt-2 space-y-1">
                <li>
                  Your local settings (language, default timer, weight unit, preferences).
                </li>
                <li>
                  Your workout routines, exercise logs, and weight history to provide the core app functionality.
                </li>
              </ul>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[#30D158]">3.</span> Analytics & Third Parties
              </h3>
              <p>
                LiftLab uses zero third-party tracking scripts, zero marketing pixels, and zero profiling cookies. All calculations and storage remain 100% on your device.
              </p>
            </section>
          </div>
        </motion.div>
      </motion.div>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
