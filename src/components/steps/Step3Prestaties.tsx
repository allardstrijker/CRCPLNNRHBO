import React, { useState } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { Eindprestatie } from "../../types";
import { formatPrestatieCode, parseDeeltaakNumbers } from "../../utils/codeNumbering";
import { normalizeTaskCode } from "../../utils/strategischeThemasUtil";
import { ConfirmModal } from "../ConfirmModal";
import {
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldCheck,
  ArrowRight,
  Award,
  Sparkles,
  RefreshCw,
  Check,
  ListChecks,
  FileText,
} from "lucide-react";

interface Step3PrestatiesProps {
  onOpenCoverageModal: () => void;
}

export const Step3Prestaties: React.FC<Step3PrestatiesProps> = ({
  onOpenCoverageModal,
}) => {
  const {
    dossier,
    addEindprestatie,
    updateEindprestatie,
    deleteEindprestatie,
    generateAllPrestaties,
    generateDeeltaakPrestaties,
    stepStatuses,
    approveStep,
    openPromptModalForStep,
    togglePrestatieInThema,
  } = useCurriculum();

  const profile = dossier.beroepsprofiel || ({} as any);
  const kerntaken = profile?.kerntaken || [];
  const status = stepStatuses[5];

  const [selectedDtId, setSelectedDtId] = useState<string>(() => {
    for (const kt of kerntaken) {
      if (kt.deeltaken && kt.deeltaken.length > 0) {
        return kt.deeltaken[0].id;
      }
    }
    return "";
  });

  const [isAdding, setIsAdding] = useState(false);
  const [editingPresId, setEditingPresId] = useState<string | null>(null);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{ id: string; titel: string } | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const [selectedAddThemes, setSelectedAddThemes] = useState<string[]>([]);
  const [activeThemeMenuPresId, setActiveThemeMenuPresId] = useState<string | null>(null);

  const availableThemes = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];

  const [formData, setFormData] = useState<{
    code: string;
    titel: string;
    beschrijving: string;
    beoordelingscriteria: string;
  }>({
    code: "",
    titel: "",
    beschrijving: "",
    beoordelingscriteria: "",
  });

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 3500);
  };

  // Find active deeltaak and its parent kerntaak
  let activeDeeltaak = null;
  let parentKerntaak = null;
  for (const kt of kerntaken) {
    const found = kt.deeltaken?.find((d) => d.id === selectedDtId);
    if (found) {
      activeDeeltaak = found;
      parentKerntaak = kt;
      break;
    }
  }

  const prestaties = activeDeeltaak?.prestaties || [];
  const canAddMore = prestaties.length < 3;

  // Overview metrics
  const totalDeeltaken = kerntaken.reduce((acc, k) => acc + (k.deeltaken?.length || 0), 0);
  const totalPrestaties = kerntaken.reduce(
    (acc, k) =>
      acc + (k.deeltaken?.reduce((pAcc, d) => pAcc + (d.prestaties?.length || 0), 0) || 0),
    0
  );
  const deeltakenZonderPrestaties = kerntaken.flatMap((k) =>
    (k.deeltaken || []).filter((d) => !d.prestaties || d.prestaties.length === 0)
  );

  const handleGenerateAll = () => {
    const res = generateAllPrestaties();
    showToast(res.message);
  };

  const handleGenerateForActive = () => {
    if (!activeDeeltaak) return;
    const res = generateDeeltaakPrestaties(activeDeeltaak.id);
    showToast(res.message);
  };

  const startAdd = () => {
    if (!activeDeeltaak || !canAddMore) return;
    setIsAdding(true);
    setEditingPresId(null);
    setSelectedAddThemes([]);
    const { ktNum, dtNum } = parseDeeltaakNumbers(activeDeeltaak.code);
    setFormData({
      code: formatPrestatieCode(ktNum, dtNum, prestaties.length + 1),
      titel: "",
      beschrijving: "",
      beoordelingscriteria: "",
    });
  };

  const startEdit = (p: Eindprestatie) => {
    setIsAdding(false);
    setEditingPresId(p.id);
    const linkedCodes = availableThemes
      .filter(
        (st) =>
          (p.strategischeThemas || []).includes(st.code) ||
          (p.strategischeThemas || []).includes(st.id) ||
          (st.koppelingen?.prestaties || []).some(
            (c) => normalizeTaskCode(c) === normalizeTaskCode(p.code)
          ) ||
          (st.koppelingen?.eindprestaties || []).some(
            (c) => normalizeTaskCode(c) === normalizeTaskCode(p.code)
          )
      )
      .map((st) => st.code);
    setSelectedAddThemes(linkedCodes);
    setFormData({
      code: p.code,
      titel: p.titel || p.omschrijving,
      beschrijving: p.beschrijving || p.omschrijving,
      beoordelingscriteria: p.beoordelingscriteria?.join("\n") || "",
    });
  };

  const cancelForm = () => {
    setIsAdding(false);
    setEditingPresId(null);
    setSelectedAddThemes([]);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeeltaak || !formData.titel.trim() || !formData.beschrijving.trim()) return;

    // Support both newline and comma separated criteria
    const rawCriteria = formData.beoordelingscriteria.includes("\n")
      ? formData.beoordelingscriteria.split("\n")
      : formData.beoordelingscriteria.split(",");

    const criteriaList = rawCriteria
      .map((c) => c.trim())
      .filter(Boolean);

    if (isAdding) {
      addEindprestatie(activeDeeltaak.id, {
        code: formData.code,
        titel: formData.titel,
        omschrijving: formData.beschrijving,
        beschrijving: formData.beschrijving,
        strategischeThemas: selectedAddThemes,
        beoordelingscriteria: criteriaList.length > 0 ? criteriaList : [
          `Methodische verantwoording conform HBO Bachelor standaarden voor ${activeDeeltaak.titel}.`,
          `Kwaliteit en praktische toepasbaarheid van het beroepsproduct.`,
        ],
        zelcomNiveau: "Hoog",
      });
      selectedAddThemes.forEach((code) => {
        const matchingThema = availableThemes.find((t) => t.code === code);
        if (matchingThema) {
          togglePrestatieInThema(matchingThema.id, formData.code);
        }
      });
      setIsAdding(false);
      setSelectedAddThemes([]);
      showToast(`Prestatie ${formData.code} succesvol toegevoegd!`);
    } else if (editingPresId) {
      updateEindprestatie(activeDeeltaak.id, editingPresId, {
        code: formData.code,
        titel: formData.titel,
        omschrijving: formData.beschrijving,
        beschrijving: formData.beschrijving,
        strategischeThemas: selectedAddThemes,
        beoordelingscriteria: criteriaList,
      });
      // Synchroniseer thema-koppelingen
      availableThemes.forEach((st) => {
        const shouldBeLinked = selectedAddThemes.includes(st.code);
        const isCurrentlyLinked =
          (st.koppelingen?.prestaties || []).some(
            (c) => normalizeTaskCode(c) === normalizeTaskCode(formData.code)
          ) ||
          (st.koppelingen?.eindprestaties || []).some(
            (c) => normalizeTaskCode(c) === normalizeTaskCode(formData.code)
          );
        if (shouldBeLinked !== isCurrentlyLinked) {
          togglePrestatieInThema(st.id, formData.code);
        }
      });
      setEditingPresId(null);
      setSelectedAddThemes([]);
      showToast(`Prestatie ${formData.code} gewijzigd!`);
    }
  };

  const handleDelete = (presId: string, titel?: string) => {
    if (!activeDeeltaak) return;
    setDeleteConfirmItem({ id: presId, titel: titel || "deze prestatie" });
  };

  const executeDelete = () => {
    if (activeDeeltaak && deleteConfirmItem) {
      deleteEindprestatie(activeDeeltaak.id, deleteConfirmItem.id);
      setDeleteConfirmItem(null);
      showToast("Prestatie verwijderd.");
    }
  };

  return (
    <div id="step-3-prestaties-container" className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Toast */}
      {feedbackToast && (
        <div
          id="toast-step3"
          className="fixed bottom-6 right-6 z-50 px-4 py-3 bg-stone-900 text-white text-xs font-semibold rounded-xl shadow-lg flex items-center gap-2 border border-stone-700"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {/* Header & Main Generator CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
            Stap 5: Prestaties op Eindniveau
          </div>
          <h1 className="text-xl font-bold text-stone-900">
            Prestaties op Eindniveau & Beoordelingscriteria
          </h1>
          <p className="text-xs text-stone-500 mt-1 max-w-2xl">
            Definieer de concrete beroepsprestaties op eindniveau van de opleiding (HBO Bachelor / NLQF 6).
            Elke deeltaak bevat <strong>maximaal 3 zelfstandige prestaties zonder stappen of onderlinge volgordelijkheid</strong>, voorzien van bijbehorende beoordelingscriteria.
          </p>
        </div>

        {/* Action button to generate all missing prestaties */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            id="btn-generate-all-prestaties"
            type="button"
            onClick={handleGenerateAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-lg bg-[#D91E0F] text-white hover:bg-[#B91A10] shadow-sm transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Genereer Prestaties & Criteria voor Alle Deeltaken</span>
          </button>
        </div>
      </div>

      {/* Definitie Prestaties: Zelfstandige eindprestaties zonder volgordelijkheid */}
      <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-900 text-xs space-y-1.5">
        <div className="flex items-center gap-2 font-bold text-amber-950">
          <FileText className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Uitgangspunt Prestaties op Eindniveau (Op zichzelf staand, zonder volgordelijkheid)</span>
        </div>
        <p className="text-[11px] text-amber-800 leading-relaxed">
          Formuleer elke prestatie als een <strong>op zichzelf staand beroepsproduct of -resultaat</strong> dat los beoordeeld wordt. Neem <strong>géén stappen, fasen of onderlinge volgordelijkheid</strong> op (vermijd aanduidingen als &ldquo;Stap 1:&rdquo;, &ldquo;Fase 1:&rdquo;, &ldquo;Eerst...&rdquo;, &ldquo;Vervolgens...&rdquo; of oplopende procesnummering).
        </p>
      </div>

      {/* Warning banner if any deeltaken miss prestaties */}
      {deeltakenZonderPrestaties.length > 0 ? (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <strong>Let op:</strong> Er zijn nog {deeltakenZonderPrestaties.length} deelta(a)k(en) zonder prestaties op eindniveau.
            </div>
          </div>
          <button
            type="button"
            onClick={handleGenerateAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D91E0F] text-white font-bold text-xs hover:bg-[#B91A10] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Nu automatisch genereren inclusief criteria</span>
          </button>
        </div>
      ) : (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Alle <strong>{totalDeeltaken}</strong> deeltaken zijn voorzien van prestaties op eindniveau (in totaal <strong>{totalPrestaties}</strong> prestaties met beoordelingscriteria).
            </span>
          </div>
          <span className="text-[11px] font-bold text-emerald-800">
            Kwaliteitsnorm 100% voldaan
          </span>
        </div>
      )}

      {/* Selector: Deeltaken Grouped by Kerntaak */}
      <div className="p-4 bg-white rounded-xl border border-stone-200 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
            Kies een deeltaak om de prestaties en beoordelingscriteria in te zien of te bewerken:
          </label>
          <span className="text-xs text-stone-500 font-medium">
            {totalPrestaties} prestaties verdeeld over {totalDeeltaken} deeltaken
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {kerntaken.flatMap((kt) =>
            (kt.deeltaken || []).map((dt) => {
              const isSelected = dt.id === selectedDtId;
              const pCount = dt.prestaties?.length || 0;
              return (
                <button
                  key={dt.id}
                  id={`select-dt-btn-${dt.code}`}
                  type="button"
                  onClick={() => {
                    setSelectedDtId(dt.id);
                    cancelForm();
                  }}
                  className={`p-2.5 rounded-lg border text-left transition-all text-xs ${
                    isSelected
                      ? "bg-stone-900 text-white border-stone-900 shadow-xs"
                      : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="font-bold font-mono text-[11px]">{dt.code}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        isSelected
                          ? "bg-stone-800 text-stone-200"
                          : pCount >= 1
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {pCount}/3 prestaties
                    </span>
                  </div>
                  <div className="font-medium line-clamp-1">{dt.titel}</div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Active Deeltaak Card & Prestaties */}
      {activeDeeltaak && (
        <div className="space-y-4">
          <div className="p-5 bg-stone-50 rounded-xl border border-stone-200 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-stone-500 font-semibold">
                Moeder-kerntaak: {parentKerntaak?.code} - {parentKerntaak?.titel}
              </div>
              <h3 className="text-base font-bold text-stone-900 mt-0.5">
                {activeDeeltaak.code}: {activeDeeltaak.titel}
              </h3>
              <p className="text-xs text-stone-600 mt-1 max-w-2xl leading-relaxed">
                {activeDeeltaak.beschrijving}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-stone-200 text-stone-800">
                {prestaties.length} / 3 Prestaties
              </span>

              {prestaties.length === 0 ? (
                <button
                  id="btn-gen-for-active-dt"
                  type="button"
                  onClick={handleGenerateForActive}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] text-white hover:bg-[#B91A10] shadow-xs transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Genereer voor deze deeltaak</span>
                </button>
              ) : (
                <button
                  id="btn-regen-for-active-dt"
                  type="button"
                  onClick={handleGenerateForActive}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] text-white hover:bg-[#B91A10] shadow-xs transition-colors cursor-pointer"
                  title="Genereer opnieuw"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Hergenereer</span>
                </button>
              )}

              <button
                id="btn-add-prestatie"
                type="button"
                disabled={!canAddMore}
                onClick={startAdd}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-colors"
                title={!canAddMore ? "Maximaal 3 prestaties per deeltaak toegestaan" : undefined}
              >
                <Plus className="w-4 h-4" />
                <span>Handmatig Toevoegen</span>
              </button>
            </div>
          </div>

          {/* Edit/Add Form */}
          {(isAdding || editingPresId) && (
            <form
              id="form-prestatie-edit"
              onSubmit={handleSave}
              className="p-6 rounded-xl border-2 border-stone-900 bg-white shadow-md space-y-4"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h3 className="text-sm font-bold text-stone-900">
                  {isAdding
                    ? `Nieuwe Prestatie toevoegen aan ${activeDeeltaak.code}`
                    : "Prestatie op Eindniveau & Beoordelingscriteria Bewerken"}
                </h3>
                <span className="text-xs text-stone-500">
                  Stap 5: Prestatie op Eindniveau (NLQF 6)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="input-pres-code" className="block text-xs font-bold text-stone-700 mb-1">
                    Prestatie Code *
                  </label>
                  <input
                    id="input-pres-code"
                    type="text"
                    required
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full text-xs p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="input-pres-titel" className="block text-xs font-bold text-stone-700 mb-1">
                    Prestatie Titel (Op zichzelf staand, zonder stap-aanduiding) *
                  </label>
                  <input
                    id="input-pres-titel"
                    type="text"
                    required
                    value={formData.titel}
                    onChange={(e) => setFormData({ ...formData, titel: e.target.value })}
                    placeholder="bijv. Integraal Diagnose- en Adviesrapport"
                    className="w-full text-xs p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="textarea-pres-beschrijving" className="block text-xs font-bold text-stone-700 mb-1">
                  Omschrijving van de Eindprestatie (Zonder stappen of onderlinge volgordelijkheid) *
                </label>
                <textarea
                  id="textarea-pres-beschrijving"
                  required
                  rows={3}
                  value={formData.beschrijving}
                  onChange={(e) => setFormData({ ...formData, beschrijving: e.target.value })}
                  placeholder="Wat levert de afgestudeerde HBO-professional op en wat toont deze aan op eindniveau (zonder stappenplan of volgordelijkheid)?"
                  className="w-full text-xs p-3 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900 leading-relaxed"
                />
              </div>

              <div>
                <label htmlFor="textarea-pres-criteria" className="block text-xs font-bold text-stone-700 mb-1">
                  Beoordelingscriteria (elk criterium op een nieuwe regel of komma-gescheiden) *
                </label>
                <textarea
                  id="textarea-pres-criteria"
                  rows={4}
                  value={formData.beoordelingscriteria}
                  onChange={(e) => setFormData({ ...formData, beoordelingscriteria: e.target.value })}
                  placeholder="Methodische verantwoording conform HBO standaarden&#10;Kwaliteit en praktische toepasbaarheid van het beroepsproduct&#10;Stakeholderbetrokkenheid en validatie"
                  className="w-full text-xs p-3 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900 font-mono text-[11px]"
                />
                <span className="text-[11px] text-stone-500 mt-1 block">
                  Definieer 2 tot 4 op zichzelf staande kwaliteits- en toetscriteria zonder volgordelijkheid.
                </span>
              </div>

              {availableThemes.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    Gekoppelde Strategische Thema's (integreer instellingsvisie in eindprestatie & criteria):
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {availableThemes.map((st) => {
                      const isSelected = selectedAddThemes.includes(st.code);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setSelectedAddThemes(
                              isSelected
                                ? selectedAddThemes.filter((c) => c !== st.code)
                                : [...selectedAddThemes, st.code]
                            );
                          }}
                          className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition flex items-center gap-1.5 cursor-pointer ${
                            isSelected
                              ? "bg-emerald-700 text-white border-emerald-700 font-bold shadow-2xs"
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

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  id="btn-cancel-pres-form"
                  type="button"
                  onClick={cancelForm}
                  className="px-3.5 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 rounded-lg cursor-pointer"
                >
                  Annuleren
                </button>
                <button
                  id="btn-save-pres-form"
                  type="submit"
                  className="px-4 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-xs cursor-pointer"
                >
                  {isAdding ? "Prestatie Toevoegen" : "Wijzigingen Opslaan"}
                </button>
              </div>
            </form>
          )}

          {/* Prestaties Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {prestaties.length === 0 ? (
              <div className="md:col-span-3 p-8 text-center rounded-xl border border-dashed border-stone-300 bg-stone-50">
                <Award className="w-8 h-8 mx-auto text-stone-400 mb-2" />
                <h4 className="text-xs font-bold text-stone-700">
                  Nog geen eindprestaties voor {activeDeeltaak.code}
                </h4>
                <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1 mb-4">
                  Genereer direct prestaties inclusief beoordelingscriteria voor deze deeltaak of voeg ze handmatig toe.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleGenerateForActive}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] text-white hover:bg-[#B91A10] shadow-xs cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Genereer Prestaties & Criteria</span>
                  </button>
                  <button
                    id="btn-empty-add-pres"
                    type="button"
                    onClick={startAdd}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Handmatig toevoegen</span>
                  </button>
                </div>
              </div>
            ) : (
              prestaties.map((p, idx) => {
                const pLinkedThemes = availableThemes.filter((st) =>
                  (p.strategischeThemas || []).includes(st.code) ||
                  (p.strategischeThemas || []).includes(st.id) ||
                  (st.koppelingen?.prestaties || []).some(
                    (c) => normalizeTaskCode(c) === normalizeTaskCode(p.code)
                  ) ||
                  (st.koppelingen?.eindprestaties || []).some(
                    (c) => normalizeTaskCode(c) === normalizeTaskCode(p.code)
                  )
                );
                const pUnlinkedThemes = availableThemes.filter(
                  (st) => !pLinkedThemes.some((lt) => lt.id === st.id)
                );

                return (
                  <div
                    key={p.id}
                    id={`card-prestatie-${p.code}`}
                    className="p-5 rounded-xl border border-stone-200 bg-white shadow-2xs flex flex-col justify-between space-y-4 hover:border-stone-300 transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-900">
                            {p.code} (Prestatie {idx + 1}/3)
                          </span>

                          {/* Gekoppelde Strategische Thema's (ST) */}
                          {pLinkedThemes.map((st) => (
                            <span
                              key={st.id}
                              className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1"
                              title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              <span>{st.code}</span>
                              <button
                                type="button"
                                onClick={() => togglePrestatieInThema(st.id, p.code)}
                                className="ml-0.5 text-emerald-400 hover:text-rose-600 transition font-bold"
                                title={`Koppeling met ${st.code} verwijderen`}
                              >
                                ×
                              </button>
                            </span>
                          ))}

                          {/* Dropdown to add theme link */}
                          {pUnlinkedThemes.length > 0 && (
                            <div className="relative inline-block">
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveThemeMenuPresId(
                                    activeThemeMenuPresId === p.id ? null : p.id
                                  )
                                }
                                className="text-[10px] font-semibold px-2 py-0.5 rounded border border-dashed border-stone-300 hover:border-emerald-400 bg-stone-50 hover:bg-emerald-50/50 text-stone-600 hover:text-emerald-800 transition inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>+ Koppel Thema</span>
                                <span className="text-[9px]">▾</span>
                              </button>

                              {activeThemeMenuPresId === p.id && (
                                <div className="absolute left-0 mt-1 z-30 w-64 p-1.5 bg-white border border-stone-200 rounded-xl shadow-lg space-y-1">
                                  <div className="text-[10px] font-bold text-stone-500 px-2 py-1 uppercase tracking-wider">
                                    Koppel Thema aan {p.code}:
                                  </div>
                                  {pUnlinkedThemes.map((st) => (
                                    <button
                                      key={st.id}
                                      type="button"
                                      onClick={() => {
                                        togglePrestatieInThema(st.id, p.code);
                                        setActiveThemeMenuPresId(null);
                                      }}
                                      className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-emerald-50 text-stone-800 hover:text-emerald-900 transition flex items-center justify-between cursor-pointer"
                                    >
                                      <span className="font-mono font-bold text-emerald-700">{st.code}</span>
                                      <span className="truncate max-w-[150px] text-stone-600">{st.titel}</span>
                                      <span className="text-emerald-600 font-bold">+</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                      <div className="flex items-center gap-1">
                        <button
                          id={`btn-edit-pres-${p.code}`}
                          type="button"
                          onClick={() => startEdit(p)}
                          className="p-1.5 text-stone-400 hover:text-stone-900 rounded hover:bg-stone-100"
                          title="Bewerken"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          id={`btn-delete-pres-${p.code}`}
                          type="button"
                          onClick={() => handleDelete(p.id, p.titel)}
                          className="p-1.5 text-stone-400 hover:text-rose-600 rounded hover:bg-rose-50"
                          title="Verwijderen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-stone-900 leading-snug">
                      {p.titel || p.omschrijving}
                    </h4>

                    <p className="text-xs text-stone-600 leading-relaxed bg-stone-50/70 p-3 rounded-lg border border-stone-100">
                      {p.beschrijving || p.omschrijving}
                    </p>
                  </div>

                  {/* Beoordelingscriteria Section */}
                  <div className="pt-3 border-t border-stone-100 space-y-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-700">
                      <ListChecks className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Beoordelingscriteria:</span>
                    </div>

                    {p.beoordelingscriteria && p.beoordelingscriteria.length > 0 ? (
                      <ul className="space-y-1.5">
                        {p.beoordelingscriteria.map((crit, cIdx) => (
                          <li
                            key={cIdx}
                            className="text-[11px] text-stone-700 leading-tight flex items-start gap-1.5"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0 mt-1.5" />
                            <span>{crit}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-[11px] text-stone-400 italic">
                        Nog geen specifieke beoordelingscriteria vastgelegd.
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          </div>
        </div>
      )}

      {/* Verification & Approval Bar */}
      <div
        id="banner-step3-verification"
        className="p-6 rounded-xl border border-stone-200 bg-white shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h4 className="text-sm font-bold text-stone-900">
              Kwaliteitscontrole & Goedkeuring Stap 5
            </h4>
          </div>
          <p className="text-xs text-stone-500 mt-1 max-w-xl">
            Controleer of alle prestaties op eindniveau en hun beoordelingscriteria voldoen aan de HBO Bachelor
            (NLQF 6) standaarden. Na goedkeuring ontgrendel je Stap 6: Opleidingsprogramma.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="btn-open-prompts-stap-5"
            type="button"
            onClick={() => openPromptModalForStep(5)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-750 hover:bg-indigo-100 shadow-2xs transition-colors cursor-pointer"
            title="Bekijk de geteste AI-prompts voor Beroepsprestaties op Eindniveau (Stap 5)"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Prompt Opties</span>
          </button>

          <button
            id="btn-check-prestaties-coverage"
            type="button"
            onClick={onOpenCoverageModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 shadow-2xs transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Controleer Kwaliteit Nu</span>
          </button>

          <button
            id="btn-step3-approve-and-next"
            type="button"
            onClick={() => {
              approveStep(5);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-sm transition-colors"
          >
            <span>
              {status?.isApproved
                ? "Ga naar Stap 6: Opleidingsprogramma"
                : "Goedkeuren & Door naar Stap 6"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteConfirmItem)}
        title="Eindprestatie Verwijderen"
        message={`Weet je zeker dat je de beroepsprestatie "${deleteConfirmItem?.titel}" wilt verwijderen?`}
        confirmText="Ja, verwijder prestatie"
        cancelText="Annuleren"
        isDestructive={true}
        onConfirm={executeDelete}
        onClose={() => setDeleteConfirmItem(null)}
      />
    </div>
  );
};
