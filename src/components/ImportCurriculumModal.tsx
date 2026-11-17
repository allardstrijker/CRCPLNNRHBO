import React, { useState, useRef } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { CurriculumDossier } from "../types";
import {
  Upload,
  FileText,
  FileCode,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Download,
  Copy,
  Check,
  X,
  ArrowRight,
  Sparkles,
  FolderPlus,
  Eye,
  Code,
  FileCheck,
  BookOpen,
  Info,
} from "lucide-react";

interface ImportCurriculumModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ImportSourceMode = "file" | "text" | "json_paste";

interface ConvertedResult {
  dossier: CurriculumDossier;
  isDirectJson: boolean;
  sourceSummary: {
    fileName: string;
    extractedFrom: string;
    characterCount: number;
    kerntakenCount: number;
    deeltakenCount: number;
    modulesCount: number;
    totalEC: number;
    documentTitel?: string;
  };
  message: string;
}

export const ImportCurriculumModal: React.FC<ImportCurriculumModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { importCurriculumDossier } = useCurriculum();

  const [sourceMode, setSourceMode] = useState<ImportSourceMode>("file");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawTextContent, setRawTextContent] = useState("");
  const [pastedJsonText, setPastedJsonText] = useState("");
  const [targetEC, setTargetEC] = useState<number>(240);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStatus, setProgressStatus] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [convertedResult, setConvertedResult] = useState<ConvertedResult | null>(null);
  const [activeResultTab, setActiveResultTab] = useState<"preview" | "json">("preview");
  const [copiedJson, setCopiedJson] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const resetState = () => {
    setSelectedFile(null);
    setRawTextContent("");
    setPastedJsonText("");
    setIsProcessing(false);
    setProgressStatus("");
    setErrorMessage(null);
    setConvertedResult(null);
    setActiveResultTab("preview");
    setCopiedJson(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const readFileAsPayload = (
    file: File
  ): Promise<{ base64?: string; text?: string; mimeType: string }> => {
    return new Promise((resolve, reject) => {
      const isBinary =
        file.name.toLowerCase().endsWith(".pdf") ||
        file.name.toLowerCase().endsWith(".docx") ||
        file.name.toLowerCase().endsWith(".doc") ||
        file.type.includes("pdf") ||
        file.type.includes("word") ||
        file.type.includes("officedocument");

      const reader = new FileReader();
      if (isBinary) {
        reader.onload = () => {
          const result = (reader.result as string) || "";
          const base64 = result.includes(",") ? result.split(",")[1] : result;
          resolve({
            base64,
            mimeType:
              file.type ||
              (file.name.toLowerCase().endsWith(".pdf")
                ? "application/pdf"
                : "application/octet-stream"),
          });
        };
        reader.onerror = () => reject(new Error("Fout bij openen van documentbestand."));
        reader.readAsDataURL(file);
      } else {
        reader.onload = () => {
          const text = (reader.result as string) || "";
          resolve({
            text,
            mimeType: file.type || "text/plain",
          });
        };
        reader.onerror = () => reject(new Error("Fout bij uitlezen van tekstbestand."));
        reader.readAsText(file, "UTF-8");
      }
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setErrorMessage(null);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setSelectedFile(file);
      setErrorMessage(null);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  // Convert or Analyze Document
  const handleProcessDocument = async () => {
    setErrorMessage(null);
    setIsProcessing(true);
    setProgressStatus("Bestand voorbereiden en inlezen...");

    try {
      let fileBase64: string | undefined = undefined;
      let textContent = "";
      let mimeType = "application/octet-stream";
      let fileName = "Opleidingsdocument";

      if (sourceMode === "file") {
        if (!selectedFile) {
          throw new Error("Selecteer eerst een document of JSON-bestand om te importeren.");
        }
        fileName = selectedFile.name;
        const fileData = await readFileAsPayload(selectedFile);
        fileBase64 = fileData.base64;
        textContent = fileData.text || "";
        mimeType = fileData.mimeType;
      } else if (sourceMode === "text") {
        if (!rawTextContent.trim()) {
          throw new Error("Voer eerst de tekst van het brondocument in.");
        }
        fileName = "Geplakte Documenttekst.txt";
        textContent = rawTextContent.trim();
        mimeType = "text/plain";
      } else if (sourceMode === "json_paste") {
        if (!pastedJsonText.trim()) {
          throw new Error("Plak eerst de JSON-inhoud om te importeren.");
        }
        fileName = "Direct_geplakt.json";
        textContent = pastedJsonText.trim();
        mimeType = "application/json";
      }

      setProgressStatus(
        fileName.toLowerCase().endsWith(".json")
          ? "JSON-structuur valideren en synchroniseren..."
          : "Document analyseren: kerntaken, deeltaken en kaders één-op-één overnemen..."
      );

      const res = await fetch("/api/convert-document-to-curriculum-json", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileBase64,
          sourceDocumentText: textContent,
          mimeType,
          fileName,
          totalEC: targetEC,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(
          errorData.error || `Server fout (${res.status}): Kon document niet omzetten.`
        );
      }

      const result = await res.json();
      if (!result.success || !result.dossier) {
        throw new Error(result.error || "Geen geldig curriculumresultaat ontvangen van de conversie.");
      }

      setConvertedResult({
        dossier: result.dossier,
        isDirectJson: Boolean(result.isDirectJson),
        sourceSummary: result.sourceSummary || {
          fileName,
          extractedFrom: "document",
          characterCount: textContent.length,
          kerntakenCount: result.dossier.beroepsprofiel?.kerntaken?.length || 0,
          deeltakenCount: 0,
          modulesCount: 0,
          totalEC: targetEC,
          documentTitel: result.dossier.beroepsprofiel?.opleiding,
        },
        message: result.message,
      });
    } catch (err: any) {
      console.error("Document conversion error:", err);
      setErrorMessage(err?.message || "Er is een onverwachte fout opgetreden bij de conversie.");
    } finally {
      setIsProcessing(false);
      setProgressStatus("");
    }
  };

  // Perform Final Import
  const handleConfirmImport = (asNewProject: boolean) => {
    if (!convertedResult?.dossier) return;
    const res = importCurriculumDossier(convertedResult.dossier, asNewProject);
    if (res.success) {
      handleClose();
    } else {
      setErrorMessage(res.message);
    }
  };

  const handleCopyJson = () => {
    if (!convertedResult?.dossier) return;
    navigator.clipboard.writeText(JSON.stringify(convertedResult.dossier, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleDownloadJson = () => {
    if (!convertedResult?.dossier) return;
    const jsonStr = JSON.stringify(convertedResult.dossier, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const cleanName = (convertedResult.dossier.beroepsprofiel?.opleiding || "curriculum")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "_");
    a.download = `${cleanName}_geconverteerd_curriculum.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      id="import-curriculum-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      onClick={handleClose}
    >
      <div
        id="import-curriculum-modal-content"
        className="relative bg-white rounded-xl shadow-2xl max-w-3xl w-full border border-stone-200 overflow-hidden my-6 max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-stone-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg border border-emerald-500/30">
              <FileUpIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight">Curriculum Import & Document Conversie</h3>
              <p className="text-xs text-stone-300">
                Upload een JSON-bestand óf converteer een PDF/Word document met 1-op-1 overname
              </p>
            </div>
          </div>
          <button
            id="btn-close-import-modal"
            type="button"
            onClick={handleClose}
            className="p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {errorMessage && (
            <div
              id="import-error-banner"
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="font-semibold">Fout bij verwerking:</span> {errorMessage}
              </div>
            </div>
          )}

          {!convertedResult ? (
            /* Upload / Input View */
            <div className="space-y-5">
              {/* Method Selector Tabs */}
              <div className="flex bg-stone-100 p-1 rounded-lg border border-stone-200 text-xs font-medium">
                <button
                  id="tab-import-file"
                  type="button"
                  onClick={() => setSourceMode("file")}
                  className={`flex-1 py-2 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                    sourceMode === "file"
                      ? "bg-white text-stone-900 shadow-xs font-semibold"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Bestand Uploaden (PDF, Word, JSON)
                </button>
                <button
                  id="tab-import-text"
                  type="button"
                  onClick={() => setSourceMode("text")}
                  className={`flex-1 py-2 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                    sourceMode === "text"
                      ? "bg-white text-stone-900 shadow-xs font-semibold"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Plak Tekst uit Document
                </button>
                <button
                  id="tab-import-json"
                  type="button"
                  onClick={() => setSourceMode("json_paste")}
                  className={`flex-1 py-2 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                    sourceMode === "json_paste"
                      ? "bg-white text-stone-900 shadow-xs font-semibold"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5" />
                  Plak JSON Code
                </button>
              </div>

              {/* Mode 1: File Upload */}
              {sourceMode === "file" && (
                <div className="space-y-3">
                  <div
                    id="dropzone-import-document"
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                      selectedFile
                        ? "border-emerald-500 bg-emerald-50/50"
                        : "border-stone-300 hover:border-emerald-600 bg-stone-50 hover:bg-white"
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,.pdf,.docx,.doc,.txt,.md"
                      onChange={handleFileChange}
                      className="hidden"
                    />

                    {selectedFile ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="p-3 bg-emerald-100 text-emerald-700 rounded-full">
                          <FileCheck className="w-7 h-7" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-stone-900">{selectedFile.name}</p>
                          <p className="text-xs text-stone-500">
                            {(selectedFile.size / 1024).toFixed(1)} KB &bull;{" "}
                            {selectedFile.name.toLowerCase().endsWith(".json")
                              ? "JSON Curriculum Bestand"
                              : "Document voor 1-op-1 conversie"}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-emerald-700 underline mt-1">
                          Klik om een ander bestand te kiezen
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <div className="p-3 bg-stone-100 text-stone-600 rounded-full">
                          <Upload className="w-7 h-7" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-stone-800">
                            Klik om een bestand te uploaden of sleep het hierheen
                          </p>
                          <p className="text-xs text-stone-500 mt-1">
                            Ondersteunt <strong>.json</strong>, <strong>.pdf</strong>,{" "}
                            <strong>.docx</strong>, <strong>.doc</strong>, <strong>.txt</strong>
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full text-xs font-medium mt-2">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                          Documenten worden geanalyseerd en 1-op-1 omgezet naar JSON
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Mode 2: Paste Document Text */}
              {sourceMode === "text" && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-stone-700">
                    Plak hier de tekst uit uw brondocument (bijv. opleidingsprofiel, OER of studiegids):
                  </label>
                  <textarea
                    id="textarea-import-doc-text"
                    value={rawTextContent}
                    onChange={(e) => setRawTextContent(e.target.value)}
                    placeholder="Plak hier de tekst met de opleidingsbeschrijving, kerntaken, competenties of onderwijskaders..."
                    className="w-full h-48 p-3 text-xs border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden font-mono"
                  />
                  <p className="text-xs text-stone-500">
                    Het systeem analyseert de tekst en neemt kerntaken, niveaus en titels 1-op-1 over in de JSON structuur.
                  </p>
                </div>
              )}

              {/* Mode 3: Paste Direct JSON */}
              {sourceMode === "json_paste" && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-stone-700">
                    Plak hier de CRCPLNNRHBO JSON-code:
                  </label>
                  <textarea
                    id="textarea-import-json-paste"
                    value={pastedJsonText}
                    onChange={(e) => setPastedJsonText(e.target.value)}
                    placeholder='{"app": "CRCPLNNRHBO", "beroepsprofiel": { ... } }'
                    className="w-full h-48 p-3 text-xs border border-stone-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden font-mono bg-stone-900 text-stone-100"
                  />
                </div>
              )}

              {/* Target EC Option */}
              <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-stone-800">HBO Opleidingsomvang (EC):</span>
                  <p className="text-xs text-stone-500">Standaard 240 EC verdeeld over 4 leerjaren (60 EC per jaar).</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTargetEC(240)}
                    className={`px-3 py-1 text-xs rounded-md border font-medium transition-colors ${
                      targetEC === 240
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-stone-700 border-stone-300 hover:bg-stone-100"
                    }`}
                  >
                    240 EC (Bachelor)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetEC(120)}
                    className={`px-3 py-1 text-xs rounded-md border font-medium transition-colors ${
                      targetEC === 120
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-stone-700 border-stone-300 hover:bg-stone-100"
                    }`}
                  >
                    120 EC (Associate)
                  </button>
                </div>
              </div>

              {/* Action Button */}
              <div className="pt-2 flex justify-end gap-3">
                <button
                  id="btn-cancel-import-step"
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 text-xs font-medium text-stone-600 hover:text-stone-800 hover:bg-stone-100 rounded-lg transition-colors"
                >
                  Annuleren
                </button>
                <button
                  id="btn-start-process-document"
                  type="button"
                  disabled={
                    isProcessing ||
                    (sourceMode === "file" && !selectedFile) ||
                    (sourceMode === "text" && !rawTextContent.trim()) ||
                    (sourceMode === "json_paste" && !pastedJsonText.trim())
                  }
                  onClick={handleProcessDocument}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{progressStatus || "Verwerken..."}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {sourceMode === "json_paste"
                          ? "JSON Valideren & Laden"
                          : "Document Analyseren & Naar JSON Omzetten"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* Conversion Result / Preview View */
            <div className="space-y-4">
              {/* Success Notification Bar */}
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-emerald-900">
                    {convertedResult.isDirectJson
                      ? "JSON-curriculum succesvol ingelezen!"
                      : "Document geanalyseerd & 1-op-1 omgezet naar JSON!"}
                  </h4>
                  <p className="text-xs text-emerald-800 mt-0.5">{convertedResult.message}</p>
                </div>
              </div>

              {/* Metrics Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg">
                  <div className="text-xs text-stone-500 font-medium">Opleiding</div>
                  <div className="text-xs font-bold text-stone-900 truncate mt-0.5" title={convertedResult.dossier.beroepsprofiel?.opleiding}>
                    {convertedResult.dossier.beroepsprofiel?.opleiding || "HBO Opleiding"}
                  </div>
                </div>
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg">
                  <div className="text-xs text-stone-500 font-medium">Kerntaken</div>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5">
                    {convertedResult.dossier.beroepsprofiel?.kerntaken?.length || 0} Kerntaken
                  </div>
                </div>
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg">
                  <div className="text-xs text-stone-500 font-medium">Deeltaken</div>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5">
                    {(convertedResult.dossier.beroepsprofiel?.kerntaken || []).reduce(
                      (acc, k) => acc + (k.deeltaken?.length || 0),
                      0
                    )}{" "}
                    Deeltaken
                  </div>
                </div>
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg">
                  <div className="text-xs text-stone-500 font-medium">Curriculum Cursussen</div>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5">
                    {(convertedResult.dossier.leerjaren || []).reduce(
                      (acc, y) => acc + (y.modules?.length || 0),
                      0
                    )}{" "}
                    ({convertedResult.dossier.kwaliteitskader?.totaalEC || 240} EC)
                  </div>
                </div>
              </div>

              {/* Tabs: Preview vs Raw JSON */}
              <div className="flex border-b border-stone-200 bg-stone-50 rounded-t-lg overflow-hidden text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setActiveResultTab("preview")}
                  className={`flex-1 py-2.5 px-4 text-center border-b-2 flex items-center justify-center gap-1.5 transition-colors ${
                    activeResultTab === "preview"
                      ? "border-emerald-600 text-emerald-900 bg-white font-semibold"
                      : "border-transparent text-stone-600 hover:text-stone-900"
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Overzicht & Kerntaken (1-op-1 Controle)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveResultTab("json")}
                  className={`flex-1 py-2.5 px-4 text-center border-b-2 flex items-center justify-center gap-1.5 transition-colors ${
                    activeResultTab === "json"
                      ? "border-emerald-600 text-emerald-900 bg-white font-semibold"
                      : "border-transparent text-stone-600 hover:text-stone-900"
                  }`}
                >
                  <Code className="w-3.5 h-3.5" />
                  Gegenereerd JSON Formaat
                </button>
              </div>

              {/* Tab 1: Preview */}
              {activeResultTab === "preview" && (
                <div className="border border-stone-200 rounded-b-lg p-4 max-h-64 overflow-y-auto space-y-3 bg-white">
                  <div className="border-b border-stone-100 pb-2">
                    <h5 className="text-xs font-bold text-stone-900">
                      Opleidingsprofiel: {convertedResult.dossier.beroepsprofiel?.opleiding}
                    </h5>
                    <p className="text-xs text-stone-600 mt-0.5 line-clamp-2">
                      {convertedResult.dossier.beroepsprofiel?.beschrijving || "Geen samenvatting."}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-stone-700 block">
                      Geëxtraheerde Kerntaken & Deeltaken:
                    </span>
                    {(convertedResult.dossier.beroepsprofiel?.kerntaken || []).map((kt, i) => (
                      <div key={kt.id || i} className="p-2.5 bg-stone-50 border border-stone-200 rounded-lg">
                        <div className="flex items-center justify-between text-xs font-bold text-stone-900">
                          <span>
                            {kt.code}: {kt.titel}
                          </span>
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-medium text-[10px]">
                            {kt.deeltaken?.length || 0} deeltaken
                          </span>
                        </div>
                        <p className="text-xs text-stone-600 mt-1 line-clamp-2">{kt.beschrijving}</p>
                        {kt.deeltaken && kt.deeltaken.length > 0 && (
                          <div className="mt-2 pl-3 border-l-2 border-emerald-300 space-y-1">
                            {kt.deeltaken.map((dt, dtI) => (
                              <div key={dt.id || dtI} className="text-xs text-stone-700 flex items-center justify-between">
                                <span className="truncate pr-2">
                                  <strong>{dt.code}:</strong> {dt.titel}
                                </span>
                                <span className="text-[10px] text-stone-500 shrink-0">
                                  {dt.zelcomNiveau || "Midden"} &bull; {dt.millerNiveau || "Shows How"}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 2: JSON Code View */}
              {activeResultTab === "json" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>Valide CRCPLNNRHBO JSON-structuur:</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyJson}
                        className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded text-xs flex items-center gap-1 transition-colors"
                      >
                        {copiedJson ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            Gekopieerd!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Kopieer JSON
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadJson}
                        className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded text-xs flex items-center gap-1 transition-colors"
                      >
                        <Download className="w-3 h-3" />
                        Download .json
                      </button>
                    </div>
                  </div>
                  <pre className="p-3 bg-stone-900 text-emerald-400 font-mono text-[11px] rounded-lg max-h-60 overflow-y-auto border border-stone-800">
                    {JSON.stringify(convertedResult.dossier, null, 2)}
                  </pre>
                </div>
              )}

              {/* Final Import Confirmation Actions */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={resetState}
                  className="text-xs text-stone-600 hover:text-stone-900 font-medium"
                >
                  &larr; Ander document of bestand kiezen
                </button>

                <div className="flex items-center gap-2.5 w-full sm:w-auto">
                  <button
                    id="btn-import-as-new-project"
                    type="button"
                    onClick={() => handleConfirmImport(true)}
                    className="flex-1 sm:flex-initial px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FolderPlus className="w-4 h-4 text-stone-600" />
                    <span>Als Nieuw Project Openen</span>
                  </button>

                  <button
                    id="btn-import-overwrite-current"
                    type="button"
                    onClick={() => handleConfirmImport(false)}
                    className="flex-1 sm:flex-initial px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Direct Importeren</span>
                    <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Helper internal icon to avoid missing import
const FileUpIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M12 12v6" />
    <path d="m15 15-3-3-3 3" />
  </svg>
);
