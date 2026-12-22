import React from "react";
import { Settings as SettingsIcon } from "lucide-react";
import { motion } from "motion/react";
import { hapticPress } from "../../lib/haptics";
import { useIsNothingTheme } from "../../lib/theme";
import { useLiftMotion } from "../../lib/useLiftMotion";

export function TabHero({
  title,
  subtitle,
  icon,
  metric,
  action,
  onOpenSettings,
  settingsLabel,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  metric?: React.ReactNode;
  action?: React.ReactNode;
  onOpenSettings?: () => void;
  settingsLabel?: string;
}) {
  const isNothing = useIsNothingTheme();
  const { reduce } = useLiftMotion();

  return (
    <section
      className={
        isNothing
          ? "nothing-card rounded-2xl relative z-20"
          : "apple-glass-card rounded-3xl relative z-20"
      }
    >
      <div className="p-4 sm:p-6 flex items-center gap-4 relative z-10">
        <div
          className={
            isNothing
              ? "w-12 h-12 rounded-xl border border-[#262626] bg-[var(--surface-raised)] text-[#E8E8E8] flex items-center justify-center shrink-0"
              : "w-12 h-12 rounded-2xl border border-[var(--accent-primary)]/15 bg-[var(--accent-primary)]/12 text-[var(--accent-text)] flex items-center justify-center shrink-0"
          }
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <motion.h1
            initial={reduce || isNothing ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className={
              isNothing
                ? "font-doto text-[clamp(1.5rem,1rem+3vw,2.25rem)] font-bold text-white uppercase tracking-[0.04em] leading-none text-balance"
                : "text-[clamp(1.5rem,1rem+3vw,2.25rem)] font-extrabold text-white tracking-[-0.025em] leading-none text-balance"
            }
          >
            {title}
          </motion.h1>
          <p
            className={
              isNothing
                ? "text-[13px] text-[#999999] text-pretty mt-3"
                : "text-[13px] text-[var(--text-muted)] text-pretty mt-3"
            }
          >
            {subtitle}
          </p>
        </div>
        <motion.div
          initial={reduce || isNothing ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduce || isNothing ? 0 : 0.05, duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-center gap-2 shrink-0"
        >
          {metric}
          {onOpenSettings && (
            <button
              type="button"
              onPointerDown={hapticPress("light")}
              onClick={onOpenSettings}
              aria-label={settingsLabel || "Settings"}
              className={
                isNothing
                  ? "w-11 h-11 rounded-full bg-[var(--surface-raised)] border border-[#333333] text-[#999999] hover:text-white hover:border-[#666666] flex items-center justify-center transition-[border-color,color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer"
                  : "w-11 h-11 rounded-full bg-white/8 border border-white/10 text-[var(--text-muted)] hover:text-white hover:bg-white/14 flex items-center justify-center transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer"
              }
            >
              <SettingsIcon className="w-4 h-4" />
            </button>
          )}
        </motion.div>
      </div>
      {action && (
        <motion.div
          initial={reduce || isNothing ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduce || isNothing ? 0 : 0.08, duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="px-4 sm:px-6 pb-4 sm:pb-6 relative z-10"
        >
          {action}
        </motion.div>
      )}
    </section>
  );
}
