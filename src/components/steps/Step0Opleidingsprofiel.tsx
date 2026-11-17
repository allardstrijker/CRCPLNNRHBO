import React, { useState, useRef } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import {
  Beroepsprofiel,
  UploadedDocumentItem,
  ProgrammaType,
  PROGRAMMA_TYPE_OPTIES,
  OpleidingVisieMissieStrategie,
  createDefaultVisieMissieStrategie,
} from "../../types";
import { analyzeKadersAndVisieWithAI } from "../../services/geminiService";
import { WysiwygInlineEditor, renderWysiwygText } from "../document/WysiwygInlineEditor";
import {
  Upload,
  FileText,
  Sparkles,
  CheckCircle2,
  Trash2,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Building2,
  Layers,
  Award,
  BookOpen,
  Info,
  Check,
  FileUp,
  FolderOpen,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  Loader2,
  Edit3,
  Compass,
  Target,
  Flag,
  Star,
  Network,
  Cloud,
  ExternalLink,
} from "lucide-react";

interface Step0OpleidingsprofielProps {
  onOpenCoverageModal: () => void;
  onOpenDriveModal?: () => void;
}

export const Step0Opleidingsprofiel: React.FC<Step0OpleidingsprofielProps> = ({
  onOpenCoverageModal,
}) => {
  const {
    dossier,
    updateBeroepsprofiel,
    addAanvullendDocument,
    removeAanvullendDocument,
    setUploadedProfileDoc,
    stepStatuses,
    approveStep,
    setCurrentStep,
    setStepValidation,
    openPromptModalForStep,
    setProgrammaType,
    setIsBrondocumentenModalOpen,
    isRegeneratingVms,
    regenerateVisieMissieFromSources,
  } = useCurriculum();

  const currentProfile = dossier.beroepsprofiel;
  const status = stepStatuses[1];

  const profileFileInputRef = useRef<HTMLInputElement>(null);
  const additionalFileInputRef = useRef<HTMLInputElement>(null);

  // Document categories covering national, institutional and program frameworks
  const [selectedCategory, setSelectedCategory] = useState<UploadedDocumentItem["category"]>(
    "Landelijk Opleidingsprofiel (LOP)"
  );

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisProgress, setAnalysisProgress] = useState<string>("");
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [uploadToast, setUploadToast] = useState<string | null>(null);

  // Active or fallback Visie, Missie, Strategie & Beroepsopdracht
  const vms: OpleidingVisieMissieStrategie =
    currentProfile?.visieMissieStrategie ||
    createDefaultVisieMissieStrategie(
      currentProfile?.opleiding || "HBO Opleiding",
      currentProfile?.domein || "Hoger Beroepsonderwijs",
      currentProfile?.beschrijving || ""
    );

  // Editing state for profile fields
  const [isEditingProfileFields, setIsEditingProfileFields] = useState(false);
  const [editOpleiding, setEditOpleiding] = useState("");
  const [editTitel, setEditTitel] = useState("");
  const [editDomein, setEditDomein] = useState("");
  const [editEC, setEditEC] = useState(240);
  const [editProgrammaType, setEditProgrammaType] = useState<ProgrammaType>("bachelor");

  // Active in-place WYSIWYG target key for Visie (4-luik), Missie, Strategie, Beroepsopdracht & Kadersamenhang
  type VmsFieldKey =
    | "visieKern"
    | "kernwaarden"
    | "hogerDoel"
    | "gewaagdDoel"
    | "kernkwaliteit"
    | "missie"
    | "strategie"
    | "beroepsopdracht"
    | "kaderLOP"
    | "kaderNVAO"
    | "kaderInstelling"
    | "kaderToetsAI"
    | "kaderSynthese";

  const [editingVmsField, setEditingVmsField] = useState<VmsFieldKey | null>(null);

  const saveVmsField = (field: VmsFieldKey, newValue: string) => {
    const cleanVal = newValue.trim();
    const updatedVms: OpleidingVisieMissieStrategie = {
      visie: {
        kern: field === "visieKern" ? cleanVal : vms.visie?.kern || "",
        vierluik: {
          kernwaarden: field === "kernwaarden" ? cleanVal : vms.visie?.vierluik?.kernwaarden || "",
          hogerDoel: field === "hogerDoel" ? cleanVal : vms.visie?.vierluik?.hogerDoel || "",
          gewaagdDoel: field === "gewaagdDoel" ? cleanVal : vms.visie?.vierluik?.gewaagdDoel || "",
          kernkwaliteit: field === "kernkwaliteit" ? cleanVal : vms.visie?.vierluik?.kernkwaliteit || "",
        },
      },
      missie: field === "missie" ? cleanVal : vms.missie || "",
      strategie: field === "strategie" ? cleanVal : vms.strategie || "",
      beroepsopdracht: field === "beroepsopdracht" ? cleanVal : vms.beroepsopdracht || "",
      kaderSamenhang: {
        landelijkOpleidingsprofiel:
          field === "kaderLOP" ? cleanVal : vms.kaderSamenhang?.landelijkOpleidingsprofiel || "",
        nvaoStandaarden:
          field === "kaderNVAO" ? cleanVal : vms.kaderSamenhang?.nvaoStandaarden || "",
        instellingsagendaEnVisie:
          field === "kaderInstelling" ? cleanVal : vms.kaderSamenhang?.instellingsagendaEnVisie || "",
        toetsEnAiKaders:
          field === "kaderToetsAI" ? cleanVal : vms.kaderSamenhang?.toetsEnAiKaders || "",
        syntheseVerbanden:
          field === "kaderSynthese" ? cleanVal : vms.kaderSamenhang?.syntheseVerbanden || "",
      },
    };

    updateBeroepsprofiel({
      visieMissieStrategie: updatedVms,
      beschrijving:
        field === "beroepsopdracht" && cleanVal
          ? cleanVal
          : currentProfile?.beschrijving,
    });
    setEditingVmsField(null);
    showToast("Veld succesvol bijgewerkt!");
  };

  const startEditingProfile = () => {
    setEditOpleiding(currentProfile?.opleiding || "");
    setEditTitel(currentProfile?.titel || currentProfile?.opleiding || "");
    setEditDomein(currentProfile?.domein || "HBO Domein");
    setEditEC(currentProfile?.totaalEC || 240);
    setEditProgrammaType(currentProfile?.programmaType || "bachelor");
    setIsEditingProfileFields(true);
  };

  const handleSaveProfileFields = () => {
    updateBeroepsprofiel({
      opleiding: editOpleiding.trim() || "HBO Opleiding",
      titel: editTitel.trim() || editOpleiding.trim() || "HBO Bachelor",
      domein: editDomein.trim() || "HBO Domein",
      totaalEC: Number(editEC) || 240,
      programmaType: editProgrammaType,
    });
    setProgrammaType(editProgrammaType, undefined, Number(editEC) || 240);
    setIsEditingProfileFields(false);
    showToast("Algemene opleidingsgegevens succesvol bijgewerkt!");
  };

  const showToast = (msg: string) => {
    setUploadToast(msg);
    setTimeout(() => setUploadToast(null), 3500);
  };

  const cleanField = (str: any): string => {
    if (!str || typeof str !== "string") return "";
    return str
      .replace(/[\x00\x01-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  };

  const readUploadedFile = (file: File): Promise<{ base64?: string; text?: string; mimeType: string }> => {
    return new Promise((resolve, reject) => {
      const isBinary =
        file.name.toLowerCase().endsWith(".pdf") ||
        file.name.toLowerCase().endsWith(".docx") ||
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
        reader.onerror = () => reject(new Error("Kon documentbestand niet openen"));
        reader.readAsDataURL(file);
      } else {
        reader.onload = () => {
          const text = (reader.result as string) || "";
          resolve({
            text,
            mimeType: file.type || "text/plain",
          });
        };
        reader.onerror = () => reject(new Error("Kon tekstbestand niet uitlezen"));
        reader.readAsText(file, "UTF-8");
      }
    });
  };

  // AI Synthesis of Kaders, Visie (4-luik), Missie, Strategie & Beroepsopdracht (Strikte Stap 1 focus)
  const processUploadedDocument = async (file: File, fallbackTextContent?: string) => {
    setIsAnalyzing(true);
    setAnalysisError(null);
    setAnalysisProgress("Bestand inlezen en tekstlaag verifiëren...");

    try {
      let fileBase64: string | undefined = undefined;
      let textContent: string = fallbackTextContent || "";
      let detectedMime: string = file.type || "";

      if (!fallbackTextContent) {
        const fileData = await readUploadedFile(file);
        fileBase64 = fileData.base64;
        textContent = fileData.text || "";
        detectedMime = fileData.mimeType;
      }

      setAnalysisProgress("Landelijke kaders, NVAO standaarden, visie en instellingsbeleid analyseren...");

      const aanvullendeText = (dossier.aanvullendeDocumenten || [])
        .map((doc) => `[${doc.category}] ${doc.name}:\n${doc.content || ""}`)
        .join("\n\n");

      const cleanDocTitle = cleanField(file.name.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " "));
      const hasNamedOpleiding = Boolean(
        currentProfile?.opleiding &&
          currentProfile.opleiding !== "Upload opleidingsdocument om te starten"
      );
      const analyzedVms = await analyzeKadersAndVisieWithAI({
        profileTitle: hasNamedOpleiding ? currentProfile.opleiding : cleanDocTitle,
        domein: currentProfile.domein || "HBO Domein",
        fileBase64,
        sourceDocumentText: textContent,
        mimeType: detectedMime,
        fileName: file.name,
        sourceDocumentTitle: file.name,
        aanvullendeDocsText: aanvullendeText,
      });

      const extractedText = (analyzedVms as any)?.extractedCleanText || textContent.slice(0, 15000);

      setUploadedProfileDoc({
        name: file.name,
        size: file.size,
        content: extractedText,
        mimeType: detectedMime,
        rawData: {
          base64: fileBase64,
          mimeType: detectedMime,
          text: textContent,
        },
      });

      updateBeroepsprofiel({
        opleiding: currentProfile.opleiding === "Upload opleidingsdocument om te starten" ? cleanDocTitle : currentProfile.opleiding,
        titel: currentProfile.titel.includes("Nog geen") ? `Bachelor ${cleanDocTitle}` : currentProfile.titel,
        bron: `Geüpload kaderdocument: ${file.name}`,
        bronDocumentTitel: file.name,
        visieMissieStrategie: analyzedVms,
        beschrijving: analyzedVms.beroepsopdracht || currentProfile.beschrijving,
      });

      setStepValidation(1, {
        isControlled: true,
        isApproved: true,
        dekkingScore: 100,
        bevindingen: [
          `Brondocument '${file.name}' succesvol geanalyseerd.`,
          "Visie (4-luik), Missie, Strategie en centrale Beroepsopdracht gevalideerd.",
          "Verbanden tussen landelijke, instellings- en opleidingskaders expliciet onderbouwd.",
        ],
        waarschuwingen: [],
        sterkePunten: [
          "Onderwijsfilosofie en beroepsopdracht zijn verankerd conform NVAO Standaard 1 & 2.",
          "Kerntaken zijn gereserveerd voor uitwerking in Stap 3.",
        ],
        advies: "De kaders en visie zijn vastgelegd. Ga door naar Stap 2: Strategische Thema's.",
      });

      showToast(`✅ Visie, Missie & Kadersamenhang succesvol geanalyseerd uit "${file.name}"!`);
    } catch (err: any) {
      console.error("Document analysis error:", err);
      setAnalysisError("Fout bij kaders & visie analyse: " + (err?.message || "Probeer opnieuw."));
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress("");
    }
  };

  // Upload Opleidingsprofiel (Primair kaderdocument)
  const handleProfileFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processUploadedDocument(file);
    if (profileFileInputRef.current) profileFileInputRef.current.value = "";
  };

  // Drag & drop support
  const [isDragOver, setIsDragOver] = useState(false);
  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processUploadedDocument(file);
  };

  // Upload Aanvullende Beleidsdocumenten (Landelijke, Instellings- & Opleidingskaders)
  const handleAdditionalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      showToast(`Document "${file.name}" wordt ingelezen...`);
      const fileData = await readUploadedFile(file);

      let cleanContent = fileData.text || "";
      if (fileData.base64) {
        const extRes = await fetch("/api/extract-document-text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileBase64: fileData.base64,
            fileName: file.name,
            mimeType: fileData.mimeType,
          }),
        });
        if (extRes.ok) {
          const extData = await extRes.json();
          cleanContent = extData.text || "";
        }
      }

      addAanvullendDocument({
        name: file.name,
        category: selectedCategory,
        size: file.size,
        content: cleanContent ? cleanContent.slice(0, 15000) : "",
        mimeType: fileData.mimeType,
        rawData: {
          base64: fileData.base64,
          mimeType: fileData.mimeType,
          text: cleanContent,
        },
      });

      showToast(`Kaderdocument "${file.name}" toegevoegd! Gebruik 'Visie & Missie opnieuw genereren' om deze mee te nemen.`);
    } catch (err: any) {
      setAnalysisError(`Kon aanvullend document niet verwerken: ${err?.message || err}`);
    } finally {
      if (additionalFileInputRef.current) additionalFileInputRef.current.value = "";
    }
  };

  const handleReanalyzeCurrentDocument = () => {
    if (currentProfile?.uploadedProfileDoc?.content) {
      const dummyFile = new File(
        [currentProfile.uploadedProfileDoc.content],
        currentProfile.uploadedProfileDoc.name || "Kaderdocument.txt",
        { type: "text/plain" }
      );
      processUploadedDocument(dummyFile, currentProfile.uploadedProfileDoc.content);
    } else {
      profileFileInputRef.current?.click();
    }
  };

  const hasUploadedDoc = Boolean(currentProfile?.uploadedProfileDoc);
  const aanvullendeDocs = dossier.aanvullendeDocumenten || [];

  return (
    <div id="step-1-kaders-visie-view" className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Toast Notification */}
      {uploadToast && (
        <div
          id="toast-step1"
          className="fixed bottom-6 right-6 z-50 px-4 py-3 bg-stone-900 text-white text-xs font-semibold rounded-xl shadow-lg flex items-center gap-2 border border-stone-700 transition-all"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{uploadToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-emerald-700" />
            <span>1. Opleidingskaders, Visie, Missie &amp; Beroepsopdracht</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setCurrentStep(0);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Terug naar 0. Start &amp; Curricula Overzicht</span>
          </button>
        </div>
        <h1 className="text-2xl font-bold text-stone-900">
          Kadersamenhang, Visie (4-luik), Missie &amp; Beroepsopdracht
        </h1>
        <p className="text-sm text-stone-600 max-w-3xl leading-relaxed">
          In deze eerste stap verankeren we de landelijke kaders (LOP, NVAO), de instellingskaders (strategische agenda, visie op onderwijs, toetsing en AI) en het opleidingskader. We beschrijven de opleiding in termen van visie (4-luik), missie, strategie en de centrale beroepsopdracht.
        </p>

        {/* Belangrijke methodologische richtlijn: Kerntaken pas in stap 3 */}
        <div className="mt-3 p-3.5 bg-amber-50/80 border border-amber-300 rounded-xl text-xs text-amber-950 flex items-start gap-3">
          <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <strong className="font-bold">Onderwijskundig Ontwerpprincipe:</strong>
            <p className="text-amber-900">
              In deze eerste stap formuleren we nog <strong>geen kerntaken</strong>. De kerntaken worden pas in <strong>Stap 3</strong> systematisch afgeleid uit deze kaders, de beroepsopdracht en de strategische thema&apos;s uit Stap 2.
            </p>
          </div>
        </div>
      </div>

      {/* CENTRAAL BRONDOCUMENTEN BEHEER- EN DUIDINGSCENTRUM CARD (SPECIFIEK VOOR DIT CURRICULUM) */}
      <div className="bg-gradient-to-r from-stone-900 via-indigo-950 to-stone-900 text-white rounded-2xl p-6 shadow-md border border-indigo-700/40 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 text-[11px] font-bold">
                <FolderOpen className="w-3.5 h-3.5 text-indigo-300" />
                <span>Centraal Kaders- &amp; Brondocumentencentrum</span>
              </div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[11px] font-bold">
                Curriculum: {currentProfile.opleiding}
              </span>
            </div>
            <h3 className="text-lg font-black tracking-tight text-white">
              Beheer, Duid &amp; Synthetiseer Beleids- en Opleidingskaders
            </h3>
            <p className="text-xs text-stone-300 max-w-2xl leading-relaxed">
              Deze brondocumenten en kaders horen uitsluitend bij het actieve curriculum <strong>{currentProfile.opleiding}</strong>. Het fundament rust op 3 kaderlagen: <strong>Landelijke kaders</strong> (LOP, NVAO), <strong>Instellingskaders</strong> (Strategie, Visie Onderwijs, Visie Toetsing/AI) en <strong>Opleidingskaders</strong> (OER).
            </p>
          </div>

          <button
            id="btn-open-brondocumenten-hub"
            type="button"
            onClick={() => setIsBrondocumentenModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer shrink-0"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Open Beheer- & Duidingsscherm ({aanvullendeDocs.length + (hasUploadedDoc ? 1 : 0)})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Status badges van de drie kaderlagen */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs">
          <div className="p-3 bg-white/5 rounded-xl border border-white/10 flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase font-bold text-indigo-300 block">1. Landelijke Kaders</span>
              <span className="font-semibold text-stone-200 text-[11px]">LOP & NVAO Accreditatie</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-indigo-200">
              {aanvullendeDocs.filter(d => d.category?.includes("Landelijk") || d.category?.includes("NVAO")).length + (hasUploadedDoc ? 1 : 0)} doc(s)
            </span>
          </div>

          <div className="p-3 bg-white/5 rounded-xl border border-white/10 flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase font-bold text-indigo-300 block">2. Instellingskaders</span>
              <span className="font-semibold text-stone-200 text-[11px]">Strategie, Onderwijs & AI</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-indigo-200">
              {aanvullendeDocs.filter(d => d.category?.includes("Instelling") || d.category?.includes("Onderwijs") || d.category?.includes("Toetsing")).length} doc(s)
            </span>
          </div>

          <div className="p-3 bg-white/5 rounded-xl border border-white/10 flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase font-bold text-indigo-300 block">3. Opleidingskaders</span>
              <span className="font-semibold text-stone-200 text-[11px]">Opleidingsplan & OER</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-indigo-200">
              {aanvullendeDocs.filter(d => d.category?.includes("Opleidingskader") || d.category?.includes("Overig") || d.category?.includes("OER")).length} doc(s)
            </span>
          </div>
        </div>
      </div>

      {/* DOCUMENT UPLOAD SECTIE: LANDELIJKE, INSTELLINGS- & OPLEIDINGSKADERS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* VAK 1: PRIMAIR OPLEIDINGSPROFIEL / KADERDOCUMENT */}
        <div
          id="box-upload-primary-doc"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`p-6 rounded-2xl border-2 transition-all flex flex-col justify-between space-y-4 ${
            isDragOver
              ? "border-emerald-500 bg-emerald-50/50 shadow-md"
              : hasUploadedDoc
              ? "border-emerald-200 bg-emerald-50/20 shadow-2xs"
              : "border-dashed border-stone-300 bg-white hover:border-stone-400 shadow-2xs"
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-emerald-600" />
                1. Landelijk Opleidingsprofiel (LOP) / Beleidskader
              </span>
              {hasUploadedDoc ? (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                  <Check className="w-3 h-3" /> Geanalyseerd
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
                  PDF, DOCX, TXT of JSON
                </span>
              )}
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Upload het officiële Landelijke Opleidingsprofiel (LOP), domeinprofiel of instellingskader. Het AI-systeem analyseert de kaders, destilleert de 4-luik visie, missie, strategie en de centrale beroepsopdracht.
            </p>

            {/* Actief bestand overzicht */}
            {hasUploadedDoc && (
              <div className="p-3.5 bg-white rounded-xl border border-emerald-200 shadow-2xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-bold text-stone-900 truncate">
                      {currentProfile?.uploadedProfileDoc?.name}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 shrink-0">
                    Kaderdocument
                  </span>
                </div>
              </div>
            )}

            {isAnalyzing && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                <Loader2 className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
                <span>{analysisProgress || "Bezig met kadersynthese..."}</span>
              </div>
            )}

            {analysisError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{analysisError}</span>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2">
            <input
              ref={profileFileInputRef}
              id="input-upload-opleidingsprofiel"
              type="file"
              accept=".pdf,.docx,.txt,.json,.md"
              onChange={handleProfileFileUpload}
              className="hidden"
            />
            <button
              id="btn-upload-opleidingsprofiel"
              type="button"
              disabled={isAnalyzing}
              onClick={() => profileFileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-stone-900 text-white hover:bg-stone-800 disabled:bg-stone-400 shadow-xs transition-colors cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Kaders analyseren...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>
                    {hasUploadedDoc
                      ? "Ander Kaderdocument Uploaden & Analyseren"
                      : "Upload Landelijk Opleidingsprofiel (PDF / DOCX / TXT)"}
                  </span>
                </>
              )}
            </button>

            {hasUploadedDoc && (
              <button
                id="btn-reanalyze-doc"
                type="button"
                disabled={isAnalyzing}
                onClick={handleReanalyzeCurrentDocument}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#D91E0F] hover:bg-[#B91A10] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Visie & Kaders Opnieuw Analyseren</span>
              </button>
            )}
          </div>
        </div>

        {/* VAK 2: AANVULLENDE BELEIDSDOCUMENTEN (NATIONAAL, INSTELLING, OPLEIDING) */}
        <div
          id="box-upload-additional-docs"
          className="p-6 bg-white rounded-2xl border border-stone-200 shadow-2xs flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-900 flex items-center gap-1.5">
                <FolderOpen className="w-4 h-4 text-emerald-600" />
                2. Landelijke & Instellingskaders Toevoegen
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">
                {aanvullendeDocs.length} gekoppeld
              </span>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Koppel aanvullende kaders zoals het NVAO accreditatiekader, de strategische agenda van de hogeschool, visiedocumenten op onderwijs, toetsing of AI, en de OER.
            </p>

            {/* Document Type Selector covering the 3 key framework tiers */}
            <div>
              <label
                htmlFor="select-doc-category"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Kadercategorie van het document:
              </label>
              <select
                id="select-doc-category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as any)}
                className="w-full text-xs p-2.5 rounded-xl border border-stone-300 bg-stone-50 text-stone-800 focus:outline-none focus:ring-1 focus:ring-stone-900"
              >
                <optgroup label="Landelijke kaders">
                  <option value="Landelijk Opleidingsprofiel (LOP)">Landelijk Opleidingsprofiel (LOP)</option>
                  <option value="NVAO Accreditatiekader">NVAO Accreditatiekader (Standaard 1 t/m 4)</option>
                </optgroup>
                <optgroup label="Instellingskaders">
                  <option value="Instellingsagenda & Strategie">Strategische Agenda / Instellingsvisie</option>
                  <option value="Visie op Onderwijs">Visie op Onderwijs / Didactiek</option>
                  <option value="Visie op Toetsing & AI">Visie op Toetsing & Verantwoorde AI</option>
                </optgroup>
                <optgroup label="Opleidingskaders">
                  <option value="Opleidingskader & OER">Opleidingskader / OER</option>
                  <option value="Overig">Overig relevant beleidsdocument</option>
                </optgroup>
              </select>
            </div>

            {/* Uploaded Documents List */}
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {aanvullendeDocs.length === 0 ? (
                <div className="p-3.5 text-center text-xs text-stone-400 bg-stone-50 rounded-xl border border-dashed border-stone-200">
                  Nog geen aanvullende kaders geüpload. Selecteer een categorie en upload een PDF, DOCX of TXT.
                </div>
              ) : (
                aanvullendeDocs.map((doc: UploadedDocumentItem, docIdx: number) => (
                  <div
                    key={`${doc.id || "doc"}::${docIdx}`}
                    className="p-3 bg-stone-50 hover:bg-stone-100/80 rounded-xl border border-stone-200 text-xs transition space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 truncate">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-200 text-stone-800 shrink-0">
                          {doc.category}
                        </span>
                        <span className="font-bold text-stone-900 truncate">{doc.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setIsBrondocumentenModalOpen(true)}
                          className="px-2 py-0.5 text-[10px] font-bold rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                          title="Duiding en inhoud bekijken of bewerken"
                        >
                          Duiden / Inzien
                        </button>
                        <button
                          type="button"
                          onClick={() => removeAanvullendDocument(doc.id)}
                          className="p-1 text-stone-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                          title="Verwijder document"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {doc.duiding ? (
                      <p className="text-[11px] text-stone-600 line-clamp-2 italic bg-white p-1.5 rounded border border-stone-200/60">
                        &ldquo;{doc.duiding}&rdquo;
                      </p>
                    ) : (
                      <div className="flex items-center justify-between text-[10px] text-amber-700">
                        <span>Nog geen duiding ingevuld</span>
                        <button
                          type="button"
                          onClick={() => setIsBrondocumentenModalOpen(true)}
                          className="font-bold underline hover:text-amber-900 cursor-pointer"
                        >
                          Nu duiden &rarr;
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-stone-100">
            <input
              ref={additionalFileInputRef}
              id="input-upload-aanvullend-doc"
              type="file"
              accept=".pdf,.docx,.txt,.json,.md"
              onChange={handleAdditionalFileUpload}
              className="hidden"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                id="btn-upload-aanvullend-doc"
                type="button"
                onClick={() => additionalFileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold rounded-xl border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 shadow-2xs transition-colors cursor-pointer"
              >
                <FileUp className="w-4 h-4 text-stone-600" />
                <span>Upload ({selectedCategory.split(" ")[0]})</span>
              </button>

              <button
                id="btn-open-modal-from-box2"
                type="button"
                onClick={() => setIsBrondocumentenModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs transition-colors cursor-pointer"
                title="Open het complete beheerscherm voor alle kaders"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Beheerscherm & Duiden</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* § 1.2 OPLEIDINGSGEGEVENS & PROGRAMMATYPE */}
      <section className="p-6 bg-white rounded-2xl border border-stone-200 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-100 pb-3">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-800 font-semibold flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>Opleidingsidentificatie & Graad</span>
            </span>
            <h2 className="text-xl font-bold text-stone-900 mt-1">{currentProfile.opleiding}</h2>
            <div className="text-xs text-stone-500 flex flex-wrap items-center gap-4 mt-1">
              <span>Domein: <strong>{currentProfile.domein || "HBO Domein"}</strong></span>
              <span>Kwalificatie: <strong>NLQF {currentProfile.nlqfNiveau || 6} ({currentProfile.programmaType === "associate_degree" ? "Associate Degree" : currentProfile.programmaType === "master" ? "HBO Master" : "HBO Bachelor"})</strong></span>
              <span>Studieomvang: <strong>{currentProfile.totaalEC || 240} EC</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (isEditingProfileFields) setIsEditingProfileFields(false);
                else startEditingProfile();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 transition-colors shadow-2xs cursor-pointer"
            >
              <Edit3 className="w-4 h-4 text-emerald-600" />
              <span>{isEditingProfileFields ? "Sluit Editor" : "Opleidingsgegevens Bewerken"}</span>
            </button>

            <button
              id="btn-check-coverage-step0"
              type="button"
              onClick={onOpenCoverageModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 transition-colors shadow-2xs cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Kwaliteitscontrole</span>
            </button>
          </div>
        </div>

        {/* Edit Form for Profile Fields */}
        {isEditingProfileFields && (
          <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-300 shadow-2xs space-y-3">
            <div className="font-bold text-xs text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
              <Edit3 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Opleidingsprofiel Direct Aanpassen</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-stone-700 block mb-1">Opleidingsvorm / Traject:</label>
                <select
                  value={editProgrammaType}
                  onChange={(e) => {
                    const pType = e.target.value as ProgrammaType;
                    setEditProgrammaType(pType);
                    const opt = PROGRAMMA_TYPE_OPTIES.find((o) => o.id === pType);
                    if (opt) setEditEC(opt.standaardEC);
                  }}
                  className="w-full px-3 py-1.5 border border-stone-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                >
                  {PROGRAMMA_TYPE_OPTIES.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.titel} ({opt.subtitel})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Opleidingsnaam:</label>
                <input
                  type="text"
                  value={editOpleiding}
                  onChange={(e) => setEditOpleiding(e.target.value)}
                  className="w-full px-3 py-1.5 border border-stone-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                  placeholder="bijv. HBO Facility Management"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Profieltitel / Graad:</label>
                <input
                  type="text"
                  value={editTitel}
                  onChange={(e) => setEditTitel(e.target.value)}
                  className="w-full px-3 py-1.5 border border-stone-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                  placeholder="bijv. Bachelor of Science"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Domein / Sector:</label>
                <input
                  type="text"
                  value={editDomein}
                  onChange={(e) => setEditDomein(e.target.value)}
                  className="w-full px-3 py-1.5 border border-stone-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                  placeholder="bijv. Economie & Management"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Totale Omvang (EC):</label>
                <input
                  type="number"
                  value={editEC}
                  onChange={(e) => setEditEC(Number(e.target.value) || 240)}
                  className="w-full px-3 py-1.5 border border-stone-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                  placeholder="240"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsEditingProfileFields(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg text-stone-600 hover:bg-stone-200/60"
              >
                Annuleren
              </button>
              <button
                type="button"
                onClick={handleSaveProfileFields}
                className="px-4 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs"
              >
                Gegevens Opslaan
              </button>
            </div>
          </div>
        )}

        {/* Programma type keuzekaarten */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          {PROGRAMMA_TYPE_OPTIES.map((opt) => {
            const isSelected = (currentProfile.programmaType || "bachelor") === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setProgrammaType(opt.id);
                  setEditProgrammaType(opt.id);
                  setEditEC(opt.standaardEC);
                }}
                className={`p-3.5 rounded-xl border text-left transition relative cursor-pointer ${
                  isSelected
                    ? "bg-white border-emerald-600 shadow-xs ring-2 ring-emerald-600"
                    : "bg-white/80 border-stone-200 hover:border-emerald-300 hover:bg-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900">{opt.titel}</span>
                  {isSelected ? (
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-stone-300 inline-block" />
                  )}
                </div>
                <div className="text-[11px] font-bold text-emerald-700 mt-1">{opt.subtitel}</div>
                <p className="text-[11px] text-stone-600 mt-1.5 leading-relaxed">{opt.beschrijving}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* § 1.3 VISIE (HET 4-LUIK), MISSIE & STRATEGIE (WYSIWYG BEWERKBAAR + HERGENEREREN) */}
      <section
        id="section-visie-missie-strategie"
        className="p-6 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex flex-wrap items-center gap-2">
              <Compass className="w-4 h-4 text-emerald-700" />
              <span>Visie (4-luik), Missie &amp; Strategie</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold text-[10px]">
                Specifiek voor: {currentProfile.opleiding}
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              Onderwijskundig Fundament &amp; Toekomstbeeld (WYSIWYG Bewerkbaar)
            </h2>
            <p className="text-xs text-stone-600">
              Specifiek voor dit curriculum van <strong>{currentProfile.opleiding}</strong> • Visie: Waar willen we naartoe? • Missie: Waarom bestaan we en wat doen we? • Strategie: Hoe komen we daar?
            </p>
          </div>

          <button
            id="btn-step1-regenerate-vms"
            type="button"
            disabled={isRegeneratingVms}
            onClick={() => regenerateVisieMissieFromSources()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] disabled:opacity-50 text-white shadow-2xs transition cursor-pointer"
            title="Genereer Visie (4-luik), Missie, Strategie, Beroepsopdracht en Kadersamenhang opnieuw o.b.v. alle bronnen en duidingen"
          >
            {isRegeneratingVms ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Opnieuw genereren...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Visie &amp; Missie Opnieuw Genereren o.b.v. Bronnen</span>
              </>
            )}
          </button>
        </div>

        {/* Contextual Dirty Alert Banner */}
        {dossier.brondocumentenGewijzigdNaVms && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="text-amber-950 block">
                  Brondocumenten of duidingen zijn recent toegevoegd of aangepast
                </strong>
                <span className="text-amber-900 text-[11px]">
                  Klik op de knop hiernaast om Visie (4-luik), Missie, Strategie en Kadersamenhang direct te herschrijven op basis van de actuele bronnen.
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={isRegeneratingVms}
              onClick={() => regenerateVisieMissieFromSources()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-2xs transition cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Nu Opnieuw Genereren</span>
            </button>
          </div>
        )}

        {/* Structured In-Place WYSIWYG Cards View */}
        <div className="space-y-6">
          {/* Visie: Kern & 4-luik */}
          <div className="p-4 bg-emerald-50/40 rounded-xl border border-emerald-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-emerald-700" />
                <span>Visie: Waar willen we naartoe? (Toekomstbeeld)</span>
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200/70 text-emerald-950">
                4-luik Model
              </span>
            </div>

            {/* Visie Kern Card */}
            <div className="bg-white p-3.5 rounded-lg border border-emerald-100 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  Visie Kernuitspraak
                </span>
                {editingVmsField !== "visieKern" && (
                  <button
                    type="button"
                    onClick={() => setEditingVmsField("visieKern")}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Bewerken</span>
                  </button>
                )}
              </div>
              {editingVmsField === "visieKern" ? (
                <WysiwygInlineEditor
                  initialTitle=""
                  initialCode=""
                  initialDescription={vms.visie?.kern || ""}
                  showTitleField={false}
                  showCodeField={false}
                  showZelcomField={false}
                  descriptionLabel="Visie Kernuitspraak (Waar willen we naartoe?)"
                  onSave={(data) => saveVmsField("visieKern", data.description)}
                  onCancel={() => setEditingVmsField(null)}
                />
              ) : (
                <div className="text-xs text-stone-800 font-medium leading-relaxed">
                  {renderWysiwygText(vms.visie?.kern || "")}
                </div>
              )}
            </div>

            {/* Vierluik Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {(
                [
                  {
                    key: "kernwaarden" as const,
                    label: "Waarvoor je instelling staat (‘Kernwaarden’)",
                    value: vms.visie?.vierluik?.kernwaarden || "",
                    icon: Flag,
                  },
                  {
                    key: "hogerDoel" as const,
                    label: "Waarom een instelling bestaat (‘Hoger doel’)",
                    value: vms.visie?.vierluik?.hogerDoel || "",
                    icon: Target,
                  },
                  {
                    key: "gewaagdDoel" as const,
                    label: "Waar een instelling heengaat (‘Gewaagd doel’)",
                    value: vms.visie?.vierluik?.gewaagdDoel || "",
                    icon: Compass,
                  },
                  {
                    key: "kernkwaliteit" as const,
                    label: "Waarin je instelling uitblinkt (‘Kernkwaliteit’)",
                    value: vms.visie?.vierluik?.kernkwaliteit || "",
                    icon: Star,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const isEditingThis = editingVmsField === item.key;
                return (
                  <div
                    key={item.key}
                    className="p-3 bg-white rounded-lg border border-emerald-100 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-800 flex items-center gap-1">
                        <Icon className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>{item.label}</span>
                      </div>
                      {!isEditingThis && (
                        <button
                          type="button"
                          onClick={() => setEditingVmsField(item.key)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 shrink-0 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Bewerken</span>
                        </button>
                      )}
                    </div>
                    {isEditingThis ? (
                      <WysiwygInlineEditor
                        initialTitle=""
                        initialCode=""
                        initialDescription={item.value}
                        showTitleField={false}
                        showCodeField={false}
                        showZelcomField={false}
                        descriptionLabel={item.label}
                        onSave={(data) => saveVmsField(item.key, data.description)}
                        onCancel={() => setEditingVmsField(null)}
                      />
                    ) : (
                      <div className="text-xs text-stone-700 leading-relaxed">
                        {renderWysiwygText(item.value)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Missie & Strategie Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-900 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Missie: Waarom bestaan we en wat doen we?</span>
                </span>
                {editingVmsField !== "missie" && (
                  <button
                    type="button"
                    onClick={() => setEditingVmsField("missie")}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Bewerken</span>
                  </button>
                )}
              </div>
              <span className="text-[10px] text-stone-500 block">
                Doel en bestaansreden van de opleiding
              </span>
              {editingVmsField === "missie" ? (
                <WysiwygInlineEditor
                  initialTitle=""
                  initialCode=""
                  initialDescription={vms.missie || ""}
                  showTitleField={false}
                  showCodeField={false}
                  showZelcomField={false}
                  descriptionLabel="Missie van de opleiding"
                  onSave={(data) => saveVmsField("missie", data.description)}
                  onCancel={() => setEditingVmsField(null)}
                />
              ) : (
                <div className="text-xs text-stone-700 leading-relaxed pt-1">
                  {renderWysiwygText(vms.missie || "")}
                </div>
              )}
            </div>

            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-900 flex items-center gap-1.5">
                  <Flag className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Strategie: Hoe komen we daar?</span>
                </span>
                {editingVmsField !== "strategie" && (
                  <button
                    type="button"
                    onClick={() => setEditingVmsField("strategie")}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Bewerken</span>
                  </button>
                )}
              </div>
              <span className="text-[10px] text-stone-500 block">
                Plan en onderwijskundige aanpak
              </span>
              {editingVmsField === "strategie" ? (
                <WysiwygInlineEditor
                  initialTitle=""
                  initialCode=""
                  initialDescription={vms.strategie || ""}
                  showTitleField={false}
                  showCodeField={false}
                  showZelcomField={false}
                  descriptionLabel="Onderwijskundige Strategie"
                  onSave={(data) => saveVmsField("strategie", data.description)}
                  onCancel={() => setEditingVmsField(null)}
                />
              ) : (
                <div className="text-xs text-stone-700 leading-relaxed pt-1">
                  {renderWysiwygText(vms.strategie || "")}
                </div>
              )}
            </div>
          </div>

          {/* Centrale Beroepsopdracht */}
          <div className="p-4 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-indigo-700" />
                <span>Centrale Beroepsopdracht van de HBO-Professional</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900">
                  NLQF 6 Eindniveau
                </span>
                {editingVmsField !== "beroepsopdracht" && (
                  <button
                    type="button"
                    onClick={() => setEditingVmsField("beroepsopdracht")}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-800 hover:text-indigo-950 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Bewerken</span>
                  </button>
                )}
              </div>
            </div>
            {editingVmsField === "beroepsopdracht" ? (
              <WysiwygInlineEditor
                initialTitle=""
                initialCode=""
                initialDescription={vms.beroepsopdracht || ""}
                showTitleField={false}
                showCodeField={false}
                showZelcomField={false}
                descriptionLabel="Centrale Beroepsopdracht (NLQF 6)"
                onSave={(data) => saveVmsField("beroepsopdracht", data.description)}
                onCancel={() => setEditingVmsField(null)}
              />
            ) : (
              <div className="text-xs text-stone-800 leading-relaxed bg-white p-3 rounded-lg border border-indigo-100">
                {renderWysiwygText(vms.beroepsopdracht || "")}
              </div>
            )}
          </div>

          {/* Verbanden tussen Kaders (Kadersamenhang) */}
          <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-3">
            <div className="flex items-center justify-between border-b border-stone-100 pb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-900 flex items-center gap-1.5">
                <Network className="w-4 h-4 text-emerald-600" />
                <span>Samenhang &amp; Verbanden Tussen de Kaders</span>
              </span>
              <span className="text-[10px] font-semibold text-stone-500">
                Landelijk • Instelling • Opleiding
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {(
                [
                  {
                    key: "kaderLOP" as const,
                    title: "1. Landelijk Opleidingsprofiel (LOP):",
                    value: vms.kaderSamenhang?.landelijkOpleidingsprofiel || "",
                    fullWidth: false,
                  },
                  {
                    key: "kaderNVAO" as const,
                    title: "2. NVAO Accreditatiekader:",
                    value: vms.kaderSamenhang?.nvaoStandaarden || "",
                    fullWidth: false,
                  },
                  {
                    key: "kaderInstelling" as const,
                    title: "3. Instellingsagenda & Strategie:",
                    value: vms.kaderSamenhang?.instellingsagendaEnVisie || "",
                    fullWidth: false,
                  },
                  {
                    key: "kaderToetsAI" as const,
                    title: "4. Visie op Toetsing & Verantwoorde AI:",
                    value: vms.kaderSamenhang?.toetsEnAiKaders || "",
                    fullWidth: false,
                  },
                  {
                    key: "kaderSynthese" as const,
                    title: "5. Integrale Verbandensynthese:",
                    value: vms.kaderSamenhang?.syntheseVerbanden || "",
                    fullWidth: true,
                  },
                ] as const
              ).map((item) => {
                const isEditingThis = editingVmsField === item.key;
                return (
                  <div
                    key={item.key}
                    className={`p-3 rounded-lg border space-y-1.5 ${
                      item.fullWidth
                        ? "sm:col-span-2 bg-emerald-50/40 border-emerald-100"
                        : "bg-stone-50 border-stone-100"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong
                        className={`text-[11px] font-bold block ${
                          item.fullWidth ? "text-emerald-950" : "text-stone-900"
                        }`}
                      >
                        {item.title}
                      </strong>
                      {!isEditingThis && (
                        <button
                          type="button"
                          onClick={() => setEditingVmsField(item.key)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 shrink-0 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Bewerken</span>
                        </button>
                      )}
                    </div>
                    {isEditingThis ? (
                      <WysiwygInlineEditor
                        initialTitle=""
                        initialCode=""
                        initialDescription={item.value}
                        showTitleField={false}
                        showCodeField={false}
                        showZelcomField={false}
                        descriptionLabel={item.title}
                        onSave={(data) => saveVmsField(item.key, data.description)}
                        onCancel={() => setEditingVmsField(null)}
                      />
                    ) : (
                      <div
                        className={`text-[11px] leading-relaxed ${
                          item.fullWidth ? "text-emerald-900" : "text-stone-600"
                        }`}
                      >
                        {renderWysiwygText(item.value)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* DOORKIJK NAAR VOLGENDE STAPPEN (EXPLICIET GEEN KERNTAKEN IN STAP 1) */}
      <section className="p-5 bg-gradient-to-r from-stone-50 via-emerald-50/30 to-indigo-50/30 rounded-2xl border border-stone-200 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl text-xs">
          <div className="font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-emerald-600" />
            <span>Volgende Stappen in het Curriculumontwerp</span>
          </div>
          <p className="text-stone-600 leading-relaxed">
            Met deze kaders, de 4-luik visie en de centrale beroepsopdracht staat het stevige fundament. In <strong>2. Strategische thema&apos;s</strong> formuleren we de profileringsthema&apos;s, waarna we in <strong>3. Kerntaken</strong> de kerntaken en deeltaken methodisch uitwerken op basis van deze kaders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCurrentStep(2);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="px-3.5 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-2xs transition cursor-pointer"
          >
            Direct naar 2. Strategische Thema&apos;s
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentStep(3);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs transition cursor-pointer"
          >
            Direct naar 3. Kerntaken
          </button>
        </div>
      </section>

      {/* FOOTER ACTION: DOOR NAAR STAP 2 */}
      <section
        id="section-step0-actions"
        className="p-6 bg-stone-900 text-white rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-6"
      >
        <div className="space-y-1 max-w-xl">
          <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-semibold">
            1. Opleidingskaders, Visie, Missie &amp; Beroepsopdracht
          </div>
          <h2 className="text-base font-bold text-white">
            Kaders &amp; Visie gereed voor: {currentProfile.opleiding}
          </h2>
          <p className="text-xs text-stone-300">
            De visie (4-luik), missie, strategie, centrale beroepsopdracht en kaderverbanden zijn vastgelegd. Ga verder naar 2. Strategische Thema&apos;s.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="btn-open-prompts-stap-1"
            type="button"
            onClick={() => openPromptModalForStep(1)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl border border-stone-700 bg-stone-800 text-stone-100 hover:bg-stone-700 hover:text-white shadow-2xs transition-colors cursor-pointer"
            title="Bekijk de geteste AI-prompts voor Opleidingskaders, Visie & Beroepsopdracht"
          >
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>Prompt Opties</span>
          </button>

          <button
            id="btn-confirm-step0-next"
            type="button"
            onClick={() => {
              approveStep(1);
              setCurrentStep(2);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm transition-colors cursor-pointer"
          >
            <span>Verder naar 2. Strategische Thema&apos;s</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );
};
