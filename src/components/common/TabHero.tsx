import React from "react";
import { Settings as SettingsIcon } from "lucide-react";
import { hapticPress } from "../../lib/haptics";
import { useIsNothingTheme } from "../../lib/theme";

export function TabHero({
  eyebrow,
  title,
  subtitle,
  icon,
  metric,
  action,
  onOpenSettings,
}: {
  eyebrow?: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  metric?: React.ReactNode;
  action?: React.ReactNode;
  onOpenSettings?: () => void;
}) {
  const isNothing = useIsNothingTheme();

  return (
    <section
      className={
        isNothing
          ? "nothing-card rounded-2xl relative z-20"
          : "apple-glass-card rounded-3xl relative z-20"
      }
    >
      {!isNothing && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_0%,rgba(48,209,88,0.12),transparent_16rem),radial-gradient(circle_at_100%_0%,rgba(255,255,255,0.03),transparent_14rem)]" />
        </div>
      )}
      <div className="p-5 sm:p-6 flex items-center gap-4 relative z-10">
        <div
          className={
            isNothing
              ? "w-12 h-12 rounded-lg border border-[#333333] bg-[#161616] text-[#E8E8E8] flex items-center justify-center shrink-0"
              : "w-13 h-13 rounded-2xl border border-[#30D158]/25 bg-[#30D158]/12 text-[#30D158] flex items-center justify-center shrink-0 shadow-sm"
          }
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          {eyebrow && eyebrow.toLowerCase().trim() !== title.toLowerCase().trim() && (
            <p
              className={
                isNothing
                  ? "nothing-bracket-label mb-1"
                  : "text-[11px] font-bold uppercase tracking-[0.06em] text-[#30D158] mb-0.5"
              }
            >
              {isNothing ? `[${eyebrow}]` : eyebrow}
            </p>
          )}
          <h1
            className={
              isNothing
                ? "font-doto text-3xl sm:text-4xl font-bold text-white uppercase tracking-[0.04em] leading-none text-balance"
                : "text-3xl sm:text-4xl font-extrabold text-white tracking-[-0.025em] leading-none text-balance"
            }
          >
            {title}
          </h1>
          <p
            className={
              isNothing
                ? "text-xs text-[#999999] truncate mt-1.5"
                : "text-xs text-[#8E8E93] truncate mt-1"
            }
          >
            {subtitle}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {metric}
          {onOpenSettings && (
            <button
              onPointerDown={hapticPress("light")}
              onClick={onOpenSettings}
              aria-label="Settings"
              className={
                isNothing
                  ? "w-11 h-11 rounded-full bg-[#161616] border border-[#333333] text-[#999999] hover:text-white hover:border-[#666666] flex items-center justify-center transition-colors cursor-pointer"
                  : "w-11 h-11 rounded-full bg-white/6 border border-white/10 text-[#8E8E93] hover:text-white hover:bg-white/12 flex items-center justify-center transition-all active:scale-95 cursor-pointer"
              }
            >
              <SettingsIcon className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
      {action && (
        <div className="px-5 sm:px-6 pb-5 relative z-10">
          {action}
        </div>
      )}
    </section>
  );
}
