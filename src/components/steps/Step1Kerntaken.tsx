import React, { useState } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { Kerntaak, ZelcomLevel, ZELCOM_DEFINITIONS } from "../../types";
import { formatKerntaakCode, formatDeeltaakCode } from "../../utils/codeNumbering";
import { normalizeTaskCode } from "../../utils/strategischeThemasUtil";
import { ConfirmModal } from "../ConfirmModal";
import { SourceDocumentReanalyzeModal } from "../SourceDocumentReanalyzeModal";
import { WysiwygInlineEditor } from "../document/WysiwygInlineEditor";
import {
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Info,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  BookOpen,
  RefreshCw,
  Sparkles,
  Check,
  Loader2,
  Compass,
  Target,
  Award,
  Network,
} from "lucide-react";
import { generateKerntakenFromKadersWithAI } from "../../services/geminiService";

interface Step1KerntakenProps {
  onOpenCoverageModal: () => void;
}

export const Step1Kerntaken: React.FC<Step1KerntakenProps> = ({
  onOpenCoverageModal,
}) => {
  const {
    dossier,
    addKerntaak,
    updateKerntaak,
    updateKerntaken,
    deleteKerntaak,
    stepStatuses,
    approveStep,
    setCurrentStep,
    openPromptModalForStep,
    toggleKerntaakInThema,
    showNotification,
  } = useCurriculum();

  const profile = dossier.beroepsprofiel || ({} as any);
  const kerntaken = profile?.kerntaken || [];
  const status = stepStatuses[3];

  // UI state
  const [showDocDetails, setShowDocDetails] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isReanalyzeModalOpen, setIsReanalyzeModalOpen] = useState(false);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{
    id: string;
    titel: string;
    code: string;
  } | null>(null);
  const [quickSuccessMsg, setQuickSuccessMsg] = useState<string | null>(null);

  // Form state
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
  const [selectedAddThemes, setSelectedAddThemes] = useState<string[]>([]);
  const [activeThemeMenuKtId, setActiveThemeMenuKtId] = useState<string | null>(null);
  const [isGeneratingKerntaken, setIsGeneratingKerntaken] = useState(false);

  const availableThemes = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];
  const vms = profile?.visieMissieStrategie;

  const handleGenerateKerntakenFromKaders = async () => {
    setIsGeneratingKerntaken(true);
    try {
      showNotification("Kerntaken genereren o.b.v. Landelijke Kaders, Beroepsopdracht & Thema's...", "info");
      const res = await generateKerntakenFromKadersWithAI({
        profileTitle: profile.opleiding || profile.titel || "HBO Opleiding",
        domein: profile.domein || "Hoger Beroepsonderwijs",
        beroepsopdracht: vms?.beroepsopdracht || profile.beschrijving,
        visieMissieStrategie: vms,
        strategischeThemas: availableThemes,
        sourceDocumentText: profile.uploadedProfileDoc?.content,
      });

      if (res.kerntaken && res.kerntaken.length > 0) {
        updateKerntaken(res.kerntaken);
        setQuickSuccessMsg(`✅ ${res.kerntaken.length} Kerntaken gegenereerd o.b.v. Kaders (Stap 1) & Thema's (Stap 2)!`);
        showNotification(`${res.kerntaken.length} Kerntaken succesvol uitgewerkt conform HBO norm!`, "success");
        setTimeout(() => setQuickSuccessMsg(null), 4000);
      }
    } catch (err: any) {
      showNotification(`Fout bij genereren kerntaken: ${err?.message || err}`, "error");
    } finally {
      setIsGeneratingKerntaken(false);
    }
  };

  const count = kerntaken.length;
  const totalDeeltaken = kerntaken.reduce((acc, k) => acc + (k.deeltaken?.length || 0), 0);
  // Richtlijn: 1 tot 4 kerntaken
  const isNormValid = count >= 1 && count <= 4;
  const normStatusLabel =
    count === 0
      ? "0 Kerntaken (Richtlijn: 1 tot 4 kerntaken)"
      : isNormValid
      ? `${count} ${count === 1 ? "Kerntaak" : "Kerntaken"} (Voldoet aan richtlijn: 1–4 kerntaken)`
      : `${count} Kerntaken (Richtlijn: maximaal 4 kerntaken)`;

  const hasSubstantialDescriptions = kerntaken.every(
    (k) => (k.beschrijving || "").trim().length >= 30
  );

  const handlePromoteDeeltakenToKerntaken = () => {
    if (count !== 1 || !kerntaken[0]?.deeltaken || kerntaken[0].deeltaken.length === 0) return;
    const parent = kerntaken[0];
    const newKerntaken: Kerntaak[] = parent.deeltaken.map((dt, idx) => {
      const ktNum = idx + 1;
      const ktCode = formatKerntaakCode(ktNum);
      return {
        id: `kt-${Date.now()}-${ktNum}`,
        code: ktCode,
        titel: dt.titel,
        beschrijving: dt.beschrijving || `Kerntaak ${dt.titel} op bachelor eindniveau binnen ${profile.opleiding}.`,
        zelcomNiveau: dt.zelcomNiveau || "Hoog",
        millerNiveau: "Does",
        deeltaken: (dt.prestaties || []).length > 0
          ? (dt.prestaties || []).map((p, pIdx) => ({
              id: `dt-${ktCode}-${pIdx + 1}`,
              code: formatDeeltaakCode(ktNum, pIdx + 1),
              titel: p.titel || p.omschrijving || `Onderdeel ${pIdx + 1}: ${dt.titel}`,
              beschrijving: p.omschrijving || p.titel || `Beroepsmatige uitvoering van ${dt.titel}.`,
              zelcomNiveau: dt.zelcomNiveau || "Midden",
              prestaties: [p],
            }))
          : [
              {
                id: `dt-${ktCode}-1`,
                code: formatDeeltaakCode(ktNum, 1),
                titel: `${dt.titel} analyseren & diagnosticeren`,
                beschrijving: `Analyseert en brengt knelpunten in kaart voor ${dt.titel}.`,
                zelcomNiveau: "Laag",
              },
              {
                id: `dt-${ktCode}-2`,
                code: formatDeeltaakCode(ktNum, 2),
                titel: `${dt.titel} ontwerpen & realiseren`,
                beschrijving: `Ontwerpt en realiseert beroepsproducten voor ${dt.titel}.`,
                zelcomNiveau: "Midden",
              },
              {
                id: `dt-${ktCode}-3`,
                code: formatDeeltaakCode(ktNum, 3),
                titel: `${dt.titel} evalueren & borgen`,
                beschrijving: `Evalueert en borgt kwaliteitsstandaarden voor ${dt.titel}.`,
                zelcomNiveau: "Hoog",
              },
            ],
      };
    });

    updateKerntaken(newKerntaken);
    setQuickSuccessMsg(`De ${parent.deeltaken.length} deeltaken zijn succesvol omgezet naar ${newKerntaken.length} zelfstandige kerntaken.`);
    setTimeout(() => setQuickSuccessMsg(null), 4000);
  };

  const startAdd = () => {
    setIsAdding(true);
    setEditingId(null);
    setSelectedAddThemes([]);
    setFormData({
      code: `KT${count + 1}`,
      titel: "",
      beschrijving: "",
      zelcomNiveau: "Midden",
    });
  };

  const startEdit = (kt: Kerntaak) => {
    setEditingId(kt.id);
    setIsAdding(false);
    setFormData({
      code: kt.code,
      titel: kt.titel,
      beschrijving: kt.beschrijving,
      zelcomNiveau: kt.zelcomNiveau || "Midden",
    });
  };

  const cancelForm = () => {
    setIsAdding(false);
    setEditingId(null);
    setSelectedAddThemes([]);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.titel.trim() || !formData.beschrijving.trim()) return;

    if (isAdding) {
      addKerntaak({
        ...formData,
        strategischeThemas: selectedAddThemes,
      });
      // Koppel eventueel geselecteerde thema's
      selectedAddThemes.forEach((code) => {
        const matchingThema = availableThemes.find((t) => t.code === code);
        if (matchingThema) {
          toggleKerntaakInThema(matchingThema.id, formData.code);
        }
      });
      setIsAdding(false);
      setSelectedAddThemes([]);
      setQuickSuccessMsg(`Kerntaak ${formData.code} succesvol toegevoegd.`);
      setTimeout(() => setQuickSuccessMsg(null), 3000);
    } else if (editingId) {
      updateKerntaak(editingId, formData);
      setEditingId(null);
      setQuickSuccessMsg(`Kerntaak ${formData.code} succesvol bijgewerkt.`);
      setTimeout(() => setQuickSuccessMsg(null), 3000);
    }
  };

  const handleDelete = (id: string, titel: string, code: string) => {
    setDeleteConfirmItem({ id, titel, code });
  };

  const executeDelete = () => {
    if (deleteConfirmItem) {
      deleteKerntaak(deleteConfirmItem.id);
      setQuickSuccessMsg(`Kerntaak ${deleteConfirmItem.code} succesvol verwijderd.`);
      setDeleteConfirmItem(null);
      setTimeout(() => setQuickSuccessMsg(null), 3000);
    }
  };

  return (
    <div id="step-1-kerntaken-container" className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* 1. Kaders, Beroepsopdracht & Thema's Grondslag Card (Stap 1 & Stap 2) */}
      <div
        id="card-opleidingsdocument-context"
        className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden"
      >
        <div className="p-5 bg-stone-900 text-stone-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider font-semibold text-emerald-400">
                Stap 3: Kerntaken & Beroepstaken (NLQF 6)
              </div>
              <h1 className="text-base font-bold text-white">
                Kerntaken Uitwerken o.b.v. Kaders (Stap 1) & Thema&apos;s (Stap 2)
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              id="btn-generate-from-kaders"
              type="button"
              disabled={isGeneratingKerntaken}
              onClick={handleGenerateKerntakenFromKaders}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] disabled:bg-stone-600 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
              title="Genereer 1 tot 4 startbekwame kerntaken op basis van de Landelijke Kaders, Beroepsopdracht en Strategische Thema's"
            >
              {isGeneratingKerntaken ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Bezig met genereren...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Genereer Kerntaken o.b.v. Kaders & Thema&apos;s</span>
                </>
              )}
            </button>

            <button
              id="btn-reanalyze-doc-top"
              type="button"
              onClick={() => setIsReanalyzeModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold transition-all border border-stone-700 cursor-pointer"
              title="Document opnieuw inlezen"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Document</span>
            </button>

            <button
              id="btn-toggle-doc-details"
              type="button"
              onClick={() => setShowDocDetails(!showDocDetails)}
              className="inline-flex items-center gap-1 text-xs text-stone-300 hover:text-white font-medium px-2 py-1 rounded transition-colors cursor-pointer"
            >
              <span>{showDocDetails ? "Kaders Inklappen" : "Bekijk Grondslag (Stap 1 & 2)"}</span>
              {showDocDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {showDocDetails && (
          <div className="p-5 bg-stone-50/80 border-t border-stone-200 text-xs space-y-4">
            {/* Grondslag Grid uit Stap 1 & Stap 2 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Linkerkant: Beroepsopdracht & Visie */}
              <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-stone-900 text-xs uppercase tracking-wide">
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>Centrale Beroepsopdracht (Stap 1):</span>
                </div>
                <p className="text-stone-700 leading-relaxed text-[11px] bg-stone-50 p-3 rounded-lg border border-stone-100">
                  {vms?.beroepsopdracht || profile.beschrijving}
                </p>

                <div className="pt-1 space-y-1">
                  <strong className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                    Visie & Missie (Stap 1):
                  </strong>
                  <p className="text-stone-600 text-[11px] leading-relaxed">
                    <strong>Visie:</strong> {vms?.visie?.kern || "Wendbare hbo-professional"}<br />
                    <strong>Missie:</strong> {vms?.missie || "Startbekwaam opleiden conform beroepsstandaarden"}
                  </p>
                </div>
              </div>

              {/* Rechterkant: Landelijke Kaders & Strategische Thema's */}
              <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-2.5">
                <div className="flex items-center gap-1.5 font-bold text-stone-900 text-xs uppercase tracking-wide">
                  <Network className="w-4 h-4 text-emerald-600" />
                  <span>Kadersamenhang & Strategische Thema&apos;s:</span>
                </div>

                <div className="space-y-1 text-[11px] text-stone-600">
                  <div>
                    <strong className="text-stone-800">Landelijke Kaders:</strong>{" "}
                    <span>{vms?.kaderSamenhang?.landelijkOpleidingsprofiel || "Landelijk Opleidingsprofiel (NLQF 6)"}</span>
                  </div>
                  <div>
                    <strong className="text-stone-800">NVAO Standaarden:</strong>{" "}
                    <span>{vms?.kaderSamenhang?.nvaoStandaarden || "Borging beoogde & gerealiseerde leerresultaten"}</span>
                  </div>
                  <div>
                    <strong className="text-stone-800">Gekoppelde Thema&apos;s (Stap 2):</strong>{" "}
                    {availableThemes.length > 0 ? (
                      <span className="font-semibold text-emerald-800">
                        {availableThemes.map((t) => t.titel).join(", ")}
                      </span>
                    ) : (
                      <span className="text-stone-400 italic">Geen specifieke thema&apos;s vastgelegd</span>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-[11px]">
                  <span className="text-stone-500">
                    Opleiding: <strong>{profile.opleiding}</strong> ({profile.domein})
                  </span>
                  <span className="text-emerald-700 font-bold">
                    NLQF {profile.nlqfNiveau || 6} • HBO Bachelor
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. HBO Norm & Kwaliteitsbalk */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Aantal kerntaken indicator */}
        <div
          id="stat-hbo-norm-kerntaken"
          className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs flex items-center gap-3.5"
        >
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              isNormValid ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
            }`}
          >
            {isNormValid ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
          <div>
            <div className="text-xs font-semibold text-stone-500">Landelijke HBO-Kwaliteitsnorm</div>
            <div className="text-sm font-bold text-stone-900">
              {normStatusLabel}
            </div>
          </div>
        </div>

        {/* Beschrijvingen indicator */}
        <div
          id="stat-substantiele-beschrijvingen"
          className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs flex items-center gap-3.5"
        >
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              hasSubstantialDescriptions
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-700"
            }`}
          >
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-stone-500">Beschrijvingsdiepgang</div>
            <div className="text-sm font-bold text-stone-900">
              {hasSubstantialDescriptions
                ? "Substantiële beroepscontext"
                : "Sommige beschrijvingen zijn beknopt"}
            </div>
          </div>
        </div>

        {/* BOKSA regel indicator */}
        <div
          id="stat-boksa-scheiding-regel"
          className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <Info className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-stone-500">Curriculumregel: BOKSA</div>
            <div className="text-xs font-medium text-stone-800 leading-snug">
              BOKSA wordt <strong>pas in een cursus</strong> uitgewerkt (Stap 7), niet eerder!
            </div>
          </div>
        </div>
      </div>

      {/* Begrippenlijst Kaders: Kerntaak & Eindniveau */}
      <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-900 text-xs space-y-2">
        <div className="flex items-center gap-2 font-bold text-amber-950">
          <BookOpen className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Definitie Kerntaak (Landelijk HBO Kwaliteitsmodel & Andriessen et al. 2017)</span>
        </div>
        <p className="text-amber-900/90 leading-relaxed italic">
          &ldquo;De kerntaken geven weer wat de beginnend beroepsbeoefenaar doet in de beroepspraktijk en wat de beroepspraktijk van de afgestudeerde mag verwachten. De kerntaken zijn toekomstbestendig en toekomstgericht en beschrijven de plaats van de beroepsbeoefenaar in de wereld, ongeacht hoe de wereld verandert. De kerntaken worden op <strong>eindniveau</strong> (bachelor NLQF 6 / Hoog) geformuleerd en zijn equivalent aan de term ‘beoogde leerresultaten’ (NVAO 2018). Binnen de Course Catalogue zijn dit de Learning Outcomes.&rdquo;
        </p>
        <p className="text-[11px] text-amber-800">
          <strong>Uitgangspunt:</strong> Formuleer elke kerntaak als een zelfstandig beroepsdomein zonder onderlinge volgordelijkheid. Neem <strong>géén stappen, fasen of chronologische volgorde</strong> op in een kerntaak (vermijd &ldquo;Stap 1:&rdquo;, &ldquo;Fase 1:&rdquo;, &ldquo;Eerst...&rdquo;, &ldquo;Vervolgens...&rdquo;).
        </p>
      </div>

      {/* Landelijk Opleidingsprofiel Basis & Strategische Thema's Integratie Banner */}
      <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/80 text-indigo-950 text-xs space-y-1.5 shadow-2xs">
        <div className="flex items-center gap-2 font-bold text-indigo-950">
          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>Landelijk Opleidingsprofiel als Fundament & Integratie Strategische Thema's</span>
        </div>
        <p className="text-indigo-900/90 leading-relaxed">
          Bij het formuleren van de kerntaken vormt het <strong>Landelijk Opleidingsprofiel (LOP)</strong> de gezaghebbende basis voor het bachelor eindniveau (NLQF 6). De geformuleerde <strong>strategische thema's</strong> ({availableThemes.map((t) => t.code).join(", ") || "ST 1, ST 2"}) worden hierin doelbewust geïntegreerd om de opleiding eigentijds en onderscheidend te profileren. Geef bij elke kerntaak expliciet aan welke strategische thema's gekoppeld zijn.
        </p>
      </div>

      {/* Structuurkeuze Banner: 1 Overkoepelende kerntaak vs Meerdere Kerntaken (binnen 1-4 richtlijn) */}
      {count === 1 && totalDeeltaken >= 2 && totalDeeltaken <= 4 && (
        <div
          id="banner-structuur-optie"
          className="p-4 rounded-xl border border-emerald-300 bg-emerald-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-bold text-emerald-950 text-xs">
              <span className="px-2 py-0.5 rounded bg-emerald-200 text-emerald-900 font-mono text-[10px]">
                Curriculum Inrichting
              </span>
              <span>1 Overkoepelende Kerntaak met {totalDeeltaken} Deeltaken actief</span>
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed max-w-2xl">
              Momenteel is het curriculum ingericht met 1 overkoepelende kerntaak (&lsquo;{kerntaken[0].titel}&rsquo;) die is geoperationaliseerd naar {totalDeeltaken} deeltaken. Wil je deze deeltaken liever als {totalDeeltaken} zelfstandige kerntaken structureren (conform landelijke LOFM-indeling)?
            </p>
          </div>
          <button
            id="btn-promote-deeltaken-to-kerntaken"
            type="button"
            onClick={handlePromoteDeeltakenToKerntaken}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition shadow-xs shrink-0"
            title={`Splits de ${totalDeeltaken} deeltaken direct naar ${totalDeeltaken} zelfstandige kerntaken`}
          >
            <span>Splits naar {totalDeeltaken} Kerntaken</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3. Kerntaken Header & Toevoegen Knop */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <div>
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <span>Kerntaken ({kerntaken.length})</span>
            {status?.isApproved && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Goedgekeurd ({status.dekkingScore}% dekking)
              </span>
            )}
          </h2>
          <p className="text-xs text-stone-500">
            Definieer de kerntaken inclusief kerntaakbeschrijvingen die het opleidingsdocument integraal dekken.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-open-reanalyze-modal"
            type="button"
            onClick={() => setIsReanalyzeModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border border-emerald-600 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 transition-colors shadow-2xs"
            title="Lees het brondocument opnieuw in en heranalyseer de kerntaken"
          >
            <RefreshCw className="w-3.5 h-3.5 text-emerald-700" />
            <span>Inlezen uit Brondocument</span>
          </button>
          <button
            id="btn-add-kerntaak-top"
            type="button"
            onClick={startAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Nieuwe Kerntaak Toevoegen</span>
          </button>
        </div>
      </div>

      {/* 4. Form (Add only; editing happens in-place on the card) */}
      {isAdding && (
        <form
          id="form-kerntaak-edit"
          onSubmit={handleSave}
          className="p-6 rounded-xl border-2 border-stone-900 bg-white shadow-md space-y-4"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <h3 className="text-sm font-bold text-stone-900">
              Nieuwe Kerntaak Toevoegen
            </h3>
            <span className="text-xs text-stone-500">
              Stap 3: Kerntaak & Beroepsbeschrijving
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="input-kt-code" className="block text-xs font-bold text-stone-700 mb-1">
                Kerntaak Code *
              </label>
              <input
                id="input-kt-code"
                type="text"
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="bijv. KT1"
                className="w-full text-xs p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="input-kt-titel" className="block text-xs font-bold text-stone-700 mb-1">
                Kerntaak Titel *
              </label>
              <input
                id="input-kt-titel"
                type="text"
                required
                value={formData.titel}
                onChange={(e) => setFormData({ ...formData, titel: e.target.value })}
                placeholder="bijv. Strategisch Adviseren en Ontwikkelen binnen Complexe Vraagstukken (zonder stap-aanduiding)"
                className="w-full text-xs p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="select-kt-zelcom" className="block text-xs font-bold text-stone-700 mb-1">
              Zelcom Model Niveau (HBO Niveau-opbouw)
            </label>
            <select
              id="select-kt-zelcom"
              value={formData.zelcomNiveau}
              onChange={(e) => setFormData({ ...formData, zelcomNiveau: e.target.value as ZelcomLevel })}
              className="w-full text-xs p-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
            >
              <option value="Laag">Laag niveau (Propedeuse – Uitvoeren onder begeleiding)</option>
              <option value="Midden">Middenniveau (Hoofdfase 1 – Ontwerpen & analyseren)</option>
              <option value="Hoog">Hoog niveau (Hoofdfase 2 – Zelfstandig & strategisch)</option>
            </select>
          </div>

          <div>
            <label htmlFor="textarea-kt-beschrijving" className="block text-xs font-bold text-stone-700 mb-1">
              Kerntaak Beschrijving (Zelfstandige beroepsrol, zonder stappen of volgordelijkheid) *
            </label>
            <textarea
              id="textarea-kt-beschrijving"
              required
              rows={4}
              value={formData.beschrijving}
              onChange={(e) => setFormData({ ...formData, beschrijving: e.target.value })}
              placeholder="Beschrijf wat de professional binnen deze kerntaak doet, in welke beroepscontext dit plaatsvindt en wat de verantwoordelijkheid is (zonder stappen, fasen of volgordelijkheid)..."
              className="w-full text-xs p-3 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900"
            />
            <div className="text-[11px] text-stone-500 mt-1 flex justify-between">
              <span>Minimaal 30 tekens, geformuleerd zonder stappen of onderlinge volgordelijkheid.</span>
              <span>{formData.beschrijving.length} tekens</span>
            </div>
          </div>

          {availableThemes.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Gekoppelde Strategische Thema's (integreer instellingsvisie):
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
                      className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition flex items-center gap-1.5 ${
                        isSelected
                          ? "bg-indigo-700 text-white border-indigo-700 font-bold shadow-2xs"
                          : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                      }`}
                    >
                      <span className="font-mono">{st.code}</span>
                      <span className="truncate max-w-[180px]">{st.titel}</span>
                      {isSelected && <Check className="w-3 h-3 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200">
            <button
              id="btn-cancel-kt-form"
              type="button"
              onClick={cancelForm}
              className="px-3.5 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 rounded-lg"
            >
              Annuleren
            </button>
            <button
              id="btn-save-kt-form"
              type="submit"
              className="px-4 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-xs"
            >
              {isAdding ? "Kerntaak Toevoegen" : "Wijzigingen Opslaan"}
            </button>
          </div>
        </form>
      )}

      {/* 5. Kerntaken List */}
      <div className="space-y-4">
        {kerntaken.length === 0 ? (
          <div className="p-12 text-center rounded-xl border-2 border-dashed border-stone-300 bg-stone-50">
            <FileText className="w-8 h-8 mx-auto text-stone-400 mb-2" />
            <h3 className="text-sm font-bold text-stone-700">Nog geen kerntaken gedefinieerd</h3>
            <p className="text-xs text-stone-500 max-w-md mx-auto mt-1 mb-4">
              Voeg 1 tot 4 kerntaken toe met duidelijke kerntaakbeschrijvingen om het opleidingsdocument te dekken.
            </p>
            <button
              id="btn-empty-add-kt"
              type="button"
              onClick={startAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800"
            >
              <Plus className="w-4 h-4" />
              <span>Eerste Kerntaak Toevoegen</span>
            </button>
          </div>
        ) : (
          kerntaken.map((kt, index) => {
            const zDef = ZELCOM_DEFINITIONS[kt.zelcomNiveau || "Midden"];
            const deeltakenCount = kt.deeltaken?.length || 0;
            const isEditingThis = editingId === kt.id;

            if (isEditingThis) {
              return (
                <div key={kt.id} className="scroll-mt-24">
                  <WysiwygInlineEditor
                    initialTitle={kt.titel}
                    initialCode={kt.code}
                    initialDescription={kt.beschrijving}
                    initialZelcom={kt.zelcomNiveau || "Midden"}
                    titleLabel="Kerntaak Titel"
                    descriptionLabel="Kerntaak Beschrijving & Beroepscontext"
                    showZelcomField={true}
                    onSave={(data) => {
                      updateKerntaak(kt.id, {
                        code: data.code,
                        titel: data.title,
                        beschrijving: data.description,
                        zelcomNiveau: data.zelcomNiveau,
                      });
                      setEditingId(null);
                      showNotification(`Kerntaak ${data.code} succesvol bijgewerkt`, "success");
                    }}
                    onCancel={() => setEditingId(null)}
                    onDelete={() => {
                      handleDelete(kt.id, kt.titel, kt.code);
                      setEditingId(null);
                    }}
                    deleteLabel="Kerntaak Verwijderen"
                  />
                </div>
              );
            }

            return (
              <div
                key={kt.id}
                id={`card-kerntaak-${kt.code}`}
                className="rounded-xl border border-stone-200 bg-white p-5 shadow-2xs hover:shadow-xs transition-shadow space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-stone-900 text-white text-xs font-bold shrink-0">
                      {kt.code}
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-stone-900">{kt.titel}</h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200">
                          Zelcom: {zDef.label}
                        </span>
                        <span className="text-[11px] text-stone-500">
                          {deeltakenCount} {deeltakenCount === 1 ? "deeltaak gekoppeld" : "deeltaken gekoppeld"}
                        </span>
                        {/* Gekoppelde Strategische Thema's (ST) */}
                        {(() => {
                          const ktLinkedThemes = availableThemes.filter((st) =>
                            (kt.strategischeThemas || []).includes(st.code) ||
                            (kt.strategischeThemas || []).includes(st.id) ||
                            (st.koppelingen?.kerntaken || []).some(
                              (c) => normalizeTaskCode(c) === normalizeTaskCode(kt.code)
                            )
                          );
                          const ktUnlinkedThemes = availableThemes.filter(
                            (st) => !ktLinkedThemes.some((lt) => lt.id === st.id)
                          );

                          return (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {ktLinkedThemes.map((st) => (
                                <span
                                  key={st.id}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200"
                                  title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                  <span className="font-mono">{st.code}</span>
                                  <span className="font-normal text-indigo-700 hidden sm:inline max-w-[140px] truncate">
                                    {st.titel}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleKerntaakInThema(st.id, kt.code)}
                                    className="ml-1 text-indigo-400 hover:text-rose-600 transition font-bold"
                                    title={`Koppeling met ${st.code} verwijderen`}
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}

                              {ktUnlinkedThemes.length > 0 && (
                                <div className="relative inline-block">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveThemeMenuKtId(activeThemeMenuKtId === kt.id ? null : kt.id)
                                    }
                                    className="text-[10px] font-semibold px-2 py-0.5 rounded border border-dashed border-stone-300 hover:border-indigo-400 bg-stone-50 hover:bg-indigo-50/50 text-stone-600 hover:text-indigo-800 transition inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>+ Koppel Thema</span>
                                    <ChevronDown className="w-3 h-3 text-stone-400" />
                                  </button>

                                  {activeThemeMenuKtId === kt.id && (
                                    <div className="absolute left-0 mt-1 z-30 w-64 p-1.5 bg-white border border-stone-200 rounded-xl shadow-lg space-y-1">
                                      <div className="text-[10px] font-bold text-stone-500 px-2 py-1 uppercase tracking-wider">
                                        Koppel Strategisch Thema:
                                      </div>
                                      {ktUnlinkedThemes.map((st) => (
                                        <button
                                          key={st.id}
                                          type="button"
                                          onClick={() => {
                                            toggleKerntaakInThema(st.id, kt.code);
                                            setActiveThemeMenuKtId(null);
                                          }}
                                          className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-indigo-50 text-stone-800 hover:text-indigo-900 transition flex items-center justify-between cursor-pointer"
                                        >
                                          <span className="font-bold text-indigo-700 mr-2 font-mono">
                                            {st.code}
                                          </span>
                                          <span className="truncate flex-1 text-stone-700">
                                            {st.titel}
                                          </span>
                                          <Plus className="w-3.5 h-3.5 text-stone-400 ml-1 shrink-0" />
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      id={`btn-edit-kt-${kt.code}`}
                      type="button"
                      onClick={() => startEdit(kt)}
                      className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors"
                      title="Kerntaak bewerken"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      id={`btn-delete-kt-${kt.code}`}
                      type="button"
                      onClick={() => handleDelete(kt.id, kt.titel, kt.code)}
                      className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                      title="Kerntaak verwijderen"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Substantiele beschrijving */}
                <div className="bg-stone-50 p-3.5 rounded-lg border border-stone-200/80 text-xs text-stone-700 leading-relaxed">
                  <strong className="block text-stone-900 font-semibold mb-1">
                    Kerntaakbeschrijving:
                  </strong>
                  <p>{kt.beschrijving}</p>
                </div>

                {/* Contextuele zelcom toelichting */}
                <div className="text-[11px] text-stone-500 flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                  <span>Vraagstuk: {zDef.vraagstuk}</span>
                  <span>•</span>
                  <span>Begeleiding: {zDef.begeleiding}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 6. Dekkingscontrole & Doorgaan Footer Bar */}
      <div
        id="banner-step1-verification"
        className="p-6 rounded-xl border border-stone-200 bg-white shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h4 className="text-sm font-bold text-stone-900">
              Controleer Dekking van Kerntaken t.o.v. Opleidingsdocument
            </h4>
          </div>
          <p className="text-xs text-stone-500 mt-1 max-w-xl">
            Laat controleren of de kerntaken en hun beschrijvingen het opleidingsdocument goed en
            volledig dekken. Pas na goedkeuring van deze stap kun je door naar Stap 4 (Deeltaken).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="btn-back-to-step2"
            type="button"
            onClick={() => setCurrentStep(2)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
          >
            ← Terug naar Stap 2: Strategische Thema's
          </button>

          <button
            id="btn-open-prompts-stap-3"
            type="button"
            onClick={() => openPromptModalForStep(3)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-750 hover:bg-indigo-100 shadow-2xs transition-colors cursor-pointer"
            title="Bekijk de geteste AI-prompts voor Kerntaken & Beroepsrollen (Stap 3)"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Prompt Opties</span>
          </button>

          <button
            id="btn-check-kerntaken-coverage"
            type="button"
            onClick={onOpenCoverageModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 shadow-2xs transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Controleer Dekking Nu</span>
          </button>

          <button
            id="btn-step1-approve-and-next"
            type="button"
            onClick={() => {
              if (status?.isControlled) {
                approveStep(3);
              } else {
                onOpenCoverageModal();
              }
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-sm transition-colors"
          >
            <span>
              {status?.isApproved
                ? "Ga naar Stap 4: Deeltaken"
                : "Controleer & Goedkeuren voor Stap 4"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick Success Toast */}
      {quickSuccessMsg && (
        <div
          id="toast-step1-success"
          className="fixed bottom-6 right-6 z-50 bg-stone-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-stone-700 text-xs font-semibold flex items-center gap-2.5 animate-fadeIn"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{quickSuccessMsg}</span>
        </div>
      )}

      {/* In-App Confirm Delete Modal (Replaces blocked window.confirm) */}
      <ConfirmModal
        isOpen={Boolean(deleteConfirmItem)}
        title="Kerntaak Verwijderen"
        message={`Weet je zeker dat je kerntaak "${deleteConfirmItem?.code}: ${deleteConfirmItem?.titel}" wilt verwijderen? Hiermee worden ook eventuele gekoppelde deeltaken verwijderd.`}
        confirmText="Ja, verwijder kerntaak"
        cancelText="Annuleren"
        isDestructive={true}
        onConfirm={executeDelete}
        onClose={() => setDeleteConfirmItem(null)}
      />

      {/* Source Document Re-Read & Re-Analyze Modal */}
      <SourceDocumentReanalyzeModal
        isOpen={isReanalyzeModalOpen}
        onClose={() => setIsReanalyzeModalOpen(false)}
        onSuccess={() => {
          setQuickSuccessMsg("Brondocument succesvol opnieuw ingelezen en kerntaken geactualiseerd!");
          setTimeout(() => setQuickSuccessMsg(null), 4000);
        }}
      />
    </div>
  );
};
