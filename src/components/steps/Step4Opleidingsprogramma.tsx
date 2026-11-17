import React, { useState } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import {
  ModuleDetail,
  MillerLevel,
  CurriculumLevel,
  ZelcomLevel,
  getZelcomLevel,
  getRecommendedLevelsForYear,
} from "../../types";
import { formatCursusCode } from "../../utils/codeNumbering";
import { normalizeTaskCode } from "../../utils/strategischeThemasUtil";
import {
  getCourseCoupledPrestaties,
  getCourseCoupledThemas,
  syncSingleCourse,
} from "../../utils/step6Generator";
import { formatPeriodLabel } from "../../utils/curriculumStep6and7";
import { Step6RegenerateModal } from "./Step6RegenerateModal";
import { ConfirmModal } from "../ConfirmModal";
import { ZelcomBadge } from "../ZelcomBadge";
import { MillerBadge } from "../MillerBadge";
import {
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldCheck,
  ArrowRight,
  BookOpen,
  Calendar,
  Layers,
  Sparkles,
  RefreshCw,
  RotateCcw,
  Award,
  ChevronDown,
  ChevronUp,
  Target,
  Download,
} from "lucide-react";
import { downloadOpleidingsprogrammaWord } from "../../utils/dossierReadableExport";

interface Step4OpleidingsprogrammaProps {
  onOpenCoverageModal: () => void;
}

// Alle opties van 5 tot 60 EC met de suggestie van het aantal deeltaken (ontwerprichtlijn: ~1 per 5 EC)
export const EC_OPTIONS = [
  { ec: 5, label: "5 EC — suggestie: 1 deeltaak (140 studie-uren)", deeltaken: 1, toelichting: "Korte cursus / 10 weken" },
  { ec: 10, label: "10 EC — suggestie: 2 deeltaken (280 studie-uren)", deeltaken: 2, toelichting: "Dubbele cursus / 20 weken" },
  { ec: 15, label: "15 EC — suggestie: 3 deeltaken (Kwartiel / 420 uur)", deeltaken: 3, toelichting: "Standaard kwartielblok" },
  { ec: 20, label: "20 EC — suggestie: 4 deeltaken (560 studie-uren)", deeltaken: 4, toelichting: "Groot onderwijsblok" },
  { ec: 25, label: "25 EC — suggestie: 5 deeltaken (700 studie-uren)", deeltaken: 5, toelichting: "Uitgebreid project" },
  { ec: 30, label: "30 EC — suggestie: 6 deeltaken (Semester / Stage / Minor • 840 uur)", deeltaken: 6, toelichting: "Volledig semester / stage / minor" },
  { ec: 35, label: "35 EC — suggestie: 7 deeltaken (980 studie-uren)", deeltaken: 7, toelichting: "Groot semesterproject" },
  { ec: 40, label: "40 EC — suggestie: 8 deeltaken (1120 studie-uren)", deeltaken: 8, toelichting: "Groot afstudeertraject" },
  { ec: 45, label: "45 EC — suggestie: 9 deeltaken (1260 studie-uren)", deeltaken: 9, toelichting: "Driekwart studiejaar" },
  { ec: 50, label: "50 EC — suggestie: 10 deeltaken (1400 studie-uren)", deeltaken: 10, toelichting: "Groot jaarprogramma" },
  { ec: 55, label: "55 EC — suggestie: 11 deeltaken (1540 studie-uren)", deeltaken: 11, toelichting: "Jaarvullend traject" },
  { ec: 60, label: "60 EC — suggestie: 12 deeltaken (Volledig Studiejaar / Afstuderen • 1680 uur)", deeltaken: 12, toelichting: "Compleet leerjaar / integraal afstuderen" },
];

export const YEAR_1_MAX_EC = 10;
export const YEAR_1_PREFERRED_EC = 5;

