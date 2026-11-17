import React, { useState } from "react";
import { MillerLevel } from "../types";
import { BookOpen, Layers, Award, Target, HelpCircle } from "lucide-react";

interface MillerBadgeProps {
  level: MillerLevel;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  interactive?: boolean;
}

const MILLER_DETAILS: Record<
  MillerLevel,
  {
    label: string;
    korteBetekenis: string;
    toelichting: string;
    bloomVoorbeelden: string;
    toetsVormen: string;
    richtlijnJaar: string;
  }
> = {
  Knows: {
    label: "Weten",
    korteBetekenis: "Theorie & feitenkennis",
    toelichting:
      "De student beschikt over parate basiskennis, kan begrippen, theorieën en methoden benoemen en definiëren.",
    bloomVoorbeelden: "Beschrijven, benoemen, herkennen, rubriceren",
    toetsVormen: "Kennistoets, begrippentest, essay",
    richtlijnJaar: "Jaar 1 (Propedeuse basis)",
  },
  "Knows How": {
    label: "Weten hoe",
    korteBetekenis: "Toepassen & analyseren",
    toelichting:
      "De student begrijpt principes en relaties en kan theorie toepassen om casuïstiek en praktijkproblemen te analyseren.",
    bloomVoorbeelden: "Analyseren, verklaren, vergelijken, oplossen",
    toetsVormen: "Casusanalyse, praktijkopdracht, toets met open vragen",
    richtlijnJaar: "Jaar 1 & Jaar 2",
  },
  "Shows How": {
    label: "Laten zien",
    korteBetekenis: "Demonstreren in context",
    toelichting:
      "De student toont methodische bekwaamheid aan door een authentiek beroepsproduct te ontwerpen of demonstreren.",
    bloomVoorbeelden: "Ontwerpen, demonstreren, testen, onderbouwen",
    toetsVormen: "Beroepsproduct, criteriumgericht interview, assessment",
    richtlijnJaar: "Jaar 2 & Jaar 3",
  },
  Does: {
    label: "Doen",
    korteBetekenis: "Authentiek beroepshandelen",
    toelichting:
      "De student handelt zelfstandig in de reële beroepspraktijk, toont professioneel leiderschap en levert aantoonbare impact.",
    bloomVoorbeelden: "Realiseren, borgen, strategisch adviseren, regisseren",
    toetsVormen: "Afstudeerportfolio, beroepsproduct in praktijk, assessment",
    richtlijnJaar: "Jaar 4 (Afstuderen)",
  },
};

export const MillerBadge: React.FC<MillerBadgeProps> = ({
  level = "Shows How",
  size = "sm",
  showLabel = true,
  interactive = true,
}) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const info = MILLER_DETAILS[level] || MILLER_DETAILS["Shows How"];

  const colorStyles = {
    Knows: "bg-indigo-50 text-indigo-900 border-indigo-200",
    "Knows How": "bg-blue-50 text-blue-900 border-blue-200",
    "Shows How": "bg-violet-50 text-violet-900 border-violet-200",
    Does: "bg-emerald-50 text-emerald-900 border-emerald-300",
  }[level] || "bg-stone-50 text-stone-900 border-stone-200";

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
        title={`Miller-piramide: ${level} (${info.label})`}
      >
        <span>Miller: {level}</span>
        {showLabel && (
          <span className="font-normal opacity-80">
            ({info.label})
          </span>
        )}
        {interactive && <HelpCircle className="w-3 h-3 opacity-60 ml-0.5" />}
      </div>

      {interactive && showTooltip && (
        <div className="absolute z-50 bottom-full left-0 mb-2 w-72 p-3 bg-white text-stone-900 rounded-xl border border-stone-200 shadow-xl text-xs space-y-2 pointer-events-none animate-in fade-in zoom-in-95">
          <div className="flex items-center justify-between border-b border-stone-100 pb-1.5">
            <span className="font-bold text-stone-900">Miller-niveau: {level}</span>
            <span className="text-[10px] uppercase font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
              {info.label}
            </span>
          </div>

          <div className="space-y-1.5 text-[11px] text-stone-700">
            <p className="leading-relaxed text-stone-800">{info.toelichting}</p>

            <div className="flex items-start space-x-1.5 pt-1">
              <Layers className="w-3.5 h-3.5 text-stone-500 shrink-0 mt-0.5" />
              <span>
                <strong>Werkwoorden:</strong> {info.bloomVoorbeelden}
              </span>
            </div>

            <div className="flex items-start space-x-1.5">
              <Target className="w-3.5 h-3.5 text-stone-500 shrink-0 mt-0.5" />
              <span>
                <strong>Toetsvormen:</strong> {info.toetsVormen}
              </span>
            </div>

            <div className="flex items-start space-x-1.5">
              <BookOpen className="w-3.5 h-3.5 text-stone-500 shrink-0 mt-0.5" />
              <span>
                <strong>Richtlijn:</strong> {info.richtlijnJaar}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
