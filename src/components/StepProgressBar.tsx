import React from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { STEP_DEFINITIONS, CurriculumStep, ORDERED_STEPS } from "../types";
import {
  CheckCircle2,
  Lock,
  ArrowRight,
  Download,
  BookOpen,
  Layers,
  FileText,
  FolderOpen,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  Menu,
  Maximize2,
  Minimize2,
} from "lucide-react";

interface StepProgressBarProps {
  onOpenCoverageModal: () => void;
  onOpenImportExportModal: () => void;
  onOpenDriveModal?: () => void;
  onOpenResetModal?: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  viewMode?: "document" | "chapter";
  onChangeViewMode?: (mode: "document" | "chapter") => void;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
}

export const StepProgressBar: React.FC<StepProgressBarProps> = ({
  onOpenCoverageModal,
  onOpenImportExportModal,
  onOpenDriveModal,
  onOpenResetModal,
  isSidebarOpen = true,
  onToggleSidebar,
  viewMode = "document",
  onChangeViewMode,
  onExpandAll,
  onCollapseAll,
}) => {
  const {
    currentStep,
    setCurrentStep,
    stepStatuses,
    isStepUnlocked,
    dossier,
    setIsCurriculaModalOpen,
    savedProjects,
    openPromptModalForStep,
    setIsBrondocumentenModalOpen,
  } = useCurriculum();

  const activeDef = STEP_DEFINITIONS.find((d) => d.step === currentStep) || STEP_DEFINITIONS[0];
  const activeStatus = stepStatuses[currentStep];
  const totalBrondocs =
    (dossier?.aanvullendeDocumenten || []).length +
    (dossier?.beroepsprofiel?.uploadedProfileDoc ? 1 : 0);

  return (
    <div id="step-progress-bar-container" className="bg-white border-b border-stone-200 shadow-xs sticky top-0 z-20">
      {/* Top Banner: Document Title & Inhoudsopgave Toggle */}
      <div className="bg-stone-900 text-stone-100 px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onToggleSidebar && (
            <button
              id="btn-toggle-inhoudsopgave"
              type="button"
              onClick={onToggleSidebar}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 hover:text-white border border-stone-700 transition text-xs font-semibold"
              title="Open of sluit de inhoudsopgave van het document"
            >
              <Menu className="w-3.5 h-3.5 text-emerald-400" />
              <span>Inhoudsopgave</span>
            </button>
          )}

          <div className="flex items-center gap-2 font-medium">
            <span className="hidden sm:inline text-stone-400">Curriculum:</span>
            <strong className="text-white font-bold tracking-tight">
              {dossier?.beroepsprofiel?.opleiding || "HBO Opleiding"}
            </strong>
            <span className="hidden md:inline text-[11px] px-2 py-0.2 rounded bg-stone-800 text-stone-300 border border-stone-700">
              NLQF 6 • 240 EC
            </span>
          </div>
        </div>

        {/* View mode toggle & Curricula switcher */}
        <div className="flex items-center gap-2">
          {onChangeViewMode && (
            <div className="flex items-center bg-stone-800 p-0.5 rounded-lg border border-stone-700 text-[11px]">
              <button
                type="button"
                onClick={() => onChangeViewMode("document")}
                className={`px-2.5 py-1 rounded-md font-bold transition flex items-center gap-1 ${
                  viewMode === "document"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-stone-300 hover:text-white"
                }`}
                title="Gehele curriculum als één uitklapbaar document"
              >
                <FileText className="w-3 h-3" />
                <span className="hidden sm:inline">Volledig Dossier</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeViewMode("chapter")}
                className={`px-2.5 py-1 rounded-md font-bold transition flex items-center gap-1 ${
                  viewMode === "chapter"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-stone-300 hover:text-white"
                }`}
                title="Focus per specifieke stap"
              >
                <Layers className="w-3 h-3" />
                <span className="hidden sm:inline">Per Stap</span>
              </button>
            </div>
          )}

          {currentStep === 0 ? (
            <button
              id="btn-progress-bar-switch-curricula"
              type="button"
              onClick={() => setIsCurriculaModalOpen(true)}
              className="text-stone-300 hover:text-emerald-300 text-[11px] font-semibold underline decoration-stone-600 hover:decoration-emerald-400 underline-offset-2 transition cursor-pointer"
            >
              Curricula ({(savedProjects || []).length})
            </button>
          ) : (
            <button
              id="btn-progress-bar-back-step0"
              type="button"
              onClick={() => setCurrentStep(0)}
              className="text-stone-300 hover:text-emerald-300 text-[11px] font-semibold underline decoration-stone-600 hover:decoration-emerald-400 underline-offset-2 transition cursor-pointer"
              title="Terug naar 0. Start & Curricula Overzicht"
            >
              0. Start
            </button>
          )}
        </div>
      </div>

      {/* Responsive Stappen Navigatie */}
      <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Step Selector Dropdown / Pills */}
          <div className="flex items-center gap-2 flex-1 min-w-[280px]">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider shrink-0">
              Stap:
            </span>
            <div className="relative flex-1 max-w-md">
              <select
                id="select-active-chapter"
                value={currentStep}
                onChange={(e) => {
                  const step = Number(e.target.value) as CurriculumStep;
                  if (isStepUnlocked(step)) setCurrentStep(step);
                }}
                className="w-full text-xs font-bold text-stone-900 bg-white border border-stone-300 rounded-lg py-1.5 pl-3 pr-8 focus:outline-none focus:ring-2 focus:ring-stone-900 shadow-2xs cursor-pointer"
              >
                {STEP_DEFINITIONS.map((def) => {
                  const status = stepStatuses[def.step];
                  const isApproved = status?.isApproved;
                  const isUnlocked = isStepUnlocked(def.step);
                  return (
                    <option
                      key={def.step}
                      value={def.step}
                      disabled={!isUnlocked}
                    >
                      {def.korteNaam} {isApproved ? "✓ (Goedgekeurd)" : !isUnlocked ? "🔒 (Vergrendeld)" : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Previous & Next Step Arrows */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={currentStep <= 0}
                onClick={() => setCurrentStep((currentStep - 1) as CurriculumStep)}
                className="px-2 py-1 text-xs font-bold rounded border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed"
                title="Vorige stap"
              >
                ←
              </button>
              <button
                type="button"
                disabled={currentStep >= 11 || !isStepUnlocked((currentStep + 1) as CurriculumStep)}
                onClick={() => setCurrentStep((currentStep + 1) as CurriculumStep)}
                className="px-2 py-1 text-xs font-bold rounded border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed"
                title="Volgende stap"
              >
                →
              </button>
            </div>
          </div>

          {/* Quick Expand/Collapse & Modal Buttons */}
          <div className="flex items-center gap-2">
            {onExpandAll && onCollapseAll && (
              <div className="hidden md:flex items-center gap-1.5 mr-2 text-xs">
                <button
                  type="button"
                  onClick={onExpandAll}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-stone-600 hover:text-stone-900 hover:bg-stone-200/60 font-semibold transition"
                  title="Klap alle secties in het document uit"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Alles Uitklappen</span>
                </button>
                <span>|</span>
                <button
                  type="button"
                  onClick={onCollapseAll}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-stone-600 hover:text-stone-900 hover:bg-stone-200/60 font-semibold transition"
                  title="Klap alle secties in het document in"
                >
                  <Minimize2 className="w-3.5 h-3.5 text-stone-500" />
                  <span>Alles Inklappen</span>
                </button>
              </div>
            )}

            {/* Brondocumenten Beheer knop */}
            <button
              id="btn-open-brondocs-bar"
              type="button"
              onClick={() => setIsBrondocumentenModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 hover:bg-indigo-100 transition shadow-2xs cursor-pointer"
              title="Brondocumenten uploaden, duiden en beheren"
            >
              <FolderOpen className="w-3.5 h-3.5 text-indigo-600" />
              <span>Brondocumenten</span>
              <span className="text-[10px] font-bold bg-indigo-200 text-indigo-900 px-1.5 py-0.2 rounded-full">
                {totalBrondocs}
              </span>
            </button>

            {/* AI Prompt Opties knop per stap */}
            <button
              id="btn-open-step-prompts-bar"
              type="button"
              onClick={() => openPromptModalForStep(currentStep)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-stone-100 border border-stone-200 text-stone-800 hover:bg-stone-200 transition shadow-2xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-stone-600" />
              <span className="hidden sm:inline">AI Prompts</span>
            </button>

            {/* Dekkingscontrole knop */}
            <button
              id="btn-check-coverage"
              type="button"
              onClick={onOpenCoverageModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 transition shadow-2xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Controleer Dekking</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
