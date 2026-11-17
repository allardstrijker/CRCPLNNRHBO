import React, { useState, useEffect } from "react";
import { CurriculumStep, STEP_DEFINITIONS } from "../../types";
import { useCurriculum } from "../../context/CurriculumContext";
import { getStepPrompts, StepPromptItem } from "../../utils/stepPromptsUtil";
import {
  Sparkles,
  Copy,
  Check,
  Download,
  X,
  Bot,
  Lightbulb,
  Layers,
  ArrowRight,
  ExternalLink,
} from "lucide-react";

interface StepPromptOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialStep?: CurriculumStep;
}

export const StepPromptOptionsModal: React.FC<StepPromptOptionsModalProps> = ({
  isOpen,
  onClose,
  initialStep,
}) => {
  const { dossier, currentStep: appCurrentStep, setIsAIDrawerOpen } = useCurriculum();
  const [selectedStep, setSelectedStep] = useState<CurriculumStep>(initialStep ?? appCurrentStep ?? 0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialStep !== undefined) {
      setSelectedStep(initialStep);
    } else if (isOpen && appCurrentStep !== undefined) {
      setSelectedStep(appCurrentStep);
    }
  }, [isOpen, initialStep, appCurrentStep]);

  const prompts = getStepPrompts(selectedStep, dossier);
  const [activePromptIndex, setActivePromptIndex] = useState<number>(0);

  // Reset active prompt index when selected step changes
  useEffect(() => {
    setActivePromptIndex(0);
  }, [selectedStep]);

  if (!isOpen) return null;

  const currentDef = STEP_DEFINITIONS.find((d) => d.step === selectedStep) || STEP_DEFINITIONS[0];
  const activePrompt: StepPromptItem | undefined = prompts[activePromptIndex] || prompts[0];

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleDownload = (prompt: StepPromptItem) => {
    const blob = new Blob([prompt.promptText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `onderdeel-${selectedStep}-${prompt.titel.replace(/[^a-z0-9]/gi, "_").toLowerCase()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenInAIDrawer = (text: string) => {
    navigator.clipboard.writeText(text);
    setIsAIDrawerOpen(true);
    onClose();
  };

  return (
    <div
      id="step-prompt-options-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="step-prompt-options-modal-container"
        className="relative bg-white rounded-2xl shadow-2xl max-w-4xl w-full border border-stone-200 overflow-hidden my-4 flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-stone-900 text-white flex items-center justify-between border-b border-stone-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shadow-2xs">
              <Sparkles className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-200 border border-indigo-400/20">
                  AI Prompt Bibliotheek
                </span>
                <span className="text-xs text-stone-400 font-medium">
                  Onderdeel {selectedStep} van 11
                </span>
              </div>
              <h3 className="text-base font-bold text-white mt-0.5">
                Onderwijskundige AI-Prompts voor {currentDef.titel}
              </h3>
            </div>
          </div>

          <button
            id="btn-close-prompt-modal"
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Selector Ribbon */}
        <div className="px-6 py-2.5 bg-stone-100/80 border-b border-stone-200 flex items-center gap-1.5 overflow-x-auto shrink-0 scrollbar-thin">
          <span className="text-[11px] font-bold text-stone-500 mr-1 shrink-0 uppercase tracking-wider">
            Onderdeel:
          </span>
          {STEP_DEFINITIONS.map((def) => {
            const isSel = def.step === selectedStep;
            return (
              <button
                key={def.step}
                type="button"
                onClick={() => setSelectedStep(def.step)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  isSel
                    ? "bg-indigo-600 text-white shadow-2xs font-bold"
                    : "bg-white text-stone-700 hover:bg-stone-200 border border-stone-200"
                }`}
              >
                {def.korteNaam}
              </button>
            );
          })}
        </div>

        {/* Modal Body: Left menu with prompts, Right with prompt details */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Prompt Tabs List */}
          <div className="w-full md:w-80 border-b md:border-b-0 md:border-r border-stone-200 bg-stone-50/50 p-4 overflow-y-auto space-y-2 shrink-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-2">
              Beschikbare Prompts ({prompts.length})
            </div>
            {prompts.map((prompt, idx) => {
              const isActive = idx === activePromptIndex;
              return (
                <button
                  key={prompt.id}
                  type="button"
                  onClick={() => setActivePromptIndex(idx)}
                  className={`w-full text-left p-3 rounded-xl border transition-all text-xs ${
                    isActive
                      ? "bg-white border-indigo-400 shadow-sm ring-1 ring-indigo-300 text-stone-900"
                      : "bg-white/60 border-stone-200 text-stone-700 hover:bg-white hover:border-stone-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">
                      {prompt.categorie}
                    </span>
                    {isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-600"></span>
                    )}
                  </div>
                  <div className="font-bold text-stone-900 line-clamp-2 leading-snug">
                    {prompt.titel}
                  </div>
                  <div className="text-[11px] text-stone-500 line-clamp-1 mt-1">
                    {prompt.doel}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Prompt Content View */}
          <div className="flex-1 p-5 overflow-y-auto flex flex-col space-y-4">
            {activePrompt ? (
              <>
                {/* Prompt Info Header */}
                <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-200">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 mb-1 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Doel van deze prompt</span>
                      </div>
                      <h4 className="text-sm font-bold text-stone-900">
                        {activePrompt.titel}
                      </h4>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {activePrompt.beschrijving}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(activePrompt.promptText, activePrompt.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-2xs ${
                          copiedId === activePrompt.id
                            ? "bg-emerald-600 text-white"
                            : "bg-indigo-600 hover:bg-indigo-700 text-white"
                        }`}
                        title="Kopieer prompt naar klembord"
                      >
                        {copiedId === activePrompt.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Gekopieerd!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Kopieer Prompt</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownload(activePrompt)}
                        className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-600 transition"
                        title="Download prompt als .txt bestand"
                      >
                        <Download className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenInAIDrawer(activePrompt.promptText)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold transition"
                        title="Kopieer en open direct in de ingebouwde AI Designer Assistent"
                      >
                        <Bot className="w-3.5 h-3.5 text-indigo-600" />
                        <span className="hidden sm:inline">In AI Assistent</span>
                      </button>
                    </div>
                  </div>

                  {activePrompt.tips && activePrompt.tips.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-indigo-100 flex items-start gap-2 text-[11px] text-indigo-900">
                      <Lightbulb className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Tips voor het beste resultaat: </strong>
                        {activePrompt.tips.join(" • ")}
                      </div>
                    </div>
                  )}
                </div>

                {/* Prompt Code Container */}
                <div className="flex-1 flex flex-col min-h-[260px]">
                  <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-1 px-1">
                    <span>Gegenereerde Prompt (met uw actuele curriculum-context):</span>
                    <span>{activePrompt.promptText.length} tekens</span>
                  </div>
                  <div className="relative flex-1 rounded-xl border border-stone-200 bg-stone-900 text-stone-100 p-4 font-mono text-xs overflow-auto leading-relaxed shadow-inner max-h-[380px] select-all">
                    <pre className="whitespace-pre-wrap font-sans text-xs text-stone-200 leading-relaxed">
                      {activePrompt.promptText}
                    </pre>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-8 text-center text-stone-500">
                Selecteer een prompt uit de linkerlijst.
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-stone-700">Geschikt voor:</span>
            <span className="px-1.5 py-0.5 rounded bg-stone-200 text-stone-800 text-[10px] font-mono">
              Google Gemini
            </span>
            <span className="px-1.5 py-0.5 rounded bg-stone-200 text-stone-800 text-[10px] font-mono">
              ChatGPT (GPT-4o)
            </span>
            <span className="px-1.5 py-0.5 rounded bg-stone-200 text-stone-800 text-[10px] font-mono">
              Claude 3.5 Sonnet
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-800 transition"
            >
              Sluiten
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
