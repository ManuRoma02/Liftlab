import React, { useRef } from "react";
import { Shield, X } from "lucide-react";
import { motion } from "motion/react";
import { hapticPress } from "../../lib/haptics";
import { MODAL_SCALE_VARIANTS, MODAL_TRANSITION } from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { NOTHING_TRANSITIONS, useIsNothingTheme } from "../../lib/theme";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";

export function PrivacyPolicyModal({ onClose }: { onClose: () => void }) {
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
      key="privacy-policy-scrim"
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
          aria-label="Privacy Policy"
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
                <Shield className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-bold text-white tracking-tight leading-tight">
                Privacy Policy
              </h2>
              <p className="text-[var(--text-muted)] text-[13px] mt-1 text-pretty">
                Last Updated: 2026-12-22 &bull; Written in plain English.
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
                <span className="text-[var(--accent-text)]">1.</span> Who I Am &amp; Data Controller
              </h3>
              <p className="text-pretty narrow-col">
                LiftLab is an independent, local-first fitness utility. There is no data-broker corporation behind it: your data is never sold, no ads are served, and you are not tracked across the web.
              </p>
              <div className="mt-3 p-4 rounded-xl bg-[var(--surface-raised)] border border-white/10 text-[13px] space-y-1 text-pretty narrow-col">
                <p className="text-white font-semibold">Publisher &amp; Controller Notice</p>
                <p>
                  <strong className="text-white">Service:</strong> LiftLab (independent local-first app)
                </p>
                <p>
                  <strong className="text-white">Processing scope:</strong> On-device storage only; no central user database or account system.
                </p>
                <p>
                  <strong className="text-white">Contact channel:</strong>{" "}
                  <a
                    href="mailto:support@liftlab.app"
                    className="font-semibold underline text-[var(--accent-text)]"
                  >
                    support@liftlab.app
                  </a>{" "}
                  (full operator legal identity, postal address, and VAT/tax ID apply and will be published here if commercially distributed).
                </p>
              </div>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">2.</span> Local Storage &amp; Data Minimization
              </h3>
              <p className="text-pretty narrow-col">
                LiftLab stores your workouts locally with strict data minimization. No account, sign-up, or cloud registration is required. All personal fitness data stays exclusively on your device:
              </p>
              <ul className="list-disc pl-6 mt-2 space-y-1 text-pretty narrow-col">
                <li>
                  Your local settings (language, default rest timer, weight unit, theme preferences).
                </li>
                <li>
                  Your workout routines, exercise logs, personal records, and bodyweight history.
                </li>
              </ul>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">3.</span> Cookie &amp; Local Storage Policy
              </h3>
              <p className="text-pretty narrow-col">
                LiftLab sets zero advertising cookies, zero third-party analytics scripts, and zero cross-site tracking identifiers. The app uses only strictly necessary browser/device local storage keys:
              </p>
              <ul className="list-disc pl-6 mt-2 space-y-1 text-pretty narrow-col text-[13px]">
                <li>
                  <code className="text-white font-mono">liftlab_guest_data</code>: stores your workouts, routines, logs, and preferences locally on your device.
                </li>
                <li>
                  <code className="text-white font-mono">liftlab_cookie_consent</code>: remembers your dismissal or “essential only” choice for the local storage notice.
                </li>
                <li>
                  <code className="text-white font-mono">liftlab_backup_pre_import</code>: temporary local safety snapshot created before importing a JSON backup so you can undo an import.
                </li>
              </ul>
              <p className="text-pretty narrow-col mt-3">
                When connected to the internet, the app may make only functional network requests:
              </p>
              <ul className="list-disc pl-6 mt-2 space-y-1 text-pretty narrow-col">
                <li>
                  <strong className="text-white">GitHub <abbr title="Over-The-Air">OTA</abbr> release manifest:</strong> fetches public app update metadata when auto-check is enabled or manually triggered.
                </li>
                <li>
                  <strong className="text-white">Exercise image <abbr title="Content Delivery Network">CDN</abbr>:</strong> loads optional exercise demonstration images when browsing exercises.
                </li>
                <li>
                  <strong className="text-white">Google Fonts:</strong> optional web typography stylesheets loaded in browser environments (not required for offline workout tracking).
                </li>
              </ul>
              <p className="text-pretty narrow-col mt-2">
                No personal workout data or account identifiers are sent with these requests; standard HTTP technical metadata (such as IP address) is processed by those hosts according to their policies.
              </p>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">4.</span> GDPR Rights, Data Deletion &amp; Control
              </h3>
              <p className="text-pretty narrow-col">
                Because your data resides solely on your device, you hold direct control over access, portability, and erasure (GDPR Art. 15–17 &amp; 20). You can export a local <abbr title="JavaScript Object Notation">JSON</abbr> backup or permanently erase every workout, routine, and setting inside the app via{" "}
                <strong className="text-white">Settings &rarr; Danger Zone &rarr; Delete All Local Data</strong>, or by uninstalling the application. You also retain the right to lodge a complaint with your local Data Protection Authority.
              </p>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">5.</span> Age &amp; Minors Notice
              </h3>
              <p className="text-pretty narrow-col">
                LiftLab is intended for users aged 13 and older (or the minimum digital consent age in your jurisdiction). If you are under 13, please use the app only with parental or guardian consent. We do not knowingly collect personal information from children.
              </p>
            </section>

            <section>
              <h3 className="text-white flex items-center gap-2 font-bold text-base mb-2">
                <span className="text-[var(--accent-text)]">6.</span> Developer Contact
              </h3>
              <p className="text-pretty narrow-col">
                Questions, privacy requests, or feedback? Contact the developer directly at{" "}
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
