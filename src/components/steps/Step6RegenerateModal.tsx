import React, { useState } from "react";
import { Sparkles, RefreshCw, Layers, CheckCircle2, X, AlertTriangle, ArrowRight } from "lucide-react";
import { useCurriculum } from "../../context/CurriculumContext";

interface Step6RegenerateModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeYear: number;
  totalEC?: number;
  onRegenerate: (scope: "all" | "year" | "sync") => void;
  isLoading?: boolean;
}

export const Step6RegenerateModal: React.FC<Step6RegenerateModalProps> = ({
  isOpen,
  onClose,
  activeYear,
  totalEC = 240,
  onRegenerate,
  isLoading = false,
}) => {
  const { dossier } = useCurriculum();
  const numYears = (dossier.leerjaren || []).length || 4;
  const [selectedOption, setSelectedOption] = useState<"all" | "year" | "sync">("all");

  if (!isOpen) return null;

  const handleConfirm = () => {
    onRegenerate(selectedOption);
  };

  return (
    <div
      id="modal-step6-regenerate"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl max-w-xl w-full p-6 space-y-5 text-stone-900">
        <div className="flex items-start justify-between border-b border-stone-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-100 text-purple-700">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-950">
                Opleidingsprogramma & Cursussen Opnieuw Genereren
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Stap 6: Automatische toewijzing van deeltaken, prestaties op eindniveau en strategische thema's
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <p className="text-xs text-stone-600 leading-relaxed">
            Selecteer hoe u het toetsprogramma wilt herstellen of opnieuw genereren. Het systeem zorgt dat elke cursus direct wordt voorzien van de juiste deeltaken (~1 per 5 EC), de bijbehorende prestaties op eindniveau en gekoppelde strategische thema's.
          </p>

          <div className="space-y-2.5 pt-1">
            {/* Optie 1: Volledig curriculum (4 jaren) */}
            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                selectedOption === "all"
                  ? "border-purple-600 bg-purple-50/60 ring-2 ring-purple-600/20"
                  : "border-stone-200 bg-white hover:bg-stone-50"
              }`}
            >
              <input
                type="radio"
                name="regen-scope"
                checked={selectedOption === "all"}
                onChange={() => setSelectedOption("all")}
                className="mt-1 text-purple-600 focus:ring-purple-500"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-stone-900">
                    Genereer Alle {numYears} Leerjaren Opnieuw ({totalEC} EC)
                  </span>
                  <span className="text-[10px] uppercase font-bold px-1.5 py-0.2 rounded bg-purple-200 text-purple-900">
                    Aanbevolen
                  </span>
                </div>
                <p className="text-[11px] text-stone-600 mt-1 leading-relaxed">
                  Bouwt een compleet toetsprogramma op met evenredige verdeling van EC's per leerjaar. Wijst systematisch alle deeltaken toe op passend Zelcom-niveau, koppelt alle eindprestaties en verweeft de strategische thema's.
                </p>
              </div>
            </label>

            {/* Optie 2: Alleen actief leerjaar */}
            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                selectedOption === "year"
                  ? "border-purple-600 bg-purple-50/60 ring-2 ring-purple-600/20"
                  : "border-stone-200 bg-white hover:bg-stone-50"
              }`}
            >
              <input
                type="radio"
                name="regen-scope"
                checked={selectedOption === "year"}
                onChange={() => setSelectedOption("year")}
                className="mt-1 text-purple-600 focus:ring-purple-500"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-stone-900">
                    Genereer Cursussen voor Leerjaar {activeYear} Opnieuw (60 EC)
                  </span>
                </div>
                <p className="text-[11px] text-stone-600 mt-1 leading-relaxed">
                  {activeYear === 1
                    ? "Behoudt de overige leerjaren, maar herbouwt Leerjaar 1 met compacte cursussen van bij voorkeur 5 EC (maximaal 10 EC) voor 60 EC totaal, inclusief deeltaken, prestaties en strategische thema's."
                    : `Behoudt de overige leerjaren, maar herbouwt Leerjaar ${activeYear} met gebalanceerde cursussen inclusief deeltaken, prestaties en strategische thema's conform het niveau van dit jaar.`}
                </p>
              </div>
            </label>

            {/* Optie 3: Alleen synchroniseren (bestaande titels en EC behouden) */}
            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                selectedOption === "sync"
                  ? "border-purple-600 bg-purple-50/60 ring-2 ring-purple-600/20"
                  : "border-stone-200 bg-white hover:bg-stone-50"
              }`}
            >
              <input
                type="radio"
                name="regen-scope"
                checked={selectedOption === "sync"}
                onChange={() => setSelectedOption("sync")}
                className="mt-1 text-purple-600 focus:ring-purple-500"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-stone-900">
                    Koppel & Synchroniseer Bestaande Cursussen
                  </span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-stone-100 text-stone-700">
                    Behoud titels
                  </span>
                </div>
                <p className="text-[11px] text-stone-600 mt-1 leading-relaxed">
                  Behoudt al uw huidige cursusnamen en studiepunten, maar zorgt dat elke cursus direct wordt aangevuld met ontbrekende deeltaken, bijbehorende eindprestaties en strategische thema's.
                </p>
              </div>
            </label>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] leading-relaxed">
            {selectedOption === "all"
              ? "Let op: Het volledig opnieuw genereren overschrijft de cursussen in alle 4 de leerjaren met een geoptimaliseerd programma."
              : selectedOption === "year"
              ? `Let op: Alleen de cursussen in Leerjaar ${activeYear} worden opnieuw opgebouwd.`
              : "Uw bestaande cursussen blijven behouden; alleen ontbrekende deeltaken, prestaties en thema's worden aangevuld."}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-stone-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 text-xs font-semibold text-stone-600 hover:text-stone-900 rounded-lg hover:bg-stone-100 transition cursor-pointer"
          >
            Annuleren
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Genereren...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>
                  {selectedOption === "all"
                    ? `Genereer Alle ${numYears} Leerjaren Opnieuw`
                    : selectedOption === "year"
                    ? `Genereer Leerjaar ${activeYear} Opnieuw`
                    : "Synchroniseer Cursussen Nu"}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
