import React, { useState, useEffect } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import {
  ModuleDetail,
  HbsToetsdossier,
  HbsToetsmatrijsRij,
  HbsBeoordelingsIndicator,
  HbsCesuurRij,
  HbsPdcaInterventie,
  MillerLevel,
  ZelcomLevel,
} from "../../types";
import {
  generateHbsToetsdossierForModule,
  getOrGenerateToetsdossier,
  genereerCesuurtabel,
} from "../../utils/toetsdossierGenerator";
import {
  exportToetsdossierAsDocx,
  exportToetsdossierAsJson,
  exportAllToetsdossiersAsDocx,
  exportAllToetsdossiersAsJson,
  getToetsdossierFileName,
  getAllToetsdossiersFileName,
  printToetsdossierSafely,
} from "../../utils/toetsdossierExport";
import { ZelcomBadge } from "../ZelcomBadge";
import { MillerBadge } from "../MillerBadge";
import {
  FileText,
  Sparkles,
  Download,
  Printer,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Info,
  ChevronDown,
  ChevronUp,
  Save,
  BookOpen,
  Scale,
  Award,
  ShieldCheck,
  Calendar,
  Layers,
  Edit3,
  Plus,
  Trash2,
  HelpCircle,
  Copy,
  ExternalLink,
  ArrowRight,
  ArrowLeft,
  X,
} from "lucide-react";

interface StepToetsdossierProps {
  onOpenCoverageModal?: () => void;
}

