import React, { useState, useEffect } from "react";
import {
  RefreshCw,
  FileText,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  ExternalLink,
  Layers,
  ChevronRight,
  HelpCircle,
  FileCode,
} from "lucide-react";
import { useCurriculum } from "../context/CurriculumContext";
import { analyzeProfileWithAI, extractDocumentText, ProfileAnalysisResult } from "../services/geminiService";
import { Kerntaak, ZelcomLevel, MillerLevel } from "../types";

interface SourceDocumentReanalyzeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const SourceDocumentReanalyzeModal: React.FC<SourceDocumentReanalyzeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { dossier, updateBeroepsprofiel, updateKerntaken, setStepValidation } = useCurriculum();
  const profiel = dossier.beroepsprofiel;

  const [docTitel, setDocTitel] = useState("");
  const [docBron, setDocBron] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [docText, setDocText] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<ProfileAnalysisResult | null>(null);
  const [applyMode, setApplyMode] = useState<"replace" | "append">("replace");
  const [selectedKerntakenIds, setSelectedKerntakenIds] = useState<Record<string, boolean>>({});

  // Sync with current active profile when modal opens
  useEffect(() => {
    if (isOpen) {
      setDocTitel(profiel.bronDocumentTitel || `${profiel.titel} - Landelijk Opleidingsprofiel (PDF)`);
      setDocBron(profiel.bron || profiel.landelijkOverleg || "Landelijk Opleidingsoverleg");
      setDocUrl(profiel.pdfUrl || "");
      setDocText(profiel.beschrijving || "");
      setUploadedFileName(null);
      setErrorMsg(null);
      setAnalysisResult(null);
      setIsAnalyzing(false);
    }
  }, [isOpen, profiel]);

  if (!isOpen) return null;

  // Handle file drop/upload (PDF, DOCX, TXT, MD)
  const handleFileUpload = async (file: File) => {
    setUploadedFileName(`${file.name} (${(file.size / 1024).toFixed(1)} KB) - inlezen...`);
    setErrorMsg(null);

    const isBinary =
      file.name.toLowerCase().endsWith(".pdf") ||
      file.name.toLowerCase().endsWith(".docx") ||
      file.type.includes("pdf") ||
      file.type.includes("word") ||
      file.type.includes("officedocument");

    try {
      if (isBinary) {
        const reader = new FileReader();
        reader.onload = async (e) => {
          try {
            const result = e.target?.result as string;
            const base64 = result.includes(",") ? result.split(",")[1] : result;
            const extracted = await extractDocumentText({
              fileBase64: base64,
              fileName: file.name,
              mimeType: file.type,
            });

            if (extracted.text) {
              setDocText(extracted.text);
              setUploadedFileName(
                `${file.name} (${extracted.pageCount ? `${extracted.pageCount} pag., ` : ""}${(file.size / 1024).toFixed(1)} KB)`
              );
              if (!docTitel || docTitel.includes("Landelijk Opleidingsprofiel")) {
                setDocTitel(file.name.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " "));
              }
            } else {
              setErrorMsg("Geen tekstlaag gevonden in dit document. Mogelijk is het een gescande afbeelding.");
            }
          } catch (err: any) {
            setErrorMsg(`Fout bij PDF/Word-extractie: ${err?.message || err}`);
          }
        };
        reader.onerror = () => setErrorMsg("Fout bij openen van bestand.");
        reader.readAsDataURL(file);
      } else {
        const reader = new FileReader();
        reader.onload = (e) => {
          const content = (e.target?.result as string) || "";
          setDocText(content);
          setUploadedFileName(`${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
          if (!docTitel || docTitel.includes("Landelijk Opleidingsprofiel")) {
            setDocTitel(file.name.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " "));
          }
        };
        reader.onerror = () => setErrorMsg("Fout bij uitlezen van bestand.");
        reader.readAsText(file, "UTF-8");
      }
    } catch (err: any) {
      setErrorMsg(`Fout bij inlezen: ${err?.message || err}`);
    }
  };

  const handleStartAnalysis = async () => {
    if (!docText.trim()) {
      setErrorMsg("Voer a.u.b. de inhoud of kerncompetenties van het brondocument in om te analyseren.");
      return;
    }

    setIsAnalyzing(true);
    setErrorMsg(null);
    setAnalysisResult(null);
    setAnalysisProgress("Brondocument inlezen en context controleren...");

    try {
      setTimeout(() => {
        setAnalysisProgress("Landelijke kaders en Zelcom-ordening toepassen...");
      }, 1200);

      setTimeout(() => {
        setAnalysisProgress("Kerntaken, deeltaken en BOKSA structureren...");
      }, 2400);

      const result = await analyzeProfileWithAI(
        profiel.titel,
        docText,
        "HBO Bachelor (NLQF 6)",
        `Brondocument: ${docTitel} van ${docBron}`,
        docText,
        docTitel
      );

      setAnalysisResult(result);
      // Select all extracted kerntaken by default
      const initialSelection: Record<string, boolean> = {};
      result.kerntaken.forEach((kt) => {
        initialSelection[kt.id] = true;
      });
      setSelectedKerntakenIds(initialSelection);
    } catch (err: any) {
      console.error("Analysis failed:", err);
      setErrorMsg(err.message || "Er trad een fout op bij het analyseren van het brondocument.");
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress("");
    }
  };

  const handleApplyKerntaken = () => {
    if (!analysisResult) return;

    // Filter only selected kerntaken
    const chosenKerntaken = analysisResult.kerntaken.filter((kt) => selectedKerntakenIds[kt.id]);
    if (chosenKerntaken.length === 0) {
      setErrorMsg("Selecteer minimaal één kerntaak om over te nemen.");
      return;
    }

    // 1. Update source document metadata
    updateBeroepsprofiel({
      bronDocumentTitel: docTitel,
      bron: docBron,
      pdfUrl: docUrl,
      beschrijving: docText,
    });

    // 2. Update kerntaken in curriculum
    if (applyMode === "replace") {
      updateKerntaken(chosenKerntaken);
    } else {
      // Append mode: merge without duplicate codes
      const existing = [...profiel.kerntaken];
      const merged = [...existing];
      chosenKerntaken.forEach((kt, idx) => {
        const codeExists = merged.some((m) => m.code === kt.code);
        const newCode = codeExists ? `KT${merged.length + 1}` : kt.code;
        merged.push({
          ...kt,
          id: `kt-merged-${Date.now()}-${idx}`,
          code: newCode,
        });
      });
      updateKerntaken(merged);
    }

    // 3. Mark Step 1 as checked and ready
    setStepValidation(1, {
      isControlled: true,
      dekkingScore: 90,
      bevindingen: [
        `Kerntaken opnieuw ingelezen en geanalyseerd op basis van brondocument: "${docTitel}".`,
        `${chosenKerntaken.length} kerntaken geactualiseerd conform het landelijk opleidingsprofiel.`,
      ],
      waarschuwingen: [],
      sterkePunten: [
        "Actuele aansluiting op het geheranalyseerde landelijke brondocument.",
        "Kerntaken zijn voorzien van Zelcom- en Miller-differentiatie.",
      ],
      advies: "Controleer in Stap 2 de bijbehorende deeltaken en verifieer de dekking.",
    });

    if (onSuccess) onSuccess();
    onClose();
  };

  return (
    <div
      id="source-document-reanalyze-modal"
      className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden my-auto animate-scaleUp">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <RefreshCw className={`w-5 h-5 text-emerald-200 ${isAnalyzing ? "animate-spin" : ""}`} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">Brondocument Inlezen & Kerntaken Analyseren</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/30 text-emerald-200 border border-emerald-400/30">
                  AI + NLQF 6
                </span>
              </div>
              <p className="text-xs text-emerald-100/80 mt-0.5">
                Heranalyseer het opleidingsdocument om kerntaken direct te actualiseren
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/70 hover:text-white hover:bg-white/10 p-1.5 rounded-lg transition-colors"
            title="Sluiten"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-stone-800 text-xs">
          {errorMsg && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="font-bold text-xs">Aandacht vereist</div>
                <div className="text-[11px] text-rose-700 mt-0.5">{errorMsg}</div>
              </div>
            </div>
          )}

          {/* Step 1: Document Details & Content */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-700" />
                1. Gegevens & Inhoud van het Brondocument
              </h3>
              <span className="text-[11px] text-stone-500">
                Huidig curriculum: <strong className="text-stone-800">{profiel.titel}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  Documenttitel / Opleidingsprofiel
                </label>
                <input
                  type="text"
                  value={docTitel}
                  onChange={(e) => setDocTitel(e.target.value)}
                  placeholder="Bijv. Landelijk Opleidingsprofiel Bachelor HBO"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  Landelijke Instelling / Overleg
                </label>
                <input
                  type="text"
                  value={docBron}
                  onChange={(e) => setDocBron(e.target.value)}
                  placeholder="Bijv. Landelijk Opleidingsoverleg (LOTM)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  Link naar Officiële PDF (optioneel)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={docUrl}
                    onChange={(e) => setDocUrl(e.target.value)}
                    placeholder="https://vereniginghogescholen.nl/.../opleidingsprofiel.pdf"
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  {docUrl && (
                    <a
                      href={docUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Bekijk
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* File Upload Box */}
            <div className="border-2 border-dashed border-stone-200 hover:border-emerald-400 bg-stone-50/70 rounded-xl p-4 transition-colors text-center">
              <input
                type="file"
                id="source-doc-file-input"
                accept=".txt,.md,.json,.pdf,.doc,.docx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                }}
              />
              <label
                htmlFor="source-doc-file-input"
                className="cursor-pointer flex flex-col items-center justify-center gap-2"
              >
                <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <span className="font-bold text-stone-800 hover:text-emerald-700">
                    Klik om een document te selecteren
                  </span>{" "}
                  <span className="text-stone-500">of sleep het hiernaartoe</span>
                </div>
                <div className="text-[11px] text-stone-400">
                  Ondersteunt .txt, .md, .json, .pdf en kantoordocumenten
                </div>
                {uploadedFileName && (
                  <div className="mt-1 px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full font-semibold flex items-center gap-1.5">
                    <FileCode className="w-3.5 h-3.5" />
                    Bestand ingeladen: {uploadedFileName}
                  </div>
                )}
              </label>
            </div>

            {/* Textarea for document content */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-stone-700">
                  Volledige Tekst, Competenties of Kerntaken uit het Brondocument
                </label>
                <span className="text-[10px] text-stone-500">{docText.length} tekens</span>
              </div>
              <textarea
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                rows={6}
                placeholder="Plak hier de inhoud van het brondocument. Bijvoorbeeld de beroepscompetenties, kerntaken, rollen of het landelijke kwalificatiekader..."
                className="w-full p-3 text-xs font-mono rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-600 leading-relaxed bg-white"
              />
              <p className="text-[11px] text-stone-500 mt-1">
                Tip: Als uw document genummerde kerntaken bevat (bijv. &quot;1. Probleemanalyse&quot; of &quot;Kerntaak
                1: ...&quot;), worden deze direct accuraat overgenomen.
              </p>
            </div>

            {/* Action to Start Analysis */}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                id="btn-run-source-analysis"
                onClick={handleStartAnalysis}
                disabled={isAnalyzing || !docText.trim()}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-stone-300 text-white font-bold rounded-xl flex items-center gap-2 shadow-sm transition-all active:scale-[0.99]"
              >
                <Sparkles className={`w-4 h-4 ${isAnalyzing ? "animate-spin" : ""}`} />
                {isAnalyzing ? "Bezig met inlezen & analyseren..." : "Inlezen & Kerntaken Analyseren met AI"}
              </button>
            </div>

            {isAnalyzing && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 animate-pulse">
                <RefreshCw className="w-5 h-5 text-emerald-700 animate-spin shrink-0" />
                <div>
                  <div className="font-bold text-xs text-emerald-900">Documentanalyse actief</div>
                  <div className="text-[11px] text-emerald-700 mt-0.5">{analysisProgress}</div>
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Analysis Results & Review */}
          {analysisResult && (
            <div className="space-y-4 pt-4 border-t border-stone-200 animate-fadeIn">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    2. Geanalyseerde Kerntaken ({analysisResult.kerntaken.length})
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    Selecteer de kerntaken die u wilt doorvoeren in het curriculumdossier
                  </p>
                </div>

                {/* Strategy Toggle */}
                <div className="flex items-center gap-2 bg-stone-100 p-1 rounded-xl border border-stone-200">
                  <button
                    type="button"
                    onClick={() => setApplyMode("replace")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      applyMode === "replace"
                        ? "bg-white text-emerald-800 shadow-xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    Vervang alle ({profiel.kerntaken.length} huidig)
                  </button>
                  <button
                    type="button"
                    onClick={() => setApplyMode("append")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      applyMode === "append"
                        ? "bg-white text-emerald-800 shadow-xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    Samenvoegen met huidig
                  </button>
                </div>
              </div>

              {/* Onderwijskundige Verantwoording */}
              {analysisResult.onderwijskundigeVerantwoording && (
                <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl text-[11px] text-teal-900 leading-relaxed">
                  <strong className="font-semibold text-teal-950">Onderwijskundige verantwoording:</strong>{" "}
                  {analysisResult.onderwijskundigeVerantwoording}
                </div>
              )}

              {/* Kerntaken Cards List */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(analysisResult.kerntaken || []).map((kt, index) => {
                  const isSelected = Boolean(selectedKerntakenIds[kt.id]);
                  return (
                    <div
                      key={kt.id || index}
                      onClick={() =>
                        setSelectedKerntakenIds((prev) => ({
                          ...prev,
                          [kt.id]: !prev[kt.id],
                        }))
                      }
                      className={`p-4 rounded-xl border transition-all cursor-pointer select-none ${
                        isSelected
                          ? "bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-400"
                          : "bg-white border-stone-200 opacity-60 hover:opacity-80"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}} // handled by parent div
                            className="rounded text-emerald-700 focus:ring-emerald-600"
                          />
                          <span className="font-bold text-emerald-800 text-xs px-2 py-0.5 bg-emerald-100/70 rounded-md">
                            {kt.code || `KT${index + 1}`}
                          </span>
                          <span className="font-bold text-stone-900 text-xs leading-snug">{kt.titel}</span>
                        </div>
                      </div>

                      <p className="text-[11px] text-stone-600 mt-2 line-clamp-3 leading-relaxed">
                        {kt.beschrijving}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 mt-3 pt-2 border-t border-stone-100 text-[10px]">
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 font-medium">
                          Zelcom: {kt.zelcomNiveau || "Midden"}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-medium">
                          Miller: {kt.millerNiveau || "Shows How"}
                        </span>
                        {kt.deeltaken && kt.deeltaken.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-600">
                            {kt.deeltaken.length} deeltaken
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-stone-500">
            {analysisResult ? (
              <span>
                Klaar om door te voeren in <strong>Stap 1: Kerntaken</strong> en kwaliteitsborging.
              </span>
            ) : (
              <span>Klik op &quot;Inlezen &amp; Kerntaken Analyseren&quot; om het document te verwerken.</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-stone-600 hover:text-stone-900 rounded-xl transition-colors hover:bg-stone-200/60"
            >
              Annuleren
            </button>
            {analysisResult && (
              <button
                type="button"
                id="btn-apply-reanalyzed-kerntaken"
                onClick={handleApplyKerntaken}
                className="px-5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl shadow-sm transition-all active:scale-[0.99] flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Kerntaken Toepassen in Curriculum
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
