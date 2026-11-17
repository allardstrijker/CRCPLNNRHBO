import React, { useState } from "react";
import { GeneratedPromptInfo } from "../../utils/strategischeThemasUtil";
import {
  Sparkles,
  Copy,
  Check,
  Download,
  X,
  Bot,
  ExternalLink,
  BookOpen,
} from "lucide-react";
import { useCurriculum } from "../../context/CurriculumContext";

interface StrategischThemaPromptModalProps {
  promptInfo: GeneratedPromptInfo | null;
  onClose: () => void;
}

export const StrategischThemaPromptModal: React.FC<StrategischThemaPromptModalProps> = ({
  promptInfo,
  onClose,
}) => {
  const { setIsAIDrawerOpen } = useCurriculum();
  const [copied, setCopied] = useState(false);

  if (!promptInfo) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(promptInfo.promptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([promptInfo.promptText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${promptInfo.titel.replace(/[^a-z0-9]/gi, "_").toLowerCase()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenInAIDrawer = () => {
    // Copy and open drawer
    navigator.clipboard.writeText(promptInfo.promptText);
    setIsAIDrawerOpen(true);
    onClose();
  };

  return (
    <div
      id="strategisch-thema-prompt-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="strategisch-thema-prompt-modal-content"
        className="relative bg-white rounded-2xl shadow-2xl max-w-3xl w-full border border-stone-200 overflow-hidden my-6 flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-stone-900 text-white flex items-center justify-between border-b border-stone-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
              <Sparkles className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/30 text-emerald-200 border border-emerald-400/20">
                  {promptInfo.doel}
                </span>
                <span className="text-xs text-stone-400 font-medium">
                  {promptInfo.doelStap}
                </span>
              </div>
              <h3 className="text-base font-bold text-white mt-0.5">
                {promptInfo.titel}
              </h3>
            </div>
          </div>

          <button
            id="btn-close-prompt-modal"
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-bar with context description */}
        <div className="px-6 py-2.5 bg-emerald-50/70 border-b border-emerald-100 flex items-center justify-between text-xs text-emerald-950">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{promptInfo.toelichting}</span>
          </div>
          <span className="text-[11px] text-stone-500 hidden sm:inline">
            Direct bruikbaar in Gemini of ChatGPT
          </span>
        </div>

        {/* Prompt Content Area */}
        <div className="p-6 overflow-y-auto flex-1 font-mono text-xs bg-stone-900 text-stone-100 leading-relaxed select-all">
          <pre className="whitespace-pre-wrap font-sans text-xs text-stone-200">
            {promptInfo.promptText}
          </pre>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              id="btn-download-prompt-txt"
              type="button"
              onClick={handleDownloadTxt}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-stone-100 border border-stone-200 rounded-lg shadow-2xs transition"
            >
              <Download className="w-3.5 h-3.5 text-stone-500" />
              <span>Download .txt</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-open-prompt-in-ai"
              type="button"
              onClick={handleOpenInAIDrawer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg shadow-2xs transition"
            >
              <Bot className="w-4 h-4 text-emerald-700" />
              <span>Kopieer & Open AI Assistent</span>
            </button>

            <button
              id="btn-copy-prompt-modal"
              type="button"
              onClick={handleCopy}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg text-white shadow-xs transition ${
                copied
                  ? "bg-emerald-600 hover:bg-emerald-500"
                  : "bg-stone-900 hover:bg-stone-800"
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>Gekopieerd naar Klembord!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-white" />
                  <span>Kopieer Volledige Prompt</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
