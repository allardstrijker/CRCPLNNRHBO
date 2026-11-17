import React, { useState } from "react";
import { ZELCOM_DEFINITIONS, ZelcomLevel } from "../types";
import {
  Compass,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Layers,
  GraduationCap,
  Users,
  Brain,
  ShieldCheck,
  Award,
} from "lucide-react";

interface ZelcomModelGuideProps {
  compact?: boolean;
  selectedLevel?: ZelcomLevel;
  onSelectLevel?: (level: ZelcomLevel) => void;
  showMillerBridge?: boolean;
}

export const ZelcomModelGuide: React.FC<ZelcomModelGuideProps> = ({
  compact = false,
  selectedLevel,
  onSelectLevel,
  showMillerBridge = true,
}) => {
  const [isExpanded, setIsExpanded] = useState(!compact);

  return (
    <div className="bg-white border border-[#E9B6AE] rounded-xl overflow-hidden shadow-2xs">
      {/* Header Bar */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="p-4 bg-gradient-to-r from-[#FAF4F0] via-white to-[#FAF4F0] border-b border-[#E9B6AE] cursor-pointer flex items-center justify-between gap-3 select-none"
      >
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded-lg bg-[#D91E0F] text-white flex items-center justify-center shrink-0 shadow-2xs">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-sm font-bold text-[#1C1917]">
                Didactisch Niveaumodel: Zelcom
              </h3>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#F3E7E2] text-[#8A2A1C] border border-[#E9B6AE]">
                Uitgangspunt Beroepstaken & Curriculum
              </span>
            </div>
            <p className="text-xs text-[#57534E] mt-0.5">
              Kern van niveauverschil: toename in{" "}
              <strong className="text-[#8A2A1C]">complexiteit</strong> –{" "}
              <strong className="text-[#8A2A1C]">zelfstandigheid</strong> –{" "}
              <strong className="text-[#8A2A1C]">interdisciplinariteit</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            className="p-1 rounded text-[#57534E] hover:text-[#1C1917]"
            title={isExpanded ? "Inklappen" : "Uitklappen"}
          >
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-[#8A2A1C]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#8A2A1C]" />
            )}
          </button>
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="p-4 space-y-4">
          {/* Bridge explanation banner */}
          <div className="p-3 bg-[#FAF4F0] rounded-lg border border-[#E9B6AE] text-xs text-[#57534E] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start space-x-2.5">
              <Layers className="w-4 h-4 text-[#D91E0F] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[#1C1917] block">
                  Didactische fasering (Macro naar Micro):
                </span>
                <span>
                  In eerste instantie hanteren we het <strong>Zelcom-model</strong> voor beroepstaken, deeltaken en de globale curriculumopbouw.
                  Pas in de <strong>prestatie-indicatoren (leerprestaties en toetsing)</strong> van de cursussen gaan we uit van <strong>Miller's Piramide</strong>.
                </span>
              </div>
            </div>
            {showMillerBridge && (
              <div className="flex items-center space-x-1.5 shrink-0 text-[11px] font-semibold bg-white px-2.5 py-1 rounded border border-[#E9B6AE] text-[#8A2A1C]">
                <span>Zelcom (Taken)</span>
                <ArrowRight className="w-3 h-3 text-[#D91E0F]" />
                <span>Miller (Cursusprestaties)</span>
              </div>
            )}
          </div>

          {/* Three Tier Grid: Laag, Midden, Hoog */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {(["Laag", "Midden", "Hoog"] as ZelcomLevel[]).map((level) => {
              const def = ZELCOM_DEFINITIONS[level];
              const isSelected = selectedLevel === level;

              return (
                <div
                  key={level}
                  onClick={() => onSelectLevel && onSelectLevel(level)}
                  className={`rounded-xl border transition p-4 flex flex-col justify-between space-y-3 ${
                    isSelected
                      ? "bg-white border-[#D91E0F] ring-2 ring-[#D91E0F]/20 shadow-sm"
                      : "bg-[#FAF4F0]/40 hover:bg-[#FAF4F0] border-[#E9B6AE]"
                  } ${onSelectLevel ? "cursor-pointer" : ""}`}
                >
                  {/* Top Level Header */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                          level === "Laag"
                            ? "bg-sky-50 text-sky-900 border-sky-300"
                            : level === "Midden"
                            ? "bg-amber-50 text-amber-900 border-amber-300"
                            : "bg-emerald-50 text-emerald-900 border-emerald-300"
                        }`}
                      >
                        {level} Niveau
                      </span>
                      <span className="text-[11px] font-semibold text-[#8A2A1C]">
                        {level === "Laag"
                          ? "Propedeuse"
                          : level === "Midden"
                          ? "Hoofdfase 1"
                          : "Hoofdfase 2"}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-[#1C1917] pt-1">
                      {def.fase}
                    </h4>
                  </div>

                  {/* Dimension Breakdown */}
                  <div className="space-y-2.5 text-xs">
                    {/* Complexiteit */}
                    <div className="flex items-start space-x-2">
                      <Brain className="w-3.5 h-3.5 text-[#D91E0F] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-[#1C1917] block text-[11px]">
                          Vraagstuk / Complexiteit:
                        </span>
                        <span className="text-[#57534E] leading-relaxed">
                          {def.vraagstuk}
                        </span>
                      </div>
                    </div>

                    {/* Zelfstandigheid */}
                    <div className="flex items-start space-x-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#D91E0F] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-[#1C1917] block text-[11px]">
                          Zelfstandigheid & Begeleiding:
                        </span>
                        <span className="text-[#57534E] leading-relaxed">
                          {def.begeleiding}
                        </span>
                      </div>
                    </div>

                    {/* Interdisciplinariteit */}
                    <div className="flex items-start space-x-2">
                      <Users className="w-3.5 h-3.5 text-[#D91E0F] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-[#1C1917] block text-[11px]">
                          Interdisciplinariteit & Samenwerking:
                        </span>
                        <span className="text-[#57534E] leading-relaxed">
                          {def.interdisciplinariteit}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Laat zien / Handelingswerkwoorden */}
                  <div className="pt-2 border-t border-[#E9B6AE]/60">
                    <div className="flex items-center space-x-1.5 mb-1.5">
                      <Award className="w-3.5 h-3.5 text-[#8A2A1C]" />
                      <span className="text-[11px] font-bold text-[#8A2A1C]">
                        Laat zien:
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {def.laatZien.map((verb) => (
                        <span
                          key={verb}
                          className="px-2 py-0.5 rounded bg-white text-[#1C1917] text-[10px] font-medium border border-[#E9B6AE]"
                        >
                          {verb}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer note on Miller integration */}
          <div className="flex items-center justify-between text-[11px] text-[#57534E] pt-1">
            <div className="flex items-center space-x-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-[#8A2A1C]" />
              <span>
                <strong>Constructive Alignment:</strong> Deeltaken op Zelcom-niveau worden in cursussen geconcretiseerd naar meetbare leerprestaties op Miller-niveau (Knows, Knows How, Shows How, Does).
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
