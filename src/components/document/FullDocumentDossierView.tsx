import React, { useState } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { DocumentCollapsibleSection } from "./DocumentCollapsibleSection";
import { WysiwygInlineEditor, renderWysiwygText } from "./WysiwygInlineEditor";
import {
  Kerntaak,
  Deeltaak,
  Eindprestatie,
  ZelcomLevel,
  MillerLevel,
  ZELCOM_DEFINITIONS,
  StrategischThema,
  ModuleDetail,
  WeekPlanningItem,
  LesActiviteit,
  Leerprestatie,
  HbsToetsdossier,
} from "../../types";
import {
  generateSmartWeekSchedule,
  generateSmartLessonActivities,
  getWeeksForModule,
} from "../../utils/curriculumStep6and7";
import {
  formatCursusCode,
  formatWeekCode,
  formatPrestatieIndicatorCode,
  formatDeeltaakCode,
  parseKerntaakNumber,
} from "../../utils/codeNumbering";
import {
  normalizeTaskCode,
  getDeeltaakLinkedThemas,
  DEELTAAK_MIN_THEMES,
  DEELTAAK_MAX_THEMES,
} from "../../utils/strategischeThemasUtil";
import { getCourseCoupledPrestaties } from "../../utils/step6Generator";
import { getOrGenerateToetsdossier } from "../../utils/toetsdossierGenerator";
import {
  generateNvaoAccreditatieDossier,
  downloadNvaoWord,
  printNvaoAccreditatieSafely,
} from "../../utils/accreditatieGenerator";
import {
  BookOpen,
  Layers,
  Award,
  GraduationCap,
  FileText,
  Calendar,
  Activity,
  Compass,
  CheckCircle2,
  Plus,
  Edit3,
  Trash2,
  Sparkles,
  RefreshCw,
  Clock,
  Building2,
  Tag,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Download,
  AlertCircle,
  Folder,
  FolderOpen,
  Target,
  Zap,
  Check,
  HelpCircle,
  ArrowRight,
  Scale,
  Info,
  Flag,
  Star,
  Network,
  Cloud,
  ExternalLink,
  RotateCcw,
  AlertTriangle,
  Loader2,
} from "lucide-react";

interface FullDocumentDossierViewProps {
  expandedSections: Record<string, boolean>;
  onToggleSectionExpand: (sectionId: string) => void;
  onOpenCoverageModal: () => void;
  onOpenDriveModal?: () => void;
}

