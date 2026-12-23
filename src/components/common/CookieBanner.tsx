import React, { useState } from "react";
import { Lock } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { triggerHaptic } from "../../lib/haptics";
import { useIsNothingTheme } from "../../lib/theme";
import { useLiftMotion } from "../../lib/useLiftMotion";
import {
  CURTAIN_TRANSITION,
  getCurtainDragElastic,
  getCurtainVariants,
  shouldDismissCurtain,
} from "../../lib/motion";

export function CookieBanner({
  t,
  isOpen = true,
  onAccept,
  onDecline,
  onOpenPrivacy,
}: {
  t: (key: string) => string;
  isOpen?: boolean;
  onAccept: () => void;
  onDecline?: () => void;
  onOpenPrivacy?: () => void;
}) {
  const isNothing = useIsNothingTheme();
  const { reduce, reducedFade } = useLiftMotion();
  const [dismissed, setDismissed] = useState(false);
  const curtainVariants = getCurtainVariants(1);

  const handleOpenPrivacy = () => {
    triggerHaptic("light");
    if (onOpenPrivacy) {
      onOpenPrivacy();
      return;
    }
    window.dispatchEvent(new CustomEvent("liftlab:open-privacy"));
  };

  const handleDecline = () => {
    triggerHaptic("light");
    if (onDecline) {
      onDecline();
      return;
    }
    try {
      localStorage.setItem("liftlab_cookie_consent", "essential");
    } catch {
      // ignore storage errors in restricted contexts
    }
    setDismissed(true);
  };

  const handleAccept = () => {
    triggerHaptic("success");
    onAccept();
  };

  return (
    <AnimatePresence>
      {isOpen && !dismissed && (
        <div
          key="cookie-banner-region"
          role="region"
          aria-label="Local storage notice"
          className="fixed left-0 right-0 p-4 z-[9999] pointer-events-none lg:left-24"
          style={{ bottom: "calc(max(env(safe-area-inset-bottom, 0px), 24px) + 84px)" }}
        >
          <motion.div
            key="cookie-banner-card"
            variants={reduce ? undefined : curtainVariants}
            initial={reduce ? { opacity: 0 } : "initial"}
            animate={reduce ? { opacity: 1 } : "animate"}
            exit={reduce ? { opacity: 0 } : "exit"}
            transition={reduce ? reducedFade : CURTAIN_TRANSITION}
            drag={reduce ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={getCurtainDragElastic(1)}
            onDragEnd={(_, info) => {
              if (shouldDismissCurtain(1, info.offset.y, info.velocity.y)) {
                handleDecline();
              }
            }}
            className={`bg-[var(--surface-modal)] p-4 sm:p-6 flex flex-col gap-4 max-w-3xl mx-auto pointer-events-auto touch-pan-x ${
              isNothing
                ? "rounded-2xl border border-[#333333]"
                : "rounded-3xl border border-white/[0.06] shadow-[0_20px_48px_rgba(0,0,0,0.65)]"
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-6">
              <div className="flex-1 flex flex-col gap-1 text-center md:text-left">
                <div className="flex items-center justify-center md:justify-start gap-2 text-[var(--accent-text)]">
                  <Lock className="w-4 h-4 shrink-0" />
                  <h4 className="font-bold text-base tracking-tight text-white">
                    {t("privacyData") || "Archiviazione Locale"}
                  </h4>
                </div>
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed text-pretty narrow-col">
                  LiftLab salva schede e allenamenti solo nella memoria locale di questo dispositivo. Nessun cookie di tracciamento, zero annunci e nessun account richiesto.
                </p>
              </div>
              <button
                onClick={handleOpenPrivacy}
                type="button"
                className={`self-center md:self-auto shrink-0 min-h-[44px] px-3 py-2 text-[13px] text-[var(--accent-text)] hover:underline transition-[transform,opacity] duration-150 ease-out font-semibold cursor-pointer active:scale-[0.97] ${
                  isNothing ? "rounded-xl" : "rounded-full"
                }`}
              >
                {t("privacyPolicy") || "Privacy Policy"}
              </button>
            </div>
            <div className="flex items-center gap-2 w-full">
              <button
                onClick={handleDecline}
                type="button"
                className={`flex-1 min-h-[44px] px-4 py-2.5 text-[13px] font-bold transition-[transform,background-color,border-color] duration-150 ease-out cursor-pointer active:scale-[0.97] btn-caps ${
                  isNothing
                    ? "bg-[var(--surface-raised)] border border-[#333333] hover:border-[#666666] text-white rounded-xl"
                    : "bg-white/[0.06] border border-white/[0.06] hover:bg-white/[0.12] text-white rounded-full"
                }`}
              >
                {t("essentialOnly") || "Solo essenziali"}
              </button>
              <button
                onClick={handleAccept}
                type="button"
                className={`flex-1 min-h-[44px] px-4 py-2.5 text-[13px] font-bold hover:opacity-92 transition-[transform,opacity,background-color] duration-150 ease-out cursor-pointer active:scale-[0.97] btn-caps ${
                  isNothing
                    ? "bg-[#D71921] hover:opacity-90 text-white rounded-xl"
                    : "bg-[#30D158] text-[#041008] font-extrabold rounded-full"
                }`}
              >
                {t("accept_all") || "Accetta tutto"}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
