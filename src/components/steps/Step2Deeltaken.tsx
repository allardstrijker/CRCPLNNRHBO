import React, { useState } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { Deeltaak, ZelcomLevel, ZELCOM_DEFINITIONS } from "../../types";
import { formatDeeltaakCode, parseKerntaakNumber } from "../../utils/codeNumbering";
import {
  getDeeltaakLinkedThemas,
  DEELTAAK_MIN_THEMES,
  DEELTAAK_MAX_THEMES,
} from "../../utils/strategischeThemasUtil";
import { ConfirmModal } from "../ConfirmModal";
import {
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Info,
  ShieldCheck,
  ArrowRight,
  Layers,
  BookOpen,
  Sparkles,
  Link2,
} from "lucide-react";

interface Step2DeeltakenProps {
  onOpenCoverageModal: () => void;
}

export const Step2Deeltaken: React.FC<Step2DeeltakenProps> = ({
  onOpenCoverageModal,
}) => {
  const {
    dossier,
    addDeeltaak,
    updateDeeltaak,
    deleteDeeltaak,
    stepStatuses,
    approveStep,
    openPromptModalForStep,
    toggleDeeltaakInThema,
    autoLinkDeeltakenThemes,
    setCurrentStep,
  } = useCurriculum();

  const profile = dossier.beroepsprofiel || ({} as any);
  const kerntaken = profile?.kerntaken || [];
  const status = stepStatuses[4];

  const [selectedKerntaakId, setSelectedKerntaakId] = useState<string>(
    kerntaken[0]?.id || ""
  );

  const [isAdding, setIsAdding] = useState(false);
  const [editingDtId, setEditingDtId] = useState<string | null>(null);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{ id: string; titel: string } | null>(null);
  const [selectedAddThemes, setSelectedAddThemes] = useState<string[]>([]);
  const [formThemeError, setFormThemeError] = useState<string | null>(null);
  const [activeThemeMenuDtId, setActiveThemeMenuDtId] = useState<string | null>(null);

  const availableThemes = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];

  const [formData, setFormData] = useState<{
    code: string;
    titel: string;
    beschrijving: string;
    zelcomNiveau: ZelcomLevel;
  }>({
    code: "",
    titel: "",
    beschrijving: "",
    zelcomNiveau: "Midden",
  });

  const activeKerntaak = kerntaken.find((k) => k.id === selectedKerntaakId) || kerntaken[0];
  const deeltaken = activeKerntaak?.deeltaken || [];

  const totalDeeltaken = kerntaken.reduce((acc, k) => acc + (k.deeltaken?.length || 0), 0);
  const kerntakenWithInvalidDeeltaken = kerntaken.filter((k) => {
    const dtCount = k.deeltaken?.length || 0;
    return dtCount < 2 || dtCount > 8;
  });
  const isDeeltakenNormMet =
    kerntaken.length > 0 && kerntakenWithInvalidDeeltaken.length === 0;

  const deeltakenThemeIssues =
    availableThemes.length > 0
      ? kerntaken.flatMap((kt) =>
          (kt.deeltaken || [])
            .map((dt) => ({
              dt,
              linkedCount: getDeeltaakLinkedThemas(dt, availableThemes).length,
            }))
            .filter(
              ({ linkedCount }) =>
                linkedCount < DEELTAAK_MIN_THEMES || linkedCount > DEELTAAK_MAX_THEMES
            )
        )
      : [];
  const isThemeNormMet = availableThemes.length === 0 || deeltakenThemeIssues.length === 0;

  const startAdd = () => {
    if (!activeKerntaak) return;
    setIsAdding(true);
    setEditingDtId(null);
    setFormThemeError(null);
    setSelectedAddThemes(
      availableThemes.length === 1 ? [availableThemes[0].code] : []
    );
    const ktNum = parseKerntaakNumber(activeKerntaak.code);
    setFormData({
      code: formatDeeltaakCode(ktNum, deeltaken.length + 1),
      titel: "",
      beschrijving: "",
      zelcomNiveau: activeKerntaak.zelcomNiveau || "Midden",
    });
  };

  const startEdit = (dt: Deeltaak) => {
    setIsAdding(false);
    setEditingDtId(dt.id);
    setFormThemeError(null);
    const linkedCodes = getDeeltaakLinkedThemas(dt, availableThemes).map((st) => st.code);
    setSelectedAddThemes(linkedCodes);
    setFormData({
      code: dt.code,
      titel: dt.titel,
      beschrijving: dt.beschrijving,
      zelcomNiveau: dt.zelcomNiveau || "Midden",
    });
  };

  const cancelForm = () => {
    setIsAdding(false);
    setEditingDtId(null);
    setSelectedAddThemes([]);
    setFormThemeError(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKerntaak || !formData.titel.trim() || !formData.beschrijving.trim()) return;

    if (
      availableThemes.length > 0 &&
      (selectedAddThemes.length < DEELTAAK_MIN_THEMES ||
        selectedAddThemes.length > DEELTAAK_MAX_THEMES)
    ) {
      setFormThemeError(
        `Koppel aan elke deeltaak minimaal ${DEELTAAK_MIN_THEMES} en maximaal ${DEELTAAK_MAX_THEMES} strategische thema's.`
      );
      return;
    }

    setFormThemeError(null);

    if (isAdding) {
      addDeeltaak(activeKerntaak.id, {
        ...formData,
        strategischeThemas: selectedAddThemes,
      });
      setIsAdding(false);
      setSelectedAddThemes([]);
    } else if (editingDtId) {
      updateDeeltaak(activeKerntaak.id, editingDtId, {
        ...formData,
        strategischeThemas: selectedAddThemes,
      });
      setEditingDtId(null);
      setSelectedAddThemes([]);
    }
  };

  const handleDelete = (dtId: string, titel: string) => {
    if (!activeKerntaak) return;
    setDeleteConfirmItem({ id: dtId, titel });
  };

  const executeDelete = () => {
    if (activeKerntaak && deleteConfirmItem) {
      deleteDeeltaak(activeKerntaak.id, deleteConfirmItem.id);
      setDeleteConfirmItem(null);
    }
  };

  return (
    <div id="step-2-deeltaken-container" className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* 1. Header & Quality Rule */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
            Stap 4: Deeltaken per Kerntaak
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-stone-900">
              Deeltaken & Handelingssituaties ({totalDeeltaken} totaal)
            </h1>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                isDeeltakenNormMet
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-amber-50 text-amber-800 border-amber-300"
              }`}
            >
              {isDeeltakenNormMet
                ? "✓ Voldoet aan richtlijn (2–8 deeltaken per kerntaak)"
                : `⚠️ Richtlijn: 2–8 deeltaken per kerntaak (${kerntakenWithInvalidDeeltaken
                    .map((k) => `${k.code}: ${k.deeltaken?.length || 0}`)
                    .join(", ")})`}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                availableThemes.length === 0
                  ? "bg-stone-100 text-stone-700 border-stone-300"
                  : isThemeNormMet
                  ? "bg-sky-50 text-sky-800 border-sky-300"
                  : "bg-amber-50 text-amber-800 border-amber-300"
              }`}
            >
              {availableThemes.length === 0
                ? "ℹ️ Nog geen thema's in Stap 2"
                : isThemeNormMet
                ? "✓ Thema's gekoppeld (1–3 per deeltaak)"
                : `⚠️ Thema's: min. 1, max. 3 (${deeltakenThemeIssues.length} ${
                    deeltakenThemeIssues.length === 1 ? "aandachtspunt" : "aandachtspunten"
                  })`}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Werk per kerntaak de deeltaken uit (codering DT1.1, DT1.2, ...) inclusief heldere deeltaakbeschrijvingen.
            Richtlijn: minimaal 2 en maximaal 8 deeltaken per kerntaak, en per deeltaak minimaal 1 en maximaal 3 strategische thema&apos;s.
          </p>
        </div>

        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center gap-2 max-w-md">
          <Info className="w-4 h-4 text-blue-600 shrink-0" />
          <span>
            <strong>BOKSA Scheiding:</strong> De BOKSA wordt pas in een cursus (Stap 5) uitgewerkt. Niet eerder!
          </span>
        </div>
      </div>

      {/* Begrippenlijst Kaders: Deeltaken als Zelfstandige Onderdelen zonder Volgordelijkheid */}
      <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-900 text-xs space-y-2">
        <div className="flex items-center gap-2 font-bold text-amber-950">
          <BookOpen className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Definitie Deeltaken (Op zichzelf uit te voeren onderdelen van een kerntaak)</span>
        </div>
        <p className="text-amber-900/90 leading-relaxed italic">
          &ldquo;Deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak in de beroepspraktijk, zonder onderlinge volgordelijkheid.&rdquo;
        </p>
        <p className="text-[11px] text-amber-800">
          <strong>Uitgangspunt:</strong> Formuleer elke deeltaak als een zelfstandig uitvoerbaar beroepsonderdeel dat los van andere deeltaken uit te voeren is. Neem <strong>géén stappen of volgordelijkheid</strong> op in een deeltaak (dus vermijd aanduidingen als &ldquo;Stap 1:&rdquo;, &ldquo;Stap 2:&rdquo;, &ldquo;Fase 1&rdquo;, &ldquo;Eerst...&rdquo; of &ldquo;Vervolgens...&rdquo;).
        </p>
      </div>

      {/* Landelijk Opleidingsprofiel Basis & Strategische Thema's Integratie Banner */}
      <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/80 text-sky-950 text-xs flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2 font-bold text-sky-950">
            <Sparkles className="w-4 h-4 text-sky-600 shrink-0" />
            <span>Landelijk Opleidingsprofiel als Fundament &amp; Koppeling Strategische Thema&apos;s (1–3 per deeltaak)</span>
          </div>
          <p className="text-sky-900/90 leading-relaxed">
            Deeltaken operationaliseren het <strong>Landelijk Opleidingsprofiel</strong> in authentieke beroepssituaties, verrijkt met de <strong>strategische thema&apos;s</strong> ({availableThemes.map((t) => t.code).join(", ") || "ST 1, ST 2"}). Koppel aan elke deeltaak <strong>minimaal 1 en maximaal 3</strong> strategische thema&apos;s.
          </p>
        </div>

        {availableThemes.length > 0 && totalDeeltaken > 0 && (
          <button
            id="btn-auto-link-deeltaken-themes"
            type="button"
            onClick={autoLinkDeeltakenThemes}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-xs transition cursor-pointer shrink-0"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Thema&apos;s Auto-koppelen (1–3)</span>
          </button>
        )}
      </div>

      {availableThemes.length === 0 ? (
        <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 text-stone-700 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-stone-500 shrink-0" />
            <span>
              Er zijn nog geen strategische thema&apos;s vastgelegd in Stap 2. Voeg daar eerst thema&apos;s toe om ze in Stap 4 (1–3 per deeltaak) te koppelen.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCurrentStep(2)}
            className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 font-bold text-xs cursor-pointer"
          >
            Naar Stap 2: Strategische Thema&apos;s
          </button>
        </div>
      ) : (
        deeltakenThemeIssues.length > 0 && (
          <div
            id="banner-deeltaken-themas-warning"
            className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-1 max-w-3xl">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {deeltakenThemeIssues.length}{" "}
                  {deeltakenThemeIssues.length === 1 ? "deeltaak voldoet" : "deeltaken voldoen"} nog niet aan de richtlijn van 1–3 strategische thema&apos;s
                </span>
              </div>
              <p className="text-amber-900">
                Betrokken deeltaken:{" "}
                <strong>
                  {deeltakenThemeIssues
                    .map(({ dt, linkedCount }) => `${dt.code} (${linkedCount})`)
                    .join(", ")}
                </strong>
                . Koppel handmatig op de kaarten of klik op &ldquo;Direct Auto-koppelen&rdquo;.
              </p>
            </div>
            <button
              type="button"
              onClick={autoLinkDeeltakenThemes}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Direct Auto-koppelen</span>
            </button>
          </div>
        )
      )}

      {/* 2. Kerntaken Selector Tabs */}
      <div className="flex border-b border-stone-200 overflow-x-auto gap-2">
        {kerntaken.map((kt) => {
          const isSelected = kt.id === selectedKerntaakId;
          const countDt = kt.deeltaken?.length || 0;
          return (
            <button
              key={kt.id}
              id={`tab-kerntaak-${kt.code}`}
              type="button"
              onClick={() => {
                setSelectedKerntaakId(kt.id);
                cancelForm();
              }}
              className={`pb-3 px-4 text-xs font-bold whitespace-nowrap border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                isSelected
                  ? "border-stone-900 text-stone-900"
                  : "border-transparent text-stone-500 hover:text-stone-800"
              }`}
            >
              <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px]">
                {kt.code}
              </span>
              <span>{kt.titel}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  countDt >= 2 && countDt <= 8
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {countDt}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Kerntaak Banner */}
      {activeKerntaak && (
        <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Geselecteerde Kerntaak: {activeKerntaak.code}
            </div>
            <h3 className="text-sm font-bold text-stone-900 mt-0.5">{activeKerntaak.titel}</h3>
            <p className="text-xs text-stone-600 mt-1 max-w-3xl leading-relaxed">
              {activeKerntaak.beschrijving}
            </p>
          </div>

          <button
            id="btn-add-deeltaak"
            type="button"
            onClick={startAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Deeltaak Toevoegen aan {activeKerntaak.code}</span>
          </button>
        </div>
      )}

      {/* 3. Form (Add / Edit) */}
      {(isAdding || editingDtId) && (
        <form
          id="form-deeltaak-edit"
          onSubmit={handleSave}
          className="p-6 rounded-xl border-2 border-stone-900 bg-white shadow-md space-y-4"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <h3 className="text-sm font-bold text-stone-900">
              {isAdding ? `Nieuwe Deeltaak toevoegen aan ${activeKerntaak?.code}` : "Deeltaak Bewerken"}
            </h3>
            <span className="text-xs text-stone-500">Stap 4: Deeltaakbeschrijving</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="input-dt-code" className="block text-xs font-bold text-stone-700 mb-1">
                Deeltaak Code *
              </label>
              <input
                id="input-dt-code"
                type="text"
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="bijv. DT1.1"
                className="w-full text-xs p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="input-dt-titel" className="block text-xs font-bold text-stone-700 mb-1">
                Deeltaak Titel *
              </label>
              <input
                id="input-dt-titel"
                type="text"
                required
                value={formData.titel}
                onChange={(e) => setFormData({ ...formData, titel: e.target.value })}
                placeholder="bijv. Stakeholdermanagement en contextanalyse uitvoeren"
                className="w-full text-xs p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="select-dt-zelcom" className="block text-xs font-bold text-stone-700 mb-1">
              Zelcom Model Niveau
            </label>
            <select
              id="select-dt-zelcom"
              value={formData.zelcomNiveau}
              onChange={(e) => setFormData({ ...formData, zelcomNiveau: e.target.value as ZelcomLevel })}
              className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
            >
              <option value="Laag">Laag niveau (Propedeuse – Uitvoeren)</option>
              <option value="Midden">Middenniveau (Hoofdfase 1 – Ontwerpen & analyseren)</option>
              <option value="Hoog">Hoog niveau (Hoofdfase 2 – Zelfstandig & complex)</option>
            </select>
          </div>

          <div>
            <label htmlFor="textarea-dt-beschrijving" className="block text-xs font-bold text-stone-700 mb-1">
              Heldere Deeltaak Omschrijving *
            </label>
            <textarea
              id="textarea-dt-beschrijving"
              required
              rows={3}
              value={formData.beschrijving}
              onChange={(e) => setFormData({ ...formData, beschrijving: e.target.value })}
              placeholder="Omschrijf dit op zichzelf staande onderdeel van de kerntaak concreet en zonder stappen of onderlinge volgordelijkheid..."
              className="w-full text-xs p-3 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
            />
          </div>

          {availableThemes.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-stone-700">
                  Gekoppelde Strategische Thema&apos;s * (minimaal {DEELTAAK_MIN_THEMES}, maximaal {DEELTAAK_MAX_THEMES}):
                </label>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    selectedAddThemes.length >= DEELTAAK_MIN_THEMES &&
                    selectedAddThemes.length <= DEELTAAK_MAX_THEMES
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {selectedAddThemes.length}/{DEELTAAK_MAX_THEMES} geselecteerd
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {availableThemes.map((st) => {
                  const isSelected = selectedAddThemes.includes(st.code);
                  const isMaxReached = !isSelected && selectedAddThemes.length >= DEELTAAK_MAX_THEMES;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={isMaxReached}
                      onClick={() => {
                        if (isSelected) {
                          setSelectedAddThemes(selectedAddThemes.filter((c) => c !== st.code));
                          setFormThemeError(null);
                        } else if (selectedAddThemes.length < DEELTAAK_MAX_THEMES) {
                          setSelectedAddThemes([...selectedAddThemes, st.code]);
                          setFormThemeError(null);
                        }
                      }}
                      className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition flex items-center gap-1.5 ${
                        isSelected
                          ? "bg-sky-700 text-white border-sky-700 font-bold shadow-2xs cursor-pointer"
                          : isMaxReached
                          ? "bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed opacity-60"
                          : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100 cursor-pointer"
                      }`}
                    >
                      <span className="font-mono">{st.code}</span>
                      <span className="truncate max-w-[180px]">{st.titel}</span>
                      {isSelected && <span className="font-bold">✓</span>}
                    </button>
                  );
                })}
              </div>
              {formThemeError && (
                <p id="form-dt-theme-error" className="text-xs font-semibold text-rose-600 mt-1.5">
                  {formThemeError}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200">
            <button
              id="btn-cancel-dt-form"
              type="button"
              onClick={cancelForm}
              className="px-3.5 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 rounded-lg cursor-pointer"
            >
              Annuleren
            </button>
            <button
              id="btn-save-dt-form"
              type="submit"
              className="px-4 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-xs cursor-pointer"
            >
              {isAdding ? "Deeltaak Toevoegen" : "Wijzigingen Opslaan"}
            </button>
          </div>
        </form>
      )}

      {/* 4. Deeltaken Lijst */}
      <div className="space-y-3">
        {deeltaken.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-stone-200 bg-stone-50">
            <Layers className="w-8 h-8 mx-auto text-stone-400 mb-2" />
            <h4 className="text-xs font-bold text-stone-700">
              Nog geen deeltaken voor {activeKerntaak?.code}
            </h4>
            <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1 mb-3">
              Voeg minimaal 2 en maximaal 8 concrete deeltaken toe (bijv. DT1.1, DT1.2) om deze kerntaak operationeel te maken.
            </p>
            <button
              id="btn-empty-add-dt"
              type="button"
              onClick={startAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Eerste Deeltaak Toevoegen</span>
            </button>
          </div>
        ) : (
          deeltaken.map((dt) => {
            const zDef = ZELCOM_DEFINITIONS[dt.zelcomNiveau || "Midden"];
            const prestatiesCount = dt.prestaties?.length || 0;

            const dtLinkedThemes = getDeeltaakLinkedThemas(dt, availableThemes);
            const dtUnlinkedThemes = availableThemes.filter(
              (st) => !dtLinkedThemes.some((lt) => lt.id === st.id)
            );
            const canAddMoreThemes =
              dtUnlinkedThemes.length > 0 && dtLinkedThemes.length < DEELTAAK_MAX_THEMES;

            return (
              <div
                key={dt.id}
                id={`card-deeltaak-${dt.code}`}
                className="rounded-xl border border-stone-200 bg-white p-4 shadow-2xs hover:shadow-xs transition-shadow space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex items-center justify-center px-2 py-1 rounded bg-stone-100 text-stone-900 text-xs font-bold font-mono">
                      {dt.code}
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-stone-900">{dt.titel}</h4>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-stone-500">
                        <span className="font-semibold text-stone-700 bg-stone-100 px-1.5 py-0.5 rounded border border-stone-200">
                          Zelcom: {zDef.label}
                        </span>
                        <span>•</span>
                        <span>
                          {prestatiesCount} {prestatiesCount === 1 ? "prestatie (max 3)" : "prestaties (max 3)"}
                        </span>

                        {availableThemes.length > 0 && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                              dtLinkedThemes.length < DEELTAAK_MIN_THEMES ||
                              dtLinkedThemes.length > DEELTAAK_MAX_THEMES
                                ? "bg-amber-50 text-amber-800 border-amber-300"
                                : "bg-emerald-50 text-emerald-800 border-emerald-200"
                            }`}
                          >
                            {dtLinkedThemes.length < DEELTAAK_MIN_THEMES
                              ? "⚠️ Min. 1 thema vereist"
                              : dtLinkedThemes.length > DEELTAAK_MAX_THEMES
                              ? `⚠️ Max. ${DEELTAAK_MAX_THEMES} overschreden (${dtLinkedThemes.length})`
                              : `${dtLinkedThemes.length}/${DEELTAAK_MAX_THEMES} thema's`}
                          </span>
                        )}

                        {/* Gekoppelde Strategische Thema's voor deze Deeltaak */}
                        {dtLinkedThemes.map((st) => (
                          <span
                            key={st.id}
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 inline-flex items-center gap-1"
                            title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                            <span>{st.code}</span>
                            <button
                              type="button"
                              onClick={() => toggleDeeltaakInThema(st.id, dt.code)}
                              className="ml-0.5 text-sky-400 hover:text-rose-600 transition font-bold cursor-pointer"
                              title={`Koppeling met ${st.code} verwijderen`}
                            >
                              ×
                            </button>
                          </span>
                        ))}

                        {/* Dropdown to add theme link (max 3 per deeltaak) */}
                        {canAddMoreThemes && (
                          <div className="relative inline-block">
                            <button
                              type="button"
                              onClick={() =>
                                setActiveThemeMenuDtId(activeThemeMenuDtId === dt.id ? null : dt.id)
                              }
                              className="text-[10px] font-semibold px-2 py-0.5 rounded border border-dashed border-stone-300 hover:border-sky-400 bg-stone-50 hover:bg-sky-50/50 text-stone-600 hover:text-sky-800 transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>+ Koppel Thema</span>
                              <span className="text-[9px]">▾</span>
                            </button>

                            {activeThemeMenuDtId === dt.id && (
                              <div className="absolute left-0 mt-1 z-30 w-64 p-1.5 bg-white border border-stone-200 rounded-xl shadow-lg space-y-1">
                                <div className="text-[10px] font-bold text-stone-500 px-2 py-1 uppercase tracking-wider">
                                  Koppel Thema aan {dt.code} (max. {DEELTAAK_MAX_THEMES}):
                                </div>
                                {dtUnlinkedThemes.map((st) => (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => {
                                      toggleDeeltaakInThema(st.id, dt.code);
                                      setActiveThemeMenuDtId(null);
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-sky-50 text-stone-800 hover:text-sky-900 transition flex items-center justify-between cursor-pointer"
                                  >
                                    <span className="font-mono font-bold text-sky-700">{st.code}</span>
                                    <span className="truncate max-w-[150px] text-stone-600">{st.titel}</span>
                                    <span className="text-sky-600 font-bold">+</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      id={`btn-edit-dt-${dt.code}`}
                      type="button"
                      onClick={() => startEdit(dt)}
                      className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors"
                      title="Deeltaak bewerken"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      id={`btn-delete-dt-${dt.code}`}
                      type="button"
                      onClick={() => handleDelete(dt.id, dt.titel)}
                      className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                      title="Deeltaak verwijderen"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-stone-600 leading-relaxed bg-stone-50/70 p-3 rounded-lg border border-stone-100">
                  {dt.beschrijving}
                </p>
              </div>
            );
          })
        )}
      </div>

      {/* 5. Verification Bar */}
      <div
        id="banner-step2-verification"
        className="p-6 rounded-xl border border-stone-200 bg-white shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h4 className="text-sm font-bold text-stone-900">
              Controleer Dekking van Deeltaken t.o.v. Opleidingsdocument
            </h4>
          </div>
          <p className="text-xs text-stone-500 mt-1 max-w-xl">
            Laat controleren of de deeltaken de kerntaken en het opleidingsdocument goed dekken (min. 2–8 deeltaken per kerntaak en 1–3 strategische thema&apos;s per deeltaak).
            Pas na goedkeuring kun je door naar Stap 5 (Prestaties op eindniveau).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="btn-open-prompts-stap-4"
            type="button"
            onClick={() => openPromptModalForStep(4)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 shadow-2xs transition-colors cursor-pointer"
            title="Bekijk de geteste AI-prompts voor Deeltaken & Werkprocessen (Stap 4)"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Prompt Opties</span>
          </button>

          <button
            id="btn-check-deeltaken-coverage"
            type="button"
            onClick={onOpenCoverageModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 shadow-2xs transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Controleer Dekking Nu</span>
          </button>

          <button
            id="btn-step2-approve-and-next"
            type="button"
            onClick={() => {
              if (status?.isControlled) {
                approveStep(4);
              } else {
                onOpenCoverageModal();
              }
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-sm transition-colors"
          >
            <span>
              {status?.isApproved
                ? "Ga naar Stap 5: Eindprestaties"
                : "Controleer & Goedkeuren voor Stap 5"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteConfirmItem)}
        title="Deeltaak Verwijderen"
        message={`Weet je zeker dat je de deeltaak "${deleteConfirmItem?.titel}" wilt verwijderen?`}
        confirmText="Ja, verwijder deeltaak"
        cancelText="Annuleren"
        isDestructive={true}
        onConfirm={executeDelete}
        onClose={() => setDeleteConfirmItem(null)}
      />
    </div>
  );
};