export const StepToetsdossier: React.FC<StepToetsdossierProps> = ({
  onOpenCoverageModal,
}) => {
  const {
    dossier,
    updateModuleDetail,
    setCurrentStep,
    showNotification,
    setStepValidation,
    approveStep,
    stepStatuses,
  } = useCurriculum();

  // All modules across all curriculum years
  const allModules: (ModuleDetail & { leerjaar: number })[] = (
    dossier?.leerjaren || []
  ).flatMap((y) => (y.modules || []).map((m) => ({ ...m, leerjaar: y.jaar })));

  // Selected module
  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    () => allModules[0]?.id || ""
  );

  const activeModule =
    allModules.find((m) => m.id === selectedModuleId) || allModules[0];

  // Local state for the active module's Toetsdossier
  const [toetsdossier, setToetsdossier] = useState<HbsToetsdossier>(() => {
    if (activeModule) {
      return getOrGenerateToetsdossier(activeModule, dossier);
    }
    return {} as HbsToetsdossier;
  });

  const [activeTab, setActiveTab] = useState<
    "document" | "algemeen" | "instructie" | "matrijs" | "rubric" | "cesuur" | "archief"
  >("document");

  const [isEditing, setIsEditing] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  // Sync state when active module changes
  useEffect(() => {
    if (activeModule) {
      const td = getOrGenerateToetsdossier(activeModule, dossier);
      setToetsdossier(td);
      setHasUnsavedChanges(false);
    }
  }, [activeModule?.id]);

  // Handle regenerating for the current course
  const handleRegenerateCurrent = () => {
    if (!activeModule) return;
    const fresh = generateHbsToetsdossierForModule(activeModule, dossier);
    setToetsdossier(fresh);
    updateModuleDetail(activeModule.id, { toetsdossier: fresh });
    setHasUnsavedChanges(false);
    showNotification(
      `Toetsplan/toetsdossier voor cursus '${activeModule.code} – ${activeModule.titel}' succesvol gegenereerd.`,
      "success"
    );
  };

  // Handle auto-populating for ALL courses in the curriculum
  const handlePopulateAllCourses = () => {
    if (allModules.length === 0) return;
    let count = 0;
    allModules.forEach((m) => {
      const fresh = generateHbsToetsdossierForModule(m, dossier);
      updateModuleDetail(m.id, { toetsdossier: fresh });
      count++;
    });
    // refresh local state
    if (activeModule) {
      const currentFresh = generateHbsToetsdossierForModule(activeModule, dossier);
      setToetsdossier(currentFresh);
      setHasUnsavedChanges(false);
    }
    showNotification(
      `Succes: Voor alle ${count} cursussen is het Toetsplan/Toetsdossier automatisch gegenereerd en gekoppeld!`,
      "success"
    );
  };

  // Save manual modifications
  const handleSaveToetsdossier = () => {
    if (!activeModule) return;
    updateModuleDetail(activeModule.id, { toetsdossier });
    setHasUnsavedChanges(false);
    setIsEditing(false);
    showNotification(
      `Wijzigingen in toetsdossier voor '${activeModule.code}' opgeslagen.`,
      "success"
    );
  };

  // Print view - reliable and safe for iframes and browser sandboxes
  const handlePrint = () => {
    if (!activeModule) return;
    printToetsdossierSafely(
      toetsdossier,
      activeModule,
      dossier?.beroepsprofiel?.opleiding,
      (msg, type) => showNotification(msg, type === "warning" ? "info" : type)
    );
  };

  // Export handlers
  const handleExportDocx = () => {
    if (!activeModule) return;
    exportToetsdossierAsDocx(
      toetsdossier,
      activeModule,
      dossier?.beroepsprofiel?.opleiding
    );
    showNotification(
      `Toetsdossier '${activeModule.code}' gedownload als Word-document!`,
      "success"
    );
    setShowExportModal(false);
  };

  const handleExportJson = () => {
    if (!activeModule) return;
    exportToetsdossierAsJson(
      toetsdossier,
      activeModule,
      dossier?.beroepsprofiel?.opleiding
    );
    showNotification(
      `Toetsdossier '${activeModule.code}' gedownload als JSON!`,
      "success"
    );
    setShowExportModal(false);
  };

  const handleExportAllDocx = () => {
    exportAllToetsdossiersAsDocx(allModules, dossier);
    showNotification(
      `Integraal toetsdossier (${allModules.length} cursussen) gedownload als Word-document!`,
      "success"
    );
    setShowExportModal(false);
  };

  const handleExportAllJson = () => {
    exportAllToetsdossiersAsJson(allModules, dossier);
    showNotification(
      `Compleet toetsdossier (${allModules.length} cursussen) gedownload als JSON!`,
      "success"
    );
    setShowExportModal(false);
  };

  if (!activeModule) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-xs text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
        <h3 className="text-base font-bold text-stone-900">
          Geen cursussen gevonden in het opleidingsprogramma
        </h3>
        <p className="text-xs text-stone-600 max-w-md mx-auto">
          Ga eerst naar Stap 6 (Opleidingsprogramma) om cursussen aan te maken en
          te verdelen over de leerjaren.
        </p>
        <button
          type="button"
          onClick={() => setCurrentStep(6)}
          className="px-4 py-2 text-xs font-bold rounded-xl bg-stone-900 text-white hover:bg-stone-800 transition"
        >
          Naar Stap 6: Opleidingsprogramma
        </button>
      </div>
    );
  }

  return (
    <div id="step-toetsdossier-root" className="space-y-6">
      {/* Top Banner & Title */}
      <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              Stap 8 van 10
            </span>
            <span className="text-xs font-semibold text-stone-500">
              Format Toetsplan / Toetsdossier
            </span>
          </div>
          <h2 className="text-xl font-black text-stone-900 tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            <span>Toetsdossier & Toetsplan</span>
          </h2>
          <p className="text-xs text-stone-600 max-w-3xl leading-relaxed">
            Conform het landelijk format (versie 7 april 2026, Allard Strijker) en de accreditatie-eisen van de Vereniging Hogescholen.
            Alle onderdelen zijn automatisch ingevuld op basis van de gekoppelde deeltaken, prestaties, prestatie-indicatoren, BOKSA en Miller/Zelcom-niveaus.
          </p>
        </div>

        {/* Quick Actions Bar duidelijk bovenin het onderdeel */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              id="btn-auto-populate-all-toetsdossiers"
              type="button"
              onClick={handlePopulateAllCourses}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-xs transition cursor-pointer"
              title="Genereer het toetsdossier voor alle cursussen in één keer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Vul Alles In ({allModules.length} Cursussen)</span>
            </button>

            <button
              id="btn-regenerate-single-toetsdossier"
              type="button"
              onClick={handleRegenerateCurrent}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-[#B91A10] hover:bg-[#99150C] text-white shadow-2xs transition cursor-pointer"
              title="Genereer het toetsdossier voor deze cursus opnieuw o.b.v. prestatie-indicatoren"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Opnieuw Genereren</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="btn-export-toetsdossier"
              type="button"
              onClick={() => setShowExportModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 text-emerald-900 transition shadow-2xs cursor-pointer"
              title="Exporteer als Word (.docx / .doc) of JSON"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>Exporteer Document</span>
            </button>

            <button
              id="btn-print-toetsdossier"
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 transition cursor-pointer"
              title="Afdrukken of opslaan als PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Afdrukken</span>
            </button>

            {onOpenCoverageModal && (
              <button
                type="button"
                onClick={onOpenCoverageModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 hover:bg-indigo-100 transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Kwaliteitscontrole</span>
              </button>
            )}
          </div>
        </div>

        {/* Cursus Selector Bar */}
        <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[280px]">
            <span className="text-xs font-bold text-stone-600 shrink-0">
              Kies cursus:
            </span>
            <select
              id="select-toetsdossier-module"
              value={selectedModuleId}
              onChange={(e) => setSelectedModuleId(e.target.value)}
              className="flex-1 max-w-md text-xs font-bold text-stone-900 bg-stone-50 border border-stone-300 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {allModules.map((m) => (
                <option key={m.id} value={m.id}>
                  Jaar {m.leerjaar} • {m.code} – {m.titel} ({m.ec} EC)
                  {m.toetsdossier ? " ✓" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <ZelcomBadge level={activeModule.zelcomNiveau || "Midden"} />
            <MillerBadge level={activeModule.millerNiveau || "Shows How"} />
            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200">
              {activeModule.ec} EC
            </span>
          </div>
        </div>

        {/* View Mode Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-stone-100 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab("document")}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeTab === "document"
                ? "bg-stone-900 text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Volledig Toetsplan</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("algemeen")}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeTab === "algemeen"
                ? "bg-emerald-600 text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>1. Algemene Gegevens</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("instructie")}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeTab === "instructie"
                ? "bg-emerald-600 text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>2. Studentinstructie</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("matrijs")}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeTab === "matrijs"
                ? "bg-emerald-600 text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>3. Toetsmatrijs</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("rubric")}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeTab === "rubric"
                ? "bg-emerald-600 text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>4. Beoordelingsformulier</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("cesuur")}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeTab === "cesuur"
                ? "bg-emerald-600 text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>5. Cesuurvoorstel</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("archief")}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeTab === "archief"
                ? "bg-emerald-600 text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>6. Toetsdossier & Evaluatie (Digitaal Archief / PDCA)</span>
          </button>

          <div className="ml-auto flex items-center gap-2">
            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={handleSaveToetsdossier}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 shadow-2xs transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Wijzigingen Opslaan</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Document Content Container */}
      <div id="toetsdossier-printable-document" className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
        {/* Document Header conform landelijk Format */}
        <div className="p-6 bg-stone-900 text-white border-b border-stone-800 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-[11px] font-black tracking-widest text-emerald-400 uppercase">
                Hoger Beroepsonderwijs • Toetsbeleid & Kwaliteitsborging
              </div>
              <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-1">
                {toetsdossier.documentTitel || "Format Toetsplan/toetsdossier"}
              </h1>
              <div className="text-xs text-stone-300 mt-1 flex items-center gap-2">
                <span className="font-semibold text-emerald-300">
                  {toetsdossier.versieDatum || "Versie 7 April 2026"}
                </span>
                <span>•</span>
                <span>{toetsdossier.versieNummer || "Versie 0.1"}</span>
                <span>•</span>
                <span>Auteur: {toetsdossier.auteur || "Allard Strijker"} ({toetsdossier.datumVaststelling || "16-06-2026"})</span>
              </div>
            </div>

            <div className="text-right text-[11px] text-stone-400 max-w-xs space-y-1">
              <span className="px-2 py-0.5 rounded bg-stone-800 text-emerald-300 font-mono font-bold border border-stone-700">
                {activeModule.code} • {activeModule.ec} EC
              </span>
              <p className="text-[10px] text-stone-400 italic">
                Opleiding: {toetsdossier.algemeneGegevens?.opleiding || dossier.beroepsprofiel?.opleiding}
              </p>
            </div>
          </div>

          <div className="p-3 bg-stone-800/80 rounded-xl border border-stone-700 text-[11px] text-stone-300 leading-relaxed">
            {toetsdossier.copyright || "Alle rechten voorbehouden. Niets uit deze uitgave mag worden verveelvoudigd, opgeslagen in een geautomatiseerd gegevensbestand, of openbaar gemaakt, in enige vorm of op enige wijze, zonder voorafgaande schriftelijke toestemming."}
          </div>
        </div>

        {/* Tab 1 / Full Document View: Inleiding & Overzicht Systemen */}
        {(activeTab === "document" || activeTab === "algemeen") && (
          <div className="p-6 border-b border-stone-200 space-y-6">
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
                <Info className="w-4 h-4 text-emerald-600" />
                <span>Inleiding & Doelgroepen Toetsdossier</span>
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed whitespace-pre-line">
                {toetsdossier.inleidingTekst}
              </p>
            </div>

            {/* Systeemtype & Doelgroep Tabel */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-stone-900">
                Systeemtypen, Doelgroepen en Opslaglocaties
              </h4>
              <div className="overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-100 text-stone-700 border-b border-stone-200 font-bold">
                    <tr>
                      <th className="py-2.5 px-3 w-1/3">Type Systeem</th>
                      <th className="py-2.5 px-3">Doelgroep</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-stone-800">
                    <tr className="hover:bg-stone-50">
                      <td className="py-2 px-3 font-semibold text-stone-900">Onderwijs administratiesysteem</td>
                      <td className="py-2 px-3 text-stone-600">Kwaliteitszorg, toetscommissie, opleidingsmanager, examencommissie, docenten</td>
                    </tr>
                    <tr className="hover:bg-stone-50">
                      <td className="py-2 px-3 font-semibold text-stone-900">Digitale leeromgeving</td>
                      <td className="py-2 px-3 text-stone-600">Kwaliteitszorg, toetscommissie, opleidingsmanager, examencommissie, docenten, studenten</td>
                    </tr>
                    <tr className="hover:bg-stone-50">
                      <td className="py-2 px-3 font-semibold text-stone-900">Digitaal Archief</td>
                      <td className="py-2 px-3 text-stone-600">Kwaliteitszorg, toetscommissie, opleidingsmanager, examencommissie, docenten</td>
                    </tr>
                    <tr className="hover:bg-stone-50">
                      <td className="py-2 px-3 font-semibold text-stone-900">Toetssysteem</td>
                      <td className="py-2 px-3 text-stone-600">Kwaliteitszorg, toetscommissie, opleidingsmanager, examencommissie, docenten</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Vereniging Hogescholen Accreditatie-eisen Tabel */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Vereniging Hogescholen: Verplichte Onderdelen in Toetsdossier voor Accreditatie</span>
              </h4>
              <div className="overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-100 text-stone-700 border-b border-stone-200 font-bold">
                    <tr>
                      <th className="py-2 px-3">Onderdeel</th>
                      <th className="py-2 px-3">Type Systeem / Opslaglocatie</th>
                      <th className="py-2 px-3 text-right">Status in App</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-stone-800 text-[11px]">
                    <tr>
                      <td className="py-1.5 px-3 font-medium">Onderwerp, achtergrond en leerdoelen (Prestatie-indicatoren)</td>
                      <td className="py-1.5 px-3 text-stone-600">Digitale leeromgeving / Onderwijs administratiesysteem</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-600">✓ Ingevuld</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-medium">Toetsvorm-/opdrachtomschrijving</td>
                      <td className="py-1.5 px-3 text-stone-600">Digitale leeromgeving / Onderwijs administratiesysteem</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-600">✓ Ingevuld</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-medium">Studentinstructie</td>
                      <td className="py-1.5 px-3 text-stone-600">Digitale leeromgeving</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-600">✓ Ingevuld</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-medium">Toetsmatrijs</td>
                      <td className="py-1.5 px-3 text-stone-600">Digitaal Archief</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-600">✓ Ingevuld</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-medium">Beoordelingsformulier & Rubric</td>
                      <td className="py-1.5 px-3 text-stone-600">Digitaal Archief</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-600">✓ Ingevuld</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-medium">Cesuurvoorstel</td>
                      <td className="py-1.5 px-3 text-stone-600">Digitaal Archief</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-600">✓ Ingevuld</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-medium">Resultaten (Kerntaken, deeltaken, prestaties)</td>
                      <td className="py-1.5 px-3 text-stone-600">Digitaal Archief</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-600">✓ Ingevuld</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-medium">Toetsitem-/taak analyse</td>
                      <td className="py-1.5 px-3 text-stone-600">Toetssysteem</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-600">✓ Ingevuld</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-medium">Toetsevaluatie en verbetervoorstellen (PDCA)</td>
                      <td className="py-1.5 px-3 text-stone-600">Toetssysteem / Digitaal Archief</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-600">✓ Ingevuld</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 1. ONDERWERP, ACHTERGROND EN PRESTATIEINDICATOREN */}
        {(activeTab === "document" || activeTab === "algemeen") && (
          <div className="p-6 border-b border-stone-200 space-y-6">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Onderdeel 1 (Digitale leeromgeving & Onderwijs administratiesysteem)
              </span>
              <h3 className="text-base font-bold text-stone-900">
                Onderwerp, Achtergrond en Prestatie-indicatoren
              </h3>
            </div>

            {/* Algemene gegevens tabel */}
            <div className="rounded-xl border border-stone-200 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-100 text-stone-700 font-bold border-b border-stone-200">
                  <tr>
                    <th className="py-2 px-3 w-1/3">Kenmerk</th>
                    <th className="py-2 px-3">Waarde conform Curriculum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-stone-800">
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Opleiding:</td>
                    <td className="py-2 px-3 font-bold text-stone-900">{toetsdossier.algemeneGegevens?.opleiding}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Opleidingsfase:</td>
                    <td className="py-2 px-3">{toetsdossier.algemeneGegevens?.opleidingsfase}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Onderwijseenheid:</td>
                    <td className="py-2 px-3 font-bold">{toetsdossier.algemeneGegevens?.onderwijseenheid}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Coördinator:</td>
                    <td className="py-2 px-3">{toetsdossier.algemeneGegevens?.coordinator}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">EC onderwijseenheid:</td>
                    <td className="py-2 px-3 font-mono font-bold">{toetsdossier.algemeneGegevens?.ecOnderwijseenheid} EC</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Toetsnaam:</td>
                    <td className="py-2 px-3 font-bold">{toetsdossier.algemeneGegevens?.toetsnaam}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Toetscode:</td>
                    <td className="py-2 px-3 font-mono font-bold text-emerald-800">{toetsdossier.algemeneGegevens?.toetscode}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Toetsvorm:</td>
                    <td className="py-2 px-3">{toetsdossier.algemeneGegevens?.toetsvorm}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Individuele toets of groepstoets:</td>
                    <td className="py-2 px-3">{toetsdossier.algemeneGegevens?.individueelOfGroep} {toetsdossier.algemeneGegevens?.groepsgrootte && toetsdossier.algemeneGegevens.groepsgrootte > 1 ? `(Groep van ${toetsdossier.algemeneGegevens.groepsgrootte} studenten)` : ""}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">EC toets:</td>
                    <td className="py-2 px-3 font-mono font-bold">{toetsdossier.algemeneGegevens?.ecToets} EC</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Beroepsproduct:</td>
                    <td className="py-2 px-3 font-medium text-stone-900">{toetsdossier.algemeneGegevens?.beroepsproduct}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">ZelCom-niveau:</td>
                    <td className="py-2 px-3 flex items-center gap-2">
                      <ZelcomBadge level={toetsdossier.algemeneGegevens?.zelcomNiveau || "Midden"} />
                      <span className="text-[11px] text-stone-500">
                        {toetsdossier.algemeneGegevens?.zelcomNiveau === "Laag" ? "Propedeuse – Uitvoeren" : toetsdossier.algemeneGegevens?.zelcomNiveau === "Hoog" ? "Hoofdfase 2 – Sturen & Adviseren" : "Hoofdfase 1 – Ontwerpen"}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-stone-600">Miller-niveau:</td>
                    <td className="py-2 px-3">
                      <MillerBadge level={toetsdossier.algemeneGegevens?.millerNiveau || "Shows How"} />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Digitale leeromgeving teksten */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-2">
                <strong className="text-stone-900 font-bold block">Cursusnaam & Cursusomschrijving (Digitale leeromgeving)</strong>
                <p className="font-semibold text-emerald-800">{toetsdossier.algemeneGegevens?.cursusnaamDlo || toetsdossier.algemeneGegevens?.cursusnaamBrightspace}</p>
                <p className="text-stone-600 leading-relaxed text-[11px]">
                  {toetsdossier.algemeneGegevens?.cursusomschrijvingDlo || toetsdossier.algemeneGegevens?.cursusomschrijvingBrightspace}
                </p>
              </div>

              <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-2">
                <strong className="text-emerald-950 font-bold block">Prestatie-indicatoren (Digitale leeromgeving)</strong>
                <p className="text-stone-700 leading-relaxed text-[11px] whitespace-pre-line">
                  {toetsdossier.algemeneGegevens?.prestatieindicatorenTekst}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 2. TOETSVORM- & OPDRACHTOMSCHRIJVING */}
        {(activeTab === "document" || activeTab === "instructie") && (
          <div className="p-6 border-b border-stone-200 space-y-6">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Onderdeel 2 (Digitale leeromgeving & Onderwijs administratiesysteem)
              </span>
              <h3 className="text-base font-bold text-stone-900">
                Toetsvorm- en Opdrachtomschrijving
              </h3>
            </div>

            {/* Deelproducten / Toetsonderdelen */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-stone-900">Toetsonderdelen & Deelproducten</h4>
              <div className="space-y-2">
                {(toetsdossier.toetsvormOmschrijving?.onderdelen || []).map((ond, i) => (
                  <div key={i} className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="font-bold text-stone-900">{ond.titel}</strong>
                      <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {ond.wegingPercentage}%
                      </span>
                    </div>
                    <p className="text-stone-600 text-[11px]">{ond.omschrijving}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Onderbouwing */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                <span className="font-bold text-stone-900 block">Onderbouwing voor Indeling:</span>
                <p className="text-stone-600 text-[11px] leading-relaxed">
                  {toetsdossier.toetsvormOmschrijving?.indelingOnderbouwing}
                </p>
              </div>
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                <span className="font-bold text-stone-900 block">Onderbouwing voor Toetsvorm:</span>
                <p className="text-stone-600 text-[11px] leading-relaxed">
                  {toetsdossier.toetsvormOmschrijving?.toetsvormOnderbouwing}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 3. STUDENTINSTRUCTIE */}
        {(activeTab === "document" || activeTab === "instructie") && (
          <div className="p-6 border-b border-stone-200 space-y-6 bg-stone-50/40">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Onderdeel 3 (Digitale leeromgeving)
              </span>
              <h3 className="text-base font-bold text-stone-900">
                Studentinstructie Toetsopdracht
              </h3>
            </div>

            <div className="p-5 bg-white rounded-xl border border-stone-200 space-y-4 text-xs">
              <div className="border-b border-stone-100 pb-3">
                <h4 className="font-bold text-stone-900 mb-1">Toetsopdracht & Opbouw</h4>
                <p className="text-stone-700 leading-relaxed">
                  {toetsdossier.studentinstructie?.toetsopdrachtOmschrijving}
                </p>
              </div>

              {/* Instructies per onderdeel */}
              <div className="space-y-3">
                <h5 className="font-bold text-stone-900">Instructies per Onderdeel:</h5>
                {(toetsdossier.studentinstructie?.onderdelen || []).map((o, idx) => (
                  <div key={idx} className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                    <strong className="text-stone-900 font-bold">{o.titel}</strong>
                    <p className="text-stone-700 text-[11px] leading-relaxed">{o.instructie}</p>
                  </div>
                ))}
              </div>

              {/* Richtlijnen Vormgeving & Regelingen */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <span className="font-bold text-stone-900">Vormgeving & Omvang:</span>
                  <p className="text-stone-600 text-[11px] leading-relaxed">
                    {toetsdossier.studentinstructie?.vormgevingRichtlijnen}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <span className="font-bold text-stone-900">OER & Toetshuisregels:</span>
                  <p className="text-stone-600 text-[11px] leading-relaxed">
                    {toetsdossier.studentinstructie?.oerEnHuisregelsInfo}
                  </p>
                </div>
              </div>

              {/* AI Beleid, Deadline, Inlevering, Plagiaat */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-stone-100">
                <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-indigo-900 font-bold">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Gebruik van AI (ChatGPT, etc.)</span>
                  </div>
                  <p className="text-stone-700 text-[11px] leading-relaxed">
                    {toetsdossier.studentinstructie?.aiRichtlijnTekst}
                  </p>
                </div>

                <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-amber-900 font-bold">
                    <Calendar className="w-3.5 h-3.5 text-amber-600" />
                    <span>Deadline & Inleveren</span>
                  </div>
                  <p className="text-stone-700 text-[11px] leading-relaxed">
                    {toetsdossier.studentinstructie?.deadlineToelichting} {toetsdossier.studentinstructie?.inleverwijze}
                  </p>
                </div>
              </div>

              {/* Plagiaat & Cijfer & Herkansing */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-[11px]">
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                  <strong className="text-stone-900 block font-bold">Plagiaatscan (Toetssysteem):</strong>
                  <p className="text-stone-600">{toetsdossier.studentinstructie?.plagiaatscanInfo}</p>
                </div>
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                  <strong className="text-stone-900 block font-bold">Beoordeling & Inzage:</strong>
                  <p className="text-stone-600">
                    Binnen {toetsdossier.studentinstructie?.beoordelingsTermijnDagen || 15} werkdagen. {toetsdossier.studentinstructie?.toetsinzageProcedure}
                  </p>
                </div>
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                  <strong className="text-stone-900 block font-bold">Herkansing:</strong>
                  <p className="text-stone-600">{toetsdossier.studentinstructie?.herkansingsProcedure}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4. TOETSMATRIJS */}
        {(activeTab === "document" || activeTab === "matrijs") && (
          <div className="p-6 border-b border-stone-200 space-y-6">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Onderdeel 4 (Toetssysteem)
              </span>
              <h3 className="text-base font-bold text-stone-900">
                Toetsmatrijs (Toetssysteem)
              </h3>
            </div>

            <div className="overflow-x-auto rounded-xl border border-stone-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-stone-100 text-stone-700 font-bold border-b border-stone-200">
                  <tr>
                    <th className="py-2.5 px-3">Deeltaak & Prestatie</th>
                    <th className="py-2.5 px-3">Prestatie-indicator</th>
                    <th className="py-2.5 px-3 w-20 text-center">Weging</th>
                    <th className="py-2.5 px-2 text-center w-16 bg-blue-50/50">Knows</th>
                    <th className="py-2.5 px-2 text-center w-20 bg-indigo-50/50">Knows How</th>
                    <th className="py-2.5 px-2 text-center w-20 bg-purple-50/50">Shows How</th>
                    <th className="py-2.5 px-2 text-center w-16 bg-emerald-50/50">Does</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-stone-800">
                  {(toetsdossier.toetsmatrijs?.rijen || []).map((row, idx) => (
                    <tr key={idx} className="hover:bg-stone-50">
                      <td className="py-2 px-3 align-top">
                        <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-stone-900 text-white mr-1.5">
                          {row.deeltaakCode}
                        </span>
                        <div className="font-medium text-stone-900 mt-0.5">{row.deeltaakTitel}</div>
                        <div className="text-[10px] text-stone-500 italic mt-0.5">
                          {row.prestatieCode}: {row.prestatieTitel}
                        </div>
                      </td>
                      <td className="py-2 px-3 align-top">
                        <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 mr-1.5">
                          {row.indicatorCode}
                        </span>
                        <span className="leading-snug">{row.indicatorOmschrijving}</span>
                      </td>
                      <td className="py-2 px-3 text-center align-middle font-mono font-bold text-emerald-800">
                        {row.wegingPercentage}%
                      </td>
                      <td className="py-2 px-2 text-center align-middle font-bold text-blue-700 bg-blue-50/30">
                        {row.millerNiveau === "Knows" ? "✓" : "-"}
                      </td>
                      <td className="py-2 px-2 text-center align-middle font-bold text-indigo-700 bg-indigo-50/30">
                        {row.millerNiveau === "Knows How" ? "✓" : "-"}
                      </td>
                      <td className="py-2 px-2 text-center align-middle font-bold text-purple-700 bg-purple-50/30">
                        {row.millerNiveau === "Shows How" ? "✓" : "-"}
                      </td>
                      <td className="py-2 px-2 text-center align-middle font-bold text-emerald-700 bg-emerald-50/30">
                        {row.millerNiveau === "Does" ? "✓" : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-1">
              <strong className="font-bold text-stone-900 block">Toelichting Toetsmatrijs & Weging:</strong>
              <p className="text-stone-600 text-[11px] leading-relaxed">
                {toetsdossier.toetsmatrijs?.toelichtingWeging}
              </p>
            </div>
          </div>
        )}

        {/* 5. BEOORDELINGSFORMULIER & RUBRICS */}
        {(activeTab === "document" || activeTab === "rubric") && (
          <div className="p-6 border-b border-stone-200 space-y-6">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Onderdeel 5 (Toetssysteem)
              </span>
              <h3 className="text-base font-bold text-stone-900">
                Beoordelingsformulier & Rubric (4-puntsschaal 0, 1, 2, 3)
              </h3>
            </div>

            <div className="space-y-4">
              {(toetsdossier.beoordelingsformulier?.indicatoren || []).map((bi, i) => (
                <div key={i} className="rounded-xl border border-stone-200 overflow-hidden shadow-2xs">
                  <div className="p-3 bg-stone-100 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-stone-900 text-white">
                        {bi.code}
                      </span>
                      <strong className="text-xs font-bold text-stone-900">
                        {bi.titel}
                      </strong>
                    </div>
                    <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-300">
                      Weging: {bi.wegingPercentage}%
                    </span>
                  </div>

                  {/* 4 niveaus tabel */}
                  <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-stone-200 text-xs">
                    <div className="p-3 bg-rose-50/30 space-y-1">
                      <span className="font-bold text-rose-900 text-[10px] uppercase block">
                        Niveau 0 (Onvoldoende)
                      </span>
                      <p className="text-stone-700 text-[11px] leading-snug">
                        {bi.niveaus?.niveau0}
                      </p>
                    </div>

                    <div className="p-3 bg-amber-50/30 space-y-1">
                      <span className="font-bold text-amber-900 text-[10px] uppercase block">
                        Niveau 1 (Beginnend / Matig)
                      </span>
                      <p className="text-stone-700 text-[11px] leading-snug">
                        {bi.niveaus?.niveau1}
                      </p>
                    </div>

                    <div className="p-3 bg-blue-50/30 space-y-1">
                      <span className="font-bold text-blue-900 text-[10px] uppercase block">
                        Niveau 2 (Voldoende / Norm)
                      </span>
                      <p className="text-stone-700 text-[11px] leading-snug">
                        {bi.niveaus?.niveau2}
                      </p>
                    </div>

                    <div className="p-3 bg-emerald-50/30 space-y-1">
                      <span className="font-bold text-emerald-900 text-[10px] uppercase block">
                        Niveau 3 (Goed / Excellent)
                      </span>
                      <p className="text-stone-700 text-[11px] leading-snug">
                        {bi.niveaus?.niveau3}
                      </p>
                    </div>
                  </div>

                  {/* Beoordelaarsinstructie kalibratiesessies */}
                  <div className="p-3 bg-stone-50 border-t border-stone-200 text-[11px] text-stone-600 flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-stone-500 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-stone-800">Beoordelaarsinstructie (Kalibratieafspraken): </strong>
                      <span>{bi.beoordelaarsinstructie}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-1">
              <strong className="font-bold text-stone-900 block">Algemene toelichting op het beoordelingsformulier en de cesuur:</strong>
              <p className="text-stone-600 text-[11px] leading-relaxed">
                {toetsdossier.beoordelingsformulier?.algemeneToelichting}
              </p>
            </div>
          </div>
        )}

        {/* 6. CESUURVOORSTEL */}
        {(activeTab === "document" || activeTab === "cesuur") && (
          <div className="p-6 border-b border-stone-200 space-y-6">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Onderdeel 6 (Toetssysteem)
              </span>
              <h3 className="text-base font-bold text-stone-900">
                Cesuurvoorstel (Punten-naar-Cijfer Conversie)
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-2 col-span-1">
                <strong className="text-stone-900 block font-bold">Cesuur Parameters</strong>
                <div className="space-y-1 text-stone-700 text-[11px]">
                  <div>Max aantal punten: <strong className="font-mono">{toetsdossier.cesuurvoorstel?.maxPunten}</strong></div>
                  <div>Cesuurpercentage: <strong className="font-mono">{toetsdossier.cesuurvoorstel?.cesuurPercentage}%</strong></div>
                  <div>Voldoende grens (cijfer 5,5): <strong className="font-mono text-emerald-700">{toetsdossier.cesuurvoorstel?.voldoendePunten} punten</strong></div>
                </div>
                <p className="text-[11px] text-stone-500 pt-2 border-t border-stone-200 leading-relaxed">
                  {toetsdossier.cesuurvoorstel?.toelichting}
                </p>
              </div>

              {/* Conversietabel */}
              <div className="col-span-2 overflow-x-auto rounded-xl border border-stone-200 max-h-80 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-100 text-stone-700 font-bold border-b border-stone-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Aantal punten</th>
                      <th className="py-2 px-3">Cijfer</th>
                      <th className="py-2 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-stone-800 font-mono">
                    {(toetsdossier.cesuurvoorstel?.tabel || []).map((c, idx) => (
                      <tr
                        key={idx}
                        className={`${
                          c.isCesuur
                            ? "bg-emerald-100 font-bold text-emerald-900"
                            : parseFloat(c.cijfer.replace(",", ".")) >= 5.5
                            ? "hover:bg-emerald-50/40"
                            : "hover:bg-rose-50/30 text-rose-900"
                        }`}
                      >
                        <td className="py-1 px-3">{c.punten} pt</td>
                        <td className="py-1 px-3 font-bold">{c.cijfer}</td>
                        <td className="py-1 px-3 text-right text-[11px] font-sans">
                          {c.isCesuur ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold">
                              ★ Cesuurgrens (5,5)
                            </span>
                          ) : parseFloat(c.cijfer.replace(",", ".")) >= 5.5 ? (
                            <span className="text-emerald-700 font-semibold">Voldoende</span>
                          ) : (
                            <span className="text-rose-600">Onvoldoende</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 7. TOETSDOSSIER (DIGITAAL ARCHIEF) & PDCA CYCLUS */}
        {(activeTab === "document" || activeTab === "archief") && (
          <div className="p-6 space-y-6">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Onderdeel 7 (Digitaal Archief / Toetssysteem)
              </span>
              <h3 className="text-base font-bold text-stone-900">
                Toetsdossier & Toetsevaluatie (Digitaal Archief / PDCA-cyclus)
              </h3>
            </div>

            {/* Toetsitem- / Taakanalyse */}
            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-2">
              <strong className="text-stone-900 font-bold block flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-emerald-600" />
                <span>Toetsitem- en Taakanalyse (Kwaliteitsborging)</span>
              </strong>
              <p className="text-stone-700 text-[11px] leading-relaxed">
                {toetsdossier.tosDossier?.toetsitemTaakAnalyse}
              </p>
            </div>

            {/* PDCA Cyclus: Plan, Do, Check */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-blue-50/40 rounded-xl border border-blue-200 space-y-2">
                <span className="font-bold text-blue-900 block">Plan & Do: Evaluatie van Toetsafname</span>
                <p className="text-stone-700 text-[11px] leading-relaxed">
                  {toetsdossier.tosDossier?.evaluatieAfnamePlanDo}
                </p>
              </div>

              <div className="p-4 bg-emerald-50/40 rounded-xl border border-emerald-200 space-y-2">
                <span className="font-bold text-emerald-900 block">Check: Resultaten & Analyses</span>
                <div className="flex items-center gap-3 font-mono text-[11px] font-bold text-stone-800">
                  <span>Slaagpercentage: {toetsdossier.tosDossier?.checkResultaten?.slaagpercentage || 82}%</span>
                  <span>•</span>
                  <span>Gemiddeld cijfer: {toetsdossier.tosDossier?.checkResultaten?.gemiddeldCijfer || 6.8}</span>
                </div>
                <p className="text-stone-700 text-[11px] leading-relaxed">
                  {toetsdossier.tosDossier?.checkResultaten?.opvallendeUitkomsten}
                </p>
              </div>
            </div>

            {/* Act: Interventies & Verbetervoorstellen tabel */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-stone-900 flex items-center justify-between">
                <span>Act: Verbetervoorstellen & Interventies (PDCA)</span>
                <span className="text-[11px] font-normal text-stone-500">
                  Borging voor curriculumcommissie (CC) en examencommissie
                </span>
              </h4>

              <div className="overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-100 text-stone-700 font-bold border-b border-stone-200">
                    <tr>
                      <th className="py-2.5 px-3">Welke Interventie / Aanpassing</th>
                      <th className="py-2.5 px-3 w-36">Wie</th>
                      <th className="py-2.5 px-3 w-36">Wanneer</th>
                      <th className="py-2.5 px-3 w-28 text-center">Akkoord CC</th>
                      <th className="py-2.5 px-3 w-28 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-stone-800 text-[11px]">
                    {(toetsdossier.tosDossier?.actInterventies || []).map((act) => (
                      <tr key={act.id} className="hover:bg-stone-50">
                        <td className="py-2 px-3 font-medium text-stone-900">
                          {act.welke}
                          {act.resultaat && (
                            <div className="text-[10px] text-stone-500 italic mt-0.5">
                              Doel: {act.resultaat}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-stone-600">{act.wie}</td>
                        <td className="py-2 px-3 text-stone-600">{act.wanneer}</td>
                        <td className="py-2 px-3 text-center">
                          <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            {act.akkoordCC ? "✓ Akkoord" : "In beraad"}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-medium">
                          <span className="text-[10px] px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                            {act.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Step Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white rounded-2xl border border-stone-200 shadow-xs">
        <button
          type="button"
          onClick={() => setCurrentStep(7)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Vorige: Stap 7 (Cursus BOKSA & PI's)</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-stone-500">
          <span>Toetsplan:</span>
          <strong className="text-stone-900">{activeModule.code} – {activeModule.titel}</strong>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-step8-approve-and-next"
            type="button"
            onClick={() => {
              approveStep(8);
              showNotification(
                "Stap 8 (Toetsdossier & Toetsplan) goedgekeurd!",
                "success"
              );
            }}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-xl bg-emerald-700 text-white hover:bg-emerald-800 shadow-xs transition cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {stepStatuses[8]?.isApproved
                ? "Stap 8 Goedgekeurd • Naar Stap 9"
                : "Goedkeuren & Naar Stap 9 (Leerbogen)"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl max-w-xl w-full p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-3">
              <div>
                <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                  Accreditatie-export • Toetsdossier & Toetsplan
                </div>
                <h3 className="text-lg font-black text-stone-900 flex items-center gap-2 mt-0.5">
                  <Download className="w-5 h-5 text-emerald-600" />
                  <span>Exporteer Toetsdossier</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition"
                title="Sluiten"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Exporteer het officiële Toetsplan en Toetsdossier conform het accreditatiekader van de Vereniging Hogescholen (inclusief alle 9 accreditatie-onderdelen, Miller-toetsmatrijs, 4-punts rubric, cesuurberekening en PDCA-evaluatie).
            </p>

            <div className="space-y-3">
              {/* Option 1: Current Course Word */}
              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 hover:border-emerald-300 transition flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                      .DOCX / .DOC
                    </span>
                    <strong className="text-xs font-bold text-stone-900">
                      Word Document: {activeModule.code} – {activeModule.titel}
                    </strong>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Volledig geformatteerd Word-document met alle 7 toetsdossier-onderdelen integraal overgenomen.
                  </p>
                  <div className="text-[10px] font-mono text-stone-500 break-all">
                    {getToetsdossierFileName(activeModule, "doc")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportDocx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition shrink-0 shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Word</span>
                </button>
              </div>

              {/* Option 2: Current Course JSON */}
              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 hover:border-emerald-300 transition flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                      .JSON
                    </span>
                    <strong className="text-xs font-bold text-stone-900">
                      Gestructureerde Data: {activeModule.code}
                    </strong>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Machine-leesbaar bestand voor het Digitaal Archief en administratiesystemen.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-stone-900 hover:bg-stone-800 text-white transition shrink-0 shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download JSON</span>
                </button>
              </div>

              {/* Option 3: All Courses Word */}
              <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200 hover:border-emerald-300 transition flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-900">
                      ALLE CURSUSSEN
                    </span>
                    <strong className="text-xs font-bold text-stone-900">
                      Compleet Opleidingsdossier ({allModules.length} Cursussen)
                    </strong>
                  </div>
                  <p className="text-[11px] text-stone-600">
                    Alle toetsplannen integraal gebundeld in één compleet Word-document.
                  </p>
                  <div className="text-[10px] font-mono text-stone-500 break-all">
                    {getAllToetsdossiersFileName(dossier, "doc")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportAllDocx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition shrink-0 shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Alles (.doc)</span>
                </button>
              </div>

              {/* Option 4: All Courses JSON */}
              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 hover:border-stone-300 transition flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-200 text-stone-800">
                      JSON BUNDEL
                    </span>
                    <strong className="text-xs font-bold text-stone-900">
                      Volledig Curriculum JSON ({allModules.length} Cursussen)
                    </strong>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Alle toetsdossiers gebundeld in één JSON export voor audits of hergebruik.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportAllJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-stone-800 hover:bg-stone-700 text-white transition shrink-0 shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Alles (.json)</span>
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-stone-100 flex items-center justify-between">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 transition"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Direct Afdrukken / PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-4 py-1.5 text-xs font-bold rounded-lg border border-stone-300 text-stone-600 hover:bg-stone-50 transition"
              >
                Sluiten
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
