import React, { useState, useMemo } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { WeekPlanningItem, MillerLevel } from "../../types";
import {
  getWeeksForModule,
  getRequiredWeeksForModule,
  generateSmartWeekSchedule,
  generateFieldProposal,
  getFieldProposalOptions,
  getAllFieldProposalsForWeek,
  generateSmartLessonActivities,
} from "../../utils/curriculumStep6and7";
import {
  getCourseNumber,
  formatCursusCode,
  formatWeekCode,
  formatToetsCode,
} from "../../utils/codeNumbering";
import {
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldCheck,
  ArrowRight,
  Clock,
  Sparkles,
  RefreshCw,
  BookOpen,
  Target,
  Award,
  Calendar,
  Layers,
  HelpCircle,
  RotateCcw,
  Download,
} from "lucide-react";
import {
  downloadLeerboogWord,
  downloadAllLeerbogenWord,
} from "../../utils/dossierReadableExport";

interface Step6CursusprogrammaProps {
  onOpenCoverageModal: () => void;
}

export const Step6Cursusprogramma: React.FC<Step6CursusprogrammaProps> = ({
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

  const allModules = (dossier.leerjaren || []).flatMap((y) => y.modules || []);
  const status = stepStatuses[9];

  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    allModules[0]?.id || ""
  );

  const activeModule = allModules.find((m) => m.id === selectedModuleId) || allModules[0];
  const cNum = useMemo(() => (activeModule ? getCourseNumber(activeModule) : 1), [activeModule]);
  const requiredWeeks = activeModule ? getWeeksForModule(activeModule) : 10;
  const rawWeeks = activeModule?.weekplanning10Weken || [];

  // Filter or sort weeks
  const weeks = useMemo(() => {
    return [...rawWeeks].sort((a, b) => a.week - b.week);
  }, [rawWeeks]);

  const [activeBoogTab, setActiveBoogTab] = useState<number>(1);
  const totalBogen = Math.ceil(requiredWeeks / 10);

  // Filter weeks by active boog if multiple bogen exist
  const displayedWeeks = useMemo(() => {
    if (totalBogen <= 1) return weeks;
    const startWeek = (activeBoogTab - 1) * 10 + 1;
    const endWeek = activeBoogTab * 10;
    return weeks.filter((w) => w.week >= startWeek && w.week <= endWeek);
  }, [weeks, activeBoogTab, totalBogen]);

  // Notice & notification state
  const [notice, setNotice] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);

  const showNotice = (type: "success" | "error" | "info", msg: string) => {
    setNotice({ type, msg });
    setTimeout(() => setNotice(null), 5000);
  };

  // Coupled deeltaak for active module
  const coupledDeeltaak = useMemo(() => {
    if (!activeModule) return null;
    const dtCode = activeModule.gekoppeldeDeeltaken?.[0];
    if (!dtCode) return null;
    for (const kt of dossier.beroepsprofiel?.kerntaken || []) {
      const found = kt.deeltaken?.find((d) => d.code === dtCode);
      if (found) return found;
    }
    return null;
  }, [activeModule, dossier.beroepsprofiel]);

  // Editing state
  const [editingWeekNum, setEditingWeekNum] = useState<number | null>(null);
  const [weekForm, setWeekForm] = useState<{
    thema: string;
    millerFocus: MillerLevel;
    toetsType: "Geen" | "Formatief" | "Summatief";
    toetsOmschrijving: string;
    leerdoelen: string;
    werkvormen: string;
    voorbereiding: string;
    opleveren: string;
    zelfstudieUren: number;
    begeleidingUren: number;
    selectedPIs: string[];
    boksaKennis: string;
    boksaVaardigheden: string;
    boksaHouding: string;
  }>({
    thema: "",
    millerFocus: "Shows How",
    toetsType: "Geen",
    toetsOmschrijving: "",
    leerdoelen: "",
    werkvormen: "",
    voorbereiding: "",
    opleveren: "",
    zelfstudieUren: 10,
    begeleidingUren: 4,
    selectedPIs: [],
    boksaKennis: "",
    boksaVaardigheden: "",
    boksaHouding: "",
  });

  // Start editing a week
  const startEditWeek = (w: WeekPlanningItem) => {
    setEditingWeekNum(w.week);
    setWeekForm({
      thema: w.thema,
      millerFocus: w.millerFocus || "Shows How",
      toetsType: w.toetsType || (w.week % 10 === 5 ? "Formatief" : w.week % 10 === 0 ? "Summatief" : "Geen"),
      toetsOmschrijving: w.toetsOmschrijving || w.formatieveFeedback || "",
      leerdoelen: w.leerdoelen?.join("; ") || "",
      werkvormen: w.werkvormen?.join("; ") || "",
      voorbereiding: w.voorbereiding || "",
      opleveren: w.opleveren || "",
      zelfstudieUren: w.zelfstudieUren ?? 10,
      begeleidingUren: w.begeleidingUren ?? 4,
      selectedPIs: w.gekoppeldePrestatieIndicatoren || [],
      boksaKennis: w.gekoppeldeBoksa?.kennis?.join("; ") || "",
      boksaVaardigheden: w.gekoppeldeBoksa?.vaardigheden?.join("; ") || "",
      boksaHouding: w.gekoppeldeBoksa?.houding?.join("; ") || "",
    });
  };

  // Apply all proposals for current editing week
  const handleApplyAllProposalsForWeek = (weekNum: number) => {
    if (!activeModule) return;
    const pThema = generateFieldProposal("thema", weekNum, activeModule);
    const pMiller = generateFieldProposal("millerFocus", weekNum, activeModule);
    const pToetsType = generateFieldProposal("toetsType", weekNum, activeModule);
    const pToetsOms = generateFieldProposal("toetsOmschrijving", weekNum, activeModule);
    const pLeerdoelen = generateFieldProposal("leerdoelen", weekNum, activeModule);
    const pWerkvormen = generateFieldProposal("werkvormen", weekNum, activeModule);
    const pVoorbereiding = generateFieldProposal("voorbereiding", weekNum, activeModule);
    const pOpleveren = generateFieldProposal("opleveren", weekNum, activeModule);
    const pPIs = generateFieldProposal("prestatieIndicatoren", weekNum, activeModule);
    const pBoksa = generateFieldProposal("boksa", weekNum, activeModule);

    setWeekForm({
      thema: pThema,
      millerFocus: pMiller,
      toetsType: pToetsType,
      toetsOmschrijving: pToetsOms,
      leerdoelen: pLeerdoelen.join("; "),
      werkvormen: pWerkvormen.join("; "),
      voorbereiding: pVoorbereiding,
      opleveren: pOpleveren,
      zelfstudieUren: 10,
      begeleidingUren: 4,
      selectedPIs: pPIs,
      boksaKennis: pBoksa.kennis.join("; "),
      boksaVaardigheden: pBoksa.vaardigheden.join("; "),
      boksaHouding: pBoksa.houding.join("; "),
    });

    showNotice("success", `Voorstellen voor alle velden ingevuld voor Week ${weekNum}!`);
  };

  // Save edited week
  const handleSaveWeek = (weekNum: number) => {
    if (!activeModule) return;
    const parsedKennis = weekForm.boksaKennis.split(";").map((s) => s.trim()).filter(Boolean);
    const parsedVaardigheden = weekForm.boksaVaardigheden.split(";").map((s) => s.trim()).filter(Boolean);
    const parsedHouding = weekForm.boksaHouding.split(";").map((s) => s.trim()).filter(Boolean);

    const generatedActivities = generateSmartLessonActivities(
      {
        week: weekNum,
        toetsType: weekForm.toetsType,
        gekoppeldePrestatieIndicatoren: weekForm.selectedPIs,
        gekoppeldeBoksa: {
          kennis: parsedKennis,
          vaardigheden: parsedVaardigheden,
          houding: parsedHouding,
        },
      },
      activeModule
    );

    const updatedWeeks = (activeModule.weekplanning10Weken || []).map((w) => {
      if (w.week === weekNum) {
        const existingLesopbouw = w.lesopbouw;
        const updatedLesopbouw = existingLesopbouw
          ? {
              ...existingLesopbouw,
              toetsType: weekForm.toetsType,
              toetsOmschrijving: weekForm.toetsOmschrijving,
              gekoppeldePrestatieIndicatoren: weekForm.selectedPIs,
              gekoppeldeBoksa: {
                kennis: parsedKennis,
                vaardigheden: parsedVaardigheden,
                houding: parsedHouding,
              },
              activiteiten: generatedActivities,
            }
          : undefined;

        return {
          ...w,
          thema: weekForm.thema,
          millerFocus: weekForm.millerFocus,
          toetsType: weekForm.toetsType,
          toetsOmschrijving: weekForm.toetsOmschrijving,
          formatieveFeedback: weekForm.toetsOmschrijving,
          leerdoelen: weekForm.leerdoelen.split(";").map((s) => s.trim()).filter(Boolean),
          werkvormen: weekForm.werkvormen.split(";").map((s) => s.trim()).filter(Boolean),
          voorbereiding: weekForm.voorbereiding,
          opleveren: weekForm.opleveren,
          zelfstudieUren: Number(weekForm.zelfstudieUren) || 10,
          begeleidingUren: Number(weekForm.begeleidingUren) || 4,
          gekoppeldePrestatieIndicatoren: weekForm.selectedPIs,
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
    setEditingWeekNum(null);
    showNotice("success", `Week ${weekNum} en gekoppelde lesactiviteiten succesvol opgeslagen!`);
  };

  // Generate / Regenerate for active module (weeks derived from module periode / aantalWeken)
  const handleGenerateSchedule = (forceRegenerate: boolean = true) => {
    if (!activeModule) return;

    const generated = generateSmartWeekSchedule(activeModule, dossier.beroepsprofiel?.beschrijving);
    updateModuleDetail(activeModule.id, { weekplanning10Weken: generated });

    showNotice(
      "success",
      `Planning (${generated.length} weken conform ${activeModule.periode || "Blok"}) succesvol gegenereerd voor ${activeModule.code}!`
    );
  };

  // Bulk generate for all modules in curriculum
  const handleBulkGenerateAllModules = (forceAll: boolean = true) => {
    let count = 0;
    for (const mod of allModules) {
      if (forceAll || !mod.weekplanning10Weken || mod.weekplanning10Weken.length === 0) {
        const generated = generateSmartWeekSchedule(mod, dossier.beroepsprofiel?.beschrijving);
        updateModuleDetail(mod.id, { weekplanning10Weken: generated });
        count++;
      }
    }
    showNotice(
      "success",
      `Voor alle ${count} cursussen is de volledige planning conform blok/semester (inclusief toetsing, PIs en BOKSA) opnieuw gegenereerd!`
    );
  };

  // Add new week manually
  const handleAddWeek = () => {
    if (!activeModule) return;
    const currentList = activeModule.weekplanning10Weken || [];
    const nextWeekNr = currentList.length > 0 ? Math.max(...currentList.map((w) => w.week)) + 1 : 1;
    const pThema = generateFieldProposal("thema", nextWeekNr, activeModule);
    const pMiller = generateFieldProposal("millerFocus", nextWeekNr, activeModule);
    const pToets = generateFieldProposal("toetsType", nextWeekNr, activeModule);
    const pToetsOms = generateFieldProposal("toetsOmschrijving", nextWeekNr, activeModule);
    const pBoksa = generateFieldProposal("boksa", nextWeekNr, activeModule);
    const pPIs = generateFieldProposal("prestatieIndicatoren", nextWeekNr, activeModule);

    const newWeek: WeekPlanningItem = {
      week: nextWeekNr,
      thema: pThema,
      millerFocus: pMiller,
      toetsType: pToets,
      toetsOmschrijving: pToetsOms,
      formatieveFeedback: pToetsOms,
      leerdoelen: [`Doelen voor week ${nextWeekNr}`],
      werkvormen: ["Werkcollege", "Zelfstudie"],
      voorbereiding: `Voorbereiding week ${nextWeekNr}`,
      opleveren: "Uitwerking praktijkopdracht",
      zelfstudieUren: 10,
      begeleidingUren: 4,
      gekoppeldePrestatieIndicatoren: pPIs,
      gekoppeldeBoksa: pBoksa,
    };

    updateModuleDetail(activeModule.id, {
      weekplanning10Weken: [...currentList, newWeek],
    });
    showNotice("success", `Week ${nextWeekNr} toegevoegd!`);
  };

  // Delete week
  const handleDeleteWeek = (weekNum: number) => {
    if (!activeModule) return;
    const updated = (activeModule.weekplanning10Weken || []).filter((w) => w.week !== weekNum);
    updateModuleDetail(activeModule.id, { weekplanning10Weken: updated });
    showNotice("info", `Week ${weekNum} verwijderd.`);
  };

  return (
    <div id="step-6-cursusprogramma-container" className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Notice banner */}
      {notice && (
        <div
          id="alert-step6-notification"
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between shadow-xs ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : notice.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-900"
              : "bg-blue-50 border-blue-200 text-blue-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            {notice.type === "error" && <AlertTriangle className="w-4 h-4 text-rose-600" />}
            {notice.type === "info" && <Info className="w-4 h-4 text-blue-600" />}
            <span>{notice.msg}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-stone-400 hover:text-stone-700"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1 flex items-center gap-1.5">
            <Calendar className="w-4 h-4" />
            <span>Stap 8: Cursusprogramma & Leerbogen</span>
          </div>
          <h1 className="text-xl font-bold text-stone-900">
            Cursusplanning, Leerbogen & Bijeenkomsten
          </h1>
          <p className="text-xs text-stone-600 mt-1 max-w-2xl">
            De planning gaat uit van het aantal weken aangegeven in het opleidingsprogramma (standaard 10 weken voor een blok, 20 weken voor een semester). Elke bijeenkomst koppelt expliciet aan prestatie-indicatoren, BOKSA (kennis, vaardigheden, houding) en toetsing.
          </p>
        </div>

        {/* Studielastnorm card */}
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-start gap-2.5 max-w-md shadow-2xs">
          <Clock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <strong className="block text-emerald-900">HBO Norm conform Opleidingsprogramma</strong>
            <span className="text-emerald-800 text-[11px] leading-tight block">
              Blok = 10 lesweken • Semester = 20 lesweken • Inclusief formatieve toetsing tussentijds en summatieve afronding.
            </span>
          </div>
        </div>
      </div>

      {/* Course Selection Tabs */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-stone-700">
          Selecteer Cursusmodule ({allModules.length} cursussen in curriculum):
        </label>
        <div className="flex border-b border-stone-200 overflow-x-auto gap-2 pb-1">
          {allModules.map((m) => {
            const isSelected = m.id === selectedModuleId;
            const reqW = getWeeksForModule(m);
            const curW = m.weekplanning10Weken?.length || 0;
            const isComplete = curW >= reqW;

            return (
              <button
                key={m.id}
                id={`btn-select-module-step6-${m.id}`}
                type="button"
                onClick={() => {
                  setSelectedModuleId(m.id);
                  setEditingWeekNum(null);
                  setActiveBoogTab(1);
                }}
                className={`pb-2.5 px-3 text-xs font-bold whitespace-nowrap border-b-2 transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? "border-emerald-700 text-emerald-900 bg-emerald-50/50 rounded-t-lg"
                    : "border-transparent text-stone-600 hover:text-stone-900 hover:border-stone-300"
                }`}
              >
                <span>{m.code || formatCursusCode(getCourseNumber(m))}: {m.titel}</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-stone-200/80 text-stone-700 font-semibold">
                  {m.ec} EC
                </span>
                {isComplete ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <span className="text-[10px] text-amber-700 font-normal">
                    ({curW}/{reqW} wk)
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {activeModule && (
        <div className="space-y-6">
          {/* Active Course Dashboard */}
          <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm space-y-4">
            {/* Actiebalk duidelijk bovenin het cursusonderdeel */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-stone-200">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  id="btn-generate-module-schedule-step6"
                  type="button"
                  onClick={() => handleGenerateSchedule(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-xs transition-colors cursor-pointer"
                  title="Genereer of herstel de planning voor deze cursus conform het opleidingsprogramma"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{weeks.length === 0 ? `Genereer Leergang (${requiredWeeks} wk)` : "Opnieuw Genereren (Deze Cursus)"}</span>
                </button>

                <button
                  id="btn-bulk-generate-all-step6"
                  type="button"
                  onClick={() => handleBulkGenerateAllModules(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-[#B91A10] hover:bg-[#99150C] text-white shadow-2xs transition-colors cursor-pointer"
                  title="Genereer of overschrijf 10-weekse planning voor alle cursussen in het programma"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Alle Cursussen Opnieuw Genereren</span>
                </button>

                <button
                  id="btn-reset-step6-action"
                  type="button"
                  onClick={() => resetStep(8)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-rose-200 bg-rose-50/60 text-rose-800 hover:bg-rose-100 shadow-2xs transition-colors cursor-pointer"
                  title="Herstart Stap 8 en genereer schone 10-weken per 5 EC voor alle cursussen"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  <span>Stap 8 Herstarten</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  id="btn-add-week-step6"
                  type="button"
                  onClick={handleAddWeek}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-xs transition-colors cursor-pointer"
                  title="Voeg handmatig een extra week/bijeenkomst toe"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Week Toevoegen</span>
                </button>

                <button
                  id="btn-export-leerboog-single"
                  type="button"
                  onClick={() => {
                    const fileName = downloadLeerboogWord(activeModule, dossier);
                    showNotice("success", `Word-document gedownload: ${fileName}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 shadow-2xs transition-colors cursor-pointer"
                  title={`Exporteer alle weken en leerbogen van ${activeModule.code} integraal als Word-document (.doc)`}
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Exporteer Leerboog {activeModule.code} (.doc)</span>
                </button>

                <button
                  id="btn-export-leerbogen-all"
                  type="button"
                  onClick={() => {
                    const fileName = downloadAllLeerbogenWord(dossier);
                    showNotice("success", `Word-document gedownload: ${fileName}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 shadow-2xs transition-colors cursor-pointer"
                  title="Exporteer leerbogen van alle cursussen integraal als Word-document (.doc)"
                >
                  <Download className="w-3.5 h-3.5 text-stone-600" />
                  <span>Alle Leerbogen (.doc)</span>
                </button>
              </div>
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded text-xs font-mono font-bold bg-stone-900 text-white">
                  {activeModule.code || formatCursusCode(cNum)}
                </span>
                <h2 className="text-base font-bold text-stone-900">
                  {activeModule.titel}
                </h2>
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-100 text-emerald-800">
                  {activeModule.ec} EC ({activeModule.ec * 28} uur)
                </span>
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-stone-100 text-stone-700">
                  Miller: {activeModule.millerNiveau || "Shows How"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 pt-1">
                <span>
                  <strong>Geplande lesweken:</strong> {requiredWeeks} weken ({activeModule.periode || "Blok 1"}, {totalBogen} {totalBogen > 1 ? "leerbogen" : "leerboog"})
                </span>
                <span>•</span>
                <span>
                  <strong>Huidige status:</strong> {weeks.length} van {requiredWeeks} weken ingevuld
                </span>
                {coupledDeeltaak && (
                  <>
                    <span>•</span>
                    <span>
                      <strong>Gekoppelde deeltaak:</strong> {coupledDeeltaak.code} - {coupledDeeltaak.titel}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Quick check on PIs and BOKSA from Step 5 */}
            <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-xs space-y-1.5">
              <div className="font-bold text-stone-800 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-emerald-700" />
                <span>Beschikbare Prestatie-indicatoren & BOKSA uit Stap 5 voor deze cursus:</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-0.5">
                {(activeModule?.leerprestaties || []).length > 0 ? (
                  (activeModule?.leerprestaties || []).map((pi) => (
                    <span
                      key={pi.id || pi.code}
                      className="px-2 py-0.5 rounded bg-white border border-stone-300 text-stone-800 text-[11px] font-medium"
                      title={pi.formulering || pi.beschrijving}
                    >
                      <strong>{pi.code}:</strong> {pi.formulering?.slice(0, 45) || pi.beschrijving?.slice(0, 45)}...
                    </span>
                  ))
                ) : (
                  <span className="text-amber-800 italic">
                    Nog geen prestatie-indicatoren gedefinieerd in Stap 5. De leergang gebruikt slimme HBO-defaults.
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Boog Tabs (if 10 EC or 15 EC) */}
          {totalBogen > 1 && (
            <div className="flex border-b border-stone-200 gap-2">
              {Array.from({ length: totalBogen }, (_, i) => {
                const bNum = i + 1;
                const isTab = activeBoogTab === bNum;
                const startW = (bNum - 1) * 10 + 1;
                const endW = bNum * 10;

                return (
                  <button
                    key={bNum}
                    type="button"
                    onClick={() => setActiveBoogTab(bNum)}
                    className={`pb-2 px-4 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 ${
                      isTab
                        ? "border-stone-900 text-stone-900"
                        : "border-transparent text-stone-500 hover:text-stone-800"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Leerboog {bNum}: Week {startW} t/m {endW}</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-stone-100 text-stone-600 font-semibold">
                      5 EC / 140 uur
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Week Cards List */}
          <div className="space-y-4">
            {displayedWeeks.length === 0 ? (
              <div className="p-8 text-center bg-stone-50 rounded-2xl border border-dashed border-stone-300 space-y-3">
                <Calendar className="w-8 h-8 text-stone-400 mx-auto" />
                <h3 className="text-sm font-bold text-stone-800">
                  Nog geen weken gegenereerd voor {activeModule.code}
                </h3>
                <p className="text-xs text-stone-500 max-w-md mx-auto">
                  Per 5 EC zijn 10 weken nodig. Klik op de knop hieronder om automatisch een volledige 10-weekse leergang aan te maken met prestatie-indicatoren, BOKSA en toetsing.
                </p>
                <button
                  type="button"
                  onClick={() => handleGenerateSchedule(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] text-white hover:bg-[#B91A10] shadow-xs cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Genereer 10-Weekse Planning Nu</span>
                </button>
              </div>
            ) : (
              displayedWeeks.map((w) => {
                const isEditing = editingWeekNum === w.week;
                const isFormative = w.toetsType === "Formatief";
                const isSummative = w.toetsType === "Summatief";

                return (
                  <div
                    key={w.week}
                    id={`card-week-${w.week}`}
                    className={`p-5 rounded-2xl border transition-all bg-white shadow-xs space-y-3 ${
                      isSummative
                        ? "border-rose-300 bg-rose-50/10"
                        : isFormative
                        ? "border-amber-300 bg-amber-50/10"
                        : "border-stone-200"
                    }`}
                  >
                    {/* Week Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-stone-100">
                      <div className="flex items-center gap-2.5">
                        <span className={`px-2.5 py-1 rounded-lg flex items-center justify-center text-xs font-mono font-bold ${
                          isSummative
                            ? "bg-rose-700 text-white"
                            : isFormative
                            ? "bg-amber-600 text-white"
                            : "bg-stone-900 text-white"
                        }`}>
                          {w.weekCode || formatWeekCode(cNum, w.week)}
                        </span>

                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-stone-900">
                              {w.thema}
                            </h3>

                            <span className="text-[11px] px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold border border-stone-200">
                              Miller: {w.millerFocus || "Shows How"}
                            </span>

                            {/* Assessment Badge */}
                            {isSummative ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{w.toetsCode || formatToetsCode(cNum, w.week, 4)} • Summatieve Toetsing</span>
                              </span>
                            ) : isFormative ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{w.toetsCode || formatToetsCode(cNum, w.week, 4)} • Formatieve Toetsing</span>
                              </span>
                            ) : (
                              <span className="text-[11px] px-2 py-0.5 rounded bg-stone-50 text-stone-500 font-medium border border-stone-200">
                                Reguliere bijeenkomst
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {!isEditing && (
                          <>
                            <button
                              id={`btn-edit-week-${w.week}`}
                              type="button"
                              onClick={() => startEditWeek(w)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-stone-700 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Bewerken</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteWeek(w.week)}
                              className="p-1 text-stone-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                              title="Week verwijderen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* View mode or Edit form */}
                    {isEditing ? (
                      /* EDIT FORM MET VOORSTELLEN VOOR ELK VELD */
                      <div className="pt-2 space-y-4 border-t border-stone-100 bg-stone-50/50 p-4 rounded-xl">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-200">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-[#D91E0F]" />
                            <span className="text-xs font-bold text-stone-900">
                              Week {w.weekCode || formatWeekCode(cNum, w.week)} bewerken & Voorstellen toepassen
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleApplyAllProposalsForWeek(w.week)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg bg-[#D91E0F] text-white hover:bg-[#B91A10] shadow-xs cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Vul alle voorstellen in voor deze week</span>
                          </button>
                        </div>

                        {/* Field: Thema & Miller */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="md:col-span-2 space-y-1">
                            <label className="block text-xs font-bold text-stone-800">
                              Weekthema
                            </label>
                            <input
                              type="text"
                              value={weekForm.thema}
                              onChange={(e) => setWeekForm({ ...weekForm, thema: e.target.value })}
                              className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white font-medium"
                              placeholder="Voer weekthema in..."
                            />
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span className="text-[10px] text-stone-500 font-semibold">Voorstellen:</span>
                              {getFieldProposalOptions("thema", w.week, activeModule).map((opt, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setWeekForm({ ...weekForm, thema: opt })}
                                  className={`text-[11px] px-2 py-0.5 rounded border transition-colors text-left ${
                                    weekForm.thema === opt
                                      ? "bg-emerald-100 border-emerald-400 text-emerald-950 font-bold"
                                      : "bg-white border-stone-200 text-stone-700 hover:bg-emerald-50 hover:border-emerald-300"
                                  }`}
                                  title="Klik om dit weekthema over te nemen"
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="block text-xs font-bold text-stone-800">
                              Miller Niveau Focus
                            </label>
                            <select
                              value={weekForm.millerFocus}
                              onChange={(e) => setWeekForm({ ...weekForm, millerFocus: e.target.value as MillerLevel })}
                              className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                            >
                              <option value="Knows">Knows (Weten)</option>
                              <option value="Knows How">Knows How (Weten hoe)</option>
                              <option value="Shows How">Shows How (Laten zien)</option>
                              <option value="Does">Does (Doen in de praktijk)</option>
                            </select>
                            <div className="text-[10px] text-stone-500 pt-0.5">
                              Aanbevolen:{" "}
                              <button
                                type="button"
                                onClick={() =>
                                  setWeekForm({
                                    ...weekForm,
                                    millerFocus: generateFieldProposal("millerFocus", w.week, activeModule) as MillerLevel,
                                  })
                                }
                                className="text-emerald-700 hover:underline font-medium"
                              >
                                {generateFieldProposal("millerFocus", w.week, activeModule)}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Field: Toetsing (Formatief / Summatief / Geen) */}
                        <div className="p-3 bg-white rounded-xl border border-stone-200 space-y-2">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="block text-xs font-bold text-stone-800">
                                Toetstype in deze bijeenkomst
                              </label>
                              <select
                                value={weekForm.toetsType}
                                onChange={(e) =>
                                  setWeekForm({
                                    ...weekForm,
                                    toetsType: e.target.value as "Geen" | "Formatief" | "Summatief",
                                  })
                                }
                                className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                              >
                                <option value="Geen">Geen formele toetsing</option>
                                <option value="Formatief">Formatieve Toetsing / Feedback</option>
                                <option value="Summatief">Summatieve Toetsing / CGI / Assessment</option>
                              </select>
                              <div className="text-[10px] text-stone-500 pt-0.5">
                                Richtlijn: Week 5 = Formatief, Week 10 = Summatief
                              </div>
                            </div>

                            <div className="md:col-span-2 space-y-1">
                              <label className="block text-xs font-bold text-stone-800">
                                Toetsomschrijving & Beoordelingscriteria
                              </label>
                              <input
                                type="text"
                                value={weekForm.toetsOmschrijving}
                                onChange={(e) => setWeekForm({ ...weekForm, toetsOmschrijving: e.target.value })}
                                className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white"
                                placeholder="bijv. Formatieve tussenpeiling concept beroepsproduct..."
                              />
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <span className="text-[10px] text-stone-500 font-semibold">Voorstellen:</span>
                                {getFieldProposalOptions("toetsOmschrijving", w.week, activeModule).map((opt, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={() => setWeekForm({ ...weekForm, toetsOmschrijving: opt })}
                                    className={`text-[11px] px-2 py-0.5 rounded border transition-colors text-left ${
                                      weekForm.toetsOmschrijving === opt
                                        ? "bg-emerald-100 border-emerald-400 text-emerald-950 font-bold"
                                        : "bg-stone-50 border-stone-200 text-stone-700 hover:bg-emerald-50 hover:border-emerald-300"
                                    }`}
                                    title="Klik om deze toetsomschrijving toe te passen"
                                  >
                                    {opt}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Field: Gekoppelde Prestatie-indicatoren */}
                        <div className="p-3 bg-white rounded-xl border border-stone-200 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="block text-xs font-bold text-stone-800">
                              Prestatie-indicatoren die aan de orde komen in deze bijeenkomst:
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const recommendedPIs = generateFieldProposal("prestatieIndicatoren", w.week, activeModule);
                                setWeekForm({
                                  ...weekForm,
                                  selectedPIs: recommendedPIs,
                                });
                              }}
                              className="text-[11px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 font-medium"
                            >
                              Koppel voorgestelde PI's voor Week {w.week}
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(activeModule.leerprestaties || []).map((pi) => {
                              const isChecked = weekForm.selectedPIs.includes(pi.code || pi.id);
                              return (
                                <label
                                  key={pi.id || pi.code}
                                  className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                                    isChecked
                                      ? "bg-emerald-50 border-emerald-300 text-emerald-950 font-medium"
                                      : "bg-white border-stone-200 text-stone-700 hover:bg-stone-50"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      const code = pi.code || pi.id;
                                      if (e.target.checked) {
                                        setWeekForm({
                                          ...weekForm,
                                          selectedPIs: [...weekForm.selectedPIs, code],
                                        });
                                      } else {
                                        setWeekForm({
                                          ...weekForm,
                                          selectedPIs: weekForm.selectedPIs.filter((c) => c !== code),
                                        });
                                      }
                                    }}
                                    className="mt-0.5"
                                  />
                                  <div>
                                    <div className="flex items-center gap-1.5">
                                      <strong className="block">{pi.code}:</strong>
                                      {pi.gekoppeldePrestatieCode && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-bold">
                                          Prestatie: {pi.gekoppeldePrestatieCode}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] text-stone-600">
                                      {pi.formulering || pi.beschrijving}
                                    </span>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        {/* Field: BOKSA (Kennis, Vaardigheden, Houding) */}
                        <div className="p-3 bg-white rounded-xl border border-stone-200 space-y-3">
                          <div className="flex items-center justify-between">
                            <label className="block text-xs font-bold text-stone-800">
                              BOKSA aan de orde in deze bijeenkomst:
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const pBoksa = generateFieldProposal("boksa", w.week, activeModule);
                                setWeekForm({
                                  ...weekForm,
                                  boksaKennis: pBoksa.kennis.join("; "),
                                  boksaVaardigheden: pBoksa.vaardigheden.join("; "),
                                  boksaHouding: pBoksa.houding.join("; "),
                                });
                              }}
                              className="text-[11px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 font-medium"
                            >
                              Vul BOKSA voorstellen in
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="block text-[11px] font-bold text-stone-700">
                                Kennis (BOKSA)
                              </label>
                              <textarea
                                rows={2}
                                value={weekForm.boksaKennis}
                                onChange={(e) => setWeekForm({ ...weekForm, boksaKennis: e.target.value })}
                                className="w-full text-xs p-2 rounded-lg border border-stone-300"
                                placeholder="Kennisaspecten puntkomma-gescheiden..."
                              />
                              <div className="space-y-1 pt-0.5">
                                <span className="text-[10px] text-stone-500 font-semibold block">Suggesties:</span>
                                <div className="flex flex-wrap gap-1">
                                  {getFieldProposalOptions("boksaKennis", w.week, activeModule).map((opt, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        const current = weekForm.boksaKennis ? weekForm.boksaKennis.split(";").map(s=>s.trim()) : [];
                                        if (!current.includes(opt)) {
                                          setWeekForm({ ...weekForm, boksaKennis: [...current, opt].filter(Boolean).join("; ") });
                                        }
                                      }}
                                      className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-700 hover:bg-emerald-50 hover:text-emerald-900"
                                      title="Klik om toe te voegen"
                                    >
                                      + {opt}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="block text-[11px] font-bold text-stone-700">
                                Vaardigheden (BOKSA)
                              </label>
                              <textarea
                                rows={2}
                                value={weekForm.boksaVaardigheden}
                                onChange={(e) => setWeekForm({ ...weekForm, boksaVaardigheden: e.target.value })}
                                className="w-full text-xs p-2 rounded-lg border border-stone-300"
                                placeholder="Vaardigheden puntkomma-gescheiden..."
                              />
                              <div className="space-y-1 pt-0.5">
                                <span className="text-[10px] text-stone-500 font-semibold block">Suggesties:</span>
                                <div className="flex flex-wrap gap-1">
                                  {getFieldProposalOptions("boksaVaardigheden", w.week, activeModule).map((opt, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        const current = weekForm.boksaVaardigheden ? weekForm.boksaVaardigheden.split(";").map(s=>s.trim()) : [];
                                        if (!current.includes(opt)) {
                                          setWeekForm({ ...weekForm, boksaVaardigheden: [...current, opt].filter(Boolean).join("; ") });
                                        }
                                      }}
                                      className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-700 hover:bg-emerald-50 hover:text-emerald-900"
                                      title="Klik om toe te voegen"
                                    >
                                      + {opt}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="block text-[11px] font-bold text-stone-700">
                                Beroepshouding (BOKSA)
                              </label>
                              <textarea
                                rows={2}
                                value={weekForm.boksaHouding}
                                onChange={(e) => setWeekForm({ ...weekForm, boksaHouding: e.target.value })}
                                className="w-full text-xs p-2 rounded-lg border border-stone-300"
                                placeholder="Beroepshouding puntkomma-gescheiden..."
                              />
                              <div className="space-y-1 pt-0.5">
                                <span className="text-[10px] text-stone-500 font-semibold block">Suggesties:</span>
                                <div className="flex flex-wrap gap-1">
                                  {getFieldProposalOptions("boksaHouding", w.week, activeModule).map((opt, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        const current = weekForm.boksaHouding ? weekForm.boksaHouding.split(";").map(s=>s.trim()) : [];
                                        if (!current.includes(opt)) {
                                          setWeekForm({ ...weekForm, boksaHouding: [...current, opt].filter(Boolean).join("; ") });
                                        }
                                      }}
                                      className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-700 hover:bg-emerald-50 hover:text-emerald-900"
                                      title="Klik om toe te voegen"
                                    >
                                      + {opt}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Field: Werkvormen & Voorbereiding & Oplevering */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="block text-xs font-bold text-stone-800">
                              Didactische Werkvormen
                            </label>
                            <input
                              type="text"
                              value={weekForm.werkvormen}
                              onChange={(e) => setWeekForm({ ...weekForm, werkvormen: e.target.value })}
                              className="w-full text-xs p-2 rounded-lg border border-stone-300 bg-white"
                            />
                            <div className="flex flex-wrap gap-1 pt-1">
                              {getFieldProposalOptions("werkvormen", w.week, activeModule).map((opt, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setWeekForm({ ...weekForm, werkvormen: opt })}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-700 hover:bg-emerald-50"
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="block text-xs font-bold text-stone-800">
                              Voorbereiding / Literatuur
                            </label>
                            <input
                              type="text"
                              value={weekForm.voorbereiding}
                              onChange={(e) => setWeekForm({ ...weekForm, voorbereiding: e.target.value })}
                              className="w-full text-xs p-2 rounded-lg border border-stone-300 bg-white"
                            />
                            <div className="flex flex-wrap gap-1 pt-1">
                              {getFieldProposalOptions("voorbereiding", w.week, activeModule).map((opt, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setWeekForm({ ...weekForm, voorbereiding: opt })}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-700 hover:bg-emerald-50 truncate max-w-full"
                                  title={opt}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="block text-xs font-bold text-stone-800">
                              Opleveren / Tussenproduct
                            </label>
                            <input
                              type="text"
                              value={weekForm.opleveren}
                              onChange={(e) => setWeekForm({ ...weekForm, opleveren: e.target.value })}
                              className="w-full text-xs p-2 rounded-lg border border-stone-300 bg-white"
                            />
                            <div className="flex flex-wrap gap-1 pt-1">
                              {getFieldProposalOptions("opleveren", w.week, activeModule).map((opt, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setWeekForm({ ...weekForm, opleveren: opt })}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-700 hover:bg-emerald-50 truncate max-w-full"
                                  title={opt}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Form Buttons */}
                        <div className="flex justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setEditingWeekNum(null)}
                            className="px-4 py-2 text-xs text-stone-600 hover:text-stone-900"
                          >
                            Annuleren
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveWeek(w.week)}
                            className="px-4 py-2 text-xs font-bold bg-stone-900 text-white rounded-lg shadow-xs hover:bg-stone-800"
                          >
                            Opslaan
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* VIEW MODE */
                      <div className="space-y-3 pt-1 text-xs">
                        {/* Row 1: Assessment & Toetsing */}
                        {w.toetsOmschrijving && (
                          <div className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                            isSummative
                              ? "bg-rose-50/60 border-rose-200 text-rose-950"
                              : isFormative
                              ? "bg-amber-50/60 border-amber-200 text-amber-950"
                              : "bg-stone-50 border-stone-200 text-stone-800"
                          }`}>
                            <span className="font-bold shrink-0 font-mono">
                              {w.toetsCode ? `${w.toetsCode} • ` : ""}{isSummative ? "🎯 Summatieve Toets:" : isFormative ? "📝 Formatieve Feedback:" : "Toetsing:"}
                            </span>
                            <span>{w.toetsOmschrijving}</span>
                          </div>
                        )}

                        {/* Row 2: Prestatie-indicatoren & BOKSA */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {/* Prestatie-indicatoren */}
                          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                            <strong className="text-stone-800 block text-[11px] font-bold uppercase tracking-wider">
                              Prestatie-indicator(en) aan de orde:
                            </strong>
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {w.gekoppeldePrestatieIndicatoren && w.gekoppeldePrestatieIndicatoren.length > 0 ? (
                                w.gekoppeldePrestatieIndicatoren.map((piCode) => {
                                  const matchingPI = (activeModule.leerprestaties || []).find((p) => p.code === piCode || p.id === piCode);
                                  return (
                                    <span
                                      key={piCode}
                                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white border border-stone-300 font-semibold text-stone-900 text-[11px]"
                                      title={matchingPI?.beschrijving || matchingPI?.formulering || ""}
                                    >
                                      <span>{piCode}</span>
                                      {matchingPI?.gekoppeldePrestatieCode && (
                                        <span className="text-[10px] px-1 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono">
                                          {matchingPI.gekoppeldePrestatieCode}
                                        </span>
                                      )}
                                    </span>
                                  );
                                })
                              ) : (
                                <span className="text-stone-500 italic text-[11px]">
                                  {activeModule.leerprestaties?.[0]?.code || "Geen PI expliciet gekoppeld"}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* BOKSA */}
                          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                            <strong className="text-stone-800 block text-[11px] font-bold uppercase tracking-wider">
                              BOKSA Focus in deze bijeenkomst:
                            </strong>
                            <div className="text-[11px] space-y-0.5 text-stone-700">
                              <div>
                                <strong className="text-stone-900">Kennis:</strong>{" "}
                                {w.gekoppeldeBoksa?.kennis?.join(", ") || "-"}
                              </div>
                              <div>
                                <strong className="text-stone-900">Vaardigheid:</strong>{" "}
                                {w.gekoppeldeBoksa?.vaardigheden?.join(", ") || "-"}
                              </div>
                              <div>
                                <strong className="text-stone-900">Houding:</strong>{" "}
                                {w.gekoppeldeBoksa?.houding?.join(", ") || "-"}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Row 3: Werkvormen & Voorbereiding & Oplevering */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-stone-600 pt-1">
                          <div className="p-2 bg-stone-50/50 rounded-lg">
                            <strong className="text-stone-800 block mb-0.5">Didactische Werkvormen:</strong>
                            <span>{w.werkvormen?.join(", ") || "Hoorcollege, Werkcollege"}</span>
                          </div>
                          <div className="p-2 bg-stone-50/50 rounded-lg">
                            <strong className="text-stone-800 block mb-0.5">Voorbereiding / Zelfstudie:</strong>
                            <span>{w.voorbereiding || "-"}</span>
                          </div>
                          <div className="p-2 bg-stone-50/50 rounded-lg">
                            <strong className="text-stone-800 block mb-0.5">Opleveren / Mijlpaal:</strong>
                            <span>{w.opleveren || "-"}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Verification & Next Step Bar */}
      <div
        id="banner-step6-verification"
        className="p-6 rounded-2xl border border-stone-200 bg-white shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h4 className="text-sm font-bold text-stone-900">
              Controleer Dekking van Cursusprogramma (10 Weken per 5 EC)
            </h4>
          </div>
          <p className="text-xs text-stone-500 mt-1 max-w-xl">
            Laat controleren of de weekplanningen didactisch kloppen (10 weken per 5 EC), formatieve feedbackmomenten bevatten en toewerken naar de summatieve toetsing.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="btn-open-prompts-stap-9"
            type="button"
            onClick={() => openPromptModalForStep(9)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-750 hover:bg-indigo-100 shadow-2xs transition-colors cursor-pointer"
            title="Bekijk de geteste AI-prompts voor Cursusprogramma (Stap 9)"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Prompt Opties</span>
          </button>

          <button
            id="btn-check-cursusprogramma-coverage"
            type="button"
            onClick={onOpenCoverageModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 shadow-2xs transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Controleer Dekking Nu</span>
          </button>

          <button
            id="btn-step6-approve-and-next"
            type="button"
            onClick={() => {
              if (status?.isControlled) {
                approveStep(9);
              } else {
                onOpenCoverageModal();
              }
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-sm transition-colors"
          >
            <span>
              {status?.isApproved
                ? "Ga naar Stap 10: Les Leeractiviteiten"
                : "Controleer & Goedkeuren voor Stap 10"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
