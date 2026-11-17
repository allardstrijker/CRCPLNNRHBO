import React, { useState } from "react";
import { ZelcomLevel, ZELCOM_DEFINITIONS, getZelcomLevel, MillerLevel, CurriculumLevel } from "../types";
import { Brain, ShieldCheck, Users, Award, HelpCircle } from "lucide-react";

interface ZelcomBadgeProps {
  level?: ZelcomLevel | CurriculumLevel;
  millerNiveau?: MillerLevel;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  interactive?: boolean;
}

export const ZelcomBadge: React.FC<ZelcomBadgeProps> = ({
  level,
  millerNiveau,
  size = "sm",
  showLabel = true,
  interactive = true,
}) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const normalizedLevel = getZelcomLevel({ zelcomNiveau: level as ZelcomLevel, millerNiveau });
  const def = ZELCOM_DEFINITIONS[normalizedLevel];

  const colorStyles = {
    Laag: "bg-sky-50 text-sky-900 border-sky-300",
    Midden: "bg-amber-50 text-amber-900 border-amber-300",
    Hoog: "bg-emerald-50 text-emerald-900 border-emerald-300",
  }[normalizedLevel];

  const sizeStyles = {
    sm: "text-[10px] px-2 py-0.5",
    md: "text-xs px-2.5 py-1",
    lg: "text-sm px-3 py-1.5",
  }[size];

  return (
    <div className="relative inline-block">
      <div
        onMouseEnter={() => interactive && setShowTooltip(true)}
        onMouseLeave={() => interactive && setShowTooltip(false)}
        className={`inline-flex items-center space-x-1.5 font-bold rounded-md border ${colorStyles} ${sizeStyles} ${
          interactive ? "cursor-help" : ""
        } transition`}
        title={`${def.label}: ${def.vraagstuk}`}
      >
        <span>Zelcom: {normalizedLevel}</span>
        {showLabel && (
          <span className="font-normal opacity-80">
            ({normalizedLevel === "Laag" ? "Uitvoeren" : normalizedLevel === "Midden" ? "Ontwerpen" : "Sturen"})
          </span>
        )}
        {interactive && <HelpCircle className="w-3 h-3 opacity-60 ml-0.5" />}
      </div>

      {/* Interactive Tooltip / Popover on hover */}
      {interactive && showTooltip && (
        <div className="absolute z-50 bottom-full left-0 mb-2 w-72 p-3 bg-white text-[#1C1917] rounded-xl border border-[#E9B6AE] shadow-xl text-xs space-y-2 pointer-events-none animate-in fade-in zoom-in-95">
          <div className="flex items-center justify-between border-b border-[#E9B6AE] pb-1.5">
            <span className="font-bold text-[#8A2A1C]">{def.label}</span>
            <span className="text-[10px] uppercase font-bold text-[#57534E]">Zelcom</span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-start space-x-1.5">
              <Brain className="w-3.5 h-3.5 text-[#D91E0F] shrink-0 mt-0.5" />
              <span>
                <strong>Vraagstuk:</strong> {def.vraagstuk}
              </span>
            </div>
            <div className="flex items-start space-x-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D91E0F] shrink-0 mt-0.5" />
              <span>
                <strong>Zelfstandigheid:</strong> {def.begeleiding}
              </span>
            </div>
            <div className="flex items-start space-x-1.5">
              <Users className="w-3.5 h-3.5 text-[#D91E0F] shrink-0 mt-0.5" />
              <span>
                <strong>Samenwerking:</strong> {def.interdisciplinariteit}
              </span>
            </div>
          </div>

          <div className="pt-1.5 border-t border-[#E9B6AE]/60 text-[10px]">
            <span className="font-bold text-[#8A2A1C] flex items-center space-x-1 mb-1">
              <Award className="w-3 h-3 text-[#8A2A1C]" />
              <span>Laat zien:</span>
            </span>
            <span className="text-[#57534E]">{def.laatZien.join(", ")}</span>
          </div>
        </div>
      )}
    </div>
  );
};
