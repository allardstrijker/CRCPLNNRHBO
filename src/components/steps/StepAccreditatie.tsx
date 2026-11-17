import React, { useState, useEffect } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import {
  NVAOAccreditatieDossier,
  NVAOStandaardOnderbouwing,
  NVAOStandaardOnderdeel,
  NVAOOordeel,
  NVAOEindoordeel,
  CurriculumStep,
} from "../../types";
import {
  generateNvaoAccreditatieDossier,
  downloadNvaoWord,
  downloadNvaoMarkdown,
  downloadNvaoJson,
  printNvaoAccreditatieSafely,
} from "../../utils/accreditatieGenerator";
import {
  ShieldCheck,
  Award,
  CheckCircle2,
  FileText,
  Download,
  Printer,
  Sparkles,
  RefreshCw,
  Edit3,
  Save,
  BookOpen,
  Scale,
  GraduationCap,
  Layers,
  ArrowRight,
  ExternalLink,
  Plus,
  Trash2,
  AlertCircle,
  HelpCircle,
  Check,
  Copy,
} from "lucide-react";

interface StepAccreditatieProps {
  onOpenCoverageModal?: () => void;
  onOpenDriveModal?: () => void;
}

type TabType =
  | "overzicht"
  | "standaard1"
  | "standaard2"
  | "standaard3"
  | "standaard4"
  | "borging"
  | "rapport";