export const Step4Opleidingsprogramma: React.FC<Step4OpleidingsprogrammaProps> = ({
  onOpenCoverageModal,
}) => {
  const {
    dossier,
    addModule,
    deleteModule,
    updateModuleDetail,
    canLinkDeeltaakToModule,
    toggleDeeltaakInModule,
    toggleModuleInThema,
    stepStatuses,
    approveStep,
    openPromptModalForStep,
    regenerateStep6Opleidingsprogramma,
    generateDeeltaakPrestaties,
    showNotification,
    resetStep,
    addCurriculumYear,
    removeCurriculumYear,
    setProgrammaType,
  } = useCurriculum();

  const [activeYear, setActiveYear] = useState<number>(1);
  const [isAdding, setIsAdding] = useState(false);
  const [editingModId, setEditingModId] = useState<string | null>(null);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{ id: string; titel: string } | null>(null);
  const [formValidationNotice, setFormValidationNotice] = useState<string | null>(null);
  const [activeThemeMenuModId, setActiveThemeMenuModId] = useState<string | null>(null);
  const [isRegenerateModalOpen, setIsRegenerateModalOpen] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [expandAll, setExpandAll] = useState(true);
  const [expandedDetailsMap, setExpandedDetailsMap] = useState<Record<string, boolean>>({});

  const isCourseExpanded = (courseId: string) => {
    if (expandedDetailsMap[courseId] !== undefined) {
      return expandedDetailsMap[courseId];
    }
    return expandAll;
  };

  const toggleCourseDetails = (courseId: string) => {
    setExpandedDetailsMap((prev) => ({
      ...prev,
      [courseId]: !isCourseExpanded(courseId),
    }));
  };

  const availableThemes = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];
  const profile = dossier.beroepsprofiel || ({} as any);
  const status = stepStatuses[6];
  const allKerntaken = profile?.kerntaken || [];
  const allDeeltakenList = allKerntaken.flatMap((kt) =>
    (kt.deeltaken || []).map((dt) => ({
      ...dt,
      kerntaakCode: kt.code,
      kerntaakTitel: kt.titel,
    }))
  );

  const currentYearData = (dossier.leerjaren || []).find((y) => y.jaar === activeYear);
  const modules = currentYearData?.modules || [];

  // Track which deeltaken are covered in the current year
  const yearCoveredDeeltaken = new Set<string>();
  modules.forEach((m) => {
    (m.gekoppeldeDeeltaken || []).forEach((dtCode) => {
      yearCoveredDeeltaken.add(dtCode);
    });
  });

  // Helper om het aantal lesweken af te leiden uit periode en EC
  const getWeeksFromPeriodString = (p: unknown, ec: number = 5): number => {
    const s = formatPeriodLabel(p, "").toLowerCase();
    if (s.includes("semester")) return 20;
    if (s.includes("jaar")) return 40;
    if (s.includes("blok")) return 10;
    return Math.round(ec / 5) * 10 || 10;
  };

  const [formData, setFormData] = useState<{
    code: string;
    titel: string;
    ec: number;
    periode: string;
    aantalWeken?: number;
    zelcomNiveau: ZelcomLevel;
    millerNiveau: MillerLevel;
    korteBeschrijving: string;
    gekoppeldeDeeltaken: string[];
    gekoppeldeStrategischeThemas: string[];
  }>({
    code: "",
    titel: "",
    ec: 5,
    periode: "Blok 1",
    aantalWeken: 10,
    zelcomNiveau: "Laag",
    millerNiveau: "Knows How",
    korteBeschrijving: "",
    gekoppeldeDeeltaken: [],
    gekoppeldeStrategischeThemas: [],
  });

  const totalECYear = modules.reduce((sum, m) => sum + (m.ec || 0), 0);
  const totalECCurriculum = dossier.leerjaren.reduce(
    (sum, y) => sum + y.modules.reduce((mSum, m) => mSum + (m.ec || 0), 0),
    0
  );
  const year1Modules = (dossier.leerjaren || []).find((y) => y.jaar === 1)?.modules || [];
  const year1OversizedModules = year1Modules.filter((m) => (m.ec || 0) > YEAR_1_MAX_EC);
  const year1NonPreferredModules = year1Modules.filter(
    (m) => (m.ec || 0) > YEAR_1_PREFERRED_EC && (m.ec || 0) <= YEAR_1_MAX_EC
  );

  const handleRegenerateExecute = (scope: "all" | "year" | "sync") => {
    setIsRegenerating(true);
    try {
      regenerateStep6Opleidingsprogramma(scope, activeYear);
      setIsRegenerateModalOpen(false);
    } catch (e) {
      console.error("Regenerate failed:", e);
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleSyncSingleCourse = (course: ModuleDetail) => {
    const patch = syncSingleCourse(course, allKerntaken, availableThemes, activeYear);
    updateModuleDetail(course.id, patch);

    (patch.gekoppeldeStrategischeThemas || []).forEach((stCode) => {
      const matchThema = availableThemes.find((t) => t.code === stCode);
      if (
        matchThema &&
        !(matchThema.koppelingen?.cursussen || []).some(
          (c) => normalizeTaskCode(c) === normalizeTaskCode(course.code)
        )
      ) {
        toggleModuleInThema(matchThema.id, course.code);
      }
    });

    if (showNotification) {
      showNotification(
        `Cursus ${course.code} (${course.titel}) succesvol voorzien van gekoppelde deeltaken, prestaties en strategische thema's!`,
        "success"
      );
    }
  };

  // Ontwerprichtlijn: circa 1 deeltaak per 5 EC (geen harde verplichting)
  const suggestedDeeltaken = Math.max(1, Math.round(formData.ec / 5));
  const activeYearRecommendations = getRecommendedLevelsForYear(activeYear);

  const startAdd = () => {
    setIsAdding(true);
    setEditingModId(null);
    setFormValidationNotice(null);
    const rec = getRecommendedLevelsForYear(activeYear);
    const totalExistingMods = dossier.leerjaren.reduce((acc, y) => acc + (y.modules?.length || 0), 0);
    setFormData({
      code: formatCursusCode(totalExistingMods + 1),
      titel: "",
      ec: 5,
      periode: "Blok 1",
      aantalWeken: 10,
      zelcomNiveau: rec.zelcomNiveau,
      millerNiveau: rec.millerNiveau,
      korteBeschrijving: "",
      gekoppeldeDeeltaken: [],
      gekoppeldeStrategischeThemas: [],
    });
  };

  const startEdit = (m: ModuleDetail) => {
    setIsAdding(false);
    setEditingModId(m.id);
    setFormValidationNotice(null);
    const rec = getRecommendedLevelsForYear(m.leerjaar || activeYear);
    const safePeriode = formatPeriodLabel(m.periode, "Blok 1");
    const defaultWks = m.aantalWeken || getWeeksFromPeriodString(safePeriode, m.ec || 5);
    const linkedThemeCodes = availableThemes
      .filter(
        (st) =>
          (m.gekoppeldeStrategischeThemas || []).includes(st.code) ||
          (m.gekoppeldeStrategischeThemas || []).includes(st.id) ||
          (st.koppelingen?.cursussen || []).some(
            (c) => normalizeTaskCode(c) === normalizeTaskCode(m.code)
          )
      )
      .map((st) => st.code);

    setFormData({
      code: m.code,
      titel: m.titel,
      ec: m.ec || 5,
      periode: safePeriode,
      aantalWeken: defaultWks,
      zelcomNiveau: m.zelcomNiveau || getZelcomLevel(m),
      millerNiveau: m.millerNiveau || rec.millerNiveau,
      korteBeschrijving: m.korteBeschrijving || "",
      gekoppeldeDeeltaken: m.gekoppeldeDeeltaken || [],
      gekoppeldeStrategischeThemas: linkedThemeCodes,
    });
  };

  const cancelForm = () => {
    setIsAdding(false);
    setEditingModId(null);
    setFormValidationNotice(null);
  };

  const toggleDeeltaakInForm = (deeltaakCode: string) => {
    setFormValidationNotice(null);
    const exists = formData.gekoppeldeDeeltaken.includes(deeltaakCode);
    if (exists) {
      setFormData({
        ...formData,
        gekoppeldeDeeltaken: formData.gekoppeldeDeeltaken.filter((c) => c !== deeltaakCode),
      });
    } else {
      // 1 deeltaak per 5 EC is een ontwerprichtlijn; geen harde blokkade
      setFormData({
        ...formData,
        gekoppeldeDeeltaken: [...formData.gekoppeldeDeeltaken, deeltaakCode],
      });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.titel.trim()) return;

    if (activeYear === 1 && formData.ec > YEAR_1_MAX_EC) {
      setFormValidationNotice(
        `Ontwerprichtlijn Leerjaar 1: cursussen mogen in het eerste leerjaar beslist niet groter zijn dan ${YEAR_1_MAX_EC} EC (bij voorkeur ${YEAR_1_PREFERRED_EC} EC). Pas de omvang aan naar 5 of maximaal 10 EC.`
      );
      return;
    }

    // Derive gekoppelde kerntaken from selected deeltaken
    const gekoppeldeKerntaken = Array.from(
      new Set(
        formData.gekoppeldeDeeltaken
          .map((dt) => {
            const match = dt.match(/^(?:KT|DT)(\d+)/i);
            return match ? `KT${match[1]}` : "";
          })
          .filter(Boolean)
      )
    );

    const calculatedWeeks = formData.aantalWeken || getWeeksFromPeriodString(formData.periode, formData.ec);

    if (isAdding) {
      addModule(activeYear, {
        code: formData.code,
        titel: formData.titel,
        ec: formData.ec,
        periode: formData.periode,
        aantalWeken: calculatedWeeks,
        zelcomNiveau: formData.zelcomNiveau,
        millerNiveau: formData.millerNiveau,
        niveau: formData.zelcomNiveau,
        korteBeschrijving: formData.korteBeschrijving,
        gekoppeldeDeeltaken: formData.gekoppeldeDeeltaken,
        gekoppeldeStrategischeThemas: formData.gekoppeldeStrategischeThemas,
        gekoppeldeKerntaken,
      });
      // Synchroniseer thema koppelingen
      formData.gekoppeldeStrategischeThemas.forEach((code) => {
        const matchingThema = availableThemes.find((t) => t.code === code);
        if (matchingThema) {
          toggleModuleInThema(matchingThema.id, formData.code);
        }
      });
      setIsAdding(false);
      setFormValidationNotice(null);
    } else if (editingModId) {
      updateModuleDetail(editingModId, {
        code: formData.code,
        titel: formData.titel,
        ec: formData.ec,
        periode: formData.periode,
        aantalWeken: calculatedWeeks,
        zelcomNiveau: formData.zelcomNiveau,
        millerNiveau: formData.millerNiveau,
        niveau: formData.zelcomNiveau,
        korteBeschrijving: formData.korteBeschrijving,
        gekoppeldeDeeltaken: formData.gekoppeldeDeeltaken,
        gekoppeldeStrategischeThemas: formData.gekoppeldeStrategischeThemas,
        gekoppeldeKerntaken,
      });
      // Synchroniseer thema koppelingen
      availableThemes.forEach((st) => {
        const shouldBeLinked = formData.gekoppeldeStrategischeThemas.includes(st.code);
        const isCurrentlyLinked = (st.koppelingen?.cursussen || []).some(
          (c) => normalizeTaskCode(c) === normalizeTaskCode(formData.code)
        );
        if (shouldBeLinked !== isCurrentlyLinked) {
          toggleModuleInThema(st.id, formData.code);
        }
      });
      setEditingModId(null);
      setFormValidationNotice(null);
    }
  };

  const handleDelete = (modId: string, titel: string) => {
    setDeleteConfirmItem({ id: modId, titel });
  };

  const executeDelete = () => {
    if (deleteConfirmItem) {
      deleteModule(deleteConfirmItem.id);
      setDeleteConfirmItem(null);
    }
  };

  return (
    <div id="step-4-opleidingsprogramma-container" className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header & Rule Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
            Stap 6: Opleidingsprogramma & Toetsprogramma
          </div>
          <h1 className="text-xl font-bold text-stone-900">
            Opleidingsprogramma, Cursussen & EC-Verdeling
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            Verdeel cursussen over de {(dossier.leerjaren || []).length || 4} leerjaren en EC's. Totaal curriculum: {totalECCurriculum} EC / {dossier.kwaliteitskader?.totaalEC || 240} EC.
          </p>
        </div>

        <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-2.5 max-w-xl">
          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-1 leading-relaxed">
            <div>
              <strong>Ontwerprichtlijn 1:</strong> Circa <strong>1 deeltaak per 5 EC</strong> (richtsnoer; cursussen in hogere leerjaren variëren van 5 tot 60 EC).
            </div>
            <div>
              <strong>Ontwerprichtlijn 2 (Leerjaar 1):</strong> Maak in het eerste leerjaar de cursussen <strong>bij voorkeur 5 EC</strong>, maar <strong>beslist niet groter dan 10 EC</strong> (max. 10 EC).
            </div>
          </div>
        </div>
      </div>

      {/* Year Tabs & Management */}
      <div className="flex flex-wrap items-center justify-between border-b border-stone-200 gap-2 pb-0.5">
        <div className="flex border-b border-stone-200 gap-2 overflow-x-auto">
          {(dossier.leerjaren && dossier.leerjaren.length > 0 ? dossier.leerjaren : [{ jaar: 1, titel: "Propedeuse", modules: [] } as any]).map((yObj) => {
            const year = yObj.jaar;
            const isSelected = activeYear === year;
            const yEC = (yObj.modules || []).reduce((s: number, m: any) => s + (m.ec || 0), 0);

            return (
              <button
                key={year}
                id={`tab-year-${year}`}
                type="button"
                onClick={() => {
                  setActiveYear(year);
                  cancelForm();
                }}
                className={`pb-3 px-4 text-xs font-bold whitespace-nowrap border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                  isSelected
                    ? "border-stone-900 text-stone-900"
                    : "border-transparent text-stone-500 hover:text-stone-800"
                }`}
              >
                <span>
                  Leerjaar {year}{" "}
                  {yObj.titel ? `(${yObj.titel.split("/")[0].trim()})` : ""}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                    yEC === 60
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {yEC} / 60 EC
                </span>
              </button>
            );
          })}
        </div>

        {/* Year Management Action Buttons */}
        <div className="flex items-center gap-2 pb-2">
          <button
            type="button"
            onClick={addCurriculumYear}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 shadow-2xs transition cursor-pointer"
            title="Voeg een extra leerjaar toe (bijv. voor een 5-jarig deeltijd- of duale traject)"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-600" />
            <span>Leerjaar Toevoegen</span>
          </button>
          {(dossier.leerjaren || []).length > 1 && (
            <button
              type="button"
              onClick={removeCurriculumYear}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 shadow-2xs transition cursor-pointer"
              title="Verwijder het laatste leerjaar"
            >
              <span>Verwijder Jaar {(dossier.leerjaren || []).length}</span>
            </button>
          )}
        </div>
      </div>

      {/* Year Header & Action */}
      <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-3.5">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Geselecteerd Jaar: Leerjaar {activeYear}
          </div>
          <h3 className="text-sm font-bold text-stone-900 mt-0.5">
            {modules.length} Cursussen ({totalECYear} EC geprogrammeerd)
          </h3>
          <p className="text-xs text-stone-600 mt-0.5">
            {activeYear === 1
              ? "Zorg voor 60 EC in Leerjaar 1 met cursussen van bij voorkeur 5 EC (bijv. 12 × 5 EC) en beslist niet groter dan 10 EC."
              : "Zorg voor een evenwichtige verdeling van 60 EC per leerjaar (bijv. 15 EC blokken of 30 EC semesterprojecten)."}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap pt-3 border-t border-stone-200/80">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              id="btn-regenerate-step6"
              type="button"
              onClick={() => setIsRegenerateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-xs transition cursor-pointer"
              title="Opleidingsprogramma opnieuw genereren met automatische koppeling van deeltaken, prestaties en strategische thema's"
            >
              <Sparkles className="w-4 h-4" />
              <span>Opnieuw Genereren (AI / Wizard)</span>
            </button>

            <button
              id="btn-sync-step6-courses"
              type="button"
              onClick={() => handleRegenerateExecute("sync")}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 shadow-2xs transition cursor-pointer"
              title="Koppel en synchroniseer deeltaken, prestaties en thema's aan huidige cursussen"
            >
              <RefreshCw className="w-3.5 h-3.5 text-stone-600" />
              <span>Koppel Deeltaken, Prestaties & Thema's</span>
            </button>

            <button
              id="btn-reset-step6"
              type="button"
              onClick={() => {
                handleRegenerateExecute("all");
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl text-stone-600 hover:text-stone-900 bg-white hover:bg-stone-50 border border-stone-200 transition cursor-pointer"
              title="Herstel alle 4 de leerjaren naar het standaard toetsprogramma met deeltaken en thema's"
            >
              <RotateCcw className="w-3.5 h-3.5 text-stone-500" />
              <span>Standaard Herstellen</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              id="btn-toggle-expand-all"
              type="button"
              onClick={() => setExpandAll(!expandAll)}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-xl text-stone-600 hover:text-stone-900 bg-white border border-stone-200 transition cursor-pointer"
              title="Vouw alle cursussen in of uit"
            >
              {expandAll ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>{expandAll ? "Inklappen" : "Uitklappen"}</span>
            </button>

            <button
              id="btn-export-opleidingsprogramma-word"
              type="button"
              onClick={() => {
                const fileName = downloadOpleidingsprogrammaWord(dossier);
                if (showNotification) {
                  showNotification(`Word-document gedownload: ${fileName}`, "success");
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 shadow-2xs transition cursor-pointer"
              title="Exporteer het volledige opleidingsprogramma integraal als leesbaar Word-document (.doc)"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>Exporteer Opleidingsprogramma (.doc)</span>
            </button>

            <button
              id="btn-add-module"
              type="button"
              onClick={startAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-stone-900 text-white hover:bg-stone-800 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Cursus Toevoegen aan Jaar {activeYear}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Form (Add / Edit) */}
      {(isAdding || editingModId) && (
        <form
          id="form-module-edit"
          onSubmit={handleSave}
          className="p-6 rounded-xl border-2 border-stone-900 bg-white shadow-md space-y-4"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-stone-900">
                {isAdding ? `Nieuwe Cursus toevoegen aan Leerjaar ${activeYear}` : "Cursus Bewerken"}
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Stap 6: Cursusdefinitie, Studiepunten (5 t/m 60 EC) & Deeltakenkoppeling
              </p>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded bg-stone-100 text-stone-700 border border-stone-200">
              Leerjaar {activeYear}
            </span>
          </div>

          {/* Ontwerprichtlijn Callout */}
          <div className="p-3 rounded-lg border border-blue-200 bg-blue-50/70 text-blue-900 text-xs flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-blue-950 flex items-center gap-2 flex-wrap">
                <span>Ontwerprichtlijn: 1 deeltaak per 5 EC</span>
                {activeYear === 1 && (
                  <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200">
                    Leerjaar 1: voorkeur 5 EC • max. 10 EC
                  </span>
                )}
              </div>
              <p className="text-blue-900/90 leading-relaxed text-[11px]">
                Als ontwerprichtlijn geldt circa <strong>1 deeltaak per 5 EC</strong> (bij deze cursus van <strong>{formData.ec} EC</strong> is de suggestie <strong>~{suggestedDeeltaken} deeltaak/deeltaken</strong>).{" "}
                {activeYear === 1 && (
                  <>
                    In <strong>Leerjaar 1</strong> geldt aanvullend: maak cursussen <strong>bij voorkeur 5 EC</strong>, maar <strong>beslist niet groter dan 10 EC</strong>.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor="input-mod-code" className="block text-xs font-bold text-stone-700 mb-1">
                Cursus Code *
              </label>
              <input
                id="input-mod-code"
                type="text"
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                className="w-full text-xs p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900 font-mono"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="input-mod-titel" className="block text-xs font-bold text-stone-700 mb-1">
                Cursustitel *
              </label>
              <input
                id="input-mod-titel"
                type="text"
                required
                value={formData.titel}
                onChange={(e) => setFormData({ ...formData, titel: e.target.value })}
                placeholder="bijv. Data & AI Architecturen"
                className="w-full text-xs p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            {/* Studiepunten (EC) Blok - In Leerjaar 1 max 10 EC (voorkeur 5 EC), anders 5 t/m 60 EC */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="input-mod-ec" className="block text-xs font-bold text-stone-700">
                  Studiepunten (EC) *
                </label>
                <span className="text-[10px] text-stone-500 font-medium">
                  {activeYear === 1 ? "Voorkeur 5 EC (max. 10 EC)" : "5 t/m 60 EC"}
                </span>
              </div>
              <select
                id="input-mod-ec"
                value={formData.ec}
                onChange={(e) => {
                  const newEc = Number(e.target.value);
                  setFormValidationNotice(null);
                  setFormData({
                    ...formData,
                    ec: newEc,
                  });
                }}
                className={`w-full text-xs p-2.5 rounded-lg border bg-white focus:outline-none focus:ring-2 font-medium text-stone-800 ${
                  activeYear === 1 && formData.ec > YEAR_1_MAX_EC
                    ? "border-rose-400 focus:ring-rose-500 bg-rose-50/40"
                    : "border-stone-300 focus:ring-stone-900"
                }`}
              >
                {(activeYear === 1
                  ? EC_OPTIONS.filter((opt) => opt.ec <= YEAR_1_MAX_EC)
                  : EC_OPTIONS
                ).map((opt) => (
                  <option key={opt.ec} value={opt.ec}>
                    {activeYear === 1 && opt.ec === YEAR_1_PREFERRED_EC
                      ? `${opt.ec} EC — Voorkeur Leerjaar 1 (1 deeltaak • 140 studie-uren)`
                      : activeYear === 1 && opt.ec === YEAR_1_MAX_EC
                      ? `${opt.ec} EC — Maximum Leerjaar 1 (2 deeltaken • 280 studie-uren)`
                      : opt.label}
                  </option>
                ))}
                {(activeYear === 1 && formData.ec > YEAR_1_MAX_EC) ||
                !EC_OPTIONS.some((o) => o.ec === formData.ec) ? (
                  <option value={formData.ec}>
                    {activeYear === 1 && formData.ec > YEAR_1_MAX_EC
                      ? `${formData.ec} EC — OVERSCHRIJDT MAX. 10 EC IN LEERJAAR 1!`
                      : `${formData.ec} EC (suggestie: ~${Math.max(1, Math.round(formData.ec / 5))} deeltaken • ${formData.ec * 28} uur)`}
                  </option>
                ) : null}
              </select>
              <div className="mt-1 flex items-center justify-between text-[10px] text-stone-500">
                <span>Studielast: <strong>{formData.ec * 28} uur</strong></span>
                <span>Richtlijn: <strong>~{suggestedDeeltaken} deeltaken</strong></span>
              </div>
              {activeYear === 1 && formData.ec > YEAR_1_MAX_EC && (
                <p className="mt-1 text-[10px] font-semibold text-rose-700">
                  Beslist niet groter dan 10 EC in Leerjaar 1 (bij voorkeur 5 EC).
                </p>
              )}
              {activeYear === 1 && formData.ec === YEAR_1_MAX_EC && (
                <p className="mt-1 text-[10px] text-amber-700">
                  10 EC is toegestaan als maximum; 5 EC heeft de voorkeur in Leerjaar 1.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="select-mod-periode" className="block text-xs font-bold text-stone-700 mb-1">
                Onderwijsperiode / Blok
              </label>
              <select
                id="select-mod-periode"
                value={formData.periode}
                onChange={(e) => {
                  const newPeriode = e.target.value;
                  const newWeeks = getWeeksFromPeriodString(newPeriode, formData.ec);
                  setFormData({ ...formData, periode: newPeriode, aantalWeken: newWeeks });
                }}
                className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
              >
                <option value="Blok 1">Blok 1 (Weken 1 - 10)</option>
                <option value="Blok 2">Blok 2 (Weken 11 - 20)</option>
                <option value="Blok 3">Blok 3 (Weken 21 - 30)</option>
                <option value="Blok 4">Blok 4 (Weken 31 - 40)</option>
                <option value="Semester 1">Semester 1 (Weken 1 - 20)</option>
                <option value="Semester 2">Semester 2 (Weken 21 - 40)</option>
                <option value="Jaarvak">Gehele Studiejaar (Weken 1 - 40)</option>
              </select>

              <div className="mt-2.5 bg-stone-50 p-2.5 rounded-lg border border-stone-200">
                <label htmlFor="input-mod-weken" className="block text-[11px] font-bold text-stone-700 mb-1">
                  Aantal lesweken ({formData.aantalWeken ?? 10} weken voor leerbogen)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="input-mod-weken"
                    type="number"
                    min={1}
                    max={40}
                    value={formData.aantalWeken ?? 10}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        aantalWeken: Math.max(1, parseInt(e.target.value, 10) || 10),
                      })
                    }
                    className="w-20 text-xs p-1.5 rounded border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 font-mono font-bold text-center"
                  />
                  <span className="text-[10px] text-stone-600">
                    {formatPeriodLabel(formData.periode, "").toLowerCase().includes("semester")
                      ? "Semester (standaard 20 lesweken)"
                      : formatPeriodLabel(formData.periode, "").toLowerCase().includes("jaar")
                      ? "Geheel studiejaar (40 lesweken)"
                      : "Blok (standaard 10 lesweken)"}
                  </span>
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-stone-700">
                  Gekoppelde Deeltaken ({formData.gekoppeldeDeeltaken.length} geselecteerd • Advies: ~{suggestedDeeltaken} bij {formData.ec} EC)
                </label>
                <span className="text-[10px] text-stone-500">
                  Ontwerprichtlijn: ~1 deeltaak per 5 EC (geen harde verplichting)
                </span>
              </div>

              {formValidationNotice && (
                <div className="p-2 mb-2 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0 text-blue-600" />
                  <span>{formValidationNotice}</span>
                </div>
              )}

              <div className="p-3 border border-stone-200 rounded-lg bg-stone-50 max-h-52 overflow-y-auto space-y-3">
                {allKerntaken.map((kt) => (
                  <div key={kt.id} className="space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      {kt.code}: {kt.titel}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(kt.deeltaken || []).map((dt) => {
                        const isSelected = formData.gekoppeldeDeeltaken.includes(dt.code);
                        return (
                          <button
                            key={dt.id}
                            type="button"
                            onClick={() => toggleDeeltaakInForm(dt.code)}
                            className={`px-2.5 py-1 text-xs rounded-md font-medium transition-all text-left flex items-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? "bg-stone-900 text-white shadow-xs"
                                : "bg-white text-stone-700 border border-stone-300 hover:border-stone-400 hover:bg-stone-100"
                            }`}
                          >
                            <span className="font-mono text-[11px] font-bold">{dt.code}</span>
                            <span className="truncate max-w-[200px]">{dt.titel}</span>
                            {isSelected ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 ml-1" />
                            ) : (
                              <Plus className="w-3 h-3 text-stone-400 shrink-0 ml-1" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Zelcom & Miller Niveau Blok met Ontwerprichtlijnen */}
          <div className="p-4 rounded-xl border border-stone-200 bg-stone-50/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-900">
                  Niveaudefinitie (Zelcom & Miller)
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200">
                  Ontwerprichtlijn: Jaar 1 ~ Laag, Jaar 4 ~ Hoog
                </span>
              </div>
              <span className="text-[11px] text-stone-500">
                Fase {activeYear}: <strong>{activeYearRecommendations.faseNaam}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Zelcom-niveau */}
              <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="select-mod-zelcom" className="block text-xs font-bold text-stone-700">
                    Zelcom-niveau *
                  </label>
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                      formData.zelcomNiveau === activeYearRecommendations.zelcomNiveau
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-amber-50 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {formData.zelcomNiveau === activeYearRecommendations.zelcomNiveau
                      ? `✓ Conform richtlijn Jaar ${activeYear}`
                      : `Richtlijn Jaar ${activeYear}: ${activeYearRecommendations.zelcomNiveau}`}
                  </span>
                </div>

                <select
                  id="select-mod-zelcom"
                  value={formData.zelcomNiveau}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      zelcomNiveau: e.target.value as ZelcomLevel,
                    })
                  }
                  className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 font-medium text-stone-800"
                >
                  <option value="Laag">Zelcom Laag (Propedeuse – Uitvoeren onder begeleiding)</option>
                  <option value="Midden">Zelcom Midden (Hoofdfase 1 – Ontwerpen & analyseren)</option>
                  <option value="Hoog">Zelcom Hoog (Hoofdfase 2 – Sturen & strategisch adviseren)</option>
                </select>

                <div className="text-[11px] text-stone-600 bg-stone-50 p-2 rounded border border-stone-100 leading-relaxed">
                  {formData.zelcomNiveau === "Laag" && (
                    <span>
                      <strong>Laag:</strong> Bekend en afgebakend vraagstuk, werkt onder begeleiding, gestructureerde methodiek. BOKSA richt zich op vaktermen en basisvaardigheden uit het brondocument.
                    </span>
                  )}
                  {formData.zelcomNiveau === "Midden" && (
                    <span>
                      <strong>Midden:</strong> Deels nieuw vraagstuk, zelfstandige analyse en methodische afweging. BOKSA richt zich op verdiepende kaders en ontwerpmethoden uit het brondocument.
                    </span>
                  )}
                  {formData.zelcomNiveau === "Hoog" && (
                    <span>
                      <strong>Hoog:</strong> Complex en nieuw vraagstuk, regie nemen, strategisch adviseren op afstudeerniveau. BOKSA richt zich op integrale domeinkennis en innovatie.
                    </span>
                  )}
                </div>
              </div>

              {/* Miller-niveau */}
              <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="select-mod-miller" className="block text-xs font-bold text-stone-700">
                    Miller-niveau (Toetsingsdiepgang) *
                  </label>
                  <span className="text-[10px] text-stone-500 font-medium">
                    Miller-piramide
                  </span>
                </div>

                <select
                  id="select-mod-miller"
                  value={formData.millerNiveau}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      millerNiveau: e.target.value as MillerLevel,
                    })
                  }
                  className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 font-medium text-stone-800"
                >
                  <option value="Knows">Knows (Weten – theorie, definities en feitenkennis)</option>
                  <option value="Knows How">Knows How (Weten hoe – toepassen op casuïstiek en analyseren)</option>
                  <option value="Shows How">Shows How (Laten zien – beroepsproduct ontwerpen/demonstreren)</option>
                  <option value="Does">Does (Doen – authentiek beroepshandelen in reële praktijk)</option>
                </select>

                <div className="text-[11px] text-stone-600 bg-stone-50 p-2 rounded border border-stone-100 leading-relaxed">
                  {formData.millerNiveau === "Knows" && (
                    <span>
                      <strong>Knows:</strong> Theorie en vakkennis reproduceren (toetsing: kennistoets, essay).
                    </span>
                  )}
                  {formData.millerNiveau === "Knows How" && (
                    <span>
                      <strong>Knows How:</strong> Theorie toepassen om casuïstiek methodisch te analyseren (toetsing: casusanalyse, toets met open vragen).
                    </span>
                  )}
                  {formData.millerNiveau === "Shows How" && (
                    <span>
                      <strong>Shows How:</strong> Een authentiek beroepsproduct opleveren en methodisch verantwoorden (toetsing: beroepsproduct & criteriumgericht interview).
                    </span>
                  )}
                  {formData.millerNiveau === "Does" && (
                    <span>
                      <strong>Does:</strong> Zelfstandig professioneel handelen in de praktijk (toetsing: portfolio, stage- of afstudeerassessment).
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="textarea-mod-desc" className="block text-xs font-bold text-stone-700 mb-1">
              Korte Cursusomschrijving
            </label>
            <textarea
              id="textarea-mod-desc"
              rows={2}
              value={formData.korteBeschrijving}
              onChange={(e) => setFormData({ ...formData, korteBeschrijving: e.target.value })}
              placeholder="Korte situatieschets van de cursus en de context..."
              className="w-full text-xs p-3 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
            />
          </div>

          {availableThemes.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Gekoppelde Strategische Thema's (integreer instellingsvisie in deze cursus):
              </label>
              <div className="flex flex-wrap gap-1.5">
                {availableThemes.map((st) => {
                  const isSelected = formData.gekoppeldeStrategischeThemas.includes(st.code);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        const updated = isSelected
                          ? formData.gekoppeldeStrategischeThemas.filter((c) => c !== st.code)
                          : [...formData.gekoppeldeStrategischeThemas, st.code];
                        setFormData({
                          ...formData,
                          gekoppeldeStrategischeThemas: updated,
                        });
                      }}
                      className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition flex items-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? "bg-purple-700 text-white border-purple-700 font-bold shadow-2xs"
                          : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                      }`}
                    >
                      <span className="font-mono">{st.code}</span>
                      <span className="truncate max-w-[180px]">{st.titel}</span>
                      {isSelected && <span className="font-bold">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-stone-200">
            <div className="text-xs text-stone-600">
              {formData.gekoppeldeDeeltaken.length === 0 ? (
                <span className="text-stone-500 flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-stone-400" />
                  Nog geen deeltaken geselecteerd (ontwerprichtlijn: ~{suggestedDeeltaken} deeltaak/deeltaken bij {formData.ec} EC).
                </span>
              ) : formData.gekoppeldeDeeltaken.length === suggestedDeeltaken ? (
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Exact conform de ontwerprichtlijn ({suggestedDeeltaken} deeltaken bij {formData.ec} EC).
                </span>
              ) : (
                <span className="text-blue-800 font-medium flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-blue-600" />
                  {formData.gekoppeldeDeeltaken.length} deeltaken gekoppeld (ontwerprichtlijn suggereert ~{suggestedDeeltaken} bij {formData.ec} EC; u kunt gemotiveerd afwijken).
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                id="btn-cancel-mod-form"
                type="button"
                onClick={cancelForm}
                className="px-3.5 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                Annuleren
              </button>
              <button
                id="btn-save-mod-form"
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-xs cursor-pointer"
              >
                {isAdding ? "Cursus Toevoegen" : "Wijzigingen Opslaan"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Year Deeltaak Dekking Overview (Constructive Alignment) */}
      <div className="p-4 bg-white rounded-xl border border-stone-200 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-stone-700" />
            <h4 className="text-xs font-bold text-stone-900">
              Deeltaakdekking in Leerjaar {activeYear}
            </h4>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                yearCoveredDeeltaken.size === allDeeltakenList.length
                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                  : "bg-amber-100 text-amber-800 border border-amber-200"
              }`}
            >
              {yearCoveredDeeltaken.size} / {allDeeltakenList.length} deeltaken aan de orde
            </span>
          </div>
          <p className="text-[11px] text-stone-500">
            <strong>Onderwijskundige eis:</strong> Elke deeltaak moet elk jaar opnieuw aan de orde komen met bijbehorende prestatie.
          </p>
        </div>

        {/* Badges of all deeltaken in profile */}
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-stone-100">
          {allDeeltakenList.map((dt) => {
            const isCovered = yearCoveredDeeltaken.has(dt.code);
            const coveringModules = modules.filter((m) =>
              (m.gekoppeldeDeeltaken || []).includes(dt.code)
            );

            return (
              <div
                key={dt.id}
                title={
                  isCovered
                    ? `${dt.code}: ${dt.titel} - Getoetst in cursus: ${coveringModules.map((m) => m.code).join(", ")}`
                    : `${dt.code}: ${dt.titel} - Nog NIET getoetst in Leerjaar ${activeYear}`
                }
                className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
                  isCovered
                    ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                    : "bg-amber-50 text-amber-900 border border-amber-300 border-dashed"
                }`}
              >
                {isCovered ? (
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                )}
                <span className="font-mono font-bold">{dt.code}</span>
                <span className="hidden sm:inline truncate max-w-[130px]">{dt.titel}</span>
                {isCovered && coveringModules.length > 0 && (
                  <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1 rounded font-mono font-bold">
                    {coveringModules.map((m) => m.code).join(", ")}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Leerjaar 1 EC Ontwerprichtlijn Alert */}
      {activeYear === 1 && year1OversizedModules.length > 0 && (
        <div
          id="banner-year1-ec-warning"
          className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-950 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Ontwerprichtlijn Leerjaar 1 overschreden ({year1OversizedModules.length}{" "}
                {year1OversizedModules.length === 1 ? "cursus" : "cursussen"} &gt; 10 EC)
              </div>
              <p className="text-rose-900 mt-0.5">
                In het eerste leerjaar zijn cursussen <strong>bij voorkeur 5 EC</strong> en{" "}
                <strong>beslist niet groter dan 10 EC</strong>. Pas{" "}
                {year1OversizedModules.map((m) => `${m.code} (${m.ec} EC)`).join(", ")} aan of genereer Leerjaar 1 opnieuw.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleRegenerateExecute("year")}
            className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs shadow-2xs transition cursor-pointer shrink-0"
          >
            Leerjaar 1 Herbouwen (5 EC cursussen)
          </button>
        </div>
      )}

      {activeYear === 1 && year1OversizedModules.length === 0 && year1NonPreferredModules.length > 0 && (
        <div
          id="banner-year1-ec-preference"
          className="p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-950 flex items-center gap-2.5 text-xs"
        >
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Tip Leerjaar 1:</strong> Alle cursussen voldoen aan het maximum van 10 EC, maar{" "}
            <strong>5 EC</strong> heeft de voorkeur in het eerste leerjaar ({year1NonPreferredModules.map((m) => `${m.code}: ${m.ec} EC`).join(", ")}).
          </span>
        </div>
      )}

      {/* Course List */}
      <div className="space-y-3">
        {modules.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-stone-300 bg-stone-50">
            <Calendar className="w-8 h-8 mx-auto text-stone-400 mb-2" />
            <h4 className="text-xs font-bold text-stone-700">
              Nog geen cursussen in Leerjaar {activeYear}
            </h4>
            <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1 mb-3">
              {activeYear === 1
                ? "Voeg cursussen toe van bij voorkeur 5 EC (en beslist niet groter dan 10 EC) tot dit leerjaar 60 EC bevat."
                : "Voeg cursussen toe (bijv. van 5, 10 of 15 EC) tot dit leerjaar 60 EC bevat."}
            </p>
            <button
              id="btn-empty-add-mod"
              type="button"
              onClick={startAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Eerste Cursus Toevoegen</span>
            </button>
          </div>
        ) : (
          modules.map((m) => {
            const deeltakenCount = m.gekoppeldeDeeltaken?.length || 0;
            const suggestedDeeltaken = Math.max(1, Math.round((m.ec || 5) / 5));
            const isExact = deeltakenCount === suggestedDeeltaken;
            const isExpanded = isCourseExpanded(m.id);

            // Gekoppelde deeltaken objecten ophalen
            const coupledDtList = (m.gekoppeldeDeeltaken || []).map((code) => {
              const dtObj = allDeeltakenList.find((d) => d.code === code);
              return dtObj || { code, titel: `Deeltaak ${code}`, kerntaakCode: "", kerntaakTitel: "" };
            });

            // Prestaties op eindniveau ophalen
            const coupledPrestaties = getCourseCoupledPrestaties(m, allKerntaken);

            // Strategische thema's ophalen
            const modLinkedThemes = availableThemes.filter((st) =>
              (m.gekoppeldeStrategischeThemas || []).includes(st.code) ||
              (m.gekoppeldeStrategischeThemas || []).includes(st.id) ||
              (st.koppelingen?.cursussen || []).some(
                (c) => normalizeTaskCode(c) === normalizeTaskCode(m.code)
              )
            );
            const modUnlinkedThemes = availableThemes.filter(
              (st) => !modLinkedThemes.some((lt) => lt.id === st.id)
            );

            return (
              <div
                key={m.id}
                id={`card-module-${m.code}`}
                className="p-5 rounded-2xl border border-stone-200 bg-white shadow-2xs hover:shadow-xs transition-all space-y-3.5"
              >
                {/* Header Rij: Code, Titel, EC, Period, Badges & Knoppen */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-mono font-bold shrink-0 shadow-2xs">
                      {m.code}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-bold text-stone-900">{m.titel}</h4>
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-md border ${
                            (m.leerjaar || activeYear) === 1 && (m.ec || 0) > YEAR_1_MAX_EC
                              ? "bg-rose-100 text-rose-900 border-rose-300"
                              : (m.leerjaar || activeYear) === 1 && (m.ec || 0) === YEAR_1_PREFERRED_EC
                              ? "bg-emerald-50 text-emerald-900 border-emerald-300"
                              : "bg-stone-100 text-stone-800 border-stone-200"
                          }`}
                        >
                          {m.ec} EC ({m.studiebelastingUur || (m.ec || 5) * 28} uur)
                        </span>
                        {(m.leerjaar || activeYear) === 1 && (m.ec || 0) > YEAR_1_MAX_EC && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-600 text-white">
                            Max. 10 EC overschreden
                          </span>
                        )}
                        {(m.leerjaar || activeYear) === 1 &&
                          (m.ec || 0) > YEAR_1_PREFERRED_EC &&
                          (m.ec || 0) <= YEAR_1_MAX_EC && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                              Max. Leerjaar 1 (voorkeur: 5 EC)
                            </span>
                          )}
                        <span className="text-xs text-stone-600 font-medium">
                          • {formatPeriodLabel(m.periode, "Blok 1")} ({m.aantalWeken || getWeeksFromPeriodString(m.periode, m.ec || 5)} lesweken)
                        </span>
                        <ZelcomBadge level={m.zelcomNiveau || getZelcomLevel(m)} />
                        <MillerBadge
                          level={
                            m.millerNiveau ||
                            (m.leerjaar === 1 ? "Knows How" : m.leerjaar === 4 ? "Does" : "Shows How")
                          }
                        />
                      </div>

                      {m.korteBeschrijving && (
                        <p className="text-xs text-stone-600 mt-1 max-w-3xl leading-relaxed">
                          {m.korteBeschrijving}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Knoppen rechtsboven op cursuskaart */}
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      id={`btn-sync-course-${m.code}`}
                      type="button"
                      onClick={() => handleSyncSingleCourse(m)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-2xs transition cursor-pointer"
                      title="Hergenereer en koppel deeltaken, prestaties en thema's voor deze cursus"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Auto-Koppel / Hergenereer</span>
                    </button>

                    <button
                      id={`btn-toggle-course-${m.code}`}
                      type="button"
                      onClick={() => toggleCourseDetails(m.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg text-stone-600 hover:bg-stone-100 transition cursor-pointer"
                      title="Toon of verberg deeltaken, prestaties en thema's"
                    >
                      <span>{isExpanded ? "Inklappen" : "Details"}</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      id={`btn-edit-mod-${m.code}`}
                      type="button"
                      onClick={() => startEdit(m)}
                      className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors"
                      title="Cursus bewerken"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    <button
                      id={`btn-delete-mod-${m.code}`}
                      type="button"
                      onClick={() => handleDelete(m.id, m.titel)}
                      className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                      title="Cursus verwijderen"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Overzichtspillen (altijd zichtbaar) */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-stone-100 text-xs">
                  {/* Deeltaken samenvatting */}
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                      coupledDtList.length > 0
                        ? isExact
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-blue-50 text-blue-800 border border-blue-200"
                        : "bg-amber-50 text-amber-800 border border-amber-200"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>
                      {coupledDtList.length} {coupledDtList.length === 1 ? "Deeltaak" : "Deeltaken"}{" "}
                      (richtlijn: ~{suggestedDeeltaken} bij {m.ec} EC)
                    </span>
                  </div>

                  {/* Prestaties samenvatting */}
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                      coupledPrestaties.length > 0
                        ? "bg-amber-50 text-amber-900 border border-amber-200"
                        : "bg-stone-100 text-stone-600 border border-stone-200"
                    }`}
                  >
                    <Award className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      {coupledPrestaties.length} {coupledPrestaties.length === 1 ? "Eindprestatie" : "Eindprestaties"} op eindniveau
                    </span>
                  </div>

                  {/* Strategische thema's samenvatting */}
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                      modLinkedThemes.length > 0
                        ? "bg-purple-50 text-purple-900 border border-purple-200"
                        : "bg-stone-100 text-stone-600 border border-stone-200"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                    <span>
                      {modLinkedThemes.length} {modLinkedThemes.length === 1 ? "Thema" : "Strategische Thema's"}
                    </span>
                  </div>
                </div>

                {/* Uitgebreide Secties: 1. Deeltaken, 2. Prestaties, 3. Strategische Thema's */}
                {isExpanded && (
                  <div className="space-y-3.5 pt-2 border-t border-stone-100">
                    {/* Sectie 1: Gekoppelde Deeltaken & Kerntaken */}
                    <div className="p-3.5 rounded-xl bg-stone-50/70 border border-stone-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Layers className="w-4 h-4 text-emerald-700" />
                          <span className="text-xs font-bold text-stone-900">
                            1. Gekoppelde Deeltaken & Kerntaken ({coupledDtList.length})
                          </span>
                          <span className="text-[10px] text-stone-500 font-medium">
                            Ontwerprichtlijn: circa 1 deeltaak per 5 EC
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => startEdit(m)}
                          className="text-[11px] text-blue-700 hover:text-blue-900 font-semibold cursor-pointer"
                        >
                          Deeltaken bewerken / koppelen →
                        </button>
                      </div>

                      {coupledDtList.length === 0 ? (
                        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              Nog geen deeltaken gekoppeld aan {m.code} ({m.ec} EC suggereert ~{suggestedDeeltaken} deeltaken).
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSyncSingleCourse(m)}
                            className="px-2.5 py-1 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg shadow-2xs shrink-0 cursor-pointer"
                          >
                            Koppel Deeltaken Nu
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {coupledDtList.map((dt) => (
                            <div
                              key={dt.code}
                              className="p-2.5 rounded-lg border border-stone-200 bg-white shadow-2xs flex items-start gap-2.5 text-xs"
                            >
                              <span className="font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200 text-[11px] shrink-0">
                                {dt.code}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-stone-900 text-xs leading-snug">
                                  {dt.titel}
                                </div>
                                {dt.kerntaakCode && (
                                  <div className="text-[10px] text-stone-500 mt-1 flex items-center gap-1">
                                    <span className="font-bold text-emerald-800 bg-emerald-100/60 px-1 rounded">
                                      {dt.kerntaakCode}
                                    </span>
                                    <span className="truncate">{dt.kerntaakTitel}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Sectie 2: Prestaties & Toetscriteria op Eindniveau */}
                    <div className="p-3.5 rounded-xl bg-amber-50/30 border border-amber-200/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Award className="w-4 h-4 text-amber-700" />
                          <span className="text-xs font-bold text-stone-900">
                            2. Prestaties & Toetscriteria op Eindniveau ({coupledPrestaties.length})
                          </span>
                          <span className="text-[10px] px-2 py-0.2 rounded-full font-medium bg-amber-100 text-amber-900 border border-amber-200">
                            Afgeleid van de deeltaken
                          </span>
                        </div>
                        {coupledPrestaties.length > 0 && (
                          <span className="text-[11px] text-stone-500">
                            Conform Landelijk Opleidingsprofiel
                          </span>
                        )}
                      </div>

                      {coupledPrestaties.length === 0 ? (
                        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <Info className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              Nog geen prestaties afgeleid voor de deeltaken van {m.code}. Klik op 'Prestaties Genereren' om ze automatisch in te laden.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSyncSingleCourse(m)}
                            className="px-2.5 py-1 text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white rounded-lg shadow-2xs shrink-0 cursor-pointer"
                          >
                            Prestaties Genereren
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {coupledPrestaties.map((p) => (
                            <div
                              key={p.id || p.code}
                              className="p-3 rounded-lg border border-amber-200/70 bg-white shadow-2xs space-y-1.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] border border-amber-300 shrink-0">
                                    {p.code}
                                  </span>
                                  <span className="font-bold text-stone-900">{p.titel}</span>
                                  <span className="text-[10px] text-stone-500 font-medium">
                                    (Deeltaak {p.deeltaakCode}: {p.deeltaakTitel})
                                  </span>
                                </div>
                              </div>

                              {p.omschrijving && (
                                <p className="text-stone-700 text-xs leading-relaxed">
                                  {p.omschrijving}
                                </p>
                              )}

                              {p.toetscriterium && (
                                <div className="p-2 rounded-md bg-stone-50 border border-stone-200 text-[11px] text-stone-700 flex items-start gap-1.5">
                                  <span className="font-bold text-amber-900 shrink-0">Toetscriterium:</span>
                                  <span className="leading-snug">{p.toetscriterium}</span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Sectie 3: Gekoppelde Strategische Thema's */}
                    <div className="p-3.5 rounded-xl bg-purple-50/30 border border-purple-200/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-purple-700" />
                          <span className="text-xs font-bold text-stone-900">
                            3. Gekoppelde Strategische Thema's ({modLinkedThemes.length})
                          </span>
                          <span className="text-[10px] px-2 py-0.2 rounded-full font-medium bg-purple-100 text-purple-900 border border-purple-200">
                            Curriculaire Integratie
                          </span>
                        </div>

                        {modUnlinkedThemes.length > 0 && (
                          <div className="relative inline-block">
                            <button
                              type="button"
                              onClick={() =>
                                setActiveThemeMenuModId(
                                  activeThemeMenuModId === m.id ? null : m.id
                                )
                              }
                              className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-dashed border-purple-300 hover:border-purple-500 bg-white hover:bg-purple-50 text-purple-800 transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>+ Koppel Thema aan {m.code}</span>
                              <span className="text-[9px]">▾</span>
                            </button>

                            {activeThemeMenuModId === m.id && (
                              <div className="absolute right-0 mt-1 z-30 w-72 p-2 bg-white border border-stone-200 rounded-xl shadow-xl space-y-1">
                                <div className="text-[10px] font-bold text-stone-500 px-2 py-1 uppercase tracking-wider">
                                  Koppel Thema aan {m.code}:
                                </div>
                                {modUnlinkedThemes.map((st) => (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => {
                                      toggleModuleInThema(st.id, m.code);
                                      setActiveThemeMenuModId(null);
                                    }}
                                    className="w-full text-left px-2.5 py-2 text-xs rounded-lg hover:bg-purple-50 text-stone-800 hover:text-purple-900 transition flex items-center justify-between cursor-pointer"
                                  >
                                    <div className="min-w-0 pr-2">
                                      <span className="font-mono font-bold text-purple-700 block text-[11px]">{st.code}</span>
                                      <span className="truncate block font-medium text-stone-800">{st.titel}</span>
                                    </div>
                                    <span className="text-purple-600 font-bold text-sm">+</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {modLinkedThemes.length === 0 ? (
                        <div className="p-3 rounded-lg bg-purple-50 border border-purple-200 text-xs text-purple-900 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <Info className="w-4 h-4 text-purple-600 shrink-0" />
                            <span>
                              Nog geen strategische thema's gekoppeld aan {m.code}. Koppel minstens 1 thema voor borging van actuele thema's.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSyncSingleCourse(m)}
                            className="px-2.5 py-1 text-xs font-bold bg-purple-700 hover:bg-purple-800 text-white rounded-lg shadow-2xs shrink-0 cursor-pointer"
                          >
                            Auto-Koppel Thema
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2 items-center">
                          {modLinkedThemes.map((st) => (
                            <div
                              key={st.id}
                              className="p-2 px-3 rounded-lg border border-purple-200 bg-white shadow-2xs text-xs flex items-center gap-2"
                            >
                              <span className="w-2 h-2 rounded-full bg-purple-600 shrink-0"></span>
                              <span className="font-mono font-bold text-purple-900">{st.code}</span>
                              <span className="font-semibold text-stone-800">{st.titel}</span>
                              <button
                                type="button"
                                onClick={() => toggleModuleInThema(st.id, m.code)}
                                className="ml-1 text-stone-400 hover:text-rose-600 font-bold text-sm leading-none p-0.5 hover:bg-rose-50 rounded transition cursor-pointer"
                                title={`Koppeling met ${st.code} verwijderen`}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 5. Verification Bar */}
      <div
        id="banner-step4-verification"
        className="p-6 rounded-xl border border-stone-200 bg-white shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h4 className="text-sm font-bold text-stone-900">
              Controleer Dekking van Opleidingsprogramma t.o.v. Opleidingsdocument
            </h4>
          </div>
          <p className="text-xs text-stone-500 mt-1 max-w-xl">
            Laat controleren of de cursussen en EC-verdeling over de leerjaren het opleidingsdocument goed dekken,
            en of het opleidingsprogramma aansluit bij de ontwerprichtlijnen (circa 1 deeltaak per 5 EC; Leerjaar 1 bij voorkeur 5 EC en beslist niet groter dan 10 EC).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="btn-open-prompts-stap-6"
            type="button"
            onClick={() => openPromptModalForStep(6)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-750 hover:bg-indigo-100 shadow-2xs transition-colors cursor-pointer"
            title="Bekijk de geteste AI-prompts voor Cursus- & Opleidingsprogramma (Stap 6)"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Prompt Opties</span>
          </button>

          <button
            id="btn-check-opleidingsprogramma-coverage"
            type="button"
            onClick={onOpenCoverageModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 shadow-2xs transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Controleer Dekking Nu</span>
          </button>

          <button
            id="btn-step4-approve-and-next"
            type="button"
            onClick={() => {
              if (status?.isControlled) {
                approveStep(6);
              } else {
                onOpenCoverageModal();
              }
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-sm transition-colors"
          >
            <span>
              {status?.isApproved
                ? "Ga naar Stap 7: Cursus BOKSA"
                : "Controleer & Goedkeuren voor Stap 7"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteConfirmItem)}
        title="Cursus Verwijderen"
        message={`Weet je zeker dat je de cursus "${deleteConfirmItem?.titel}" wilt verwijderen?`}
        confirmText="Ja, verwijder cursus"
        cancelText="Annuleren"
        isDestructive={true}
        onConfirm={executeDelete}
        onClose={() => setDeleteConfirmItem(null)}
      />

      <Step6RegenerateModal
        isOpen={isRegenerateModalOpen}
        onClose={() => setIsRegenerateModalOpen(false)}
        activeYear={activeYear}
        totalEC={dossier.beroepsprofiel?.totaalEC || 240}
        onRegenerate={handleRegenerateExecute}
        isLoading={isRegenerating}
      />
    </div>
  );
};
