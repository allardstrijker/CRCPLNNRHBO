import React, { useState, useMemo } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { WeekPlanningItem, Lesopbouw, LesActiviteit } from "../../types";
import {
  getRequiredWeeksForModule,
  generateSmartWeekSchedule,
  generateSmartLessonPlan,
  generateSmartLessonActivities,
} from "../../utils/curriculumStep6and7";
import {
  getCourseNumber,
  formatCursusCode,
  formatWeekCode,
  formatLeeractiviteitCode,
  formatToetsCode,
} from "../../utils/codeNumbering";
import {
  CheckCircle2,
  ShieldCheck,
  Award,
  Sparkles,
  BookOpen,
  FileText,
  Clock,
  RefreshCw,
  Edit2,
  Copy,
  Check,
  Layers,
  Info,
  Calendar,
  UserCheck,
  Users,
  Target,
  ChevronRight,
  Package,
  RotateCcw,
  Filter,
  CheckSquare,
  Zap,
  Download,
} from "lucide-react";
import {
  downloadLesactiviteitenWord,
  downloadAllLesactiviteitenWord,
} from "../../utils/dossierReadableExport";

interface Step7LeeractiviteitenProps {
  onOpenCoverageModal: () => void;
}

export const Step7Leeractiviteiten: React.FC<Step7LeeractiviteitenProps> = ({
  onOpenCoverageModal,
}) => {
  const {
    dossier,
    updateModuleDetail,
    stepStatuses,
    approveStep,
    resetStep,
    openPromptModalForStep,
  } = useCurriculum();

  const status = stepStatuses[10];
  const allModules = (dossier.leerjaren || []).flatMap((y) => y.modules || []);

  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    allModules[0]?.id || ""
  );

  const activeModule = allModules.find((m) => m.id === selectedModuleId) || allModules[0];
  const cNum = useMemo(() => (activeModule ? getCourseNumber(activeModule) : 1), [activeModule]);
  const rawWeeks = activeModule?.weekplanning10Weken || [];
  const weeks = useMemo(() => {
    return [...rawWeeks].sort((a, b) => a.week - b.week);
  }, [rawWeeks]);

  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(1);
  const activeWeek = weeks.find((w) => w.week === selectedWeekNum) || weeks[0];

  // Notice & notification state
  const [notice, setNotice] = useState<{ type: "success" | "info" | "error"; msg: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const showNotice = (type: "success" | "info" | "error", msg: string) => {
    setNotice({ type, msg });
    setTimeout(() => setNotice(null), 5000);
  };

  // Active view tab & filter for activities
  const [viewTab, setViewTab] = useState<"activiteiten" | "tijdlijn">("activiteiten");
  const [activityFilter, setActivityFilter] = useState<
    "alle" | "formatief" | "summatief" | "kennis" | "vaardigheid" | "houding"
  >("alle");

  // Editing lesson plan
  const [isEditingLesson, setIsEditingLesson] = useState(false);
  const [lessonForm, setLessonForm] = useState<{
    titel: string;
    werkvormTitel: string;
    activerendPrincipe: string;
    fase1Activatie: string;
    fase2Instructie: string;
    fase3Verwerking: string;
    fase4Formatief: string;
    fase5Vooruitblik: string;
    docentRol: string;
    studentRol: string;
    formatieveMeetlat: string;
    benodigdeMaterialen: string;
    toetsType: "Geen" | "Formatief" | "Summatief";
    toetsOmschrijving: string;
    gekoppeldePrestatieIndicatoren: string[];
    boksaKennis: string;
    boksaVaardigheden: string;
    boksaHouding: string;
  }>({
    titel: "",
    werkvormTitel: "",
    activerendPrincipe: "",
    fase1Activatie: "",
    fase2Instructie: "",
    fase3Verwerking: "",
    fase4Formatief: "",
    fase5Vooruitblik: "",
    docentRol: "",
    studentRol: "",
    formatieveMeetlat: "",
    benodigdeMaterialen: "",
    toetsType: "Geen",
    toetsOmschrijving: "",
    gekoppeldePrestatieIndicatoren: [],
    boksaKennis: "",
    boksaVaardigheden: "",
    boksaHouding: "",
  });

  // Start editing lesson plan for current week
  const startEditLesson = (w: WeekPlanningItem) => {
    const l = w.lesopbouw || generateSmartLessonPlan(w, activeModule);
    setLessonForm({
      titel: l.titel || `Lesontwerp Week ${w.week}: ${w.thema}`,
      werkvormTitel: l.werkvormTitel || "Casusmethode & Activerend Werkcollege",
      activerendPrincipe: l.activerendPrincipe || "Sociaal-constructivistisch leren",
      fase1Activatie: l.fasen?.fase1Activatie || "",
      fase2Instructie: l.fasen?.fase2Instructie || "",
      fase3Verwerking: l.fasen?.fase3Verwerking || "",
      fase4Formatief: l.fasen?.fase4Formatief || "",
      fase5Vooruitblik: l.fasen?.fase5Vooruitblik || "",
      docentRol: l.docentRol || "Didactisch coach en inhoudelijk expert",
      studentRol: l.studentRol || "Actieve onderzoeker en peer-reviewer",
      formatieveMeetlat: l.formatieveMeetlat || w.toetsOmschrijving || "",
      benodigdeMaterialen: l.benodigdeMaterialen?.join("; ") || "",
      toetsType: (w.toetsType || l.toetsType || "Geen") as "Geen" | "Formatief" | "Summatief",
      toetsOmschrijving: w.toetsOmschrijving || l.toetsOmschrijving || "",
      gekoppeldePrestatieIndicatoren:
        w.gekoppeldePrestatieIndicatoren ||
        l.gekoppeldePrestatieIndicatoren ||
        (activeModule.leerprestaties?.[0]?.code ? [activeModule.leerprestaties[0].code] : []),
      boksaKennis: (w.gekoppeldeBoksa?.kennis || l.gekoppeldeBoksa?.kennis || []).join("; "),
      boksaVaardigheden: (w.gekoppeldeBoksa?.vaardigheden || l.gekoppeldeBoksa?.vaardigheden || []).join("; "),
      boksaHouding: (w.gekoppeldeBoksa?.houding || l.gekoppeldeBoksa?.houding || []).join("; "),
    });
    setIsEditingLesson(true);
  };

  // Save lesson plan
  const handleSaveLesson = () => {
    if (!activeModule || !activeWeek) return;

    const parsedKennis = lessonForm.boksaKennis.split(";").map((s) => s.trim()).filter(Boolean);
    const parsedVaardigheden = lessonForm.boksaVaardigheden.split(";").map((s) => s.trim()).filter(Boolean);
    const parsedHouding = lessonForm.boksaHouding.split(";").map((s) => s.trim()).filter(Boolean);

    const generatedActivities = generateSmartLessonActivities(
      {
        week: activeWeek.week,
        toetsType: lessonForm.toetsType,
        gekoppeldePrestatieIndicatoren: lessonForm.gekoppeldePrestatieIndicatoren,
        gekoppeldeBoksa: {
          kennis: parsedKennis,
          vaardigheden: parsedVaardigheden,
          houding: parsedHouding,
        },
      },
      activeModule
    );

    const updatedLesopbouw: Lesopbouw = {
      titel: lessonForm.titel,
      duurMinuten: 180,
      werkvormTitel: lessonForm.werkvormTitel,
      activerendPrincipe: lessonForm.activerendPrincipe,
      fasen: {
        fase1Activatie: lessonForm.fase1Activatie,
        fase2Instructie: lessonForm.fase2Instructie,
        fase3Verwerking: lessonForm.fase3Verwerking,
        fase4Formatief: lessonForm.fase4Formatief,
        fase5Vooruitblik: lessonForm.fase5Vooruitblik,
      },
      docentRol: lessonForm.docentRol,
      studentRol: lessonForm.studentRol,
      formatieveMeetlat: lessonForm.formatieveMeetlat,
      benodigdeMaterialen: lessonForm.benodigdeMaterialen
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean),
      toetsType: lessonForm.toetsType,
      toetsOmschrijving: lessonForm.toetsOmschrijving,
      gekoppeldePrestatieIndicatoren: lessonForm.gekoppeldePrestatieIndicatoren,
      gekoppeldeBoksa: {
        kennis: parsedKennis,
        vaardigheden: parsedVaardigheden,
        houding: parsedHouding,
      },
      activiteiten: generatedActivities,
    };

    const updatedWeeks = (activeModule.weekplanning10Weken || []).map((w) => {
      if (w.week === activeWeek.week) {
        return {
          ...w,
          toetsType: lessonForm.toetsType,
          toetsOmschrijving: lessonForm.toetsOmschrijving,
          gekoppeldePrestatieIndicatoren: lessonForm.gekoppeldePrestatieIndicatoren,
          gekoppeldeBoksa: {
            kennis: parsedKennis,
            vaardigheden: parsedVaardigheden,
            houding: parsedHouding,
          },
          lesopbouw: updatedLesopbouw,
          leeractiviteiten: generatedActivities.map((act) => {
            const badge = act.toetsType === "Summatief"
              ? `[${act.toetsCode || "Toets"} • Summatief]`
              : act.toetsType === "Formatief"
              ? `[${act.toetsCode || "Toets"} • Formatief]`
              : `[${act.code || "LA"} • ${act.fase}]`;
            const boksaTag = act.gekoppeldeBoksaType ? `(BOKSA ${act.gekoppeldeBoksaType})` : "";
            return `${badge} ${act.werkvorm}: ${act.titel} ${boksaTag}`.trim();
          }),
        };
      }
      return w;
    });

    updateModuleDetail(activeModule.id, { weekplanning10Weken: updatedWeeks });
    setIsEditingLesson(false);
    showNotice(
      "success",
      `Lesopbouw en ${generatedActivities.length} gekoppelde lesactiviteiten voor Week ${activeWeek.week} succesvol opgeslagen!`
    );
  };

  // Generate / Regenerate lessons for active module
  const handleGenerateLessons = (forceRegenerate: boolean = true) => {
    if (!activeModule) return;

    let currentWeeks = activeModule.weekplanning10Weken || [];
    if (currentWeeks.length === 0) {
      currentWeeks = generateSmartWeekSchedule(activeModule, dossier.beroepsprofiel?.beschrijving);
    } else {
      currentWeeks = currentWeeks.map((w) => ({
        ...w,
        lesopbouw: generateSmartLessonPlan(w, activeModule),
      }));
    }

    updateModuleDetail(activeModule.id, { weekplanning10Weken: currentWeeks });
    showNotice(
      "success",
      `Wekelijkse lesopbouw (${currentWeeks.length} lessen) succesvol opnieuw gegenereerd voor ${activeModule.code}!`
    );
  };

  // Bulk generate for all modules
  const handleBulkGenerateLessons = (forceAll: boolean = true) => {
    let count = 0;
    for (const mod of allModules) {
      let modWeeks = mod.weekplanning10Weken || [];
      if (modWeeks.length === 0) {
        modWeeks = generateSmartWeekSchedule(mod, dossier.beroepsprofiel?.beschrijving);
      } else {
        modWeeks = modWeeks.map((w) => ({
          ...w,
          lesopbouw: forceAll ? generateSmartLessonPlan(w, mod) : (w.lesopbouw || generateSmartLessonPlan(w, mod)),
        }));
      }
      updateModuleDetail(mod.id, { weekplanning10Weken: modWeeks });
      count++;
    }
    showNotice("success", `Voor alle ${count} cursussen is de wekelijkse lesopbouw opnieuw gegenereerd!`);
  };

  // Copy lesson brief as formatted Markdown
  const handleCopyLessonBrief = () => {
    if (!activeWeek) return;
    const l = activeWeek.lesopbouw || generateSmartLessonPlan(activeWeek, activeModule);
    const acts = l.activiteiten && l.activiteiten.length > 0 ? l.activiteiten : generateSmartLessonActivities(activeWeek, activeModule);

    const text = `# Lesontwerp Week ${activeWeek.week}: ${activeWeek.thema}
Cursus: ${activeModule.code} - ${activeModule.titel} (${activeModule.ec} EC)
Duur: ${l.duurMinuten || 180} minuten
Didactische werkvorm: ${l.werkvormTitel || "Activerend Werkcollege"}
Activerend principe: ${l.activerendPrincipe || "Constructivistisch leren"}
Toetsing: ${activeWeek.toetsType || l.toetsType || "Geen"} (${l.toetsOmschrijving || l.formatieveMeetlat || activeWeek.toetsOmschrijving || "-"})
Prestatie-indicatoren: ${l.gekoppeldePrestatieIndicatoren?.join(", ") || activeWeek.gekoppeldePrestatieIndicatoren?.join(", ") || "-"}
BOKSA Kennis: ${l.gekoppeldeBoksa?.kennis?.join("; ") || "-"}
BOKSA Vaardigheden: ${l.gekoppeldeBoksa?.vaardigheden?.join("; ") || "-"}
BOKSA Houding: ${l.gekoppeldeBoksa?.houding?.join("; ") || "-"}

## Gekoppelde Lesactiviteiten & Toetsing
${acts.map((a, i) => `${i + 1}. [${a.toetsType === "Summatief" ? "SUMMATIEF" : a.toetsType === "Formatief" ? "FORMATIEF" : "LEERACTIVITEIT"}] (${a.duurMinuten}m) ${a.werkvorm}: ${a.titel}\n   - Fase: ${a.fase}\n   - PI: ${a.gekoppeldePrestatieIndicator || "-"}\n   - BOKSA (${a.gekoppeldeBoksaType}): ${a.gekoppeldBoksaItem || "-"}\n   - Beschrijving: ${a.beschrijving}\n   - Docentrol: ${a.docentRol}\n   - Studentrol: ${a.studentRol}`).join("\n\n")}

## 5-Fasen Lesopbouw
- Fase 1 (Activatie & Voorkennis): ${l.fasen?.fase1Activatie}
- Fase 2 (Didactische Kern & Kennisoverdracht): ${l.fasen?.fase2Instructie}
- Fase 3 (Beroepsgerichte Werkvorm & Oefening): ${l.fasen?.fase3Verwerking}
- Fase 4 (Formatieve Check & Synthese): ${l.fasen?.fase4Formatief}
- Fase 5 (Transfer & Zelfstudie-opdracht): ${l.fasen?.fase5Vooruitblik}

## Rollen & Materiaal
- Rol Docent: ${l.docentRol}
- Rol Student: ${l.studentRol}
- Materialen: ${l.benodigdeMaterialen?.join(", ") || "-"}`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
    showNotice("success", `Uitgebreide lesbrief voor Week ${activeWeek.week} gekopieerd naar klembord!`);
  };

  // Active lesson plan object
  const currentLesson: Lesopbouw | null = useMemo(() => {
    if (!activeWeek || !activeModule) return null;
    const l = activeWeek.lesopbouw || generateSmartLessonPlan(activeWeek, activeModule);
    const acts =
      l.activiteiten && l.activiteiten.length > 0
        ? l.activiteiten
        : generateSmartLessonActivities(activeWeek, activeModule);

    return {
      ...l,
      activiteiten: acts,
      toetsType: l.toetsType || activeWeek.toetsType || "Geen",
      toetsOmschrijving: l.toetsOmschrijving || activeWeek.toetsOmschrijving || "",
      gekoppeldePrestatieIndicatoren:
        l.gekoppeldePrestatieIndicatoren || activeWeek.gekoppeldePrestatieIndicatoren || [],
      gekoppeldeBoksa: l.gekoppeldeBoksa || activeWeek.gekoppeldeBoksa || {
        kennis: [],
        vaardigheden: [],
        houding: [],
      },
    };
  }, [activeWeek, activeModule]);

  // Dedicated smart proposal for active week and module
  const smartProposal: Lesopbouw | null = useMemo(() => {
    if (!activeWeek || !activeModule) return null;
    return generateSmartLessonPlan(activeWeek, activeModule);
  }, [activeWeek, activeModule]);

  // Reset single week to smart lesson plan
  const handleResetSingleWeek = () => {
    if (!activeModule || !activeWeek) return;
    const freshLesson = generateSmartLessonPlan(activeWeek, activeModule);
    const updatedWeeks = (activeModule.weekplanning10Weken || []).map((w) => {
      if (w.week === activeWeek.week) {
        return {
          ...w,
          toetsType: freshLesson.toetsType || w.toetsType,
          toetsOmschrijving: freshLesson.toetsOmschrijving || w.toetsOmschrijving,
          gekoppeldePrestatieIndicatoren: freshLesson.gekoppeldePrestatieIndicatoren || w.gekoppeldePrestatieIndicatoren,
          gekoppeldeBoksa: freshLesson.gekoppeldeBoksa || w.gekoppeldeBoksa,
          lesopbouw: freshLesson,
          leeractiviteiten: (freshLesson.activiteiten || []).map((act) => {
            const badge = act.toetsType === "Summatief"
              ? "[Summatieve Toets]"
              : act.toetsType === "Formatief"
              ? "[Formatieve Toets]"
              : `[Leeractiviteit - ${act.fase}]`;
            const boksaTag = act.gekoppeldeBoksaType ? `(BOKSA ${act.gekoppeldeBoksaType})` : "";
            return `${badge} ${act.werkvorm}: ${act.titel} ${boksaTag}`.trim();
          }),
        };
      }
      return w;
    });
    updateModuleDetail(activeModule.id, { weekplanning10Weken: updatedWeeks });
    showNotice("success", `Lesontwerp voor Week ${activeWeek.week} hersteld naar het didactische voorstel!`);
  };

  // Overwrite entire lessonForm with smartProposal
  const applySmartProposalToForm = () => {
    if (!smartProposal) return;
    setLessonForm({
      titel: smartProposal.titel || `Les Week ${activeWeek.week}`,
      werkvormTitel: smartProposal.werkvormTitel || "Activerend Werkcollege",
      activerendPrincipe: smartProposal.activerendPrincipe || "Sociaal-constructivisme & feedback",
      fase1Activatie: smartProposal.fasen.fase1Activatie,
      fase2Instructie: smartProposal.fasen.fase2Instructie,
      fase3Verwerking: smartProposal.fasen.fase3Verwerking,
      fase4Formatief: smartProposal.fasen.fase4Formatief,
      fase5Vooruitblik: smartProposal.fasen.fase5Vooruitblik,
      docentRol: smartProposal.docentRol,
      studentRol: smartProposal.studentRol,
      formatieveMeetlat: smartProposal.formatieveMeetlat,
      benodigdeMaterialen: smartProposal.benodigdeMaterialen.join("; "),
      toetsType: smartProposal.toetsType || activeWeek.toetsType || "Geen",
      toetsOmschrijving: smartProposal.toetsOmschrijving || activeWeek.toetsOmschrijving || "",
      gekoppeldePrestatieIndicatoren:
        smartProposal.gekoppeldePrestatieIndicatoren || activeWeek.gekoppeldePrestatieIndicatoren || [],
      boksaKennis: (smartProposal.gekoppeldeBoksa?.kennis || activeWeek.gekoppeldeBoksa?.kennis || []).join("; "),
      boksaVaardigheden: (
        smartProposal.gekoppeldeBoksa?.vaardigheden ||
        activeWeek.gekoppeldeBoksa?.vaardigheden ||
        []
      ).join("; "),
      boksaHouding: (smartProposal.gekoppeldeBoksa?.houding || activeWeek.gekoppeldeBoksa?.houding || []).join("; "),
    });
    showNotice("info", "Volledig didactisch lesvoorstel inclusief BOKSA en toetsvorm overgenomen in het formulier!");
  };

  return (
    <div id="step-7-leeractiviteiten-container" className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Notice */}
      {notice && (
        <div
          id="alert-step7-notification"
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between shadow-xs ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : notice.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-900"
              : "bg-blue-50 border-blue-200 text-blue-900"
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice.msg}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="text-stone-400 hover:text-stone-700">
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1 flex items-center gap-1.5">
            <Calendar className="w-4 h-4" />
            <span>Stap 10: Lesactiviteiten &amp; Didactische Lesopbouw per Week</span>
          </div>
          <h1 className="text-xl font-bold text-stone-900">
            Wekelijkse Lesstructuur &amp; Didactische Fasering
          </h1>
          <p className="text-xs text-stone-600 mt-1 max-w-2xl">
            Hoe ziet een les er per week uit? Elke bijeenkomst is gestructureerd in een 5-fasen didactisch model: van voorkennis activatie, theorieoverdracht (BOKSA Kennis) en actieve beroepstaak (BOKSA Vaardigheden) tot formatieve evaluatie en transfer naar de zelfstudie.
          </p>
        </div>

        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-start gap-2.5 max-w-md shadow-2xs">
          <Award className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <strong className="block text-emerald-900">HBO Lesontwerp Model (180 min)</strong>
            <span className="text-emerald-800 text-[11px] leading-tight block">
              Activatie (15-20m) ➔ Kennisinstructie (30-45m) ➔ Beroepstaak (60-90m) ➔ Formatieve Check (20-30m) ➔ Transfer (10-15m).
            </span>
          </div>
        </div>
      </div>

      {/* Course Selection Tabs */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-stone-700">
          Selecteer Cursus ({allModules.length} cursussen):
        </label>
        <div className="flex border-b border-stone-200 overflow-x-auto gap-2 pb-1">
          {allModules.map((m) => {
            const isSelected = m.id === selectedModuleId;
            const curW = m.weekplanning10Weken?.length || 0;
            return (
              <button
                key={m.id}
                id={`btn-select-module-step7-${m.id}`}
                type="button"
                onClick={() => {
                  setSelectedModuleId(m.id);
                  setSelectedWeekNum(1);
                  setIsEditingLesson(false);
                }}
                className={`pb-2.5 px-3 text-xs font-bold whitespace-nowrap border-b-2 transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? "border-emerald-700 text-emerald-900 bg-emerald-50/50 rounded-t-lg"
                    : "border-transparent text-stone-600 hover:text-stone-900 hover:border-stone-300"
                }`}
              >
                <span>{m.code || formatCursusCode(getCourseNumber(m))}: {m.titel}</span>
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-stone-200/80 text-stone-700 font-semibold">
                  {m.ec} EC
                </span>
                <span className="text-[11px] text-stone-500 font-normal">
                  ({curW} wk)
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeModule && (
        <div className="space-y-6">
          {/* Active Course Toolbar */}
          <div className="p-4 bg-white rounded-2xl border border-stone-200 shadow-sm space-y-3.5">
            {/* Actiebalk duidelijk bovenin het lesonderdeel */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  id="btn-regenerate-lessons-step7"
                  type="button"
                  onClick={() => handleGenerateLessons(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] text-white hover:bg-[#B91A10] shadow-xs transition-colors cursor-pointer"
                  title="Genereer of herstel de wekelijkse lesopbouw voor deze cursus"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{weeks.some((w) => w.lesopbouw) ? "Opnieuw Genereren (Deze Cursus)" : "AI Genereer Wekelijkse Lesopbouw"}</span>
                </button>

                <button
                  id="btn-bulk-lessons-step7"
                  type="button"
                  onClick={() => handleBulkGenerateLessons(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-[#B91A10] text-white hover:bg-[#99150C] shadow-2xs transition-colors cursor-pointer"
                  title="Genereer de wekelijkse lesopbouw voor alle cursussen in het programma"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Alle Cursussen Opnieuw Genereren</span>
                </button>

                <button
                  id="btn-reset-step7-action"
                  type="button"
                  onClick={() => resetStep(10)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-rose-200 bg-rose-50/60 text-rose-800 hover:bg-rose-100 shadow-2xs transition-colors cursor-pointer"
                  title="Herstart Stap 10 en genereer de activerende 5-fasen lesopbouw opnieuw voor alle lessen"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  <span>Stap 10 Herstarten</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  id="btn-export-lesactiviteiten-single"
                  type="button"
                  onClick={() => {
                    const fileName = downloadLesactiviteitenWord(activeModule, dossier);
                    showNotice("success", `Word-document gedownload: ${fileName}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 shadow-2xs transition-colors cursor-pointer"
                  title={`Exporteer alle lesactiviteiten van ${activeModule.code} integraal als Word-document (.doc)`}
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Exporteer Lesactiviteiten {activeModule.code} (.doc)</span>
                </button>

                <button
                  id="btn-export-lesactiviteiten-all"
                  type="button"
                  onClick={() => {
                    const fileName = downloadAllLesactiviteitenWord(dossier);
                    showNotice("success", `Word-document gedownload: ${fileName}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 shadow-2xs transition-colors cursor-pointer"
                  title="Exporteer lesactiviteiten van alle cursussen integraal als Word-document (.doc)"
                >
                  <Download className="w-3.5 h-3.5 text-stone-600" />
                  <span>Alle Lesactiviteiten (.doc)</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5 min-w-0">
              <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-stone-900 text-white shrink-0">
                {activeModule.code || formatCursusCode(cNum)}
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-stone-900">
                  {activeModule.titel} ({activeModule.ec} EC)
                </h3>
                <p className="text-xs text-stone-500">
                  Totaal {weeks.length} geplande bijeenkomsten • Toetsing: {activeModule.toetsing?.vorm || "Beroepsproduct & CGI"}
                </p>
              </div>
            </div>
          </div>

          {/* Week Selector Ribbon */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-stone-700">
                Kies een week / bijeenkomst om het lesontwerp te bekijken:
              </label>
              <span className="text-xs text-stone-500">
                Week {selectedWeekNum} van {weeks.length || 10}
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {weeks.map((w) => {
                const isSelected = w.week === selectedWeekNum;
                const isFormative = w.toetsType === "Formatief";
                const isSummative = w.toetsType === "Summatief";

                return (
                  <button
                    key={w.week}
                    id={`btn-week-tab-${w.week}`}
                    type="button"
                    onClick={() => {
                      setSelectedWeekNum(w.week);
                      setIsEditingLesson(false);
                    }}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border flex flex-col items-center gap-0.5 ${
                      isSelected
                        ? "bg-stone-900 text-white border-stone-900 shadow-sm ring-2 ring-stone-900/10"
                        : isSummative
                        ? "bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100"
                        : isFormative
                        ? "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100"
                        : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                    }`}
                  >
                    <span className="text-[11px] font-mono font-bold">{w.weekCode || formatWeekCode(cNum, w.week)}</span>
                    <span className={`text-[9px] uppercase px-1 rounded ${
                      isSelected
                        ? "bg-white/20 text-white"
                        : isSummative
                        ? "bg-rose-200 text-rose-900 font-bold"
                        : isFormative
                        ? "bg-amber-200 text-amber-900 font-bold"
                        : "text-stone-400"
                    }`}>
                      {isSummative ? "Summatief" : isFormative ? "Formatief" : "Les"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Week Lesson Card */}
          {activeWeek && currentLesson && (
            <div className="p-6 bg-white rounded-2xl border border-stone-200 shadow-sm space-y-6">
              {/* Header of Active Lesson */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-stone-200">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-stone-900 text-white text-xs font-mono font-bold flex items-center justify-center">
                      {activeWeek.weekCode || formatWeekCode(cNum, activeWeek.week)}
                    </span>
                    <h2 className="text-base font-bold text-stone-900">
                      {currentLesson.titel || `Lesontwerp ${activeWeek.weekCode || formatWeekCode(cNum, activeWeek.week)}: ${activeWeek.thema}`}
                    </h2>
                    {activeWeek.toetsType === "Summatief" ? (
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                        🎯 Summatief Assessment
                      </span>
                    ) : activeWeek.toetsType === "Formatief" ? (
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                        📝 Formatieve Toetsing / Feedback
                      </span>
                    ) : (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">
                        Reguliere Bijeenkomst
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 pt-1">
                    <span>
                      <strong>Hoofdwerkvorm:</strong> {currentLesson.werkvormTitel}
                    </span>
                    <span>•</span>
                    <span>
                      <strong>Activerend principe:</strong> {currentLesson.activerendPrincipe}
                    </span>
                    <span>•</span>
                    <span>
                      <strong>Duur:</strong> {currentLesson.duurMinuten || 180} minuten (contacttijd)
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetSingleWeek}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#D91E0F] text-white hover:bg-[#B91A10] shadow-2xs transition-colors cursor-pointer"
                    title="Herstel deze specifieke week naar het slimme HBO lesvoorstel"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Herstel Lesvoorstel</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLessonBrief}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 shadow-2xs transition-colors cursor-pointer"
                    title="Kopieer de volledige lesbrief naar het klembord"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-stone-500" />}
                    <span>{copied ? "Gekopieerd!" : "Kopieer Lesbrief"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => (isEditingLesson ? setIsEditingLesson(false) : startEditLesson(activeWeek))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-xs transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>{isEditingLesson ? "Annuleren" : "Les Bewerken"}</span>
                  </button>
                </div>
              </div>

              {/* Editing Mode */}
              {isEditingLesson ? (
                <div className="space-y-4 bg-stone-50/60 p-5 rounded-xl border border-stone-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900">
                        Lesontwerp Bewerken voor Week {activeWeek.week}
                      </h3>
                      <p className="text-xs text-stone-500">
                        Thema: {activeWeek.thema} • Klik op de suggestie-chips om didactische voorstellen direct over te nemen.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={applySmartProposalToForm}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#D91E0F] text-white hover:bg-[#B91A10] shadow-xs transition-colors cursor-pointer"
                      title="Neem het complete berekende HBO lesvoorstel over voor alle 5 fasen en rollen"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Volledig HBO Voorstel Toepassen</span>
                    </button>
                  </div>

                  {/* Title and Didactic Method with Proposal Chips */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-stone-800">Lestitel</label>
                      <input
                        type="text"
                        value={lessonForm.titel}
                        onChange={(e) => setLessonForm({ ...lessonForm, titel: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                      />
                      {smartProposal?.titel && (
                        <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                          <span className="text-stone-400">Voorstel:</span>
                          <button
                            type="button"
                            onClick={() => setLessonForm({ ...lessonForm, titel: smartProposal.titel })}
                            className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 font-medium"
                          >
                            {smartProposal.titel}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-stone-800">Hoofdwerkvorm</label>
                      <input
                        type="text"
                        value={lessonForm.werkvormTitel}
                        onChange={(e) => setLessonForm({ ...lessonForm, werkvormTitel: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                      />
                      <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                        <span className="text-stone-400">Suggesties:</span>
                        {[
                          smartProposal?.werkvormTitel,
                          "Workshop Casusanalyse & Praktijkdilemma's",
                          "Pecha Kucha & Plenaire Pitches",
                          "Fishbowl Debat & Dialoog",
                          "Peer-review Feedback Sprint",
                          "Beroepstaak Sprint & Hands-on Lab",
                          "CGI Verdediging & Formatief Assessment",
                        ]
                          .filter(Boolean)
                          .filter((v, idx, arr) => arr.indexOf(v) === idx)
                          .slice(0, 4)
                          .map((wv, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setLessonForm({ ...lessonForm, werkvormTitel: wv! })}
                              className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900 transition-colors"
                            >
                              {wv}
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>

                  {/* Activating Principle with Chips */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-stone-800">Activerend Didactisch Principe</label>
                    <input
                      type="text"
                      value={lessonForm.activerendPrincipe}
                      onChange={(e) => setLessonForm({ ...lessonForm, activerendPrincipe: e.target.value })}
                      className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                    />
                    <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                      <span className="text-stone-400">Suggesties:</span>
                      {[
                        smartProposal?.activerendPrincipe,
                        "Sociaal-constructivisme & Coöperatief leren",
                        "Formatief handelen & continue feedforward",
                        "Directe instructie & expert-modeling",
                        "Scaffolding & transfer naar beroepspraktijk",
                        "Ervaringsgericht leren & cyclische reflectie",
                      ]
                        .filter(Boolean)
                        .filter((v, idx, arr) => arr.indexOf(v) === idx)
                        .slice(0, 4)
                        .map((ap, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setLessonForm({ ...lessonForm, activerendPrincipe: ap! })}
                            className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900 transition-colors"
                          >
                            {ap}
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Toetsing & Assessment Indeling (Formatief vs Summatief) */}
                  <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-stone-900 flex items-center gap-1.5">
                        <Target className="w-4 h-4 text-emerald-700" />
                        <span>Toetsing & Assessment Indeling in deze Lesweek</span>
                      </label>
                      <span className="text-[11px] text-stone-500">
                        Bepaalt hoe de activiteiten worden gecategoriseerd (Formatief / Summatief / Regulier)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        {
                          type: "Geen" as const,
                          label: "Geen Toetsmoment",
                          desc: "Reguliere bijeenkomst, formatieve verwerking",
                          badgeColor: "border-stone-300 bg-stone-50 text-stone-800",
                        },
                        {
                          type: "Formatief" as const,
                          label: "Formatieve Toets / Review",
                          desc: "Tussentijdse feedback, peer-review of diagnostische check",
                          badgeColor: "border-amber-300 bg-amber-50 text-amber-900",
                        },
                        {
                          type: "Summatief" as const,
                          label: "Summatief Assessment",
                          desc: "Eindtoetsing, CGI verdediging of formeel examenmoment",
                          badgeColor: "border-rose-300 bg-rose-50 text-rose-900",
                        },
                      ].map((item) => {
                        const isSelected = lessonForm.toetsType === item.type;
                        return (
                          <button
                            key={item.type}
                            type="button"
                            onClick={() => setLessonForm({ ...lessonForm, toetsType: item.type })}
                            className={`p-2.5 rounded-lg border text-left transition-all ${
                              isSelected
                                ? `ring-2 ring-emerald-600 font-bold ${item.badgeColor}`
                                : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                            }`}
                          >
                            <div className="text-xs font-bold">{item.label}</div>
                            <div className="text-[11px] text-stone-500 font-normal mt-0.5">{item.desc}</div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-1 pt-1">
                      <label className="block text-xs font-bold text-stone-800">
                        Toetsomschrijving / Formatieve Meetlat
                      </label>
                      <input
                        type="text"
                        value={lessonForm.toetsOmschrijving}
                        onChange={(e) => setLessonForm({ ...lessonForm, toetsOmschrijving: e.target.value })}
                        placeholder="Bijv. Rubric-gebaseerde peer feedback op tussenproduct..."
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                      />
                      <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                        <span className="text-stone-400">Suggesties:</span>
                        {[
                          smartProposal?.toetsOmschrijving,
                          "Formatieve docent- en peerfeedback aan de hand van rubrics",
                          "CGI Mondelinge Verdediging & Beroepsproduct",
                          "Casustoetsing met criteria checklist en feedforward",
                        ]
                          .filter(Boolean)
                          .filter((v, idx, arr) => arr.indexOf(v) === idx)
                          .slice(0, 3)
                          .map((to, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setLessonForm({ ...lessonForm, toetsOmschrijving: to! })}
                              className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200 hover:bg-emerald-50 hover:text-emerald-900"
                            >
                              {to}
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>

                  {/* Prestatie-indicatoren Koppeling */}
                  <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-2.5">
                    <label className="block text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <Target className="w-4 h-4 text-emerald-700" />
                      <span>Gekoppelde Prestatie-indicator(en) uit Cursus</span>
                    </label>
                    <p className="text-xs text-stone-500">
                      Selecteer welke prestatie-indicatoren van {activeModule.code} centraal staan in deze les:
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(activeModule.leerprestaties || []).map((pi) => {
                        const piCode = pi.code || pi.id || "PI";
                        const isChecked = lessonForm.gekoppeldePrestatieIndicatoren.includes(piCode);
                        return (
                          <button
                            key={pi.id || piCode}
                            type="button"
                            onClick={() => {
                              const exists = lessonForm.gekoppeldePrestatieIndicatoren.includes(piCode);
                              const updated = exists
                                ? lessonForm.gekoppeldePrestatieIndicatoren.filter((c) => c !== piCode)
                                : [...lessonForm.gekoppeldePrestatieIndicatoren, piCode];
                              setLessonForm({ ...lessonForm, gekoppeldePrestatieIndicatoren: updated });
                            }}
                            className={`p-2.5 rounded-lg border text-left flex items-start gap-2.5 transition-all ${
                              isChecked
                                ? "bg-emerald-50/80 border-emerald-300 ring-1 ring-emerald-500"
                                : "bg-stone-50/40 border-stone-200 hover:bg-stone-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              readOnly
                              className="mt-0.5 rounded text-emerald-700 focus:ring-emerald-500 pointer-events-none"
                            />
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 font-bold text-xs text-stone-900">
                                <span>{piCode}</span>
                                {pi.prestatieReferentie && (
                                  <span className="text-[10px] text-emerald-700 font-mono">
                                    ({pi.prestatieReferentie})
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-stone-600 line-clamp-2 leading-tight">
                                {pi.formulering || pi.beschrijving}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* BOKSA Koppeling (Kennis, Vaardigheden, Houding) */}
                  <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-3">
                    <label className="block text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-blue-700" />
                      <span>BOKSA Focus voor deze Lesweek (Kennis, Vaardigheden, Houding)</span>
                    </label>

                    <div className="space-y-2 text-xs">
                      {/* BOKSA Kennis */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-stone-800 flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 font-bold text-[10px]">
                              Kennis (K)
                            </span>
                            <span>Theoretisch kader & BOKSA Kennis:</span>
                          </label>
                        </div>
                        <input
                          type="text"
                          value={lessonForm.boksaKennis}
                          onChange={(e) => setLessonForm({ ...lessonForm, boksaKennis: e.target.value })}
                          className="w-full text-xs p-2 rounded-lg border border-stone-300 bg-white"
                          placeholder="Bijv. Wet- en regelgeving, ontwerptheorie..."
                        />
                        <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                          <span className="text-stone-400">Suggesties uit cursus:</span>
                          {(activeModule.cursusBoksa?.knowledge || activeModule.boksa?.knowledge || [])
                            .slice(0, 3)
                            .map((k, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setLessonForm({ ...lessonForm, boksaKennis: k })}
                                className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 line-clamp-1 max-w-xs"
                              >
                                {k}
                              </button>
                            ))}
                        </div>
                      </div>

                      {/* BOKSA Vaardigheden */}
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-stone-800 flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold text-[10px]">
                              Vaardigheid (V)
                            </span>
                            <span>Praktijktoepassing & BOKSA Vaardigheden:</span>
                          </label>
                        </div>
                        <input
                          type="text"
                          value={lessonForm.boksaVaardigheden}
                          onChange={(e) => setLessonForm({ ...lessonForm, boksaVaardigheden: e.target.value })}
                          className="w-full text-xs p-2 rounded-lg border border-stone-300 bg-white"
                          placeholder="Bijv. Casusanalyse opstellen, modelleren..."
                        />
                        <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                          <span className="text-stone-400">Suggesties uit cursus:</span>
                          {(activeModule.cursusBoksa?.skills || activeModule.boksa?.skills || [])
                            .slice(0, 3)
                            .map((s, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setLessonForm({ ...lessonForm, boksaVaardigheden: s })}
                                className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 line-clamp-1 max-w-xs"
                              >
                                {s}
                              </button>
                            ))}
                        </div>
                      </div>

                      {/* BOKSA Houding */}
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-stone-800 flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-stone-200 text-stone-800 font-bold text-[10px]">
                              Houding (H)
                            </span>
                            <span>Professionele Attitude & BOKSA Houding:</span>
                          </label>
                        </div>
                        <input
                          type="text"
                          value={lessonForm.boksaHouding}
                          onChange={(e) => setLessonForm({ ...lessonForm, boksaHouding: e.target.value })}
                          className="w-full text-xs p-2 rounded-lg border border-stone-300 bg-white"
                          placeholder="Bijv. Kritisch-reflectieve houding, ethisch besef..."
                        />
                        <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                          <span className="text-stone-400">Suggesties uit cursus:</span>
                          {(activeModule.cursusBoksa?.attitude || activeModule.boksa?.attitudes || [])
                            .slice(0, 3)
                            .map((a, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setLessonForm({ ...lessonForm, boksaHouding: a })}
                                className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200 hover:bg-stone-200 line-clamp-1 max-w-xs"
                              >
                                {a}
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 5 Fasen inputs with single-phase proposal takeover */}
                  <div className="space-y-3 pt-2">
                    <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-stone-800">
                          Fase 1: Activatie & Opening (15-20 min)
                        </label>
                        {smartProposal?.fasen?.fase1Activatie && (
                          <button
                            type="button"
                            onClick={() =>
                              setLessonForm({ ...lessonForm, fase1Activatie: smartProposal.fasen.fase1Activatie })
                            }
                            className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
                          >
                            Voorstel overnemen
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={lessonForm.fase1Activatie}
                        onChange={(e) => setLessonForm({ ...lessonForm, fase1Activatie: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-stone-50/40 focus:bg-white"
                      />
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-stone-800">
                          Fase 2: Didactische Kern & Kennisoverdracht (30-45 min)
                        </label>
                        {smartProposal?.fasen?.fase2Instructie && (
                          <button
                            type="button"
                            onClick={() =>
                              setLessonForm({ ...lessonForm, fase2Instructie: smartProposal.fasen.fase2Instructie })
                            }
                            className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
                          >
                            Voorstel overnemen
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={lessonForm.fase2Instructie}
                        onChange={(e) => setLessonForm({ ...lessonForm, fase2Instructie: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-stone-50/40 focus:bg-white"
                      />
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-stone-800">
                          Fase 3: Beroepsgerichte Werkvorm & Oefening (60-90 min)
                        </label>
                        {smartProposal?.fasen?.fase3Verwerking && (
                          <button
                            type="button"
                            onClick={() =>
                              setLessonForm({ ...lessonForm, fase3Verwerking: smartProposal.fasen.fase3Verwerking })
                            }
                            className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
                          >
                            Voorstel overnemen
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={lessonForm.fase3Verwerking}
                        onChange={(e) => setLessonForm({ ...lessonForm, fase3Verwerking: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-stone-50/40 focus:bg-white"
                      />
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-stone-800">
                          Fase 4: Formatieve Check & Synthese (20-30 min)
                        </label>
                        {smartProposal?.fasen?.fase4Formatief && (
                          <button
                            type="button"
                            onClick={() =>
                              setLessonForm({ ...lessonForm, fase4Formatief: smartProposal.fasen.fase4Formatief })
                            }
                            className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
                          >
                            Voorstel overnemen
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={lessonForm.fase4Formatief}
                        onChange={(e) => setLessonForm({ ...lessonForm, fase4Formatief: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-stone-50/40 focus:bg-white"
                      />
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-stone-800">
                          Fase 5: Transfer & Zelfstudie-opdracht (10-15 min)
                        </label>
                        {smartProposal?.fasen?.fase5Vooruitblik && (
                          <button
                            type="button"
                            onClick={() =>
                              setLessonForm({ ...lessonForm, fase5Vooruitblik: smartProposal.fasen.fase5Vooruitblik })
                            }
                            className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
                          >
                            Voorstel overnemen
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={lessonForm.fase5Vooruitblik}
                        onChange={(e) => setLessonForm({ ...lessonForm, fase5Vooruitblik: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-stone-50/40 focus:bg-white"
                      />
                    </div>
                  </div>

                  {/* Roles and Materials with Proposal Chips */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-stone-800">Rol Docent</label>
                      <input
                        type="text"
                        value={lessonForm.docentRol}
                        onChange={(e) => setLessonForm({ ...lessonForm, docentRol: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                      />
                      <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                        {[
                          smartProposal?.docentRol,
                          "Didactisch coach & procesbegeleider",
                          "Inhoudelijk expert & instructeur",
                          "Onafhankelijk examinator (CGI)",
                        ]
                          .filter(Boolean)
                          .filter((v, idx, arr) => arr.indexOf(v) === idx)
                          .slice(0, 3)
                          .map((r, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setLessonForm({ ...lessonForm, docentRol: r! })}
                              className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 border border-stone-200 hover:bg-emerald-50 hover:text-emerald-800"
                            >
                              {r}
                            </button>
                          ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-stone-800">Rol Student</label>
                      <input
                        type="text"
                        value={lessonForm.studentRol}
                        onChange={(e) => setLessonForm({ ...lessonForm, studentRol: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                      />
                      <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                        {[
                          smartProposal?.studentRol,
                          "Actieve onderzoeker & ontwerper",
                          "Kritische peer-reviewer",
                          "Zelfstandig kandidaat (CGI)",
                        ]
                          .filter(Boolean)
                          .filter((v, idx, arr) => arr.indexOf(v) === idx)
                          .slice(0, 3)
                          .map((r, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setLessonForm({ ...lessonForm, studentRol: r! })}
                              className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 border border-stone-200 hover:bg-emerald-50 hover:text-emerald-800"
                            >
                              {r}
                            </button>
                          ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-stone-800">Benodigde Materialen</label>
                      <input
                        type="text"
                        value={lessonForm.benodigdeMaterialen}
                        onChange={(e) => setLessonForm({ ...lessonForm, benodigdeMaterialen: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                        placeholder="Puntkomma-gescheiden..."
                      />
                      <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                        {[
                          "Casusdossier & praktijkrichtlijn",
                          "Toetsmatrijs & rubric",
                          "Miro collaborative whiteboard",
                          "Beroepssoftware & analysetools",
                        ].map((m, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              const current = lessonForm.benodigdeMaterialen
                                ? lessonForm.benodigdeMaterialen.split(";").map((s) => s.trim())
                                : [];
                              if (!current.includes(m)) {
                                setLessonForm({
                                  ...lessonForm,
                                  benodigdeMaterialen: [...current, m].join("; "),
                                });
                              }
                            }}
                            className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 border border-stone-200 hover:bg-emerald-50 hover:text-emerald-800"
                          >
                            + {m}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingLesson(false)}
                      className="px-4 py-2 text-xs text-stone-600 hover:text-stone-900"
                    >
                      Annuleren
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveLesson}
                      className="px-4 py-2 text-xs font-bold bg-stone-900 text-white rounded-lg shadow-xs hover:bg-stone-800"
                    >
                      Lesopbouw Opslaan
                    </button>
                  </div>
                </div>
              ) : (
                /* VIEW MODE: GEKOPPELDE LESACTIVITEITEN & 5-FASEN OVERZICHT */
                <div className="space-y-6">
                  {/* Top Alignment Summary: PI's, BOKSA & Toetsing */}
                  <div className="p-4 rounded-xl bg-gradient-to-r from-stone-50 via-emerald-50/20 to-blue-50/20 border border-stone-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/80 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Target className="w-4 h-4 text-emerald-700" />
                        <span className="text-xs font-bold text-stone-900 uppercase tracking-wider">
                          Curriculum-Koppeling & Toetsingsindeling Week {activeWeek.week}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 shadow-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Formatieve Leeractiviteiten verankerd in deze bijeenkomst</span>
                        </span>
                        {activeWeek.toetsType === "Summatief" ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200 shadow-2xs">
                            <Target className="w-3.5 h-3.5 text-rose-700" />
                            Summatief Toetsmoment (Examen / Beroepsproduct)
                          </span>
                        ) : activeWeek.toetsType === "Formatief" ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200 shadow-2xs">
                            <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                            Formatieve Toetsing (Diagnostisch / Peer Review)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                            <BookOpen className="w-3.5 h-3.5 text-stone-500" />
                            Reguliere Bijeenkomst & Oefening
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      {/* Gekoppelde Prestatie-indicatoren */}
                      <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-1.5">
                        <div className="font-bold text-stone-900 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Gekoppelde Prestatie-indicatoren:</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            currentLesson.gekoppeldePrestatieIndicatoren ||
                            activeWeek.gekoppeldePrestatieIndicatoren ||
                            []
                          ).length > 0 ? (
                            (
                              currentLesson.gekoppeldePrestatieIndicatoren ||
                              activeWeek.gekoppeldePrestatieIndicatoren ||
                              []
                            ).map((piCode) => {
                              const piData = (activeModule.leerprestaties || []).find((p) => (p.code || p.id) === piCode);
                              return (
                                <div
                                  key={piCode}
                                  className="px-2 py-1 rounded bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs space-y-0.5"
                                >
                                  <div className="font-bold flex items-center gap-1">
                                    <span>🎯 {piCode}</span>
                                    {piData?.prestatieReferentie && (
                                      <span className="text-[11px] text-emerald-700 font-mono">
                                        ({piData.prestatieReferentie})
                                      </span>
                                    )}
                                  </div>
                                  {piData?.formulering && (
                                    <div className="text-[11px] text-emerald-800 line-clamp-1">
                                      {piData.formulering}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          ) : (
                            <span className="text-stone-400 italic text-xs">
                              Geen specifieke prestatie-indicator geselecteerd
                            </span>
                          )}
                        </div>
                      </div>

                      {/* BOKSA Focus */}
                      <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-1.5">
                        <div className="font-bold text-stone-900 flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                          <span>BOKSA Accent in deze Les:</span>
                        </div>
                        <div className="space-y-1 text-xs">
                          <div className="flex items-start gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 text-[10px] font-bold shrink-0">
                              K
                            </span>
                            <span className="text-stone-700 line-clamp-1">
                              {currentLesson.gekoppeldeBoksa?.kennis?.join(", ") ||
                                activeWeek.gekoppeldeBoksa?.kennis?.join(", ") ||
                                "Inhoudelijke vakkennis & theorie"}
                            </span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 text-[10px] font-bold shrink-0">
                              V
                            </span>
                            <span className="text-stone-700 line-clamp-1">
                              {currentLesson.gekoppeldeBoksa?.vaardigheden?.join(", ") ||
                                activeWeek.gekoppeldeBoksa?.vaardigheden?.join(", ") ||
                                "Beroepsvaardigheden & analysemethoden"}
                            </span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-stone-200 text-stone-800 text-[10px] font-bold shrink-0">
                              H
                            </span>
                            <span className="text-stone-700 line-clamp-1">
                              {currentLesson.gekoppeldeBoksa?.houding?.join(", ") ||
                                activeWeek.gekoppeldeBoksa?.houding?.join(", ") ||
                                "Professionele houding & reflectie"}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Toetsomschrijving & Meetlat */}
                      <div className="p-3 bg-white rounded-lg border border-stone-200 space-y-1.5">
                        <div className="font-bold text-stone-900 flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5 text-amber-600" />
                          <span>Toetsing & Meetlat:</span>
                        </div>
                        <p className="text-xs text-stone-700 line-clamp-3 leading-relaxed">
                          {currentLesson.toetsOmschrijving ||
                            currentLesson.formatieveMeetlat ||
                            activeWeek.toetsOmschrijving ||
                            "Formatieve feedforward aan de hand van rubric-criteria."}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* View Mode Navigation Tabs */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-2">
                    <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setViewTab("activiteiten")}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          viewTab === "activiteiten"
                            ? "bg-white text-stone-900 shadow-2xs"
                            : "text-stone-600 hover:text-stone-900"
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Lesactiviteiten per PI & BOKSA ({currentLesson.activiteiten?.length || 5})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setViewTab("tijdlijn")}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          viewTab === "tijdlijn"
                            ? "bg-white text-stone-900 shadow-2xs"
                            : "text-stone-600 hover:text-stone-900"
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 text-blue-700" />
                        <span>5-Fasen Tijdlijn (180 min)</span>
                      </button>
                    </div>

                    {/* Filter buttons when viewing activities */}
                    {viewTab === "activiteiten" && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-stone-400 mr-0.5">Filter:</span>
                        {[
                          { id: "alle" as const, label: "Alle" },
                          { id: "formatief" as const, label: "📝 Formatief" },
                          { id: "summatief" as const, label: "🎯 Summatief" },
                          { id: "kennis" as const, label: "💡 BOKSA Kennis" },
                          { id: "vaardigheid" as const, label: "🛠️ BOKSA Vaardigheid" },
                          { id: "houding" as const, label: "🤝 BOKSA Houding" },
                        ].map((btn) => (
                          <button
                            key={btn.id}
                            type="button"
                            onClick={() => setActivityFilter(btn.id)}
                            className={`px-2 py-1 rounded-md transition-colors ${
                              activityFilter === btn.id
                                ? "bg-stone-900 text-white font-bold"
                                : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                            }`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* TAB 1: GEKOPPELDE LESACTIVITEITEN */}
                  {viewTab === "activiteiten" ? (
                    <div className="space-y-4">
                      {(() => {
                        const allActs = currentLesson.activiteiten || [];
                        const filteredActs = allActs.filter((act) => {
                          if (activityFilter === "summatief") return act.toetsType === "Summatief";
                          if (activityFilter === "formatief") return act.toetsType === "Formatief";
                          if (activityFilter === "kennis") return act.gekoppeldeBoksaType === "Kennis";
                          if (activityFilter === "vaardigheid") return act.gekoppeldeBoksaType === "Vaardigheid";
                          if (activityFilter === "houding") return act.gekoppeldeBoksaType === "Houding";
                          return true;
                        });

                        if (filteredActs.length === 0) {
                          return (
                            <div className="p-8 text-center bg-stone-50 rounded-xl border border-stone-200 space-y-2">
                              <p className="text-xs text-stone-600 font-medium">
                                Geen activiteiten gevonden voor het filter "{activityFilter}".
                              </p>
                              <button
                                type="button"
                                onClick={() => setActivityFilter("alle")}
                                className="text-xs font-bold text-emerald-700 hover:underline"
                              >
                                Toon alle activiteiten
                              </button>
                            </div>
                          );
                        }

                        return (
                          <div className="grid grid-cols-1 gap-3.5">
                            {filteredActs.map((act, index) => {
                              const isSummatief = act.toetsType === "Summatief";
                              const isFormatief = act.toetsType === "Formatief";

                              return (
                                <div
                                  key={act.id || index}
                                  className={`p-4 rounded-xl border transition-all ${
                                    isSummatief
                                      ? "bg-rose-50/30 border-rose-300 ring-1 ring-rose-200"
                                      : isFormatief
                                      ? "bg-amber-50/30 border-amber-300 ring-1 ring-amber-200"
                                      : "bg-white border-stone-200 hover:border-stone-300"
                                  }`}
                                >
                                  {/* Activity Header */}
                                  <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-stone-100">
                                    <div className="flex items-center gap-2">
                                      <span className="px-2 py-0.5 rounded-md bg-stone-900 text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                                        {act.code || formatLeeractiviteitCode(cNum, activeWeek.week, index + 1)}
                                      </span>
                                        <div>
                                          <div className="flex items-center gap-2">
                                            <h4 className="text-sm font-bold text-stone-900">
                                              {act.werkvorm}: {act.titel}
                                            </h4>
                                          </div>
                                          <div className="text-[11px] text-stone-500 mt-0.5">
                                            {act.fase} • <strong>Duur:</strong> {act.duurMinuten} minuten
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5">
                                        {(act.isFormatief || isFormatief) && (
                                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 shadow-2xs flex items-center gap-1">
                                            <Sparkles className="w-3 h-3 text-emerald-700" />
                                            <span>Formatieve Leeractiviteit</span>
                                          </span>
                                        )}
                                        {act.toetsCode ? (
                                          <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                                            isSummatief
                                              ? "bg-rose-100 text-rose-800 border-rose-200"
                                              : "bg-amber-100 text-amber-900 border-amber-200"
                                          }`}>
                                            {act.toetsCode} • {isSummatief ? "Summatieve Toets" : "Formatieve Toets"}
                                          </span>
                                        ) : isSummatief ? (
                                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                                            🎯 Summatieve Toets
                                          </span>
                                        ) : isFormatief ? (
                                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                                            📝 Formatieve Toets / Review
                                          </span>
                                        ) : (
                                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                                            📘 Leeractiviteit
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    {/* Alignment Tags: PI, Specifieke Lesdoelen and BOKSA */}
                                    <div className="flex flex-wrap items-center gap-2 pt-2.5">
                                      {/* Prestatie-indicator */}
                                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-300 text-[11px] font-semibold">
                                        <Target className="w-3 h-3 text-emerald-700 shrink-0" />
                                        <span>
                                          Prestatie-indicator: <strong>{act.gekoppeldePrestatieIndicator || activeModule.leerprestaties?.[0]?.code || "PI"}</strong>
                                        </span>
                                      </div>

                                      {/* Gekoppelde Specifieke Lesdoelen */}
                                      <div className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                                        act.heeftSpecifiekeLesdoelen !== false && (act.specifiekeLesdoelen?.length || 0) > 0
                                          ? "bg-indigo-50 text-indigo-900 border-indigo-300"
                                          : "bg-stone-50 text-stone-600 border-stone-200"
                                      }`}>
                                        <CheckCircle2 className={`w-3 h-3 ${act.heeftSpecifiekeLesdoelen !== false ? "text-indigo-700" : "text-stone-400"}`} />
                                        <span>
                                          Gekoppelde specifieke lesdoelen:{" "}
                                          <strong>{act.heeftSpecifiekeLesdoelen !== false ? "Ja" : "Nee"}</strong>
                                        </span>
                                      </div>

                                      {act.gekoppeldeBoksaType && (
                                        <div
                                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                                            act.gekoppeldeBoksaType === "Kennis"
                                              ? "bg-blue-50 text-blue-900 border-blue-200"
                                              : act.gekoppeldeBoksaType === "Vaardigheid"
                                              ? "bg-indigo-50 text-indigo-900 border-indigo-200"
                                              : "bg-stone-100 text-stone-800 border-stone-300"
                                          }`}
                                        >
                                          <BookOpen className="w-3 h-3 shrink-0" />
                                          <span>
                                            BOKSA {act.gekoppeldeBoksaType}: {act.gekoppeldBoksaItem || "Theorie & Beroepstaak"}
                                          </span>
                                        </div>
                                      )}

                                      {act.formatieveAanpak && (
                                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-[11px]">
                                          <Sparkles className="w-3 h-3 text-amber-700 shrink-0" />
                                          <span>Formatieve aanpak: {act.formatieveAanpak}</span>
                                        </div>
                                      )}
                                    </div>

                                    {/* Specifieke Lesdoelen wanneer gekoppeld */}
                                    {act.heeftSpecifiekeLesdoelen !== false && (act.specifiekeLesdoelen?.length || 0) > 0 && (
                                      <div className="mt-2.5 p-3 rounded-lg bg-indigo-50/60 border border-indigo-200/70 text-xs space-y-1">
                                        <div className="font-bold text-indigo-900 flex items-center gap-1.5">
                                          <Target className="w-3.5 h-3.5 text-indigo-700" />
                                          <span>Gekoppelde specifieke lesdoelen ({act.specifiekeLesdoelen?.length}):</span>
                                        </div>
                                        <ul className="list-disc list-inside space-y-0.5 text-indigo-950 font-medium pl-1 leading-relaxed">
                                          {act.specifiekeLesdoelen?.map((doel, dIdx) => (
                                            <li key={dIdx}>{doel}</li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}

                                    {/* Activity Description */}
                                    <div className="pt-2.5 text-xs text-stone-700 leading-relaxed">
                                      <p>{act.beschrijving}</p>
                                    </div>

                                    {/* Roles Box */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 pt-2.5 border-t border-stone-100 text-xs text-stone-600 bg-stone-50/60 p-3 rounded-lg">
                                      <div>
                                        <strong className="text-stone-900 block font-bold mb-0.5">Docentrol:</strong>
                                        <span>{act.docentRol}</span>
                                      </div>
                                      <div>
                                        <strong className="text-stone-900 block font-bold mb-0.5">Studentrol:</strong>
                                        <span>{act.studentRol}</span>
                                      </div>
                                    </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    /* TAB 2: VISUELE 5-FASEN TIJDLIJN */
                    <div className="space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-emerald-700" />
                        <span>Didactische Lesfasering (180 minuten contacttijd)</span>
                      </h3>

                      <div className="space-y-3 relative before:absolute before:inset-0 before:left-3.5 before:w-0.5 before:bg-stone-200">
                        {/* Fase 1 */}
                        <div className="relative flex items-start gap-4 pl-1">
                          <span className="w-7 h-7 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0 ring-4 ring-white z-10">
                            1
                          </span>
                          <div className="flex-1 p-3.5 bg-emerald-50/40 rounded-xl border border-emerald-200 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-emerald-800 text-white font-mono text-[10px] font-bold">
                                  {formatLeeractiviteitCode(cNum, activeWeek.week, 1)}
                                </span>
                                <strong className="text-emerald-950 font-bold">
                                  Fase 1: Activatie & Voorkennis (15-20 min)
                                </strong>
                              </div>
                              <span className="text-[10px] uppercase font-bold text-emerald-800 px-2 py-0.5 rounded bg-emerald-100">
                                Opening & PI Oriëntatie
                              </span>
                            </div>
                            <p className="text-emerald-900 leading-relaxed">
                              {currentLesson.fasen?.fase1Activatie}
                            </p>
                          </div>
                        </div>

                        {/* Fase 2 */}
                        <div className="relative flex items-start gap-4 pl-1">
                          <span className="w-7 h-7 rounded-full bg-blue-700 text-white text-xs font-bold flex items-center justify-center shrink-0 ring-4 ring-white z-10">
                            2
                          </span>
                          <div className="flex-1 p-3.5 bg-blue-50/40 rounded-xl border border-blue-200 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-blue-800 text-white font-mono text-[10px] font-bold">
                                  {formatLeeractiviteitCode(cNum, activeWeek.week, 2)}
                                </span>
                                <strong className="text-blue-950 font-bold">
                                  Fase 2: Didactische Kern & Kennisoverdracht (30-45 min)
                                </strong>
                              </div>
                              <span className="text-[10px] uppercase font-bold text-blue-800 px-2 py-0.5 rounded bg-blue-100">
                                BOKSA Kennis
                              </span>
                            </div>
                            <p className="text-blue-950 leading-relaxed">
                              {currentLesson.fasen?.fase2Instructie}
                            </p>
                          </div>
                        </div>

                        {/* Fase 3 */}
                        <div className="relative flex items-start gap-4 pl-1">
                          <span className="w-7 h-7 rounded-full bg-indigo-700 text-white text-xs font-bold flex items-center justify-center shrink-0 ring-4 ring-white z-10">
                            3
                          </span>
                          <div className="flex-1 p-3.5 bg-indigo-50/40 rounded-xl border border-indigo-200 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-indigo-800 text-white font-mono text-[10px] font-bold">
                                  {formatLeeractiviteitCode(cNum, activeWeek.week, 3)}
                                </span>
                                <strong className="text-indigo-950 font-bold">
                                  Fase 3: Beroepsgerichte Werkvorm & Oefening (60-90 min)
                                </strong>
                              </div>
                              <span className="text-[10px] uppercase font-bold text-indigo-800 px-2 py-0.5 rounded bg-indigo-100">
                                BOKSA Vaardigheden
                              </span>
                            </div>
                            <p className="text-indigo-950 leading-relaxed">
                              {currentLesson.fasen?.fase3Verwerking}
                            </p>
                          </div>
                        </div>

                        {/* Fase 4 */}
                        <div className="relative flex items-start gap-4 pl-1">
                          <span className="w-7 h-7 rounded-full bg-amber-600 text-white text-xs font-bold flex items-center justify-center shrink-0 ring-4 ring-white z-10">
                            4
                          </span>
                          <div className="flex-1 p-3.5 bg-amber-50/40 rounded-xl border border-amber-200 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-amber-800 text-white font-mono text-[10px] font-bold">
                                  {formatLeeractiviteitCode(cNum, activeWeek.week, 4)}
                                </span>
                                {activeWeek.toetsType !== "Geen" && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-800 text-white font-mono text-[10px] font-bold">
                                    {formatToetsCode(cNum, activeWeek.week, 4)}
                                  </span>
                                )}
                                <strong className="text-amber-950 font-bold">
                                  Fase 4: Formatieve Check & Synthese (20-30 min)
                                </strong>
                              </div>
                              <span className="text-[10px] uppercase font-bold text-amber-900 px-2 py-0.5 rounded bg-amber-100">
                                {activeWeek.toetsType === "Summatief"
                                  ? "Summatief Examen"
                                  : "Formatieve Toetsing / Feedback"}
                              </span>
                            </div>
                            <p className="text-amber-950 leading-relaxed">
                              {currentLesson.fasen?.fase4Formatief}
                            </p>
                          </div>
                        </div>

                        {/* Fase 5 */}
                        <div className="relative flex items-start gap-4 pl-1">
                          <span className="w-7 h-7 rounded-full bg-stone-800 text-white text-xs font-bold flex items-center justify-center shrink-0 ring-4 ring-white z-10">
                            5
                          </span>
                          <div className="flex-1 p-3.5 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-stone-700 text-white font-mono text-[10px] font-bold">
                                  {formatLeeractiviteitCode(cNum, activeWeek.week, 5)}
                                </span>
                                <strong className="text-stone-900 font-bold">
                                  Fase 5: Transfer & Zelfstudie-opdracht (10-15 min)
                                </strong>
                              </div>
                              <span className="text-[10px] uppercase font-bold text-stone-700 px-2 py-0.5 rounded bg-stone-200">
                                BOKSA Houding & Zelfstudie
                              </span>
                            </div>
                            <p className="text-stone-700 leading-relaxed">
                              {currentLesson.fasen?.fase5Vooruitblik}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Context Cards: Roles, Assessment & Materials */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                    {/* Teacher & Student Role */}
                    <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-2">
                      <div className="font-bold text-stone-900 flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Rolverdeling in de Les:</span>
                      </div>
                      <div className="space-y-1.5 text-stone-700">
                        <div>
                          <strong className="text-stone-900 block">Rol Docent:</strong>
                          <span>{currentLesson.docentRol}</span>
                        </div>
                        <div>
                          <strong className="text-stone-900 block">Rol Student:</strong>
                          <span>{currentLesson.studentRol}</span>
                        </div>
                      </div>
                    </div>

                    {/* Assessment in this lesson */}
                    <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-2">
                      <div className="font-bold text-stone-900 flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-amber-700" />
                        <span>Formatieve / Summatieve Meetlat:</span>
                      </div>
                      <p className="text-stone-700 leading-relaxed">
                        {currentLesson.formatieveMeetlat ||
                          activeWeek.toetsOmschrijving ||
                          "Formatieve docent- en peerfeedback aan de hand van rubrics."}
                      </p>
                      <div className="text-[11px] text-stone-500 pt-1">
                        <strong>Koppeling:</strong>{" "}
                        {currentLesson.gekoppeldePrestatieIndicatoren?.join(", ") ||
                          activeWeek.gekoppeldePrestatieIndicatoren?.join(", ") ||
                          activeModule.leerprestaties?.[0]?.code ||
                          "PI"}
                      </div>
                    </div>

                    {/* Materials */}
                    <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-2">
                      <div className="font-bold text-stone-900 flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-blue-700" />
                        <span>Benodigde Leermiddelen:</span>
                      </div>
                      <ul className="list-disc list-inside space-y-1 text-stone-700 text-[11px]">
                        {(
                          currentLesson.benodigdeMaterialen || [
                            "Casusbeschrijving en kwaliteitskaders",
                            "Laptops & samenwerkingsomgeving (Miro/Teams)",
                            "Toetsmatrijs en beoordelingsrubric",
                          ]
                        ).map((mat, idx) => (
                          <li key={idx}>{mat}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Final Approval Bar */}
      <div
        id="banner-step7-verification"
        className="p-6 rounded-2xl border border-stone-200 bg-white shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h4 className="text-sm font-bold text-stone-900">
              Finale Dekkingscontrole & Curriculum Goedkeuring
            </h4>
          </div>
          <p className="text-xs text-stone-500 mt-1 max-w-xl">
            Laat de volledige 7-staps keten (Opleidingsdocument ➔ Kerntaken ➔ Deeltaken ➔ Prestaties ➔ Cursussen ➔ BOKSA ➔ Weekplanning ➔ Lesactiviteiten) integraal valideren.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="btn-open-prompts-stap-10"
            type="button"
            onClick={() => openPromptModalForStep(10)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 shadow-2xs transition-colors cursor-pointer"
            title="Bekijk de geteste AI-prompts voor Les- & Leeractiviteiten (Stap 10)"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Prompt Opties</span>
          </button>

          <button
            id="btn-check-step7-coverage"
            type="button"
            onClick={onOpenCoverageModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 shadow-2xs transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Controleer Finale Dekking</span>
          </button>

          <button
            id="btn-step7-approve-all"
            type="button"
            onClick={() => {
              approveStep(10);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 shadow-sm transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {status?.isApproved
                ? "Stap 10 Goedgekeurd • Naar Stap 11"
                : "Goedkeuren & Naar Stap 11 (NVAO Accreditatie)"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
