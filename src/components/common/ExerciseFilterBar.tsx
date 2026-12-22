import React from "react";
import { triggerHaptic } from "../../lib/haptics";
import { useIsNothingTheme } from "../../lib/theme";
import { ChevronDown, Dumbbell, Layers } from "lucide-react";

export interface ExerciseFilterBarProps {
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  categories?: string[];
  counts?: Record<string, number>;
  selectedEquipment?: string;
  onSelectEquipment?: (equipment: string) => void;
  equipments?: string[];
  t: (key: string) => string;
  className?: string;
}

const DEFAULT_CATEGORIES = [
  "All",
  "Chest",
  "Back",
  "Legs",
  "Shoulders",
  "Arms",
  "Core",
  "Cardio",
  "Functional",
];

export const ExerciseFilterBar: React.FC<ExerciseFilterBarProps> = React.memo(({
  selectedCategory,
  onSelectCategory,
  categories = DEFAULT_CATEGORIES,
  counts,
  selectedEquipment,
  onSelectEquipment,
  equipments,
  t,
  className = "",
}) => {
  const isNothing = useIsNothingTheme();

  const formatCategory = (cat: string) => {
    if (cat.toLowerCase() === "all") return t("all") || "Tutti i muscoli";
    return t(cat.toLowerCase()) || cat;
  };

  const formatEquipment = (eq: string) => {
    if (eq.toLowerCase() === "all") return t("all") || "Tutte le attrezzature";
    return t(eq.toLowerCase()) || eq;
  };

  const hasEquipment = Boolean(equipments && equipments.length > 0 && onSelectEquipment);

  return (
    <div className={`w-full grid ${hasEquipment ? "grid-cols-2" : "grid-cols-1"} gap-2 ${className}`}>
      {/* Category / Muscle Group Dropdown */}
      <div className="relative group min-h-[44px]">
        <div
          className={`min-h-[44px] flex items-center justify-between gap-2 pl-3 pr-[9px] py-2 rounded-xl text-[13px] font-semibold transition-colors pointer-events-none border ${
            isNothing
              ? "bg-[var(--surface-card)] active:bg-[var(--surface-raised)] border-[#262626] text-[#E8E8E8] group-focus-within:border-[var(--accent-primary)]"
              : "bg-[var(--surface-card)] active:bg-[var(--surface-raised)] border-white/10 text-[var(--text-primary)] shadow-sm group-focus-within:border-[var(--accent-primary)] group-focus-within:ring-1 group-focus-within:ring-[var(--accent-primary)]/40"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Dumbbell className="w-3.5 h-3.5 shrink-0 text-[var(--accent-text)]" />
            <span className="truncate">
              {formatCategory(selectedCategory)}
            </span>
            {counts && counts[selectedCategory] !== undefined && (
              <span
                className={`text-[11px] tabular-nums px-2 py-0.5 rounded-full shrink-0 font-bold ${
                  isNothing
                    ? "bg-[var(--surface-raised)] text-[var(--text-muted)] border border-[#262626]"
                    : "bg-white/10 text-[var(--text-muted)]"
                }`}
              >
                {counts[selectedCategory]}
              </span>
            )}
          </div>
          <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ease-out group-focus-within:rotate-180" />
        </div>
        <select
          aria-label={t("filter_by_muscle") || "Filtra per gruppo muscolare"}
          value={selectedCategory}
          onChange={(e) => {
            triggerHaptic("selection");
            onSelectCategory(e.target.value);
          }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base bg-transparent z-10"
        >
          {categories.map((cat) => {
            const count = counts ? counts[cat] : undefined;
            const label = formatCategory(cat) + (count !== undefined ? ` (${count})` : "");
            return (
              <option
                key={cat}
                value={cat}
                className="bg-[var(--surface-modal)] text-[var(--text-primary)] py-1"
              >
                {label}
              </option>
            );
          })}
        </select>
      </div>

      {/* Equipment Dropdown */}
      {hasEquipment && (
        <div className="relative group min-h-[44px]">
          <div
            className={`min-h-[44px] flex items-center justify-between gap-2 pl-3 pr-[9px] py-2 rounded-xl text-[13px] font-semibold transition-colors pointer-events-none border ${
              isNothing
                ? "bg-[var(--surface-card)] active:bg-[var(--surface-raised)] border-[#262626] text-[#E8E8E8] group-focus-within:border-[#E8E8E8]"
                : "bg-[var(--surface-card)] active:bg-[var(--surface-raised)] border-white/10 text-[var(--text-primary)] shadow-sm group-focus-within:border-[var(--accent-primary)] group-focus-within:ring-1 group-focus-within:ring-[var(--accent-primary)]/40"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Layers className={`w-3.5 h-3.5 shrink-0 ${isNothing ? "text-[var(--text-primary)]" : "text-[var(--accent-text)]"}`} />
              <span className="truncate">
                {formatEquipment(selectedEquipment || "All")}
              </span>
            </div>
            <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ease-out group-focus-within:rotate-180" />
          </div>
          <select
            aria-label={t("filter_by_equipment") || "Filtra per attrezzatura"}
            value={selectedEquipment || "All"}
            onChange={(e) => {
              triggerHaptic("selection");
              onSelectEquipment!(e.target.value);
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base bg-transparent z-10"
          >
            {equipments!.map((eq) => (
              <option
                key={eq}
                value={eq}
                className="bg-[var(--surface-modal)] text-[var(--text-primary)] py-1"
              >
                {formatEquipment(eq)}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
});
