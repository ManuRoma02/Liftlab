/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";

interface OtaNotesViewProps {
  notes?: string;
  className?: string;
}

/**
 * Renders concise OTA update logs with highlighted bold keywords.
 * Parses markdown bold (**word**) and HTML bold (<b>word</b>).
 */
export function OtaNotesView({ notes, className = "" }: OtaNotesViewProps) {
  if (!notes || !notes.trim()) return null;

  const lines = notes
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  return (
    <div className={`flex flex-col gap-1 text-[11px] leading-relaxed ${className}`}>
      {lines.map((rawLine, lineIdx) => {
        // Strip leading bullet if already typed by user
        const line = rawLine.replace(/^[•\-\*]\s*/, "");
        // Split by **text** or <b>text</b>
        const parts = line.split(/(\*\*.*?\*\*|<b>.*?<\/b>)/g);
        return (
          <div key={lineIdx} className="flex items-start gap-2">
            <span className="text-[var(--accent-text)] shrink-0 select-none">•</span>
            <div className="flex-1 text-[var(--text-muted)] text-pretty">
              {parts.map((part, partIdx) => {
                if (part.startsWith("**") && part.endsWith("**")) {
                  return (
                    <strong key={partIdx} className="font-bold text-white tracking-tight">
                      {part.slice(2, -2)}
                    </strong>
                  );
                }
                if (part.startsWith("<b>") && part.endsWith("</b>")) {
                  return (
                    <strong key={partIdx} className="font-bold text-white tracking-tight">
                      {part.slice(3, -4)}
                    </strong>
                  );
                }
                return <span key={partIdx}>{part}</span>;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
