import React, { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { triggerHaptic } from "../../lib/haptics";
import { useIsNothingTheme } from "../../lib/theme";

export function AccordionItem({
  title,
  icon,
  children,
  defaultOpen = false,
  className = "",
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const isNothing = useIsNothingTheme();
  const baseId = useId();
  const triggerId = `${baseId}-trigger`;
  const panelId = `${baseId}-panel`;
  return (
    <div
      className={
        isNothing
          ? `nothing-card rounded-2xl overflow-hidden ${className}`
          : `bg-[var(--surface-card)] border border-white/[0.08] rounded-3xl overflow-hidden shadow-[0_4px_20px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] ${className}`
      }
    >
      <button
        id={triggerId}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => {
          triggerHaptic("light");
          setIsOpen(!isOpen);
        }}
        className="w-full min-h-[44px] flex items-center justify-between p-4 hover:bg-white/5 active:scale-[0.97] transition-[transform,background-color] duration-150 ease-out text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-inset cursor-pointer"
      >
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="font-semibold text-base text-white tracking-tight">
            {title}
          </h3>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-200 ease-out ${isOpen ? "rotate-180 text-white" : ""}`}
        />
      </button>
      <div
        id={panelId}
        role="region"
        aria-labelledby={triggerId}
        className="accordion-body"
        data-open={isOpen}
      >
        <div className="p-4 pt-0">{children}</div>
      </div>
    </div>
  );
}
