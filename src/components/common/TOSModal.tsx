import React, { useRef } from "react";
import { FileText, X } from "lucide-react";
import { motion } from "motion/react";
import { hapticPress } from "../../lib/haptics";
import { MODAL_SCALE_VARIANTS, MODAL_TRANSITION } from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { NOTHING_TRANSITIONS, useIsNothingTheme } from "../../lib/theme";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";

export function TOSModal({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const { reduce, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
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
      key="tos-modal-scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.panel : MODAL_TRANSITION}
      style={{ opacity: dragX > 0 ? scrimOpacity : undefined }}
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/80"
      onPointerDown={hapticPress("light")}
      onClick={onClose}
    >
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Terms of Service"
          {...swipeHandlers}
          variants={reduce ? undefined : MODAL_SCALE_VARIANTS}
          initial={reduce ? { opacity: 0 } : "initial"}
          animate={reduce ? { opacity: 1 } : "animate"}
          exit={reduce ? { opacity: 0 } : "exit"}
          transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.panel : MODAL_TRANSITION}
          style={{
            ...swipeStyle,
            willChange: "transform, opacity",
            transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
          }}
          onClick={(e) => e.stopPropagation()}
          className={`bg-[var(--surface-modal)] w-full max-w-2xl max-h-[85vh] relative flex flex-col ${
            isNothing
              ? "border border-[#333333] rounded-2xl"
              : "border border-white/16 rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)]"
          }`}
        >
          <div className="flex justify-between items-center p-6 border-b border-white/10 shrink-0 gap-4">
            <div>
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/[0.06] text-white border border-white/10 mb-2">
                <FileText className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-bold text-white tracking-tight leading-tight">
                Terms of Service
              </h2>
              <p className="text-[var(--text-muted)] text-[13px] mt-1 text-pretty">
                Last Updated: 2026-12-22 &bull; Simple rules for this indie app.
              </p>
            </div>
            <button
              type="button"
              onPointerDown={hapticPress("light")}
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/15 active:scale-[0.97] transition-[transform,background-color,color] duration-150 ease-out flex items-center justify-center text-[var(--text-muted)] hover:text-white self-start cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6 md:p-8 overflow-y-auto overscroll-contain custom-scrollbar text-[var(--text-muted)] space-y-6 text-base leading-relaxed">
            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">1.</span> Independent Project &amp; Legal Notice
              </h3>
              <p className="text-pretty narrow-col">
                Welcome to LiftLab. By using this app, you acknowledge that it is provided “as-is” as an independent local-first fitness utility with offline storage and no account requirement.
              </p>
              <div className="mt-3 p-4 rounded-xl bg-[var(--surface-raised)] border border-white/10 text-[13px] space-y-1 text-pretty narrow-col">
                <p className="text-white font-semibold">Publisher Notice</p>
                <p>
                  <strong className="text-white">Application:</strong> LiftLab (local-first workout tracker)
                </p>
                <p>
                  <strong className="text-white">Support &amp; legal inquiries:</strong>{" "}
                  <a
                    href="mailto:support@liftlab.app"
                    className="font-semibold underline text-[var(--accent-text)]"
                  >
                    support@liftlab.app
                  </a>{" "}
                  (full operator legal identity, mailing address, and VAT/tax ID apply and will be published here prior to commercial distribution).
                </p>
              </div>
            </section>

            <section>
              <h3 className="text-[#FF6961] flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[#FF6961]">2.</span> Medical Disclaimer
              </h3>
              <p className="text-[var(--text-muted)] text-pretty narrow-col">
                LiftLab is a tool to track your workouts,{" "}
                <strong className="text-white">not medical advice</strong>. Always consult a healthcare
                professional before starting any new diet or exercise regimen. I
                am not responsible for any injuries or issues you might experience
                while working out. Lift heavy, but lift safe!
              </p>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">3.</span> Age Requirement &amp; Fair Use
              </h3>
              <p className="text-pretty narrow-col">
                You must be at least 13 years old (or have parental or guardian consent where required by law) to use LiftLab. Use the app for your personal training; don’t attempt to exploit, scrape, or reverse engineer proprietary code or features without permission.
              </p>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">4.</span> Local Data &amp; Deletion
              </h3>
              <p className="text-pretty narrow-col">
                Because LiftLab stores everything locally on your device, you are responsible for keeping backups via <abbr title="JavaScript Object Notation">JSON</abbr> export. You may delete all stored data at any time from{" "}
                <strong className="text-white">Settings &rarr; Delete All Local Data</strong>.
              </p>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">5.</span> Pricing &amp; Refund Policy
              </h3>
              <p className="text-pretty narrow-col">
                LiftLab is currently free to use with no in-app purchases, subscriptions, or hidden fees. Should optional paid features or tiers ever be introduced, full pricing, cancellation terms, and applicable statutory refund rights (including EU consumer withdrawal rights where required) will be clearly displayed before any purchase.
              </p>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">6.</span> Contact
              </h3>
              <p className="text-pretty narrow-col">
                For support, legal notices, or questions about these Terms, reach out to{" "}
                <a
                  href="mailto:support@liftlab.app"
                  className="font-semibold underline text-[var(--accent-text)]"
                >
                  support@liftlab.app
                </a>
                .
              </p>
            </section>
          </div>
        </motion.div>
      </motion.div>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