export const StepAccreditatie: React.FC<StepAccreditatieProps> = ({
  onOpenCoverageModal,
  onOpenDriveModal,
}) => {
  const {
    dossier,
    updateAccreditatieDossier,
    resetOrRegenerateAccreditatie,
    switchToStepEdit,
    stats,
    openPromptModalForStep,
    approveStep,
    stepStatuses,
    showNotification,
  } = useCurriculum();

  const [activeTab, setActiveTab] = useState<TabType>("overzicht");
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  // Zorg dat er altijd een actueel accreditatiedossier is
  const acc: NVAOAccreditatieDossier =
    dossier.accreditatieDossier || generateNvaoAccreditatieDossier(dossier);

  // Lokale bewerkbare kopie
  const [formData, setFormData] = useState<NVAOAccreditatieDossier>(acc);

  useEffect(() => {
    if (dossier.accreditatieDossier) {
      setFormData(dossier.accreditatieDossier);
    } else {
      const generated = generateNvaoAccreditatieDossier(dossier);
      setFormData(generated);
      updateAccreditatieDossier(generated);
    }
  }, [dossier.accreditatieDossier, dossier.updatedAt]);

  const handleSave = () => {
    updateAccreditatieDossier(formData);
    setIsEditing(false);
    showNotification("NVAO Accreditatiedossier succesvol opgeslagen!", "success");
  };

  const handleRegenerateFromCurriculum = () => {
    const refreshed = generateNvaoAccreditatieDossier(dossier);
    setFormData(refreshed);
    updateAccreditatieDossier(refreshed);
    showNotification("Accreditatiedossier geactualiseerd op basis van de 10 voorgaande stappen!", "success");
  };

  const handleExportWord = () => {
    downloadNvaoWord(dossier);
    showNotification("NVAO Zelfevaluatierapport gedownload als Word (.doc) bestand!", "success");
  };

  const handleExportMarkdown = () => {
    downloadNvaoMarkdown(dossier);
    showNotification("NVAO Zelfevaluatie gedownload als Markdown (.md) bestand!", "success");
  };

  const handleExportJson = () => {
    downloadNvaoJson(dossier);
    showNotification("NVAO Accreditatiedossier gedownload als JSON!", "success");
  };

  const handlePrint = () => {
    printNvaoAccreditatieSafely(dossier, (msg, type) => showNotification(msg, type));
  };

  const handleCopyMarkdown = () => {
    const md = JSON.stringify(formData, null, 2);
    navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    showNotification("Dossiergegevens gekopieerd naar klembord!", "info");
  };

  const p = dossier.beroepsprofiel;
  const isApproved = stepStatuses[11]?.isApproved;

  // Standaard selectie helper
  const getStandaardKey = (tab: TabType): keyof typeof formData.standaarden | null => {
    if (tab === "standaard1") return "standaard1";
    if (tab === "standaard2") return "standaard2";
    if (tab === "standaard3") return "standaard3";
    if (tab === "standaard4") return "standaard4";
    return null;
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Top Banner: NVAO Accreditatie & Kwaliteitsborging */}
      <div className="bg-gradient-to-r from-emerald-900 via-stone-900 to-teal-950 text-white rounded-2xl p-6 sm:p-8 shadow-md border border-emerald-800/40 relative overflow-hidden">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>NVAO Beoordelingskader HBO Opleidingen</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-stone-800 text-stone-300 border border-stone-700">
                Laatste Richtlijn (Standaard 1 t/m 4)
              </span>
              {isApproved && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-400 text-emerald-950">
                  <CheckCircle2 className="w-3 h-3" />
                  Gevalideerd
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-3">
              <span>11. NVAO Accreditatie &amp; Zelfevaluatie</span>
            </h1>

            <p className="text-xs sm:text-sm text-stone-300 max-w-3xl leading-relaxed">
              Onderbouw het complete curriculum stap voor stap conform de vier officiële
              kwaliteitsstandaarden van de NVAO. Alle voorgaande stappen (Landelijk Opleidingsprofiel,
              Strategische Thema’s, Kerntaken, Deeltaken, Prestaties, Cursussen, BOKSA, Toetsdossiers en
              Lesactiviteiten) worden integraal als audittrail en bewijslast gekoppeld.
            </p>
          </div>

          {/* Eindoordeel Selector & Snelle Status */}
          <div className="bg-stone-900/80 backdrop-blur-xs p-4 rounded-xl border border-stone-700 flex flex-col items-start gap-2 shrink-0 min-w-[240px]">
            <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider">
              Eindoordeel Zelfevaluatie
            </span>
            <div className="flex items-center gap-2 w-full">
              <select
                value={formData.eindoordeel}
                onChange={(e) => {
                  const val = e.target.value as NVAOEindoordeel;
                  setFormData((prev) => ({ ...prev, eindoordeel: val }));
                  updateAccreditatieDossier({ eindoordeel: val });
                }}
                className={`w-full text-xs font-bold px-3 py-2 rounded-lg border focus:outline-none transition cursor-pointer ${
                  formData.eindoordeel === "Positief"
                    ? "bg-emerald-950/80 text-emerald-300 border-emerald-600/50"
                    : formData.eindoordeel === "Positief onder voorwaarden"
                    ? "bg-amber-950/80 text-amber-300 border-amber-600/50"
                    : "bg-red-950/80 text-red-300 border-red-600/50"
                }`}
              >
                <option value="Positief">✓ Positief</option>
                <option value="Positief onder voorwaarden">⚠ Positief onder voorwaarden</option>
                <option value="Negatief">✕ Negatief</option>
              </select>
            </div>
            <span className="text-[11px] text-stone-400 flex items-center gap-1.5 pt-1">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>{formData.graadEnNiveau || "Bachelor (NLQF 6)"}</span>
            </span>
          </div>
        </div>

        {/* Snelle actiebalk */}
        <div className="mt-6 pt-5 border-t border-emerald-800/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRegenerateFromCurriculum}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white text-xs font-bold transition shadow-xs cursor-pointer"
              title="Herbereken alle bewijsstukken en onderbouwingen uit Stappen 1 t/m 10"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Actualiseer vanuit Curriculum</span>
            </button>

            {onOpenCoverageModal && (
              <button
                type="button"
                onClick={onOpenCoverageModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-bold transition border border-stone-700"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Controleer Dekking</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openPromptModalForStep(11)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-950/60 hover:bg-indigo-900/80 text-indigo-200 border border-indigo-700/50 text-xs font-bold transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              <span>AI Zelfevaluatie Prompts</span>
            </button>
          </div>

          {/* Export Knoppen */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportWord}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shadow-xs"
              title="Exporteer als Word-document (.doc)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Word Export</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-bold transition"
              title="Afdrukken of opslaan als PDF via de browser"
            >
              <Printer className="w-3.5 h-3.5 text-stone-400" />
              <span>Print / PDF</span>
            </button>

            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 text-xs font-medium transition"
              title="Download als Markdown (.md)"
            >
              <span>Markdown</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 text-xs font-mono text-[11px] transition"
              title="Download JSON dossier"
            >
              <span>JSON</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tabs Navigatie */}
      <div className="flex items-center overflow-x-auto gap-2 border-b border-stone-200 pb-2 scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab("overzicht")}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
            activeTab === "overzicht"
              ? "bg-stone-900 text-white shadow-2xs"
              : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>1. Overzicht & Context</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("standaard1")}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
            activeTab === "standaard1"
              ? "bg-emerald-700 text-white shadow-2xs"
              : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
          }`}
        >
          <Award className="w-3.5 h-3.5 text-emerald-400" />
          <span>Standaard 1: Eindkwalificaties</span>
          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-900/40 text-emerald-200">
            {formData.standaarden.standaard1.oordeel}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("standaard2")}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
            activeTab === "standaard2"
              ? "bg-emerald-700 text-white shadow-2xs"
              : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5 text-emerald-400" />
          <span>Standaard 2: Onderwijsleeromgeving</span>
          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-900/40 text-emerald-200">
            {formData.standaarden.standaard2.oordeel}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("standaard3")}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
            activeTab === "standaard3"
              ? "bg-emerald-700 text-white shadow-2xs"
              : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
          }`}
        >
          <Scale className="w-3.5 h-3.5 text-emerald-400" />
          <span>Standaard 3: Toetsing</span>
          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-900/40 text-emerald-200">
            {formData.standaarden.standaard3.oordeel}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("standaard4")}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
            activeTab === "standaard4"
              ? "bg-emerald-700 text-white shadow-2xs"
              : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>Standaard 4: Gerealiseerd Eindniveau</span>
          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-900/40 text-emerald-200">
            {formData.standaarden.standaard4.oordeel}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("borging")}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
            activeTab === "borging"
              ? "bg-stone-900 text-white shadow-2xs"
              : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Examencommissie & Werkveld</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("rapport")}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
            activeTab === "rapport"
              ? "bg-indigo-700 text-white shadow-2xs"
              : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Integraal Rapport</span>
        </button>
      </div>

      {/* Tab 1: Overzicht & Context */}
      {activeTab === "overzicht" && (
        <div className="space-y-6">
          {/* Kernstatistieken van de Audittrail */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <div className="p-3.5 bg-white rounded-xl border border-stone-200 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-stone-500 block">Opleidingsomvang</span>
              <strong className="text-lg font-extrabold text-stone-900">{stats.totalEC || 240} EC</strong>
              <span className="text-[11px] text-stone-500 block">{(dossier.leerjaren || []).length || 4} Leerjaren</span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-stone-200 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-stone-500 block">Kerntaken (LOP)</span>
              <strong className="text-lg font-extrabold text-emerald-800">
                {(p?.kerntaken || []).length} Taken
              </strong>
              <span className="text-[11px] text-stone-500 block">NLQF 6 Kwalificatie</span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-stone-200 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-stone-500 block">Deeltaken</span>
              <strong className="text-lg font-extrabold text-stone-900">
                {(p?.kerntaken || []).reduce((acc, k) => acc + (k.deeltaken?.length || 0), 0)} Deeltaken
              </strong>
              <span className="text-[11px] text-stone-500 block">Beroepsmatig uitgewerkt</span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-stone-200 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-stone-500 block">Prestaties (Eindniveau)</span>
              <strong className="text-lg font-extrabold text-stone-900">
                {(p?.kerntaken || []).reduce(
                  (acc, k) =>
                    acc +
                    (k.deeltaken || []).reduce((dAcc, d) => dAcc + (d.prestaties?.length || 0), 0),
                  0
                )} Prestaties
              </strong>
              <span className="text-[11px] text-stone-500 block">Max 3 per deeltaak</span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-stone-200 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-stone-500 block">Cursussen & BOKSA</span>
              <strong className="text-lg font-extrabold text-indigo-800">
                {stats.totalModulesCount || 0} Cursussen
              </strong>
              <span className="text-[11px] text-stone-500 block">10-Weekse leerbogen</span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-stone-200 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-stone-500 block">Toetsdossiers</span>
              <strong className="text-lg font-extrabold text-emerald-700">100% Compleet</strong>
              <span className="text-[11px] text-stone-500 block">VH Toetsplan-formaat</span>
            </div>
          </div>

          {/* Algemene gegevens kaart */}
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-stone-900">Algemene Opleidingsgegevens & Accreditatiecontext</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(!isEditing)}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEditing ? "Sluit Bewerken" : "Bewerk Gegevens"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-bold text-stone-600 block mb-1">Opleidingsnaam (CROHO)</label>
                {isEditing ? (
                  <input
                    type="text"
                    value={formData.opleidingsnaam}
                    onChange={(e) => setFormData({ ...formData, opleidingsnaam: e.target.value })}
                    className="w-full p-2 border border-stone-300 rounded-lg font-medium text-stone-900"
                  />
                ) : (
                  <p className="font-semibold text-stone-900 bg-stone-50 p-2.5 rounded-lg border border-stone-200">
                    {formData.opleidingsnaam}
                  </p>
                )}
              </div>

              <div>
                <label className="font-bold text-stone-600 block mb-1">Graad en Kwalificatieniveau</label>
                {isEditing ? (
                  <input
                    type="text"
                    value={formData.graadEnNiveau}
                    onChange={(e) => setFormData({ ...formData, graadEnNiveau: e.target.value })}
                    className="w-full p-2 border border-stone-300 rounded-lg font-medium text-stone-900"
                  />
                ) : (
                  <p className="font-semibold text-stone-900 bg-stone-50 p-2.5 rounded-lg border border-stone-200">
                    {formData.graadEnNiveau}
                  </p>
                )}
              </div>

              <div>
                <label className="font-bold text-stone-600 block mb-1">Beoordelingskader</label>
                <p className="font-semibold text-stone-900 bg-stone-50 p-2.5 rounded-lg border border-stone-200">
                  {formData.versie}
                </p>
              </div>

              <div>
                <label className="font-bold text-stone-600 block mb-1">Datum Vaststelling Zelfevaluatie</label>
                {isEditing ? (
                  <input
                    type="text"
                    value={formData.datumVaststelling}
                    onChange={(e) => setFormData({ ...formData, datumVaststelling: e.target.value })}
                    className="w-full p-2 border border-stone-300 rounded-lg font-medium text-stone-900"
                  />
                ) : (
                  <p className="font-semibold text-stone-900 bg-stone-50 p-2.5 rounded-lg border border-stone-200">
                    {formData.datumVaststelling}
                  </p>
                )}
              </div>
            </div>

            {/* Inleiding en Context */}
            <div className="space-y-1.5 pt-2">
              <label className="font-bold text-stone-700 text-xs block">
                1. Inleiding en Positionering van de Opleiding
              </label>
              {isEditing ? (
                <textarea
                  rows={4}
                  value={formData.inleidingEnContext}
                  onChange={(e) => setFormData({ ...formData, inleidingEnContext: e.target.value })}
                  className="w-full p-2.5 border border-stone-300 rounded-lg text-xs leading-relaxed text-stone-900"
                />
              ) : (
                <p className="text-xs text-stone-700 leading-relaxed bg-stone-50/70 p-3 rounded-xl border border-stone-200">
                  {formData.inleidingEnContext}
                </p>
              )}
            </div>

            {/* Visie op Onderwijs en Kwaliteit */}
            <div className="space-y-1.5 pt-1">
              <label className="font-bold text-stone-700 text-xs block">
                2. Visie op Onderwijs, Toetsing en Kwaliteitszorg (PDCA-Cyclus)
              </label>
              {isEditing ? (
                <textarea
                  rows={4}
                  value={formData.visieOpOnderwijsEnKwaliteit}
                  onChange={(e) => setFormData({ ...formData, visieOpOnderwijsEnKwaliteit: e.target.value })}
                  className="w-full p-2.5 border border-stone-300 rounded-lg text-xs leading-relaxed text-stone-900"
                />
              ) : (
                <p className="text-xs text-stone-700 leading-relaxed bg-stone-50/70 p-3 rounded-xl border border-stone-200">
                  {formData.visieOpOnderwijsEnKwaliteit}
                </p>
              )}
            </div>

            {isEditing && (
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Wijzigingen Opslaan</span>
                </button>
              </div>
            )}
          </div>

          {/* Vier Standaarden Preview Cards */}
          <div className="space-y-3">
            <h3 className="text-xs uppercase font-extrabold tracking-wider text-stone-500">
              De Vier NVAO Kwaliteitsstandaarden voor HBO
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {([
                {
                  key: "standaard1" as TabType,
                  std: formData.standaarden.standaard1,
                  steps: [1, 2, 3, 4, 5],
                  accent: "border-l-emerald-600",
                },
                {
                  key: "standaard2" as TabType,
                  std: formData.standaarden.standaard2,
                  steps: [6, 7, 9, 10],
                  accent: "border-l-teal-600",
                },
                {
                  key: "standaard3" as TabType,
                  std: formData.standaarden.standaard3,
                  steps: [6, 8],
                  accent: "border-l-indigo-600",
                },
                {
                  key: "standaard4" as TabType,
                  std: formData.standaarden.standaard4,
                  steps: [3, 4, 5, 8],
                  accent: "border-l-blue-600",
                },
              ]).map((item) => (
                <div
                  key={item.key}
                  className={`bg-white p-5 rounded-xl border border-stone-200 border-l-4 ${item.accent} shadow-2xs hover:shadow-xs transition space-y-3 flex flex-col justify-between`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-stone-900">{item.std.standaardTitel}</h4>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                        {item.std.oordeel}
                      </span>
                    </div>

                    <p className="text-[11px] text-stone-600 leading-snug line-clamp-3">
                      {item.std.kernargumentatie}
                    </p>

                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <span className="text-[10px] text-stone-400 font-medium">Audittrail:</span>
                      {item.steps.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => switchToStepEdit(s as CurriculumStep)}
                          className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-stone-100 hover:bg-emerald-100 text-stone-700 hover:text-emerald-900 border border-stone-200 transition"
                        >
                          Stap {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab(item.key)}
                    className="inline-flex items-center justify-between text-xs font-bold text-emerald-700 hover:text-emerald-900 pt-2 border-t border-stone-100 w-full"
                  >
                    <span>Bekijk onderbouwing & criteria</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tabs 2 t/m 5: NVAO Standaarden 1 t/m 4 */}
      {(activeTab === "standaard1" ||
        activeTab === "standaard2" ||
        activeTab === "standaard3" ||
        activeTab === "standaard4") && (
        <StandardDetailView
          stdKey={getStandaardKey(activeTab)!}
          standaard={formData.standaarden[getStandaardKey(activeTab)!]}
          onUpdate={(updated) => {
            const k = getStandaardKey(activeTab)!;
            const nextStds = { ...formData.standaarden, [k]: updated };
            setFormData({ ...formData, standaarden: nextStds });
            updateAccreditatieDossier({ standaarden: nextStds });
            showNotification(`Onderbouwing voor ${updated.standaardTitel} opgeslagen!`, "success");
          }}
          onSwitchStep={switchToStepEdit}
        />
      )}

      {/* Tab 6: Examencommissie & Werkveld */}
      {activeTab === "borging" && (
        <div className="space-y-6">
          {/* Examencommissie Borging */}
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-stone-900">
                  Borging van Toetskwaliteit & Eindniveau door de Examencommissie
                </h3>
              </div>
              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                Autonoom Orgaan (Landelijk Kader / WHW art. 7.12)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5 p-3.5 bg-stone-50 rounded-xl border border-stone-200">
                <strong className="text-stone-900 block font-bold">1. Samenstelling & Toetsexpertise (BKE/SKE)</strong>
                <p className="text-stone-700 leading-relaxed">
                  {formData.examencommissieBorging.samenstellingEnDeskundigheid}
                </p>
              </div>

              <div className="space-y-1.5 p-3.5 bg-stone-50 rounded-xl border border-stone-200">
                <strong className="text-stone-900 block font-bold">2. Borging Toetsprogramma & Eindniveau</strong>
                <p className="text-stone-700 leading-relaxed">
                  {formData.examencommissieBorging.borgingToetsingEnEindniveau}
                </p>
              </div>

              <div className="space-y-1.5 p-3.5 bg-stone-50 rounded-xl border border-stone-200">
                <strong className="text-stone-900 block font-bold">3. Steekproefsgewijze Kwaliteitscontroles</strong>
                <p className="text-stone-700 leading-relaxed">
                  {formData.examencommissieBorging.steekproefsgewijzeControle}
                </p>
              </div>

              <div className="space-y-1.5 p-3.5 bg-stone-50 rounded-xl border border-stone-200">
                <strong className="text-stone-900 block font-bold">4. Fraude, Plagiaat & Verantwoord AI-Gebruik</strong>
                <p className="text-stone-700 leading-relaxed">
                  {formData.examencommissieBorging.fraudeEnOnregelmatigheden}
                </p>
              </div>
            </div>
          </div>

          {/* Betrokkenheid Werkveld & BVC */}
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-stone-900">
                  Structurele Betrokkenheid en Validatie door het Beroepenveld
                </h3>
              </div>
              <span className="text-[11px] font-bold text-stone-700 bg-stone-100 px-2.5 py-1 rounded-full border border-stone-200">
                Beroepenveldcommissie (BVC)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                <strong className="text-stone-900 font-bold block">Samenstelling BVC</strong>
                <p className="text-stone-700 leading-relaxed">
                  {formData.werkveldBetrokkenheid.beroepenveldcommissie}
                </p>
              </div>

              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                <strong className="text-stone-900 font-bold block">Frequentie & Inbreng</strong>
                <p className="text-stone-700 leading-relaxed">
                  {formData.werkveldBetrokkenheid.frequentieEnInbreng}
                </p>
              </div>

              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                <strong className="text-stone-900 font-bold block">Innovatie & Transities</strong>
                <p className="text-stone-700 leading-relaxed">
                  {formData.werkveldBetrokkenheid.actualiteitEnInnovatie}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 7: Integraal Zelfevaluatierapport Preview */}
      {activeTab === "rapport" && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-2xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Zelfevaluatierapport NVAO – {formData.opleidingsnaam}
              </h2>
              <p className="text-xs text-stone-500">
                Volledig gegenereerd op basis van het NVAO Beoordelingskader HBO Opleidingen
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Gekopieerd!" : "Kopieer JSON"}</span>
              </button>

              <button
                type="button"
                onClick={handleExportWord}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Word (.doc)</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition shadow-2xs"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-400" />
                <span>Afdrukken</span>
              </button>
            </div>
          </div>

          {/* Dossier Inhoudsopgave & Samenvatting */}
          <div className="prose prose-stone max-w-none text-xs leading-relaxed space-y-6">
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-stone-900 border-b border-stone-200 pb-1">
                1. Inleiding en Context
              </h3>
              <p className="text-stone-700">{formData.inleidingEnContext}</p>
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold text-stone-900 border-b border-stone-200 pb-1">
                2. Visie op Onderwijs en Kwaliteit
              </h3>
              <p className="text-stone-700">{formData.visieOpOnderwijsEnKwaliteit}</p>
            </section>

            {([
              formData.standaarden.standaard1,
              formData.standaarden.standaard2,
              formData.standaarden.standaard3,
              formData.standaarden.standaard4,
            ]).map((s) => (
              <section key={s.standaardNummer} className="space-y-3 pt-2">
                <div className="flex items-center justify-between border-b border-stone-200 pb-1">
                  <h3 className="text-sm font-bold text-stone-900">{s.standaardTitel}</h3>
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-[11px] border border-emerald-200">
                    Oordeel: {s.oordeel}
                  </span>
                </div>

                <div className="p-3 bg-stone-50 rounded-lg text-stone-600 text-[11px] italic">
                  <strong>NVAO Norm:</strong> {s.nvaoKaderBeschrijving}
                </div>

                <div>
                  <strong className="text-stone-900 font-bold block mb-1">Kernargumentatie:</strong>
                  <p className="text-stone-700">{s.kernargumentatie}</p>
                </div>

                <div className="space-y-2">
                  <strong className="text-stone-900 font-bold block">Onderbouwing per Deelcriterium:</strong>
                  {s.onderbouwingOnderdelen.map((crit) => (
                    <div key={crit.id} className="p-3 bg-white rounded-lg border border-stone-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-stone-800 text-[11px]">{crit.criterium}</h4>
                        <span className="text-[10px] font-bold text-emerald-700">✓ Volledig gedekt</span>
                      </div>
                      <p className="text-stone-600 text-[11px]">{crit.toelichting}</p>
                      <div className="text-[10px] text-stone-500 pt-1">
                        <strong>Bewijsstukken:</strong> {crit.bewijsstukkenUitDossier.join(", ")}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 bg-emerald-50/50 rounded-lg border border-emerald-200">
                    <strong className="text-emerald-950 font-bold block mb-1">Sterke punten:</strong>
                    <ul className="list-disc pl-4 text-emerald-900 space-y-0.5 text-[11px]">
                      {s.sterkePunten.map((sp, idx) => (
                        <li key={idx}>{sp}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3 bg-amber-50/50 rounded-lg border border-amber-200">
                    <strong className="text-amber-950 font-bold block mb-1">Ontwikkelpunten:</strong>
                    <ul className="list-disc pl-4 text-amber-900 space-y-0.5 text-[11px]">
                      {s.ontwikkelpunten.map((op, idx) => (
                        <li key={idx}>{op}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            ))}

            <section className="space-y-2 pt-2">
              <h3 className="text-sm font-bold text-stone-900 border-b border-stone-200 pb-1">
                Conclusie & Synthese
              </h3>
              <p className="text-stone-700 leading-relaxed bg-stone-50 p-4 rounded-xl border border-stone-200">
                {formData.syntheseEnToekomstvisie}
              </p>
            </section>
          </div>
        </div>
      )}

      {/* Validatie en Afrondingsbalk */}
      <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-stone-900">
              Curriculum Voltooid & Accreditatie-Klaar
            </h4>
            <p className="text-[11px] text-stone-500">
              Alle 11 stappen zijn doorlopen. Het curriculum is conform de NVAO-normen en de HBO-richtlijnen onderbouwd.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isApproved && (
            <button
              type="button"
              onClick={() => {
                approveStep(11);
                showNotification("Stap 11: NVAO Accreditatie formeel goedgekeurd!", "success");
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>Valideer Stap 11</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportWord}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition shadow-xs"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>Exporteer Zelfevaluatierapport</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Gedetailleerde weergave en bewerkinterface voor een enkele NVAO Standaard
 */
interface StandardDetailViewProps {
  stdKey: "standaard1" | "standaard2" | "standaard3" | "standaard4";
  standaard: NVAOStandaardOnderbouwing;
  onUpdate: (updated: NVAOStandaardOnderbouwing) => void;
  onSwitchStep: (step: CurriculumStep) => void;
}

const StandardDetailView: React.FC<StandardDetailViewProps> = ({
  stdKey,
  standaard,
  onUpdate,
  onSwitchStep,
}) => {
  const [localStd, setLocalStd] = useState<NVAOStandaardOnderbouwing>(standaard);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [newSterkPunt, setNewSterkPunt] = useState<string>("");
  const [newOntwikkelPunt, setNewOntwikkelPunt] = useState<string>("");

  useEffect(() => {
    setLocalStd(standaard);
  }, [standaard]);

  const handleSave = () => {
    onUpdate(localStd);
    setIsEditing(false);
  };

  const handleAddSterkPunt = () => {
    if (!newSterkPunt.trim()) return;
    setLocalStd((prev) => ({
      ...prev,
      sterkePunten: [...prev.sterkePunten, newSterkPunt.trim()],
    }));
    setNewSterkPunt("");
  };

  const handleRemoveSterkPunt = (idx: number) => {
    setLocalStd((prev) => ({
      ...prev,
      sterkePunten: prev.sterkePunten.filter((_, i) => i !== idx),
    }));
  };

  const handleAddOntwikkelPunt = () => {
    if (!newOntwikkelPunt.trim()) return;
    setLocalStd((prev) => ({
      ...prev,
      ontwikkelpunten: [...prev.ontwikkelpunten, newOntwikkelPunt.trim()],
    }));
    setNewOntwikkelPunt("");
  };

  const handleRemoveOntwikkelPunt = (idx: number) => {
    setLocalStd((prev) => ({
      ...prev,
      ontwikkelpunten: prev.ontwikkelpunten.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="space-y-6">
      {/* Standaard Header Card */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">
              NVAO Standaard {localStd.standaardNummer}
            </span>
            <h2 className="text-lg font-extrabold text-stone-900">{localStd.standaardTitel}</h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-stone-500 font-medium">Oordeel:</span>
              <select
                value={localStd.oordeel}
                onChange={(e) => {
                  const o = e.target.value as NVAOOordeel;
                  setLocalStd((prev) => ({ ...prev, oordeel: o }));
                }}
                className="text-xs font-bold px-2.5 py-1.5 rounded-lg border border-stone-300 bg-stone-50 text-stone-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="Uitmuntend">★ Uitmuntend</option>
                <option value="Goed">✓ Goed</option>
                <option value="Voldoende">○ Voldoende</option>
                <option value="Onvoldoende">✕ Onvoldoende</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs font-bold transition"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditing ? "Sluit Bewerken" : "Bewerk"}</span>
            </button>
          </div>
        </div>

        {/* NVAO Toetsnorm box */}
        <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200 space-y-1">
          <div className="flex items-center gap-1.5 text-emerald-950 font-bold text-xs">
            <Scale className="w-3.5 h-3.5 text-emerald-700" />
            <span>Officiële NVAO Beoordelingsnorm (HBO)</span>
          </div>
          <p className="text-xs text-emerald-900 leading-relaxed font-medium">
            "{localStd.nvaoKaderBeschrijving}"
          </p>
        </div>

        {/* Kernargumentatie */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-stone-800 block">
            Kernargumentatie en Verantwoording van de Opleiding:
          </label>
          {isEditing ? (
            <textarea
              rows={4}
              value={localStd.kernargumentatie}
              onChange={(e) => setLocalStd({ ...localStd, kernargumentatie: e.target.value })}
              className="w-full p-3 border border-stone-300 rounded-xl text-xs leading-relaxed text-stone-900 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
            />
          ) : (
            <p className="text-xs text-stone-700 leading-relaxed bg-stone-50/70 p-3.5 rounded-xl border border-stone-200">
              {localStd.kernargumentatie}
            </p>
          )}
        </div>
      </div>

      {/* Deelcriteria en Onderbouwing */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-500">
            Deelcriteria en Concrete Curriculum-Onderbouwing ({localStd.onderbouwingOnderdelen.length})
          </h3>
          <span className="text-[11px] text-stone-500">
            Gekoppeld aan onderdelen uit eerdere stappen
          </span>
        </div>

        <div className="space-y-3">
          {localStd.onderbouwingOnderdelen.map((crit, cIdx) => (
            <div
              key={crit.id}
              className="bg-white rounded-xl border border-stone-200 p-4 shadow-2xs space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold flex items-center justify-center shrink-0">
                    {cIdx + 1}
                  </span>
                  <h4 className="text-xs font-bold text-stone-900">{crit.criterium}</h4>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Status: {crit.status === "volledig" ? "Volledig onderbouwd" : crit.status}
                  </span>
                </div>
              </div>

              {/* Toelichting */}
              {isEditing ? (
                <textarea
                  rows={2}
                  value={crit.toelichting}
                  onChange={(e) => {
                    const nextCrits = [...localStd.onderbouwingOnderdelen];
                    nextCrits[cIdx] = { ...crit, toelichting: e.target.value };
                    setLocalStd({ ...localStd, onderbouwingOnderdelen: nextCrits });
                  }}
                  className="w-full p-2 border border-stone-300 rounded-lg text-xs leading-relaxed text-stone-900"
                />
              ) : (
                <p className="text-xs text-stone-700 leading-relaxed bg-stone-50/50 p-2.5 rounded-lg border border-stone-100">
                  {crit.toelichting}
                </p>
              )}

              {/* Audittrail & Bewijsstukken */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-stone-500 font-semibold">Gekoppelde stappen:</span>
                  {crit.gekoppeldeStappen.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onSwitchStep(st as CurriculumStep)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 hover:bg-emerald-100 text-stone-700 hover:text-emerald-900 text-[11px] font-bold border border-stone-200 transition"
                      title={`Ga naar Stap ${st}`}
                    >
                      <span>Stap {st}</span>
                      <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {crit.bewijsstukkenUitDossier.map((b, bIdx) => (
                    <span
                      key={bIdx}
                      className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200"
                    >
                      📄 {b}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sterke punten en ontwikkelpunten */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Sterke Punten */}
        <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs border-b border-stone-100 pb-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Sterke Punten & Good Practices</span>
          </div>

          <ul className="space-y-1.5 text-xs text-stone-700">
            {localStd.sterkePunten.map((sp, idx) => (
              <li
                key={idx}
                className="flex items-start justify-between gap-2 p-2 bg-emerald-50/40 rounded-lg border border-emerald-100 text-[11px]"
              >
                <span>• {sp}</span>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSterkPunt(idx)}
                    className="text-stone-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </li>
            ))}
          </ul>

          {isEditing && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Voeg een sterk punt toe..."
                value={newSterkPunt}
                onChange={(e) => setNewSterkPunt(e.target.value)}
                className="flex-1 p-2 text-xs border border-stone-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddSterkPunt}
                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Ontwikkelpunten */}
        <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-xs border-b border-stone-100 pb-2">
            <AlertCircle className="w-4 h-4 text-amber-600" />
            <span>Ontwikkelpunten & Ambities</span>
          </div>

          <ul className="space-y-1.5 text-xs text-stone-700">
            {localStd.ontwikkelpunten.map((op, idx) => (
              <li
                key={idx}
                className="flex items-start justify-between gap-2 p-2 bg-amber-50/40 rounded-lg border border-amber-100 text-[11px]"
              >
                <span>• {op}</span>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => handleRemoveOntwikkelPunt(idx)}
                    className="text-stone-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </li>
            ))}
          </ul>

          {isEditing && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Voeg een ontwikkelpunt toe..."
                value={newOntwikkelPunt}
                onChange={(e) => setNewOntwikkelPunt(e.target.value)}
                className="flex-1 p-2 text-xs border border-stone-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddOntwikkelPunt}
                className="px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bewijsstukkenlijst */}
      <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-2xs space-y-2">
        <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-stone-600" />
          <span>Officiële Bewijsstukkenlijst voor het Visitatiepanel (Audittrail)</span>
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {localStd.bewijsstukkenLijst.map((b, idx) => (
            <div
              key={idx}
              className="p-2.5 bg-stone-50 rounded-lg border border-stone-200 flex items-center gap-2 text-[11px] text-stone-800"
            >
              <span className="font-bold text-stone-400">{idx + 1}.</span>
              <span className="font-medium">{b}</span>
            </div>
          ))}
        </div>
      </div>

      {isEditing && (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-xs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Wijzigingen Opslaan</span>
          </button>
        </div>
      )}
    </div>
  );
};
