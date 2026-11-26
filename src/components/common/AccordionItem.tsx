import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { triggerHaptic } from "../../lib/haptics";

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
  return (
    <div
      className={`bg-[#141417] border border-white/[0.08] rounded-3xl overflow-hidden shadow-[0_4px_20px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] ${className}`}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => {
          triggerHaptic("light");
          setIsOpen(!isOpen);
        }}
        className="w-full flex items-center justify-between p-5 transition-colors hover:bg-white/5 active:bg-white/10 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#30D158]/70 focus-visible:ring-inset cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          {icon}
          <h3 className="font-bold text-xs text-white uppercase tracking-wider">
            {title}
          </h3>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#8E8E93] transition-transform duration-200 ${isOpen ? "rotate-180 text-white" : ""}`}
        />
      </button>
      <div
        className={`grid transition-all duration-300 ease-in-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="overflow-hidden">
          <div className="p-5 pt-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
