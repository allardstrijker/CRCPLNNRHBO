import React from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { STEP_DEFINITIONS } from "../types";
import {
  RotateCcw,
  Sparkles,
  AlertTriangle,
  X,
  Layers,
  ArrowRight,
  RefreshCw,
} from "lucide-react";

interface ResetCurriculumModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ResetCurriculumModal: React.FC<ResetCurriculumModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    dossier,
    currentStep,
    resetCurriculum,
    restartCurrentProfile,
    resetStep,
  } = useCurriculum();

  if (!isOpen) return null;

  const currentProfileTitle = dossier.beroepsprofiel?.titel || "Huidig Beroepsprofiel";
  const kerntakenCount = dossier.beroepsprofiel?.kerntaken?.length || 0;
  const currentStepDef = STEP_DEFINITIONS.find((d) => d.step === currentStep) || STEP_DEFINITIONS[0];

  const handleRestartCurrentStep = () => {
    resetStep(currentStep);
    onClose();
  };

  const handleRestartWithCurrentProfile = () => {
    restartCurrentProfile();
    onClose();
  };

  const handleFullFactoryReset = () => {
    resetCurriculum(true);
    onClose();
  };

  return (
    <div
      id="modal-reset-curriculum-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="modal-reset-curriculum-container"
        className="w-full max-w-xl bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden p-6 space-y-6 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F3E7E2] text-[#B91A10] flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">
                Opnieuw Beginnen / Curriculum Resetten
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Kies hoe je opnieuw wilt starten met het curriculumontwerp.
              </p>
            </div>
          </div>

          <button
            id="btn-close-reset-modal"
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Info Banner */}
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Let op:</strong> Bij opnieuw beginnen worden de stappen teruggezet naar Stap 1, zodat je de ontwerpcyclus opnieuw kunt doorlopen met schone gegevens en actuele prestaties.
          </div>
        </div>

        {/* Options */}
        <div className="space-y-3">
          {/* Option 0: Restart Current Step Only */}
          {currentStep > 0 && (
            <div className="p-4 rounded-xl border border-blue-200 hover:border-blue-500 bg-blue-50/20 hover:bg-blue-50/40 transition-all group">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-blue-600" />
                    <h4 className="text-sm font-bold text-stone-900 group-hover:text-blue-900">
                      Alleen Stap {currentStep} herstarten / opnieuw genereren
                    </h4>
                    <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                      Huidige Stap
                    </span>
                  </div>
                  <p className="text-xs text-stone-600">
                    Herstart alleen <strong>{currentStepDef?.titel || `Stap ${currentStep}`}</strong> met verse gegevens en herstelt de standaard didactische structuren zonder de rest van het curriculum te wissen.
                  </p>
                </div>

                <button
                  id="btn-confirm-restart-current-step"
                  type="button"
                  onClick={handleRestartCurrentStep}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors shrink-0 shadow-xs"
                >
                  <span>Stap {currentStep} Herstarten</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Option 1: Restart with Current Profile */}
          <div className="p-4 rounded-xl border border-stone-200 hover:border-emerald-500 bg-white hover:bg-emerald-50/20 transition-all group">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-sm font-bold text-stone-900 group-hover:text-emerald-800">
                    Opnieuw beginnen met huidig profiel
                  </h4>
                  <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                    Aanbevolen
                  </span>
                </div>
                <p className="text-xs text-stone-600">
                  Behoudt <strong>"{currentProfileTitle}"</strong> en de {kerntakenCount} kerntaken, maar zet alle vervolgstappen (deeltaken, prestaties, cursussen, weekplanningen) terug naar de beginstatus.
                </p>
              </div>

              <button
                id="btn-confirm-restart-current-profile"
                type="button"
                onClick={handleRestartWithCurrentProfile}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors shrink-0 shadow-xs"
              >
                <span>Huidig Profiel Herstarten</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Option 2: Full Factory Reset */}
          <div className="p-4 rounded-xl border border-stone-200 hover:border-[#B91A10] bg-white hover:bg-rose-50/20 transition-all group">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-[#B91A10]" />
                  <h4 className="text-sm font-bold text-stone-900 group-hover:text-[#8A2A1C]">
                    Volledige schone herstart (Blanco dossier)
                  </h4>
                </div>
                <p className="text-xs text-stone-600">
                  Wist alle huidige uitwerkingen, voorgaande versies en documenten volledig en start met een blanco dossier, klaar voor het uploaden van je eigen opleidingsdocumenten.
                </p>
              </div>

              <button
                id="btn-confirm-full-factory-reset"
                type="button"
                onClick={handleFullFactoryReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-black transition-colors shrink-0 shadow-xs"
              >
                <span>Volledig Schoon Beginnen</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-2 border-t border-stone-100">
          <button
            id="btn-cancel-reset"
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors"
          >
            Annuleren
          </button>
        </div>
      </div>
    </div>
  );
};