export const FullDocumentDossierView: React.FC<FullDocumentDossierViewProps> = ({
  expandedSections,
  onToggleSectionExpand,
  onOpenCoverageModal,
  onOpenDriveModal,
}) => {
  const {
    dossier,
    updateBeroepsprofiel,
    updateKerntaak,
    addKerntaak,
    deleteKerntaak,
    updateDeeltaak,
    addDeeltaak,
    deleteDeeltaak,
    updateEindprestatie,
    addEindprestatie,
    deleteEindprestatie,
    updateStrategischThema,
    addStrategischThema,
    deleteStrategischThema,
    updateModuleDetail,
    addModule,
    deleteModule,
    stats,
    stepStatuses,
    approveStep,
    openPromptModalForStep,
    showNotification,
    viewMode,
    setViewMode,
    switchToStepEdit,
    setIsBrondocumentenModalOpen,
    setTotalEC,
    isRegeneratingVms,
    regenerateVisieMissieFromSources,
    autoLinkDeeltakenThemes,
  } = useCurriculum();

  const profile = dossier?.beroepsprofiel || ({} as any);
  const kerntaken = profile?.kerntaken || [];
  const themas = dossier?.strategischeThemas || profile?.strategischeThemas || [];
  const leerjaren = dossier?.leerjaren || [];
  const vms = profile?.visieMissieStrategie;

  // In-place editing state targets
  const [editingTarget, setEditingTarget] = useState<{
    type: "profile" | "theme" | "kerntaak" | "deeltaak" | "prestatie" | "module" | "week" | "boksa" | "pi" | "lesson";
    id: string;
    parentId?: string;
  } | null>(null);

  // New item creation state
  const [creatingItem, setCreatingItem] = useState<{
    type: "theme" | "kerntaak" | "deeltaak" | "prestatie" | "module" | "pi";
    parentId?: string;
  } | null>(null);

  // All modules across all curriculum years
  const allModules = (dossier?.leerjaren || []).flatMap((y) =>
    (y.modules || []).map((m) => ({ ...m, leerjaar: y.jaar }))
  );

  // Helper to obtain complete ModuleDetail with smart fallback
  const getEffectiveModuleDetail = (mod: any): ModuleDetail => {
    const existing = (dossier?.moduleDetails || []).find(
      (m) => m.id === mod.id || m.code === mod.code
    );
    if (existing) return existing;
    return {
      id: mod.id,
      code: mod.code,
      cursusCode: mod.code,
      titel: mod.titel,
      ec: mod.ec || 5,
      studiebelastingUur: (mod.ec || 5) * 28,
      leerjaar: mod.leerjaar || 1,
      periode: mod.periode || "Semester 1",
      aantalWeken: mod.aantalWeken || 10,
      niveau: mod.niveau || "Gemiddeld",
      zelcomNiveau: mod.zelcomNiveau || "Midden",
      millerNiveau: mod.millerNiveau || "Shows How",
      korteBeschrijving: mod.korteBeschrijving || "",
      gekoppeldeKerntaken: mod.gekoppeldeKerntaken || [],
      gekoppeldeDeeltaken: mod.gekoppeldeDeeltaken || [],
      cursusBoksa: mod.cursusBoksa || {
        knowledge: [`Theoretische concepten en vakkennis van ${mod.titel}`],
        skills: [`Praktische beroepsvaardigheden binnen ${mod.titel}`],
        attitude: ["Professionele reflectie en ethisch beroepshandelen"],
      },
      leerprestaties: mod.leerprestaties || [],
      toetsing: mod.toetsing || {
        toetsvorm: "Beroepsproduct & Mondelinge Verantwoording",
        millerNiveau: mod.millerNiveau || "Shows How",
        toetsmatrijs: [],
        beoordelingsschaal: "V/O of Cijfer 1-10",
      },
      weekplanning10Weken: mod.weekplanning10Weken || [],
      onderwijsmateriaal: mod.onderwijsmateriaal || {
        literatuurEnBronnen: [],
        praktijkopdrachten: [],
        rubrics: [],
      },
      oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
    };
  };

  const isExpanded = (id: string) => expandedSections[id] !== false;

  return (
    <div id="full-document-dossier-canvas" className="max-w-5xl mx-auto space-y-6 pb-20">
      {/* Document Voorblad / Header */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 lg:p-8 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md w-fit">
              <BookOpen className="w-3.5 h-3.5" />
              <span>OFFICIEEL HBO CURRICULUMDOSSIER</span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-black text-stone-900 tracking-tight">
              {profile?.opleiding || "HBO Opleiding"}
            </h1>
            <p className="text-sm text-stone-600 font-medium">
              {profile?.titel || `Onderwijs- en Toetsprogramma conform HBO Standaarden`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingTarget({ type: "profile", id: "profile-main" });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border border-stone-300 text-stone-700 bg-white hover:bg-stone-50 transition shadow-2xs"
            >
              <Edit3 className="w-3.5 h-3.5 text-stone-600" />
              <span>Opleidingskaders Bewerken</span>
            </button>
            <button
              type="button"
              onClick={onOpenCoverageModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Dekkingsrapport</span>
            </button>
          </div>
        </div>

        {/* In-place edit form for Document Header / Beroepsprofiel info */}
        {editingTarget?.type === "profile" && (
          <WysiwygInlineEditor
            initialTitle={profile?.opleiding || ""}
            initialCode={profile?.crohoCode || "HBO-NLQF6"}
            initialDescription={profile?.beschrijving || ""}
            titleLabel="Opleidingsnaam"
            descriptionLabel="Opleidingsprofiel & Doelstellingen"
            showZelcomField={false}
            onSave={(data) => {
              updateBeroepsprofiel({
                opleiding: data.title,
                crohoCode: data.code,
                beschrijving: data.description,
              });
              setEditingTarget(null);
              showNotification("Opleidingsgegevens succesvol bijgewerkt", "success");
            }}
            onCancel={() => setEditingTarget(null)}
          />
        )}

        {/* Quick Meta Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/80">
            <span className="text-[10px] uppercase font-bold text-stone-500 block mb-0.5">
              Kwalificatieniveau
            </span>
            <strong className="text-stone-900 text-sm font-bold">
              NLQF {profile?.nlqfNiveau || 6}
            </strong>
          </div>
          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/80">
            <span className="text-[10px] uppercase font-bold text-stone-500 block mb-0.5">
              Curriculum Omvang
            </span>
            <strong className="text-stone-900 text-sm font-bold">
              {stats?.totalEC || 240} EC (4 Jaren)
            </strong>
          </div>
          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/80">
            <span className="text-[10px] uppercase font-bold text-stone-500 block mb-0.5">
              Kerntaken & Deeltaken
            </span>
            <strong className="text-stone-900 text-sm font-bold">
              {kerntaken.length} KT • {kerntaken.reduce((acc, k) => acc + (k.deeltaken?.length || 0), 0)} DT
            </strong>
          </div>
          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/80">
            <span className="text-[10px] uppercase font-bold text-stone-500 block mb-0.5">
              Didactisch Model
            </span>
            <strong className="text-stone-900 text-sm font-bold">
              Zelcom & Miller
            </strong>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* STAP 1: BEROEPS- EN OPLEIDINGSPROFIEL */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h1"
        numberPrefix="1."
        title="Beroeps- en Opleidingsprofiel"
        subtitle="De landelijke kaders, instellingskaders, opleidingskaders, geüploade documenten en onderwijskundige verantwoording."
        isExpanded={isExpanded("h1")}
        onToggleExpand={() => onToggleSectionExpand("h1")}
        level={1}
        badge={
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            1. Kaders &amp; Visie • NLQF {profile?.nlqfNiveau || 6}
          </span>
        }
      >
        <div className="space-y-4">
          {/* § 1.1 Algemene Opleidingsgegevens */}
          <DocumentCollapsibleSection
            id="p1-1"
            numberPrefix="§ 1.1"
            title="Algemene Opleidingsgegevens & Kwalificatie"
            subtitle="Actieve opleidingskaders, domein, kwalificatieniveau en studieomvang van dit curriculum."
            isExpanded={isExpanded("p1-1")}
            onToggleExpand={() => onToggleSectionExpand("p1-1")}
            editable
            onStartEdit={() => setEditingTarget({ type: "profile", id: "p1-1" })}
            isEditing={editingTarget?.id === "p1-1"}
            renderEditForm={() => (
              <div className="space-y-4 p-4 bg-stone-50 rounded-xl border border-stone-300">
                <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                  <h4 className="text-xs font-bold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Edit3 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Opleidingsgegevens & Kwalificatie Bewerken</span>
                  </h4>
                  <span className="text-[11px] text-stone-500">Wijzigingen worden direct doorgevoerd in het dossier</span>
                </div>
                <WysiwygInlineEditor
                  initialTitle={profile?.opleiding || ""}
                  initialCode={profile?.domein || "HBO Domein"}
                  initialDescription={profile?.beschrijving || ""}
                  titleLabel="Opleidingsnaam (bijv. HBO Facility Management)"
                  codeLabel="Domein / Sector (bijv. Economie & Management)"
                  descriptionLabel="Beroepsomschrijving, Doelgroep & Kwalificatie"
                  showZelcomField={false}
                  onSave={(data) => {
                    updateBeroepsprofiel({
                      opleiding: data.title,
                      titel: data.title,
                      domein: data.code,
                      beschrijving: data.description,
                    });
                    setEditingTarget(null);
                    showNotification("Sectie 1.1 Opleidingsgegevens succesvol bijgewerkt", "success");
                  }}
                  onCancel={() => setEditingTarget(null)}
                />
              </div>
            )}
          >
            <div className="space-y-4 text-xs text-stone-700 leading-relaxed">
              {/* Actieve opleidingsgegevens overzicht */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 bg-stone-50 rounded-xl border border-stone-200">
                <div>
                  <span className="text-stone-500 font-medium block">Actieve Opleiding:</span>
                  <strong className="text-stone-900 font-bold text-sm">{profile?.opleiding || "Niet ingesteld"}</strong>
                </div>
                <div>
                  <span className="text-stone-500 font-medium block">Domein / Sector:</span>
                  <strong className="text-stone-900 font-bold text-sm">{profile?.domein || "HBO Domein"}</strong>
                </div>
                <div>
                  <span className="text-stone-500 font-medium block">Landelijk Kwalificatieniveau:</span>
                  <strong className="text-stone-900 font-bold">NLQF 6 (HBO Bachelor)</strong>
                </div>
                <div>
                  <span className="text-stone-500 font-medium block">Totale Studielast:</span>
                  <strong className="text-stone-900 font-bold">{stats?.totalEC || profile?.totaalEC || 240} EC ({((stats?.totalEC || profile?.totaalEC || 240) * 28)} studiebelastingsuren)</strong>
                </div>
              </div>

              <div className="p-4 bg-white rounded-xl border border-stone-200 shadow-2xs space-y-2">
                <div className="flex items-center justify-between">
                  <strong className="text-stone-900 font-bold text-xs uppercase tracking-wider">
                    Profiel- en Beroepsbeschrijving:
                  </strong>
                  <button
                    type="button"
                    onClick={() => setEditingTarget({ type: "profile", id: "p1-1" })}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Tekst bewerken</span>
                  </button>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed text-stone-700">{profile?.beschrijving || "Geen beschrijving opgegeven. Klik op 'Bewerken' om een beschrijving toe te voegen."}</p>
              </div>

              {/* Actieknoppen om direct door te schakelen naar Stap 1 wizard */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
                <div className="text-[11px] text-stone-500">
                  Wil je brondocumenten uploaden, AI-analyses uitvoeren of kerntaken bewerken?
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTarget({ type: "profile", id: "p1-1" })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-stone-300 text-stone-700 bg-white hover:bg-stone-50 shadow-2xs transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Gegevens Direct Bewerken</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => switchToStepEdit(1)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition"
                  >
                    <span>Verder Bewerken in Stap 1 Wizard</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </DocumentCollapsibleSection>

          {/* § 1.2 Visie (4-luik), Missie & Strategie (WYSIWYG Bewerkbaar + Hergenereren) */}
          <DocumentCollapsibleSection
            id="p1-2-visie"
            numberPrefix="§ 1.2"
            title="Visie (4-luik), Missie & Strategie"
            subtitle="Toekomstbeeld, kernwaarden, hoger doel, gewaagd doel, kernkwaliteit, missie en strategie (klik per veld op Bewerken)."
            isExpanded={isExpanded("p1-2-visie")}
            onToggleExpand={() => onToggleSectionExpand("p1-2-visie")}
          >
            <div className="space-y-4 text-xs text-stone-700 leading-relaxed">
              {/* Top Bar: Regenerate Visie & Missie */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-[11px] text-stone-600">
                  Elke sectie hieronder is in-place in WYSIWYG te bewerken. Na wijziging van brondocumenten kun je Visie &amp; Missie opnieuw genereren.
                </span>
                <button
                  type="button"
                  disabled={isRegeneratingVms}
                  onClick={() => regenerateVisieMissieFromSources()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] disabled:opacity-50 text-white shadow-2xs transition cursor-pointer"
                >
                  {isRegeneratingVms ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>Visie &amp; Missie Opnieuw Genereren o.b.v. Bronnen</span>
                </button>
              </div>

              {dossier.brondocumentenGewijzigdNaVms && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-amber-950">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-semibold text-[11px]">
                      Brondocumenten of duidingen zijn gewijzigd sinds de laatste generatie.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isRegeneratingVms}
                    onClick={() => regenerateVisieMissieFromSources()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded bg-[#D91E0F] hover:bg-[#B91A10] text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Nu Opnieuw Genereren</span>
                  </button>
                </div>
              )}

              {/* Visie: Toekomstbeeld */}
              <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200/90 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-950 uppercase tracking-wide text-[11px] flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-emerald-700" />
                    <span>Visie: Waar willen we naartoe? (Toekomstbeeld)</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-950">
                      4-luik Model
                    </span>
                    {editingTarget?.id !== "vms-visie-kern" && (
                      <button
                        type="button"
                        onClick={() => setEditingTarget({ type: "vms", id: "vms-visie-kern" })}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 hover:text-emerald-950 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Bewerken</span>
                      </button>
                    )}
                  </div>
                </div>

                {editingTarget?.id === "vms-visie-kern" ? (
                  <WysiwygInlineEditor
                    initialTitle=""
                    initialCode=""
                    initialDescription={vms?.visie?.kern || ""}
                    showTitleField={false}
                    showCodeField={false}
                    showZelcomField={false}
                    descriptionLabel="Visie Kernuitspraak"
                    onSave={(data) => {
                      updateBeroepsprofiel({
                        visieMissieStrategie: {
                          ...vms,
                          visie: { ...vms.visie, kern: data.description.trim() },
                        },
                      });
                      setEditingTarget(null);
                      showNotification("Visie kern bijgewerkt", "success");
                    }}
                    onCancel={() => setEditingTarget(null)}
                  />
                ) : (
                  <div className="bg-white p-3 rounded-lg border border-emerald-100 text-stone-800">
                    {renderWysiwygText(vms?.visie?.kern || "")}
                  </div>
                )}

                {/* 4-luik Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {(
                    [
                      {
                        id: "vms-kernwaarden",
                        field: "kernwaarden" as const,
                        label: "Waarvoor je instelling staat (‘Kernwaarden’):",
                        val: vms?.visie?.vierluik?.kernwaarden || "",
                        icon: Flag,
                      },
                      {
                        id: "vms-hogerDoel",
                        field: "hogerDoel" as const,
                        label: "Waarom een instelling bestaat (‘Hoger doel’):",
                        val: vms?.visie?.vierluik?.hogerDoel || "",
                        icon: Target,
                      },
                      {
                        id: "vms-gewaagdDoel",
                        field: "gewaagdDoel" as const,
                        label: "Waar een instelling heengaat (‘Gewaagd doel’):",
                        val: vms?.visie?.vierluik?.gewaagdDoel || "",
                        icon: Compass,
                      },
                      {
                        id: "vms-kernkwaliteit",
                        field: "kernkwaliteit" as const,
                        label: "Waarin je instelling uitblinkt (‘Kernkwaliteit’):",
                        val: vms?.visie?.vierluik?.kernkwaliteit || "",
                        icon: Star,
                      },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const isEd = editingTarget?.id === item.id;
                    return (
                      <div key={item.id} className="p-3 bg-white rounded-lg border border-emerald-100 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-[10px] uppercase font-bold text-emerald-800 flex items-center gap-1">
                            <Icon className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span>{item.label}</span>
                          </strong>
                          {!isEd && (
                            <button
                              type="button"
                              onClick={() => setEditingTarget({ type: "vms", id: item.id })}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 shrink-0 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Bewerken</span>
                            </button>
                          )}
                        </div>
                        {isEd ? (
                          <WysiwygInlineEditor
                            initialTitle=""
                            initialCode=""
                            initialDescription={item.val}
                            showTitleField={false}
                            showCodeField={false}
                            showZelcomField={false}
                            descriptionLabel={item.label}
                            onSave={(data) => {
                              updateBeroepsprofiel({
                                visieMissieStrategie: {
                                  ...vms,
                                  visie: {
                                    ...vms.visie,
                                    vierluik: {
                                      ...vms.visie.vierluik,
                                      [item.field]: data.description.trim(),
                                    },
                                  },
                                },
                              });
                              setEditingTarget(null);
                              showNotification("Visie-onderdeel bijgewerkt", "success");
                            }}
                            onCancel={() => setEditingTarget(null)}
                          />
                        ) : (
                          <div className="text-stone-700 text-[11px] leading-relaxed">
                            {renderWysiwygText(item.val)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Missie & Strategie */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-bold text-stone-900 flex items-center gap-1.5 text-xs">
                      <Target className="w-4 h-4 text-emerald-600" />
                      <span>Missie: Waarom bestaan we en wat doen we?</span>
                    </strong>
                    {editingTarget?.id !== "vms-missie" && (
                      <button
                        type="button"
                        onClick={() => setEditingTarget({ type: "vms", id: "vms-missie" })}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Bewerken</span>
                      </button>
                    )}
                  </div>
                  <span className="text-[10px] text-stone-500 block">Doel en bestaansreden</span>
                  {editingTarget?.id === "vms-missie" ? (
                    <WysiwygInlineEditor
                      initialTitle=""
                      initialCode=""
                      initialDescription={vms?.missie || ""}
                      showTitleField={false}
                      showCodeField={false}
                      showZelcomField={false}
                      descriptionLabel="Missie van de opleiding"
                      onSave={(data) => {
                        updateBeroepsprofiel({
                          visieMissieStrategie: { ...vms, missie: data.description.trim() },
                        });
                        setEditingTarget(null);
                        showNotification("Missie bijgewerkt", "success");
                      }}
                      onCancel={() => setEditingTarget(null)}
                    />
                  ) : (
                    <div className="text-stone-700 leading-relaxed text-[11px] pt-1">
                      {renderWysiwygText(vms?.missie || "")}
                    </div>
                  )}
                </div>

                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-bold text-stone-900 flex items-center gap-1.5 text-xs">
                      <Flag className="w-4 h-4 text-emerald-600" />
                      <span>Strategie: Hoe komen we daar?</span>
                    </strong>
                    {editingTarget?.id !== "vms-strategie" && (
                      <button
                        type="button"
                        onClick={() => setEditingTarget({ type: "vms", id: "vms-strategie" })}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Bewerken</span>
                      </button>
                    )}
                  </div>
                  <span className="text-[10px] text-stone-500 block">Plan en onderwijskundige aanpak</span>
                  {editingTarget?.id === "vms-strategie" ? (
                    <WysiwygInlineEditor
                      initialTitle=""
                      initialCode=""
                      initialDescription={vms?.strategie || ""}
                      showTitleField={false}
                      showCodeField={false}
                      showZelcomField={false}
                      descriptionLabel="Strategie van de opleiding"
                      onSave={(data) => {
                        updateBeroepsprofiel({
                          visieMissieStrategie: { ...vms, strategie: data.description.trim() },
                        });
                        setEditingTarget(null);
                        showNotification("Strategie bijgewerkt", "success");
                      }}
                      onCancel={() => setEditingTarget(null)}
                    />
                  ) : (
                    <div className="text-stone-700 leading-relaxed text-[11px] pt-1">
                      {renderWysiwygText(vms?.strategie || "")}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </DocumentCollapsibleSection>

          {/* § 1.3 Centrale Beroepsopdracht & Samenhang der Kaders */}
          <DocumentCollapsibleSection
            id="p1-3-beroepsopdracht"
            numberPrefix="§ 1.3"
            title="Centrale Beroepsopdracht & Kadersamenhang"
            subtitle="Beroepsopdracht op NLQF 6 en de verbinding tussen LOP, NVAO, instelling en toetsvisie."
            isExpanded={isExpanded("p1-3-beroepsopdracht")}
            onToggleExpand={() => onToggleSectionExpand("p1-3-beroepsopdracht")}
          >
            <div className="space-y-4 text-xs text-stone-700 leading-relaxed">
              {/* Beroepsopdracht */}
              <div className="p-4 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between">
                  <strong className="font-bold text-indigo-950 uppercase tracking-wide text-[11px] flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-indigo-700" />
                    <span>Centrale Beroepsopdracht van de HBO-Professional:</span>
                  </strong>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-indigo-900 bg-indigo-100 px-2 py-0.5 rounded-full">
                      NLQF 6 Eindniveau
                    </span>
                    {editingTarget?.id !== "vms-beroepsopdracht" && (
                      <button
                        type="button"
                        onClick={() => setEditingTarget({ type: "vms", id: "vms-beroepsopdracht" })}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-800 hover:text-indigo-950 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Bewerken</span>
                      </button>
                    )}
                  </div>
                </div>
                {editingTarget?.id === "vms-beroepsopdracht" ? (
                  <WysiwygInlineEditor
                    initialTitle=""
                    initialCode=""
                    initialDescription={vms?.beroepsopdracht || profile.beschrijving || ""}
                    showTitleField={false}
                    showCodeField={false}
                    showZelcomField={false}
                    descriptionLabel="Centrale Beroepsopdracht"
                    onSave={(data) => {
                      const clean = data.description.trim();
                      updateBeroepsprofiel({
                        visieMissieStrategie: { ...vms, beroepsopdracht: clean },
                        beschrijving: clean || profile.beschrijving,
                      });
                      setEditingTarget(null);
                      showNotification("Centrale beroepsopdracht bijgewerkt", "success");
                    }}
                    onCancel={() => setEditingTarget(null)}
                  />
                ) : (
                  <div className="text-stone-800 leading-relaxed text-[11px] bg-white p-3 rounded-lg border border-indigo-100">
                    {renderWysiwygText(vms?.beroepsopdracht || profile.beschrijving || "")}
                  </div>
                )}
              </div>

              {/* Kadersamenhang */}
              <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-3">
                <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                  <strong className="font-bold text-stone-900 uppercase tracking-wide text-[11px] flex items-center gap-1.5">
                    <Network className="w-4 h-4 text-emerald-600" />
                    <span>Onderlinge Verbanden Tussen de Kaders (Integrale Synthese):</span>
                  </strong>
                  <span className="text-[10px] text-stone-500">Constructive Alignment</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                  {(
                    [
                      {
                        id: "kader-lop",
                        field: "landelijkOpleidingsprofiel" as const,
                        label: "1. Landelijk Opleidingsprofiel (LOP):",
                        val: vms?.kaderSamenhang?.landelijkOpleidingsprofiel || "",
                        full: false,
                      },
                      {
                        id: "kader-nvao",
                        field: "nvaoStandaarden" as const,
                        label: "2. NVAO Accreditatiekader:",
                        val: vms?.kaderSamenhang?.nvaoStandaarden || "",
                        full: false,
                      },
                      {
                        id: "kader-instelling",
                        field: "instellingsagendaEnVisie" as const,
                        label: "3. Instellingsagenda & Strategie:",
                        val: vms?.kaderSamenhang?.instellingsagendaEnVisie || "",
                        full: false,
                      },
                      {
                        id: "kader-toetsai",
                        field: "toetsEnAiKaders" as const,
                        label: "4. Visie op Toetsing & AI:",
                        val: vms?.kaderSamenhang?.toetsEnAiKaders || "",
                        full: false,
                      },
                      {
                        id: "kader-synthese",
                        field: "syntheseVerbanden" as const,
                        label: "5. Integrale Kadersamenhang:",
                        val: vms?.kaderSamenhang?.syntheseVerbanden || "",
                        full: true,
                      },
                    ] as const
                  ).map((kItem) => {
                    const isEd = editingTarget?.id === kItem.id;
                    return (
                      <div
                        key={kItem.id}
                        className={`p-3 rounded-lg border space-y-1.5 ${
                          kItem.full
                            ? "sm:col-span-2 bg-emerald-50/40 border-emerald-100"
                            : "bg-stone-50 border-stone-200/70"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className={kItem.full ? "text-emerald-950 font-bold" : "text-stone-900 font-bold"}>
                            {kItem.label}
                          </strong>
                          {!isEd && (
                            <button
                              type="button"
                              onClick={() => setEditingTarget({ type: "vms", id: kItem.id })}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Bewerken</span>
                            </button>
                          )}
                        </div>
                        {isEd ? (
                          <WysiwygInlineEditor
                            initialTitle=""
                            initialCode=""
                            initialDescription={kItem.val}
                            showTitleField={false}
                            showCodeField={false}
                            showZelcomField={false}
                            descriptionLabel={kItem.label}
                            onSave={(data) => {
                              updateBeroepsprofiel({
                                visieMissieStrategie: {
                                  ...vms,
                                  kaderSamenhang: {
                                    ...vms.kaderSamenhang,
                                    [kItem.field]: data.description.trim(),
                                  },
                                },
                              });
                              setEditingTarget(null);
                              showNotification("Kaderverband bijgewerkt", "success");
                            }}
                            onCancel={() => setEditingTarget(null)}
                          />
                        ) : (
                          <div className={kItem.full ? "text-emerald-900" : "text-stone-600"}>
                            {renderWysiwygText(kItem.val)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </DocumentCollapsibleSection>

          {/* § 1.4 Geüploade Brondocumenten & Beleidskaders */}
          <DocumentCollapsibleSection
            id="p1-2"
            numberPrefix="§ 1.4"
            title="Geüploade Brondocumenten & Beleidskaders"
            subtitle={`${(dossier?.aanvullendeDocumenten || []).length + (profile?.uploadedProfileDoc ? 1 : 0)} brondocument(en) gekoppeld en geduid`}
            isExpanded={isExpanded("p1-2")}
            onToggleExpand={() => onToggleSectionExpand("p1-2")}
          >
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-stone-50 rounded-xl border border-stone-200">
                <p className="text-stone-600 max-w-xl">
                  Hieronder staan de ingelezen landelijke kaders, instellingskaders en opleidingsdocumenten inclusief duiding en directe Google Drive koppeling.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    id="btn-docview-open-brondocs"
                    type="button"
                    onClick={() => setIsBrondocumentenModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs transition cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Brondocumenten Beheren &amp; Drive Opslag</span>
                  </button>
                  {onOpenDriveModal && (
                    <button
                      type="button"
                      onClick={onOpenDriveModal}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-700 transition"
                    >
                      <Folder className="w-3.5 h-3.5 text-stone-600" />
                      <span>Drive</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {profile?.uploadedProfileDoc && (
                  <div className="p-3.5 bg-emerald-50/70 border border-emerald-300 rounded-xl space-y-2 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 truncate">
                        <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                        <strong className="text-stone-900 font-bold truncate">
                          {profile.uploadedProfileDoc.name}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {profile.uploadedProfileDoc.driveWebViewLink && (
                          <a
                            href={profile.uploadedProfileDoc.driveWebViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50"
                          >
                            <Cloud className="w-3 h-3" />
                            <span>Drive</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                          Primair LOP
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-stone-600 italic bg-white p-2 rounded border border-emerald-100">
                      Basis voor het landelijke opleidingsprofiel, beroepsopdracht en 4-luik visie (NLQF 6).
                    </p>
                  </div>
                )}

                {(dossier?.aanvullendeDocumenten || profile?.aanvullendeDocumenten || []).map((doc: any, docIdx: number) => (
                  <div key={`${doc.id || "doc"}::${docIdx}`} className="p-3.5 bg-white border border-stone-200 rounded-xl space-y-2 shadow-2xs hover:border-indigo-200 transition">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 truncate">
                        <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                        <strong className="text-stone-900 font-bold truncate">{doc.name}</strong>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {doc.driveWebViewLink && (
                          <a
                            href={doc.driveWebViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
                          >
                            <Cloud className="w-3 h-3" />
                            <span>Drive</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                          {doc.category || "Aanvullend"}
                        </span>
                      </div>
                    </div>
                    {doc.duiding ? (
                      <p className="text-[11px] text-stone-600 italic bg-stone-50 p-2 rounded border border-stone-100 line-clamp-3">
                        &ldquo;{doc.duiding}&rdquo;
                      </p>
                    ) : (
                      <p className="text-[11px] text-stone-400 italic">
                        Nog geen specifieke duiding ingevuld.
                      </p>
                    )}
                    <div className="flex items-center justify-between pt-1 border-t border-stone-100 text-[10px]">
                      <span className="text-stone-400">
                        {doc.instellingOfBron || (doc as any)["org" + "anisatieOfBron"] || "Interne bron"} {doc.pageCount ? `• ${doc.pageCount} pag.` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsBrondocumentenModalOpen(true)}
                        className="font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                      >
                        Inzien &amp; Duiding bewerken &rarr;
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </DocumentCollapsibleSection>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 2: STRATEGISCHE THEMA'S */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h2"
        numberPrefix="2."
        title="Strategische Thema's & Visiekaders"
        subtitle="Koppeling van instellingsvisie, profilering en strategische thema's (ST 1..n)."
        isExpanded={isExpanded("h2")}
        onToggleExpand={() => onToggleSectionExpand("h2")}
        level={1}
        badge={
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
            {themas.length} Thema's
          </span>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-stone-600">
              Strategische thema's zijn geanalyseerd uit beleidsdocumenten en verbonden aan kerntaken en cursussen.
            </p>
            <button
              type="button"
              onClick={() => setCreatingItem({ type: "theme" })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nieuw Thema Toevoegen</span>
            </button>
          </div>

          {/* In-place creation for new theme */}
          {creatingItem?.type === "theme" && (
            <WysiwygInlineEditor
              initialTitle=""
              initialCode={`ST ${themas.length + 1}`}
              initialDescription=""
              titleLabel="Thematitel"
              descriptionLabel="Inhoudelijke uitwerking & Visie"
              showZelcomField={false}
              onSave={(data) => {
                addStrategischThema({
                  code: data.code,
                  titel: data.title,
                  beschrijving: data.description,
                  nummer: themas.length + 1,
                  koppelingen: { kerntaken: [], deeltaken: [], eindprestaties: [] },
                  suggesties: { kerntaken: "", deeltaken: "", eindprestaties: "", cursussen: "", boksa: { kennis: "", vaardigheden: "", houding: "" } },
                });
                setCreatingItem(null);
                showNotification("Nieuw strategisch thema toegevoegd", "success");
              }}
              onCancel={() => setCreatingItem(null)}
            />
          )}

          {/* List of Strategic Themes */}
          <div className="space-y-3">
            {themas.map((thema) => {
              const isEditingThis = editingTarget?.type === "theme" && editingTarget?.id === thema.id;

              return (
                <div
                  key={thema.id}
                  id={`theme-card-${thema.id}`}
                  className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs space-y-2.5 transition"
                >
                  {isEditingThis ? (
                    <WysiwygInlineEditor
                      initialTitle={thema.titel}
                      initialCode={thema.code}
                      initialDescription={thema.beschrijving}
                      titleLabel="Thematitel"
                      descriptionLabel="Inhoud & HBO Relevantie"
                      showZelcomField={false}
                      onSave={(data) => {
                        updateStrategischThema(thema.id, {
                          code: data.code,
                          titel: data.title,
                          beschrijving: data.description,
                        });
                        setEditingTarget(null);
                        showNotification(`Thema ${data.code} succesvol bijgewerkt`, "success");
                      }}
                      onCancel={() => setEditingTarget(null)}
                      onDelete={() => {
                        deleteStrategischThema(thema.id);
                        setEditingTarget(null);
                      }}
                      deleteLabel="Thema Verwijderen"
                    />
                  ) : (
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                            {thema.code}
                          </span>
                          <h4 className="text-sm font-bold text-stone-900">{thema.titel}</h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingTarget({ type: "theme", id: thema.id })}
                          className="p-1.5 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition"
                          title="Thema direct bewerken"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-xs text-stone-700 leading-relaxed mt-1 whitespace-pre-wrap">
                        {thema.beschrijving}
                      </p>

                      {/* Connected tasks */}
                      {(thema.koppelingen?.kerntaken || []).length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-stone-100 text-[10px]">
                          <span className="text-stone-500 font-medium">Gekoppeld aan Kerntaken:</span>
                          {thema.koppelingen.kerntaken.map((c) => (
                            <span key={c} className="font-mono font-bold px-1.5 py-0.2 rounded bg-stone-100 text-stone-700">
                              {c}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 3: KERNTAKEN */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h3"
        numberPrefix="3."
        title="Kerntaken (Beroepscontext)"
        subtitle="Zelfstandige kerntaken met substantiële beschrijvingen conform het Zelcom-model."
        isExpanded={isExpanded("h3")}
        onToggleExpand={() => onToggleSectionExpand("h3")}
        level={1}
        badge={
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            {kerntaken.length} {kerntaken.length === 1 ? "Kerntaak" : "Kerntaken"} (1–4)
          </span>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-stone-600 max-w-xl">
              Elke kerntaak vertegenwoordigt een substantieel deel van de beroepsuitoefening op bachelor-eindniveau.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCreatingItem({ type: "kerntaak" })}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nieuwe Kerntaak Toevoegen</span>
              </button>
            </div>
          </div>

          {/* In-place creation for new Kerntaak */}
          {creatingItem?.type === "kerntaak" && (
            <WysiwygInlineEditor
              initialTitle=""
              initialCode={`KT${kerntaken.length + 1}`}
              initialDescription=""
              initialZelcom="Midden"
              titleLabel="Kerntaak Titel"
              descriptionLabel="Kerntaak Beschrijving & Beroepscontext"
              showZelcomField={true}
              onSave={(data) => {
                addKerntaak({
                  code: data.code,
                  titel: data.title,
                  beschrijving: data.description,
                  zelcomNiveau: data.zelcomNiveau,
                });
                setCreatingItem(null);
                showNotification("Nieuwe kerntaak direct toegevoegd", "success");
              }}
              onCancel={() => setCreatingItem(null)}
            />
          )}

          {/* Kerntaken Cards List */}
          <div className="space-y-3">
            {kerntaken.map((kt) => {
              const isEditingThis = editingTarget?.type === "kerntaak" && editingTarget?.id === kt.id;
              const zDef = ZELCOM_DEFINITIONS[kt.zelcomNiveau || "Midden"];

              return (
                <div
                  key={kt.id}
                  id={`card-kerntaak-${kt.code}`}
                  className="rounded-xl border border-stone-200 bg-white p-4 shadow-2xs space-y-3 transition"
                >
                  {isEditingThis ? (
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
                        setEditingTarget(null);
                        showNotification(`Kerntaak ${data.code} opgeslagen`, "success");
                      }}
                      onCancel={() => setEditingTarget(null)}
                      onDelete={() => {
                        deleteKerntaak(kt.id);
                        setEditingTarget(null);
                      }}
                      deleteLabel="Kerntaak Verwijderen"
                    />
                  ) : (
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-stone-900 text-white font-mono font-bold text-xs shrink-0 mt-0.5">
                            {kt.code}
                          </span>
                          <div>
                            <h4 className="text-sm font-bold text-stone-900">{kt.titel}</h4>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200">
                                Zelcom: {zDef.label}
                              </span>
                              <span className="text-[11px] text-stone-500">
                                {(kt.deeltaken || []).length} deeltaken
                              </span>

                              {/* Gekoppelde Strategische Thema's */}
                              {(() => {
                                const ktLinked = themas.filter((st) =>
                                  (kt.strategischeThemas || []).includes(st.code) ||
                                  (kt.strategischeThemas || []).includes(st.id) ||
                                  (st.koppelingen?.kerntaken || []).some(
                                    (c) => normalizeTaskCode(c) === normalizeTaskCode(kt.code)
                                  )
                                );
                                if (ktLinked.length === 0) return null;
                                return (
                                  <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                    {ktLinked.map((st) => (
                                      <span
                                        key={st.id}
                                        className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 inline-flex items-center gap-1"
                                        title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                        <span>{st.code}</span>
                                      </span>
                                    ))}
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingTarget({ type: "kerntaak", id: kt.id })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-stone-300 text-stone-700 hover:bg-stone-100 transition"
                            title="Direct bewerken op deze plek"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Bewerken</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteKerntaak(kt.id)}
                            className="p-1 rounded text-stone-400 hover:text-rose-600 transition"
                            title="Verwijderen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Beschrijving */}
                      <div className="p-3 bg-stone-50 rounded-lg border border-stone-100 text-xs text-stone-700 leading-relaxed mt-2 whitespace-pre-wrap">
                        {kt.beschrijving}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 4: DEELTAKEN */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h4"
        numberPrefix="4."
        title="Deeltaken per Kerntaak"
        subtitle="Uitwerking van deeltaken inclusief beroepssituaties en complexiteit."
        isExpanded={isExpanded("h4")}
        onToggleExpand={() => onToggleSectionExpand("h4")}
        level={1}
        badge={
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            {kerntaken.reduce((acc, k) => acc + (k.deeltaken?.length || 0), 0)} Deeltaken (2–8 per KT)
          </span>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-stone-600">
              Per kerntaak zijn concrete deeltaken uitgewerkt (2–8 per KT) met per deeltaak minimaal {DEELTAAK_MIN_THEMES} en maximaal {DEELTAAK_MAX_THEMES} gekoppelde strategische thema&apos;s. Elke deeltaak kan direct in-place bewerkt worden.
            </p>
            {themas.length > 0 && (
              <button
                type="button"
                onClick={autoLinkDeeltakenThemes}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white transition cursor-pointer shrink-0"
              >
                <Sparkles className="w-3 h-3" />
                <span>Thema&apos;s Auto-koppelen (1–3)</span>
              </button>
            )}
          </div>

          <div className="space-y-4">
            {kerntaken.map((kt) => (
              <div key={kt.id} className="p-4 rounded-xl border border-stone-200 bg-stone-50/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs bg-stone-900 text-white px-2 py-0.5 rounded">
                      {kt.code}
                    </span>
                    <strong className="text-xs font-bold text-stone-900">{kt.titel}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreatingItem({ type: "deeltaak", parentId: kt.id })}
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 transition"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Deeltaak toevoegen</span>
                  </button>
                </div>

                {/* In-place creation for new Deeltaak */}
                {creatingItem?.type === "deeltaak" && creatingItem.parentId === kt.id && (
                  <WysiwygInlineEditor
                    initialTitle=""
                    initialCode={formatDeeltaakCode(parseKerntaakNumber(kt.code, 1), (kt.deeltaken || []).length + 1)}
                    initialDescription=""
                    initialZelcom="Midden"
                    titleLabel="Deeltaak Titel"
                    descriptionLabel="Deeltaak Beschrijving"
                    showZelcomField={true}
                    showThemesField={themas.length > 0}
                    availableThemes={themas}
                    initialThemes={themas.length === 1 ? [themas[0].code] : []}
                    minThemes={DEELTAAK_MIN_THEMES}
                    maxThemes={DEELTAAK_MAX_THEMES}
                    onSave={(data) => {
                      addDeeltaak(kt.id, {
                        code: data.code,
                        titel: data.title,
                        beschrijving: data.description,
                        zelcomNiveau: data.zelcomNiveau,
                        strategischeThemas: data.strategischeThemas,
                      });
                      setCreatingItem(null);
                      showNotification("Deeltaak toegevoegd", "success");
                    }}
                    onCancel={() => setCreatingItem(null)}
                  />
                )}

                {/* Deeltaken List */}
                <div className="space-y-2">
                  {(kt.deeltaken || []).map((dt) => {
                    const isEditingThis = editingTarget?.type === "deeltaak" && editingTarget?.id === dt.id;
                    const dtLinked = getDeeltaakLinkedThemas(dt, themas);

                    return (
                      <div
                        key={dt.id}
                        id={`card-deeltaak-${dt.code}`}
                        className="p-3 bg-white rounded-lg border border-stone-200 text-xs space-y-2"
                      >
                        {isEditingThis ? (
                          <WysiwygInlineEditor
                            initialTitle={dt.titel}
                            initialCode={dt.code}
                            initialDescription={dt.beschrijving}
                            initialZelcom={dt.zelcomNiveau || "Midden"}
                            titleLabel="Deeltaak Titel"
                            descriptionLabel="Deeltaak Beschrijving & Beroepssituatie"
                            showZelcomField={true}
                            showThemesField={themas.length > 0}
                            availableThemes={themas}
                            initialThemes={dtLinked.map((t) => t.code)}
                            minThemes={DEELTAAK_MIN_THEMES}
                            maxThemes={DEELTAAK_MAX_THEMES}
                            onSave={(data) => {
                              updateDeeltaak(kt.id, dt.id, {
                                code: data.code,
                                titel: data.title,
                                beschrijving: data.description,
                                zelcomNiveau: data.zelcomNiveau,
                                strategischeThemas: data.strategischeThemas,
                              });
                              setEditingTarget(null);
                              showNotification(`Deeltaak ${data.code} bijgewerkt`, "success");
                            }}
                            onCancel={() => setEditingTarget(null)}
                            onDelete={() => {
                              deleteDeeltaak(kt.id, dt.id);
                              setEditingTarget(null);
                            }}
                            deleteLabel="Deeltaak Verwijderen"
                          />
                        ) : (
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-800">
                                  {dt.code}
                                </span>
                                <h5 className="font-bold text-stone-900">{dt.titel}</h5>

                                {/* Gekoppelde Strategische Thema's */}
                                {themas.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1">
                                    {dtLinked.length < DEELTAAK_MIN_THEMES ||
                                    dtLinked.length > DEELTAAK_MAX_THEMES ? (
                                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300">
                                        {dtLinked.length < DEELTAAK_MIN_THEMES
                                          ? "⚠️ Min. 1 thema"
                                          : `⚠️ Max. ${DEELTAAK_MAX_THEMES} thema's (${dtLinked.length})`}
                                      </span>
                                    ) : null}
                                    {dtLinked.map((st) => (
                                      <span
                                        key={st.id}
                                        className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-sky-50 text-sky-800 border border-sky-200 inline-flex items-center gap-1"
                                        title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                                        <span>{st.code}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setEditingTarget({ type: "deeltaak", id: dt.id, parentId: kt.id })}
                                  className="p-1 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition"
                                  title="Bewerken"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteDeeltaak(kt.id, dt.id)}
                                  className="p-1 rounded text-stone-400 hover:text-rose-600 transition"
                                  title="Verwijderen"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <p className="text-stone-700 mt-1 whitespace-pre-wrap">{dt.beschrijving}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 5: PRESTATIES OP EINDNIVEAU */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h5"
        numberPrefix="5."
        title="Prestaties op Eindniveau"
        subtitle="Maximaal 3 eindprestaties per deeltaak met toetscriteria."
        isExpanded={isExpanded("h5")}
        onToggleExpand={() => onToggleSectionExpand("h5")}
        level={1}
      >
        <div className="space-y-4">
          <p className="text-xs text-stone-600">
            Eindprestaties formuleren wat een student op bachelor eindniveau moet aantonen (max. 3 per deeltaak).
          </p>

          <div className="space-y-4">
            {kerntaken.flatMap((kt) => (kt.deeltaken || []).map((dt) => {
              const prestaties = dt.prestaties || [];

              return (
                <div key={dt.id} className="p-4 rounded-xl border border-stone-200 bg-white space-y-3">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs bg-stone-900 text-white px-2 py-0.5 rounded">
                        {dt.code}
                      </span>
                      <strong className="text-xs font-bold text-stone-900">{dt.titel}</strong>
                      <span className="text-[10px] text-stone-500">
                        ({prestaties.length} / 3 prestaties)
                      </span>
                    </div>

                    {prestaties.length < 3 && (
                      <button
                        type="button"
                        onClick={() => setCreatingItem({ type: "prestatie", parentId: dt.id })}
                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 transition"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Prestatie toevoegen</span>
                      </button>
                    )}
                  </div>

                  {/* Creating new eindprestatie */}
                  {creatingItem?.type === "prestatie" && creatingItem.parentId === dt.id && (
                    <WysiwygInlineEditor
                      initialTitle={`Eindprestatie ${dt.code}.${prestaties.length + 1}`}
                      initialCode={`EP${dt.code.replace(/[^\d.]/g, "")}.${prestaties.length + 1}`}
                      initialDescription=""
                      initialCriteria=""
                      showCriteriaField={true}
                      titleLabel="Prestatie Titel"
                      descriptionLabel="Omschrijving van de Prestatie op Eindniveau"
                      showZelcomField={true}
                      onSave={(data) => {
                        addEindprestatie(dt.id, {
                          code: data.code,
                          titel: data.title,
                          omschrijving: data.description,
                          toetscriteria: data.criteria,
                          zelcomNiveau: data.zelcomNiveau,
                        });
                        setCreatingItem(null);
                        showNotification("Prestatie toegevoegd", "success");
                      }}
                      onCancel={() => setCreatingItem(null)}
                    />
                  )}

                  {/* Prestaties list */}
                  <div className="space-y-2">
                    {prestaties.map((p) => {
                      const isEditingThis = editingTarget?.type === "prestatie" && editingTarget?.id === p.id;

                      return (
                        <div
                          key={p.id}
                          className="p-3 bg-stone-50 rounded-lg border border-stone-200 text-xs space-y-2"
                        >
                          {isEditingThis ? (
                            <WysiwygInlineEditor
                              initialTitle={p.titel || p.omschrijving}
                              initialCode={p.code}
                              initialDescription={p.omschrijving}
                              initialCriteria={p.toetscriteria || p.toetscriterium || ""}
                              showCriteriaField={true}
                              titleLabel="Prestatie Titel"
                              descriptionLabel="Omschrijving op Eindniveau"
                              showZelcomField={true}
                              onSave={(data) => {
                                updateEindprestatie(dt.id, p.id, {
                                  code: data.code,
                                  titel: data.title,
                                  omschrijving: data.description,
                                  toetscriteria: data.criteria,
                                  zelcomNiveau: data.zelcomNiveau,
                                });
                                setEditingTarget(null);
                                showNotification(`Prestatie ${data.code} bijgewerkt`, "success");
                              }}
                              onCancel={() => setEditingTarget(null)}
                              onDelete={() => {
                                deleteEindprestatie(dt.id, p.id);
                                setEditingTarget(null);
                              }}
                              deleteLabel="Prestatie Verwijderen"
                            />
                          ) : (
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                    {p.code}
                                  </span>
                                  <h6 className="font-bold text-stone-900">{p.titel || p.omschrijving}</h6>
                                </div>

                                {/* Gekoppelde Strategische Thema's */}
                                {(() => {
                                  const pLinked = themas.filter((st) =>
                                    (p.strategischeThemas || []).includes(st.code) ||
                                    (p.strategischeThemas || []).includes(st.id) ||
                                    (st.koppelingen?.prestaties || []).some(
                                      (c) => normalizeTaskCode(c) === normalizeTaskCode(p.code)
                                    ) ||
                                    (st.koppelingen?.eindprestaties || []).some(
                                      (c) => normalizeTaskCode(c) === normalizeTaskCode(p.code)
                                    )
                                  );
                                  if (pLinked.length === 0) return null;
                                  return (
                                    <div className="flex flex-wrap items-center gap-1 mt-1">
                                      {pLinked.map((st) => (
                                        <span
                                          key={st.id}
                                          className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1"
                                          title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                                        >
                                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                          <span>{st.code}</span>
                                        </span>
                                      ))}
                                    </div>
                                  );
                                })()}

                                <button
                                  type="button"
                                  onClick={() => setEditingTarget({ type: "prestatie", id: p.id, parentId: dt.id })}
                                  className="p-1 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 transition"
                                  title="Bewerken"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                              </div>
                              <p className="text-stone-700 mt-1 whitespace-pre-wrap">{p.omschrijving}</p>
                              {(p.toetscriteria || p.toetscriterium) && (
                                <div className="p-2 bg-white rounded border border-stone-200 mt-1.5 text-[11px] text-stone-600">
                                  <strong>Toetscriterium:</strong> {p.toetscriteria || p.toetscriterium}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            }))}
          </div>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 6: OPLEIDINGSPROGRAMMA & TOETSPROGRAMMA */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h6"
        numberPrefix="6."
        title="Opleidingsprogramma & Toetsprogramma"
        subtitle={`Programma-opbouw (${stats?.totalEC || 240} EC over ${(dossier?.leerjaren || []).length || 4} leerjaren) met circa 1 deeltaak per 5 EC (Leerjaar 1: voorkeur 5 EC, max. 10 EC).`}
        isExpanded={isExpanded("h6")}
        onToggleExpand={() => onToggleSectionExpand("h6")}
        level={1}
        badge={
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            {stats?.totalEC || 240} EC • {(dossier?.leerjaren || []).length || 4} Leerjaren
          </span>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-stone-600">
            Overzicht van alle cursussen verdeeld over de {(dossier?.leerjaren || []).length || 4} leerjaren. Elke cursus koppelt circa 1 deeltaak per 5 EC. In Leerjaar 1 zijn cursussen bij voorkeur 5 EC en beslist niet groter dan 10 EC.
          </p>

          <div className="space-y-4">
            {leerjaren.map((jaar) => (
              <div key={jaar.jaar} className="p-4 rounded-xl border border-stone-200 bg-white space-y-3">
                <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                  <div>
                    <h4 className="text-xs font-bold text-stone-900">
                      Leerjaar {jaar.jaar}: {jaar.titel}
                    </h4>
                    <span className="text-[10px] text-stone-500">
                      {jaar.totaalEC} EC • Zelcom: {jaar.niveau} • Miller: {jaar.millerFocus}
                      {jaar.jaar === 1 ? " • Richtlijn: voorkeur 5 EC, max. 10 EC" : ""}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setCreatingItem({ type: "module", parentId: String(jaar.jaar) })}
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded bg-stone-900 text-white hover:bg-stone-800 transition"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Cursus toevoegen</span>
                  </button>
                </div>

                {/* Creating new module */}
                {creatingItem?.type === "module" && creatingItem.parentId === String(jaar.jaar) && (
                  <WysiwygInlineEditor
                    initialTitle=""
                    initialCode={`C${(jaar.modules || []).length + 1}`}
                    initialDescription=""
                    initialZelcom={jaar.jaar === 1 ? "Laag" : jaar.jaar === 4 ? "Hoog" : "Midden"}
                    titleLabel="Cursus Titel"
                    descriptionLabel="Korte Beschrijving & Leerdoel"
                    showZelcomField={true}
                    onSave={(data) => {
                      addModule(jaar.jaar, {
                        code: data.code,
                        titel: data.title,
                        korteBeschrijving: data.description,
                        ec: 5,
                        niveau: jaar.niveau,
                        zelcomNiveau: data.zelcomNiveau,
                        millerNiveau: jaar.jaar === 1 ? "Knows How" : jaar.jaar === 4 ? "Does" : "Shows How",
                      });
                      setCreatingItem(null);
                      showNotification("Cursus toegevoegd", "success");
                    }}
                    onCancel={() => setCreatingItem(null)}
                  />
                )}

                {/* Modules in this year */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(jaar.modules || []).map((mod) => {
                    const isEditingThis = editingTarget?.type === "module" && editingTarget?.id === mod.id;

                    return (
                      <div
                        key={mod.id}
                        className="p-3.5 bg-stone-50 rounded-lg border border-stone-200 text-xs space-y-2"
                      >
                        {isEditingThis ? (
                          <WysiwygInlineEditor
                            initialTitle={mod.titel}
                            initialCode={mod.code}
                            initialDescription={mod.korteBeschrijving}
                            initialZelcom={mod.zelcomNiveau || "Midden"}
                            titleLabel="Cursus Titel"
                            descriptionLabel="Cursus Beschrijving"
                            showZelcomField={true}
                            onSave={(data) => {
                              updateModuleDetail(mod.id, {
                                code: data.code,
                                titel: data.title,
                                korteBeschrijving: data.description,
                                zelcomNiveau: data.zelcomNiveau,
                              });
                              setEditingTarget(null);
                              showNotification(`Cursus ${data.code} bijgewerkt`, "success");
                            }}
                            onCancel={() => setEditingTarget(null)}
                            onDelete={() => {
                              deleteModule(mod.id);
                              setEditingTarget(null);
                            }}
                            deleteLabel="Cursus Verwijderen"
                          />
                        ) : (
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-stone-900 text-white">
                                    {mod.code}
                                  </span>
                                  <strong className="text-stone-900 font-bold">{mod.titel}</strong>
                                </div>
                                <div className="text-[10px] text-stone-500 mt-0.5">
                                  {mod.ec} EC • {mod.periode || "Semester 1"} • Zelcom {mod.zelcomNiveau || "Midden"}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditingTarget({ type: "module", id: mod.id })}
                                className="p-1 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-200 transition"
                                title="Bewerken"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            </div>
                            <p className="text-stone-600 mt-1 line-clamp-2">{mod.korteBeschrijving}</p>
                            {(mod.gekoppeldeDeeltaken || []).length > 0 && (
                              <div className="text-[10px] text-emerald-800 font-medium pt-1 border-t border-stone-200">
                                Gekoppelde Deeltaken: <strong>{mod.gekoppeldeDeeltaken?.join(", ")}</strong>
                              </div>
                            )}

                            {/* Gekoppelde Eindprestaties op eindniveau */}
                            {(() => {
                              const pres = getCourseCoupledPrestaties(mod, kerntaken);
                              if (pres.length === 0) return null;
                              return (
                                <div className="text-[10px] text-amber-900 font-medium pt-0.5">
                                  Prestaties: <strong>{pres.map((p) => p.code).join(", ")}</strong>
                                </div>
                              );
                            })()}

                            {/* Gekoppelde Strategische Thema's van deze cursus */}
                            {(() => {
                              const modLinked = themas.filter((st) =>
                                (mod.gekoppeldeStrategischeThemas || []).includes(st.code) ||
                                (mod.gekoppeldeStrategischeThemas || []).includes(st.id) ||
                                (st.koppelingen?.cursussen || []).some(
                                  (c) => normalizeTaskCode(c) === normalizeTaskCode(mod.code)
                                )
                              );
                              if (modLinked.length === 0) return null;
                              return (
                                <div className="flex flex-wrap items-center gap-1 pt-1">
                                  <span className="text-[9px] font-bold text-stone-500 uppercase">Thema's:</span>
                                  {modLinked.map((st) => (
                                    <span
                                      key={st.id}
                                      className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-purple-50 text-purple-800 border border-purple-200 inline-flex items-center gap-1"
                                      title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                                    >
                                      <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
                                      <span>{st.code}</span>
                                    </span>
                                  ))}
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 7: CURSUS BOKSA & PRESTATIE-INDICATOREN */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h7"
        numberPrefix="7."
        title="Cursus BOKSA & Prestatie-indicatoren"
        subtitle="Uitwerking van prestatie-indicatoren op Miller-niveaus en cursus-specifieke BOKSA conform Landelijk Opleidingsprofiel en Kerntaken."
        isExpanded={isExpanded("h7")}
        onToggleExpand={() => onToggleSectionExpand("h7")}
        level={1}
        badge={
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            {allModules.length} Cursussen • BOKSA & Miller
          </span>
        }
      >
        <div className="space-y-6">
          {/* Constructive Alignment Context Banner */}
          <div className="p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-stone-50 rounded-xl border border-emerald-200/80 text-xs text-stone-700 space-y-2">
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <Sparkles className="w-4 h-4 text-emerald-700" />
              <span>Constructive Alignment Keten (Stap 1 t/m 7)</span>
            </div>
            <p className="leading-relaxed">
              In deze stap worden de kwalificaties uit het <strong>Landelijk Opleidingsprofiel</strong>, de <strong>strategische thema's</strong>, <strong>kerntaken</strong> en <strong>deeltaken</strong> geoperationaliseerd naar concrete <strong>prestatie-indicatoren</strong> (1-3 per prestatie op Miller-niveau) en cursus-specifieke <strong>BOKSA</strong> (Body of Knowledge, Skills & Attitude).
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[10px] text-stone-600">
              <span className="px-2 py-0.5 rounded bg-white border border-stone-200">NLQF 6 Bachelor</span>
              <span>→</span>
              <span className="px-2 py-0.5 rounded bg-white border border-stone-200">{kerntaken.length} Kerntaken</span>
              <span>→</span>
              <span className="px-2 py-0.5 rounded bg-white border border-stone-200">Prestaties op Eindniveau</span>
              <span>→</span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold border border-emerald-300">Cursus BOKSA & Prestatie-indicatoren</span>
            </div>
          </div>

          {/* Cursussenlijst met volledige BOKSA en Prestatie-indicatoren */}
          <div className="space-y-6">
            {allModules.map((mod, mIdx) => {
              const modDetail = getEffectiveModuleDetail(mod);
              const boksa = modDetail.cursusBoksa || {
                knowledge: [`Kernkennis voor ${mod.titel}`],
                skills: [`Praktische beroepsvaardigheden binnen ${mod.titel}`],
                attitude: ["Professionele reflectie en ethisch beroepshandelen"],
              };

              // Indicators
              const indicators: Leerprestatie[] =
                (modDetail.leerprestaties || []).length > 0
                  ? modDetail.leerprestaties
                  : (modDetail.gekoppeldeDeeltaken || ["DT1.1"]).flatMap((dtCode, dtIdx) => [
                      {
                        id: `pi-${mod.id}-${dtIdx}-1`,
                        code: `PI ${mod.code.replace(/[^\d]/g, "") || "1"}.${dtIdx + 1}.1`,
                        gekoppeldePrestatieCode: `EP${dtCode.replace(/[^\d.]/g, "")}.1`,
                        prestatieReferentie: `Eindprestatie van ${dtCode}`,
                        formulering: `De student kan zelfstandig de kerntaken van ${mod.titel} analyseren en operationaliseren in een beroepsproduct.`,
                        beschrijving: `Toepassing conform Zelcom ${mod.zelcomNiveau || "Midden"} niveau.`,
                        millerNiveau: (mod.millerNiveau || "Shows How") as MillerLevel,
                        toetscriterium: `Beroepsproduct voldoet aan de professionele standaarden van het domein.`,
                      },
                    ]);

              const isEditingBoksa = editingTarget?.type === "boksa" && editingTarget?.id === mod.id;

              return (
                <div
                  key={mod.id}
                  id={`stap7-cursus-${mod.code}`}
                  className="p-5 rounded-2xl border border-stone-200 bg-white shadow-2xs space-y-4"
                >
                  {/* Cursus Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded bg-stone-900 text-white">
                          {mod.code}
                        </span>
                        <h4 className="text-sm font-bold text-stone-900">
                          {mod.titel}
                        </h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-stone-500">
                        <span className="font-medium text-stone-700">{mod.ec || 5} EC ({modDetail.studiebelastingUur} uur)</span>
                        <span>•</span>
                        <span>Leerjaar {mod.leerjaar || 1}</span>
                        <span>•</span>
                        <span>{mod.periode || "Semester 1"}</span>
                        <span>•</span>
                        <span className="font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Zelcom: {mod.zelcomNiveau || "Midden"}
                        </span>
                        <span>•</span>
                        <span className="font-semibold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                          Miller: {mod.millerNiveau || "Shows How"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingBoksa) {
                            setEditingTarget(null);
                          } else {
                            setEditingTarget({ type: "boksa", id: mod.id });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-50 transition"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{isEditingBoksa ? "Sluit Editor" : "BOKSA Bewerken"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Cursus Korte Beschrijving & Gekoppelde Deeltaken */}
                  <div className="text-xs text-stone-600 space-y-1.5">
                    <p className="leading-relaxed">{mod.korteBeschrijving || modDetail.korteBeschrijving}</p>
                    {(mod.gekoppeldeDeeltaken || []).length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1">
                        <span className="text-stone-500 font-medium">Gekoppelde Deeltaak (1 deeltaak / 5 EC):</span>
                        {mod.gekoppeldeDeeltaken.map((dt) => (
                          <span key={dt} className="font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">
                            {dt}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* In-place BOKSA Editor */}
                  {isEditingBoksa && (
                    <WysiwygInlineEditor
                      initialTitle={boksa.knowledge.join("\n")}
                      initialCode={mod.code}
                      initialDescription={boksa.skills.join("\n")}
                      initialCriteria={boksa.attitude.join("\n")}
                      showCriteriaField={true}
                      titleLabel="Kennis (Knowledge) - Eén per regel"
                      descriptionLabel="Vaardigheden (Skills) - Eén per regel"
                      criteriaLabel="Houding (Attitude) - Eén per regel"
                      showZelcomField={false}
                      onSave={(data) => {
                        const newKnowledge = data.title.split("\n").map((s) => s.trim()).filter(Boolean);
                        const newSkills = data.description.split("\n").map((s) => s.trim()).filter(Boolean);
                        const newAttitude = (data.criteria || "").split("\n").map((s) => s.trim()).filter(Boolean);

                        updateModuleDetail(mod.id, {
                          cursusBoksa: {
                            knowledge: newKnowledge.length > 0 ? newKnowledge : boksa.knowledge,
                            skills: newSkills.length > 0 ? newSkills : boksa.skills,
                            attitude: newAttitude.length > 0 ? newAttitude : boksa.attitude,
                          },
                        });
                        setEditingTarget(null);
                        showNotification(`BOKSA voor ${mod.code} bijgewerkt`, "success");
                      }}
                      onCancel={() => setEditingTarget(null)}
                    />
                  )}

                  {/* BOKSA Kaarten Grid (Knowledge, Skills, Attitude) */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs">
                    {/* Knowledge */}
                    <div className="p-3.5 bg-blue-50/60 rounded-xl border border-blue-200/80 space-y-2">
                      <div className="flex items-center gap-1.5 text-blue-900 font-bold">
                        <BookOpen className="w-3.5 h-3.5 text-blue-700" />
                        <span>Kennis (Knowledge)</span>
                      </div>
                      <ul className="space-y-1.5 text-stone-700 text-[11px] list-disc list-inside">
                        {boksa.knowledge.map((k, i) => (
                          <li key={i} className="leading-snug">{k}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Skills */}
                    <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200/80 space-y-2">
                      <div className="flex items-center gap-1.5 text-emerald-900 font-bold">
                        <Zap className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Vaardigheden (Skills)</span>
                      </div>
                      <ul className="space-y-1.5 text-stone-700 text-[11px] list-disc list-inside">
                        {boksa.skills.map((s, i) => (
                          <li key={i} className="leading-snug">{s}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Attitude */}
                    <div className="p-3.5 bg-purple-50/60 rounded-xl border border-purple-200/80 space-y-2">
                      <div className="flex items-center gap-1.5 text-purple-900 font-bold">
                        <Compass className="w-3.5 h-3.5 text-purple-700" />
                        <span>Houding (Attitude)</span>
                      </div>
                      <ul className="space-y-1.5 text-stone-700 text-[11px] list-disc list-inside">
                        {boksa.attitude.map((a, i) => (
                          <li key={i} className="leading-snug">{a}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Prestatie-indicatoren Lijst */}
                  <div className="space-y-2.5 pt-2">
                    <div className="flex items-center justify-between">
                      <strong className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Prestatie-indicatoren op Miller-niveau ({indicators.length})</span>
                      </strong>
                      <span className="text-[10px] text-stone-500">1-3 prestatie-indicatoren per prestatie</span>
                    </div>

                    <div className="space-y-2">
                      {indicators.map((pi) => (
                        <div
                          key={pi.id}
                          className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[10px] px-2 py-0.5 rounded bg-stone-900 text-white">
                                {pi.code}
                              </span>
                              {pi.gekoppeldePrestatieCode && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  Ref: {pi.gekoppeldePrestatieCode}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              {/* Gekoppelde ST aan deze indicator */}
                              {(() => {
                                const piThemes = pi.strategischeThemas || [];
                                const linked = themas.filter((st) =>
                                  piThemes.includes(st.code) || piThemes.includes(st.id)
                                );
                                if (linked.length === 0) return null;
                                return (
                                  <span className="flex items-center gap-1">
                                    {linked.map((st) => (
                                      <span
                                        key={st.id}
                                        className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 inline-flex items-center gap-0.5"
                                        title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                                      >
                                        <span className="w-1 h-1 rounded-full bg-indigo-500"></span>
                                        <span>{st.code}</span>
                                      </span>
                                    ))}
                                  </span>
                                );
                              })()}
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                                Miller: {pi.millerNiveau}
                              </span>
                            </div>
                          </div>

                          <p className="text-stone-900 font-semibold leading-relaxed">
                            {pi.formulering || pi.beschrijving}
                          </p>

                          {pi.toetscriterium && (
                            <div className="text-[11px] text-stone-600 bg-white p-2 rounded border border-stone-200 mt-1">
                              <strong>Toetscriterium:</strong> {pi.toetscriterium}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 8: TOETSDOSSIER & TOETSPLAN */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h8"
        numberPrefix="8."
        title="Toetsdossier & Toetsplan"
        subtitle="Format Toetsplan/Toetsdossier conform accreditatiekader van de Vereniging Hogescholen (Versie 7 April 2026, Allard Strijker)."
        isExpanded={isExpanded("h8")}
        onToggleExpand={() => onToggleSectionExpand("h8")}
        level={1}
        badge={
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            Format Toetsplan/Toetsdossier • 9 Accreditatie-onderdelen
          </span>
        }
      >
        <div className="space-y-6">
          {/* Format Disclaimer & Inleiding */}
          <div className="p-4 bg-stone-900 text-stone-200 rounded-xl space-y-2 text-xs">
            <div className="flex items-center justify-between border-b border-stone-800 pb-2">
              <strong className="text-white font-bold text-sm">
                Format Toetsplan/toetsdossier (Versie 7 April 2026)
              </strong>
              <span className="text-emerald-400 font-mono text-[11px]">Versie 0.1 • Allard Strijker • 16-06-2026</span>
            </div>
            <p className="text-stone-300 text-[11px] leading-relaxed">
              Het toetsplan heeft als doel om vooraf duidelijk te weten waar de inhoud van de toets uit bestaat, hoe deze zich verhoudt met het curriculum, en hoe de opzet, beoordeling en evaluatie uitgevoerd worden conform toetstechnische richtlijnen en accreditatiekaders van de Vereniging Hogescholen.
            </p>
            <div className="text-[10px] text-stone-400 italic pt-1 border-t border-stone-800">
              Alle rechten voorbehouden.
            </div>
          </div>

          {/* Cursus Toetsdossiers List */}
          <div className="space-y-8">
            {allModules.map((mod) => {
              const modDetail = getEffectiveModuleDetail(mod);
              const td: HbsToetsdossier = getOrGenerateToetsdossier(modDetail, dossier);

              return (
                <div
                  key={mod.id}
                  id={`toetsdossier-cursus-${mod.code}`}
                  className="p-5 rounded-2xl border border-stone-200 bg-white shadow-2xs space-y-5"
                >
                  {/* Cursus Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded bg-stone-900 text-white">
                        {mod.code}
                      </span>
                      <h4 className="text-sm font-bold text-stone-900">
                        {mod.titel}
                      </h4>
                      <span className="text-xs text-stone-500 font-medium">
                        ({mod.ec || 5} EC • Leerjaar {mod.leerjaar || 1})
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                        Toetscode: {td.algemeneGegevens?.toetscode || `T-${mod.code}`}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                        {td.algemeneGegevens?.toetsvorm || "Beroepsproduct"}
                      </span>
                    </div>
                  </div>

                  {/* 1. Algemene Gegevens Tabel */}
                  <div className="space-y-2">
                    <strong className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-emerald-600" />
                      <span>1. Algemene Toetsgegevens (Digitale leeromgeving & Onderwijs administratiesysteem)</span>
                    </strong>
                    <div className="overflow-x-auto rounded-xl border border-stone-200">
                      <table className="w-full text-left text-[11px]">
                        <tbody className="divide-y divide-stone-100 text-stone-800">
                          <tr>
                            <td className="py-1.5 px-3 font-semibold text-stone-600 w-1/4">Opleiding & Fase:</td>
                            <td className="py-1.5 px-3">{td.algemeneGegevens?.opleiding} • {td.algemeneGegevens?.opleidingsfase}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5 px-3 font-semibold text-stone-600">Coördinator:</td>
                            <td className="py-1.5 px-3">{td.algemeneGegevens?.coordinator}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5 px-3 font-semibold text-stone-600">Beroepsproduct:</td>
                            <td className="py-1.5 px-3 font-medium text-stone-900">{td.algemeneGegevens?.beroepsproduct}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5 px-3 font-semibold text-stone-600">Toetsvorm & Vorm:</td>
                            <td className="py-1.5 px-3">{td.algemeneGegevens?.toetsvorm} ({td.algemeneGegevens?.individueelOfGroep})</td>
                          </tr>
                          <tr>
                            <td className="py-1.5 px-3 font-semibold text-stone-600">Niveaus:</td>
                            <td className="py-1.5 px-3">
                              Zelcom: <strong className="text-stone-900">{td.algemeneGegevens?.zelcomNiveau}</strong> • Miller: <strong className="text-stone-900">{td.algemeneGegevens?.millerNiveau}</strong>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 2. Toetsmatrijs (Toetssysteem) */}
                  <div className="space-y-2">
                    <strong className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <Scale className="w-3.5 h-3.5 text-emerald-600" />
                      <span>2. Toetsmatrijs & Miller Weging (Toetssysteem)</span>
                    </strong>
                    <div className="overflow-x-auto rounded-xl border border-stone-200">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead className="bg-stone-100 text-stone-700 font-bold border-b border-stone-200">
                          <tr>
                            <th className="py-2 px-3">Deeltaak & Prestatie</th>
                            <th className="py-2 px-3">Prestatie-indicator</th>
                            <th className="py-2 px-3 w-16 text-center">Weging</th>
                            <th className="py-2 px-2 text-center w-14 bg-blue-50/50">Knows</th>
                            <th className="py-2 px-2 text-center w-16 bg-indigo-50/50">Knows How</th>
                            <th className="py-2 px-2 text-center w-16 bg-purple-50/50">Shows How</th>
                            <th className="py-2 px-2 text-center w-14 bg-emerald-50/50">Does</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 text-stone-800">
                          {(td.toetsmatrijs?.rijen || []).map((row, idx) => (
                            <tr key={idx} className="hover:bg-stone-50">
                              <td className="py-1.5 px-3 align-top">
                                <span className="font-mono font-bold text-[10px] px-1.5 py-0.2 rounded bg-stone-900 text-white mr-1">
                                  {row.deeltaakCode}
                                </span>
                                <span className="font-medium text-stone-900">{row.deeltaakTitel}</span>
                              </td>
                              <td className="py-1.5 px-3 align-top">
                                <span className="font-mono font-bold text-[10px] px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 mr-1">
                                  {row.indicatorCode}
                                </span>
                                <span>{row.indicatorOmschrijving}</span>
                              </td>
                              <td className="py-1.5 px-3 text-center align-middle font-mono font-bold text-emerald-800">
                                {row.wegingPercentage}%
                              </td>
                              <td className="py-1.5 px-2 text-center align-middle font-bold text-blue-700 bg-blue-50/20">
                                {row.millerNiveau === "Knows" ? "✓" : "-"}
                              </td>
                              <td className="py-1.5 px-2 text-center align-middle font-bold text-indigo-700 bg-indigo-50/20">
                                {row.millerNiveau === "Knows How" ? "✓" : "-"}
                              </td>
                              <td className="py-1.5 px-2 text-center align-middle font-bold text-purple-700 bg-purple-50/20">
                                {row.millerNiveau === "Shows How" ? "✓" : "-"}
                              </td>
                              <td className="py-1.5 px-2 text-center align-middle font-bold text-emerald-700 bg-emerald-50/20">
                                {row.millerNiveau === "Does" ? "✓" : "-"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 3. Studentinstructie & AI Beleid */}
                  <div className="space-y-2">
                    <strong className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                      <span>3. Studentinstructie (Digitale leeromgeving)</span>
                    </strong>
                    <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-2">
                      <p className="text-stone-800 leading-relaxed text-[11px]">
                        {td.studentinstructie?.toetsopdrachtOmschrijving}
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] pt-1 border-t border-stone-200">
                        <div>
                          <span className="font-bold text-indigo-900 block">AI-beleid (ChatGPT, etc.):</span>
                          <p className="text-stone-600">{td.studentinstructie?.aiRichtlijnTekst}</p>
                        </div>
                        <div>
                          <span className="font-bold text-stone-900 block">Inlevering & Plagiaat (Toetssysteem):</span>
                          <p className="text-stone-600">{td.studentinstructie?.inleverwijze} • {td.studentinstructie?.plagiaatscanInfo}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4. Beoordelingsformulier, Cesuur & PDCA */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                      <strong className="font-bold text-stone-900 block">Cesuurvoorstel (Toetssysteem)</strong>
                      <p className="text-[11px] text-stone-600">
                        Cesuur op <strong>{td.cesuurvoorstel?.voldoendePunten} punten</strong> (55% van max {td.cesuurvoorstel?.maxPunten} punten) = cijfer 5,5.
                      </p>
                      <p className="text-[11px] text-stone-500 italic">
                        {td.cesuurvoorstel?.toelichting}
                      </p>
                    </div>

                    <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                      <strong className="font-bold text-stone-900 block">Toetsdossier & PDCA (Digitaal Archief)</strong>
                      <p className="text-[11px] text-stone-600">
                        Slaagpercentage: <strong>{td.tosDossier?.checkResultaten?.slaagpercentage || 82}%</strong> • Gemiddeld cijfer: <strong>{td.tosDossier?.checkResultaten?.gemiddeldCijfer || 6.8}</strong>.
                      </p>
                      <p className="text-[11px] text-stone-500 italic">
                        {td.tosDossier?.evaluatieAfnamePlanDo}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 9: CURSUSPROGRAMMA & LEERBOGEN */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h9"
        numberPrefix="9."
        title="Cursusprogramma & Leerbogen"
        subtitle="Didactische weekplanning en opbouw per cursus (10 weken per 5 EC of semesterplanning)."
        isExpanded={isExpanded("h9")}
        onToggleExpand={() => onToggleSectionExpand("h9")}
        level={1}
        badge={
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
            Wekelijkse Leerbogen
          </span>
        }
      >
        <div className="space-y-6">
          <p className="text-xs text-stone-600 leading-relaxed">
            Per cursus is een didactische weekplanning gedefinieerd waarin de doelen, BOKSA-aansluiting, werkvormen en formatieve/summatieve toetsmomenten zijn vastgelegd.
          </p>

          <div className="space-y-6">
            {allModules.map((mod) => {
              const modDetail = getEffectiveModuleDetail(mod);
              const weeks: WeekPlanningItem[] =
                (modDetail.weekplanning10Weken || []).length > 0
                  ? modDetail.weekplanning10Weken
                  : generateSmartWeekSchedule(modDetail, dossier);

              return (
                <div
                  key={mod.id}
                  id={`stap8-cursus-${mod.code}`}
                  className="p-5 rounded-2xl border border-stone-200 bg-white shadow-2xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded bg-stone-900 text-white">
                        {mod.code}
                      </span>
                      <h4 className="text-sm font-bold text-stone-900">
                        {mod.titel}
                      </h4>
                      <span className="text-xs text-stone-500 font-medium">
                        ({weeks.length} onderwijsweken)
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-stone-600">
                      <span className="font-semibold">{mod.periode || "Semester 1"}</span>
                      <span>•</span>
                      <span>{mod.ec || 5} EC</span>
                    </div>
                  </div>

                  {/* Weekplanning Grid / Matrix */}
                  <div className="space-y-2.5">
                    {weeks.map((w) => {
                      const weekCode = formatWeekCode(mod.code, w.week);
                      const isFormatief = w.toetsType === "Formatief";
                      const isSummatief = w.toetsType === "Summatief";

                      return (
                        <div
                          key={w.week}
                          className={`p-3.5 rounded-xl border text-xs space-y-2 transition ${
                            isSummatief
                              ? "bg-rose-50/40 border-rose-200"
                              : isFormatief
                              ? "bg-emerald-50/40 border-emerald-200"
                              : "bg-stone-50 border-stone-200"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[10px] px-2 py-0.5 rounded bg-stone-800 text-white">
                                {weekCode}
                              </span>
                              <strong className="text-stone-900 text-xs">
                                Week {w.week}: {w.thema}
                              </strong>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {w.millerFocus && (
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-stone-300 text-stone-700">
                                  Miller: {w.millerFocus}
                                </span>
                              )}
                              {isSummatief ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300">
                                  Summatief Toetsmoment
                                </span>
                              ) : isFormatief ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  🎯 Formatief Toetsmoment
                                </span>
                              ) : (
                                <span className="text-[10px] text-stone-500 px-2 py-0.5 rounded bg-stone-100">
                                  Onderwijsbijeenkomst
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Prestatie-indicator koppeling */}
                          {(w.gekoppeldePrestatieIndicatoren || []).length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="text-stone-500 font-medium">Gekoppelde PI:</span>
                              {w.gekoppeldePrestatieIndicatoren.map((pi) => (
                                <span key={pi} className="font-mono font-bold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-900 border border-indigo-200">
                                  {pi}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Werkvormen en Toetsomschrijving */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] pt-1">
                            <div>
                              <span className="text-stone-500 font-medium block">Didactische Werkvormen:</span>
                              <p className="text-stone-800">
                                {(w.werkvormen || ["Interactief college", "Casusoefening"]).join(", ")}
                              </p>
                            </div>
                            <div>
                              <span className="text-stone-500 font-medium block">Toetsing & Feedback:</span>
                              <p className="text-stone-800">
                                {w.toetsOmschrijving || w.formatieveFeedback || "Formatieve check met peer-feedback"}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 10: LESACTIVITEITEN, DIDACTIEK & TOETSING */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h10"
        numberPrefix="10."
        title="Lesactiviteiten, Didactiek & Toetsing"
        subtitle="5-fasen lesplanning voor elke bijeenkomst met studentactiviteit en formatieve toetsing."
        isExpanded={isExpanded("h10")}
        onToggleExpand={() => onToggleSectionExpand("h10")}
        level={1}
        badge={
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            5 Fasen • Formatief in Elke Les
          </span>
        }
      >
        <div className="space-y-6">
          <div className="p-4 bg-emerald-50/80 rounded-xl border border-emerald-300 text-xs text-stone-800 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Didactische Richtlijn: Formatieve leeractiviteiten in elke bijeenkomst</span>
            </div>
            <p className="leading-relaxed">
              Elke bijeenkomst bevat een expliciete <strong>formatieve leeractiviteit</strong> gekoppeld aan de relevante <strong>prestatie-indicator</strong> en <strong>specifieke lesdoelen</strong>. Hierdoor wordt studentvoortgang continu gemonitord en bijgestuurd.
            </p>
          </div>

          <div className="space-y-6">
            {allModules.map((mod) => {
              const modDetail = getEffectiveModuleDetail(mod);
              const weeks: WeekPlanningItem[] =
                (modDetail.weekplanning10Weken || []).length > 0
                  ? modDetail.weekplanning10Weken
                  : generateSmartWeekSchedule(modDetail, dossier);

              return (
                <div
                  key={mod.id}
                  id={`stap9-cursus-${mod.code}`}
                  className="p-5 rounded-2xl border border-stone-200 bg-white shadow-2xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded bg-stone-900 text-white">
                        {mod.code}
                      </span>
                      <h4 className="text-sm font-bold text-stone-900">
                        {mod.titel}
                      </h4>
                      <span className="text-xs text-stone-500 font-medium">
                        — 5-Fasen Lesplanning ({weeks.length} Bijeenkomsten)
                      </span>
                    </div>
                  </div>

                  {/* Bijeenkomsten */}
                  <div className="space-y-4">
                    {weeks.map((w) => {
                      const weekCode = formatWeekCode(mod.code, w.week);
                      const activities: LesActiviteit[] =
                        (w.lesopbouw?.activiteiten || []).length > 0
                          ? (w.lesopbouw?.activiteiten as LesActiviteit[])
                          : generateSmartLessonActivities(w, modDetail, dossier);

                      const fasen = w.lesopbouw?.fasen || {
                        fase1Activatie: `Activerende opening & voorkennis mapping rondom ${w.thema}. Think-pair-share met praktijkcasus.`,
                        fase2Instructie: `Didactische kerninstructie (BOKSA Kennis): diepgang in concepten en methodieken.`,
                        fase3Verwerking: `Actieve verwerking (BOKSA Vaardigheden): studenten voeren in duo's een authentieke beroepstaak uit.`,
                        fase4Formatief: `Formatieve toetsing & feedbackmeetlat: peer-review of rubric-check op prestatie-indicator.`,
                        fase5Vooruitblik: `Synthese, beroepstransfer en vooruitblik op de volgende bijeenkomst.`,
                      };

                      const primaryPI = (w.gekoppeldePrestatieIndicatoren || [])[0] || `PI ${mod.code.replace(/[^\d]/g, "") || "1"}.${w.week}.1`;

                      return (
                        <div
                          key={w.week}
                          className="p-4 rounded-xl border border-stone-200 bg-stone-50/70 space-y-3"
                        >
                          {/* Les Header */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[10px] px-2 py-0.5 rounded bg-stone-900 text-white">
                                {weekCode}
                              </span>
                              <strong className="text-xs font-bold text-stone-900">
                                Bijeenkomst {w.week}: {w.thema}
                              </strong>
                            </div>

                            {/* Formatieve Activiteit Banner Badge */}
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 shadow-2xs">
                                <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                                <span>Formatieve Activiteit Geïntegreerd</span>
                              </span>
                            </div>
                          </div>

                          {/* Prestatie-indicator & Specifieke Lesdoelen Tag-rij */}
                          <div className="p-2.5 bg-white rounded-lg border border-stone-200 text-xs space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <span className="text-stone-500 font-medium">Gekoppelde Prestatie-indicator:</span>
                                <span className="font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-900 border border-indigo-200">
                                  {primaryPI}
                                </span>
                                {w.millerFocus && (
                                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-stone-100 text-stone-700">
                                    Miller: {w.millerFocus}
                                  </span>
                                )}
                              </div>

                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                ✓ Specifieke Lesdoelen Gekoppeld
                              </span>
                            </div>

                            {/* Specifieke lesdoelen formulering */}
                            <div className="text-[11px] text-stone-700 pl-1 border-l-2 border-emerald-400">
                              <strong>Lesdoelen:</strong> De student kan de theorie van {w.thema.slice(0, 50)} operationaliseren naar de beroepssituatie en aantonen conform prestatie-indicator {primaryPI}.
                            </div>
                          </div>

                          {/* 5-Fasen Lesopbouw Kaarten */}
                          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
                            {/* Fase 1 */}
                            <div className="p-2.5 bg-white rounded-lg border border-stone-200 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                                1. Activatie (15m)
                              </span>
                              <p className="text-[11px] text-stone-700 leading-snug">
                                {fasen.fase1Activatie}
                              </p>
                            </div>

                            {/* Fase 2 */}
                            <div className="p-2.5 bg-white rounded-lg border border-stone-200 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                                2. Instructie (40m)
                              </span>
                              <p className="text-[11px] text-stone-700 leading-snug">
                                {fasen.fase2Instructie}
                              </p>
                            </div>

                            {/* Fase 3 */}
                            <div className="p-2.5 bg-white rounded-lg border border-stone-200 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block">
                                3. Verwerking (50m)
                              </span>
                              <p className="text-[11px] text-stone-700 leading-snug">
                                {fasen.fase3Verwerking}
                              </p>
                            </div>

                            {/* Fase 4: Formatief */}
                            <div className="p-2.5 bg-emerald-50/70 rounded-lg border border-emerald-300 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1">
                                <Sparkles className="w-3 h-3 text-emerald-700" />
                                <span>4. Formatief (25m)</span>
                              </span>
                              <p className="text-[11px] text-emerald-950 font-medium leading-snug">
                                {fasen.fase4Formatief}
                              </p>
                            </div>

                            {/* Fase 5 */}
                            <div className="p-2.5 bg-white rounded-lg border border-stone-200 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 block">
                                5. Transfer (15m)
                              </span>
                              <p className="text-[11px] text-stone-700 leading-snug">
                                {fasen.fase5Vooruitblik}
                              </p>
                            </div>
                          </div>

                          {/* Activiteiten met PI & Specifieke lesdoelen badges */}
                          {activities.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                                Uitgewerkte Lesactiviteiten & Didactische Werkvormen ({activities.length}):
                              </span>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {activities.map((act) => {
                                  const isActFormatief = act.isFormatief || act.toetsType === "Formatief";

                                  return (
                                    <div
                                      key={act.id}
                                      className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                                        isActFormatief
                                          ? "bg-emerald-50/40 border-emerald-200"
                                          : "bg-white border-stone-200"
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-stone-800 text-white">
                                            {act.code || "LA"}
                                          </span>
                                          <strong className="text-stone-900 text-[11px] line-clamp-1">
                                            {act.titel}
                                          </strong>
                                        </div>
                                        {isActFormatief && (
                                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                                            Formatief
                                          </span>
                                        )}
                                      </div>

                                      <p className="text-[11px] text-stone-600 line-clamp-2">
                                        {act.beschrijving}
                                      </p>

                                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] pt-1 border-t border-stone-100">
                                        <span className="text-stone-500">{act.duurMinuten || 30} min • {act.werkvorm}</span>
                                        {act.gekoppeldePrestatieIndicator && (
                                          <span className="font-mono text-indigo-700 font-semibold">
                                            🎯 PI: {act.gekoppeldePrestatieIndicator}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </DocumentCollapsibleSection>

      {/* ========================================================================= */}
      {/* STAP 11: NVAO ACCREDITATIEDOSSIER & KWALITEITSBORGING */}
      {/* ========================================================================= */}
      <DocumentCollapsibleSection
        id="h11"
        numberPrefix="11."
        title="NVAO Accreditatie & Kwaliteitsborging"
        subtitle="Integrale verantwoording en zelfevaluatie conform het NVAO Beoordelingskader HBO Opleidingen (Standaard 1 t/m 4)."
        level={1}
        isExpanded={isExpanded("h11")}
        onToggle={() => onToggleSectionExpand("h11")}
        badge="NVAO Kwaliteitskader"
      >
        <div className="space-y-5">
          {/* Quick Action / Export bar */}
          <div className="p-4 bg-emerald-950/90 text-white rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-bold text-emerald-300 block tracking-wider">
                NVAO Zelfevaluatiedossier HBO
              </span>
              <p className="text-xs text-stone-200">
                Opleiding: <strong>{dossier.beroepsprofiel?.opleiding || "HBO Opleiding"}</strong> • Graad: <strong>{dossier.accreditatieDossier?.graadEnNiveau || "Bachelor (NLQF 6)"}</strong> • Eindoordeel: <span className="font-bold text-emerald-300">{dossier.accreditatieDossier?.eindoordeel || "Positief"}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadNvaoWord(dossier)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-2xs"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Exporteer Word (.doc)</span>
              </button>
              <button
                type="button"
                onClick={() => printNvaoAccreditatieSafely(dossier)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-bold transition shadow-2xs"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Print / PDF</span>
              </button>
            </div>
          </div>

          {/* § 11.1 Kwaliteitskader & Visie */}
          <DocumentCollapsibleSection
            id="p11-1"
            numberPrefix="§ 11.1"
            title="Inleiding, Positionering & Onderwijsvisie"
            level={2}
            isExpanded={isExpanded("p11-1")}
            onToggle={() => onToggleSectionExpand("p11-1")}
          >
            <div className="space-y-3 text-xs text-stone-700">
              <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                <strong className="text-stone-900 block font-bold">Inleiding en Context van de Opleiding:</strong>
                <p className="leading-relaxed">
                  {dossier.accreditatieDossier?.inleidingEnContext ||
                    generateNvaoAccreditatieDossier(dossier).inleidingEnContext}
                </p>
              </div>
              <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                <strong className="text-stone-900 block font-bold">Visie op Onderwijs, Toetsing en PDCA Kwaliteitszorg:</strong>
                <p className="leading-relaxed">
                  {dossier.accreditatieDossier?.visieOpOnderwijsEnKwaliteit ||
                    generateNvaoAccreditatieDossier(dossier).visieOpOnderwijsEnKwaliteit}
                </p>
              </div>
            </div>
          </DocumentCollapsibleSection>

          {/* § 11.2 Standaard 1 */}
          <DocumentCollapsibleSection
            id="p11-2"
            numberPrefix="§ 11.2"
            title="Standaard 1: Beoogde eindkwalificaties"
            level={2}
            isExpanded={isExpanded("p11-2")}
            onToggle={() => onToggleSectionExpand("p11-2")}
            badge={dossier.accreditatieDossier?.standaarden.standaard1.oordeel || "Goed"}
          >
            {(() => {
              const s = dossier.accreditatieDossier?.standaarden.standaard1 || generateNvaoAccreditatieDossier(dossier).standaarden.standaard1;
              return (
                <div className="space-y-3 text-xs">
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-emerald-950 font-medium leading-relaxed">
                    <strong>NVAO Norm:</strong> {s.nvaoKaderBeschrijving}
                  </div>
                  <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg space-y-1">
                    <strong className="text-stone-900 font-bold block">Kernargumentatie:</strong>
                    <p className="text-stone-700 leading-relaxed">{s.kernargumentatie}</p>
                  </div>
                  <div className="space-y-2">
                    <strong className="text-stone-900 font-bold block">Deelcriteria & Bewijsstukken:</strong>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {s.onderbouwingOnderdelen.map((o) => (
                        <div key={o.id} className="p-3 bg-white border border-stone-200 rounded-lg space-y-1">
                          <strong className="text-stone-900 font-bold block text-[11px]">{o.criterium}</strong>
                          <p className="text-stone-600 text-[11px] leading-snug">{o.toelichting}</p>
                          <div className="text-[10px] text-emerald-700 pt-1">
                            <strong>Gekoppeld:</strong> {o.gekoppeldeStappen.map(st => `Stap ${st}`).join(", ")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </DocumentCollapsibleSection>

          {/* § 11.3 Standaard 2 */}
          <DocumentCollapsibleSection
            id="p11-3"
            numberPrefix="§ 11.3"
            title="Standaard 2: Onderwijsleeromgeving"
            level={2}
            isExpanded={isExpanded("p11-3")}
            onToggle={() => onToggleSectionExpand("p11-3")}
            badge={dossier.accreditatieDossier?.standaarden.standaard2.oordeel || "Goed"}
          >
            {(() => {
              const s = dossier.accreditatieDossier?.standaarden.standaard2 || generateNvaoAccreditatieDossier(dossier).standaarden.standaard2;
              return (
                <div className="space-y-3 text-xs">
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-emerald-950 font-medium leading-relaxed">
                    <strong>NVAO Norm:</strong> {s.nvaoKaderBeschrijving}
                  </div>
                  <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg space-y-1">
                    <strong className="text-stone-900 font-bold block">Kernargumentatie:</strong>
                    <p className="text-stone-700 leading-relaxed">{s.kernargumentatie}</p>
                  </div>
                  <div className="space-y-2">
                    <strong className="text-stone-900 font-bold block">Deelcriteria & Bewijsstukken:</strong>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {s.onderbouwingOnderdelen.map((o) => (
                        <div key={o.id} className="p-3 bg-white border border-stone-200 rounded-lg space-y-1">
                          <strong className="text-stone-900 font-bold block text-[11px]">{o.criterium}</strong>
                          <p className="text-stone-600 text-[11px] leading-snug">{o.toelichting}</p>
                          <div className="text-[10px] text-emerald-700 pt-1">
                            <strong>Gekoppeld:</strong> {o.gekoppeldeStappen.map(st => `Stap ${st}`).join(", ")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </DocumentCollapsibleSection>

          {/* § 11.4 Standaard 3 */}
          <DocumentCollapsibleSection
            id="p11-4"
            numberPrefix="§ 11.4"
            title="Standaard 3: Toetsing"
            level={2}
            isExpanded={isExpanded("p11-4")}
            onToggle={() => onToggleSectionExpand("p11-4")}
            badge={dossier.accreditatieDossier?.standaarden.standaard3.oordeel || "Goed"}
          >
            {(() => {
              const s = dossier.accreditatieDossier?.standaarden.standaard3 || generateNvaoAccreditatieDossier(dossier).standaarden.standaard3;
              return (
                <div className="space-y-3 text-xs">
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-emerald-950 font-medium leading-relaxed">
                    <strong>NVAO Norm:</strong> {s.nvaoKaderBeschrijving}
                  </div>
                  <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg space-y-1">
                    <strong className="text-stone-900 font-bold block">Kernargumentatie:</strong>
                    <p className="text-stone-700 leading-relaxed">{s.kernargumentatie}</p>
                  </div>
                  <div className="space-y-2">
                    <strong className="text-stone-900 font-bold block">Deelcriteria & Bewijsstukken:</strong>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {s.onderbouwingOnderdelen.map((o) => (
                        <div key={o.id} className="p-3 bg-white border border-stone-200 rounded-lg space-y-1">
                          <strong className="text-stone-900 font-bold block text-[11px]">{o.criterium}</strong>
                          <p className="text-stone-600 text-[11px] leading-snug">{o.toelichting}</p>
                          <div className="text-[10px] text-emerald-700 pt-1">
                            <strong>Gekoppeld:</strong> {o.gekoppeldeStappen.map(st => `Stap ${st}`).join(", ")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </DocumentCollapsibleSection>

          {/* § 11.5 Standaard 4 */}
          <DocumentCollapsibleSection
            id="p11-5"
            numberPrefix="§ 11.5"
            title="Standaard 4: Gerealiseerde eindkwalificaties"
            level={2}
            isExpanded={isExpanded("p11-5")}
            onToggle={() => onToggleSectionExpand("p11-5")}
            badge={dossier.accreditatieDossier?.standaarden.standaard4.oordeel || "Goed"}
          >
            {(() => {
              const s = dossier.accreditatieDossier?.standaarden.standaard4 || generateNvaoAccreditatieDossier(dossier).standaarden.standaard4;
              return (
                <div className="space-y-3 text-xs">
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-emerald-950 font-medium leading-relaxed">
                    <strong>NVAO Norm:</strong> {s.nvaoKaderBeschrijving}
                  </div>
                  <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg space-y-1">
                    <strong className="text-stone-900 font-bold block">Kernargumentatie:</strong>
                    <p className="text-stone-700 leading-relaxed">{s.kernargumentatie}</p>
                  </div>
                  <div className="space-y-2">
                    <strong className="text-stone-900 font-bold block">Deelcriteria & Bewijsstukken:</strong>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {s.onderbouwingOnderdelen.map((o) => (
                        <div key={o.id} className="p-3 bg-white border border-stone-200 rounded-lg space-y-1">
                          <strong className="text-stone-900 font-bold block text-[11px]">{o.criterium}</strong>
                          <p className="text-stone-600 text-[11px] leading-snug">{o.toelichting}</p>
                          <div className="text-[10px] text-emerald-700 pt-1">
                            <strong>Gekoppeld:</strong> {o.gekoppeldeStappen.map(st => `Stap ${st}`).join(", ")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </DocumentCollapsibleSection>

          {/* § 11.6 Examencommissie, Werkveld & Eindrapport */}
          <DocumentCollapsibleSection
            id="p11-6"
            numberPrefix="§ 11.6"
            title="Borging Examencommissie & Werkveldaansluiting"
            level={2}
            isExpanded={isExpanded("p11-6")}
            onToggle={() => onToggleSectionExpand("p11-6")}
          >
            {(() => {
              const accData = dossier.accreditatieDossier || generateNvaoAccreditatieDossier(dossier);
              return (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-1">
                      <strong className="text-stone-900 font-bold block">Examencommissie Toezicht</strong>
                      <p className="text-stone-700 leading-relaxed">
                        {accData.examencommissieBorging.borgingToetsingEnEindniveau}
                      </p>
                      <p className="text-[11px] text-stone-500 pt-1">
                        Deskundigheid: {accData.examencommissieBorging.samenstellingEnDeskundigheid}
                      </p>
                    </div>

                    <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-1">
                      <strong className="text-stone-900 font-bold block">Beroepenveldcommissie (BVC)</strong>
                      <p className="text-stone-700 leading-relaxed">
                        {accData.werkveldBetrokkenheid.beroepenveldcommissie}
                      </p>
                      <p className="text-[11px] text-stone-500 pt-1">
                        Frequentie: {accData.werkveldBetrokkenheid.frequentieEnInbreng}
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 bg-emerald-50/50 border border-emerald-200 rounded-xl space-y-1">
                    <strong className="text-emerald-950 font-bold block">Eindoordeel & Toekomstvisie:</strong>
                    <p className="text-emerald-900 leading-relaxed">
                      {accData.syntheseEnToekomstvisie}
                    </p>
                  </div>
                </div>
              );
            })()}
          </DocumentCollapsibleSection>
        </div>
      </DocumentCollapsibleSection>
    </div>
  );
};
