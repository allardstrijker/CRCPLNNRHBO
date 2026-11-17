import React, { useState } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { CurriculumStep, STEP_DEFINITIONS } from "../../types";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Lock,
  Search,
  Layers,
  FileText,
  Compass,
  GraduationCap,
  Calendar,
  Activity,
  Maximize2,
  Minimize2,
  Sparkles,
  Award,
  ChevronLeft,
  ChevronsUpDown,
  Scale,
  ShieldCheck,
  FolderOpen,
  FolderKanban,
} from "lucide-react";

interface InhoudsopgaveSidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  viewMode: "document" | "chapter";
  onChangeViewMode: (mode: "document" | "chapter") => void;
  onSelectChapter: (step: CurriculumStep, targetSectionId?: string) => void;
  expandedSections: Record<string, boolean>;
  onToggleSectionExpand: (sectionId: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

export const InhoudsopgaveSidebar: React.FC<InhoudsopgaveSidebarProps> = ({
  isOpen,
  onToggle,
  viewMode,
  onChangeViewMode,
  onSelectChapter,
  expandedSections,
  onToggleSectionExpand,
  onExpandAll,
  onCollapseAll,
}) => {
  const {
    dossier,
    currentStep,
    stepStatuses,
    isStepUnlocked,
    stats,
    savedProjects,
    setIsBrondocumentenModalOpen,
  } = useCurriculum();

  const [searchQuery, setSearchQuery] = useState("");
  const profile = dossier?.beroepsprofiel || ({} as any);

  // Chapters and Paragraphs metadata
  const chapters = [
    {
      step: 0 as CurriculumStep,
      id: "h0",
      number: "0",
      titel: "Start & Curricula Overzicht",
      icon: FolderKanban,
      countLabel: currentStep === 0 ? `${(savedProjects || []).length} opgeslagen curricula` : "Startscherm",
      paragraphs: [
        { id: "h0", code: "0.1", titel: "Nieuw vs. Bestaand Curriculum Kiezen" },
      ],
    },
    {
      step: 1 as CurriculumStep,
      id: "h1",
      number: "1",
      titel: "Kaders, Visie (4-luik) & Beroepsopdracht",
      icon: BookOpen,
      countLabel: `${profile?.opleiding || "HBO Opleiding"} (NLQF 6)`,
      paragraphs: [
        { id: "p1-1", code: "§ 1.1", titel: "Algemene Opleidingsgegevens & Kwalificatie" },
        { id: "p1-2-visie", code: "§ 1.2", titel: "Visie (4-luik), Missie & Strategie" },
        { id: "p1-3-beroepsopdracht", code: "§ 1.3", titel: "Centrale Beroepsopdracht & Kadersamenhang" },
        { id: "p1-2", code: "§ 1.4", titel: "Geüploade Brondocumenten & Beleidskaders" },
      ],
    },
    {
      step: 2 as CurriculumStep,
      id: "h2",
      number: "2",
      titel: "Strategische Thema's & Visiekaders",
      icon: Compass,
      countLabel: `${(dossier?.strategischeThemas || profile?.strategischeThemas || []).length} Thema's`,
      paragraphs: [
        { id: "p2-1", code: "§ 2.1", titel: "Overzicht Strategische Thema's (ST 1..n)" },
        { id: "p2-2", code: "§ 2.2", titel: "Koppelingen met Kerntaken & Prestaties" },
        { id: "p2-3", code: "§ 2.3", titel: "Didactische & BOKSA Suggesties" },
      ],
    },
    {
      step: 3 as CurriculumStep,
      id: "h3",
      number: "3",
      titel: "Kerntaken (Beroepstaken)",
      icon: Layers,
      countLabel: `${(profile?.kerntaken || []).length} Kerntaken`,
      paragraphs: [
        { id: "p3-1", code: "§ 3.1", titel: "Kerntakenoverzicht & Beschrijvingen" },
        { id: "p3-2", code: "§ 3.2", titel: "Zelcom Niveau-opbouw & Complexiteit" },
      ],
    },
    {
      step: 4 as CurriculumStep,
      id: "h4",
      number: "4",
      titel: "Deeltaken per Kerntaak",
      icon: Layers,
      countLabel: `${(profile?.kerntaken || []).reduce((acc: number, k: any) => acc + (k.deeltaken?.length || 0), 0)} Deeltaken`,
      paragraphs: [
        { id: "p4-1", code: "§ 4.1", titel: "Deeltaken per Kerntaak (DT1.1..n)" },
        { id: "p4-2", code: "§ 4.2", titel: "Beroepssituaties & Complexiteit" },
      ],
    },
    {
      step: 5 as CurriculumStep,
      id: "h5",
      number: "5",
      titel: "Prestaties op Eindniveau",
      icon: Award,
      countLabel: `Eindprestaties (max 3/DT)`,
      paragraphs: [
        { id: "p5-1", code: "§ 5.1", titel: "Eindprestaties per Deeltaak" },
        { id: "p5-2", code: "§ 5.2", titel: "Toetscriteria & Zelcom Meetlat" },
      ],
    },
    {
      step: 6 as CurriculumStep,
      id: "h6",
      number: "6",
      titel: "Opleidingsprogramma & Toetsprogramma",
      icon: GraduationCap,
      countLabel: `${stats?.totalEC || 240} EC (${(dossier?.leerjaren || []).length || 4} Leerjaren)`,
      paragraphs: [
        { id: "p6-1", code: "§ 6.1", titel: "Programma-opbouw & Studiebelasting" },
        { id: "p6-2", code: "§ 6.2", titel: "Cursussen & Toetsverdeling (~1 DT/5 EC)" },
      ],
    },
    {
      step: 7 as CurriculumStep,
      id: "h7",
      number: "7",
      titel: "Cursus BOKSA & Prestatie-indicatoren",
      icon: FileText,
      countLabel: `Prestatie-indicatoren & BOKSA`,
      paragraphs: [
        { id: "p7-1", code: "§ 7.1", titel: "Cursus Prestatie-indicatoren (Miller)" },
        { id: "p7-2", code: "§ 7.2", titel: "BOKSA: Kennis, Vaardigheden & Houding" },
      ],
    },
    {
      step: 8 as CurriculumStep,
      id: "h8",
      number: "8",
      titel: "Toetsdossier & Toetsplan",
      icon: Scale,
      countLabel: `Toetsdossiers & Toetsplannen`,
      paragraphs: [
        { id: "p8-1", code: "§ 8.1", titel: "Algemene Gegevens & Prestatieindicatoren" },
        { id: "p8-2", code: "§ 8.2", titel: "Toetsvorm & Opdrachtomschrijving" },
        { id: "p8-3", code: "§ 8.3", titel: "Studentinstructie (AI, Plagiaat, Herkansing)" },
        { id: "p8-4", code: "§ 8.4", titel: "Toetsmatrijs & Miller Weging" },
        { id: "p8-5", code: "§ 8.5", titel: "Beoordelingsformulier, Cesuur & PDCA Evaluatie" },
      ],
    },
    {
      step: 9 as CurriculumStep,
      id: "h9",
      number: "9",
      titel: "Cursusprogramma & Leerbogen",
      icon: Calendar,
      countLabel: `10-Weekse Leerbogen`,
      paragraphs: [
        { id: "p9-1", code: "§ 9.1", titel: "Onderwijsweken & Didactische Opbouw" },
        { id: "p9-2", code: "§ 9.2", titel: "Formatieve & Summatieve Toetsmomenten" },
      ],
    },
    {
      step: 10 as CurriculumStep,
      id: "h10",
      number: "10",
      titel: "Lesactiviteiten & Didactiek",
      icon: Activity,
      countLabel: `5-Fasen Lesplanning`,
      paragraphs: [
        { id: "p10-1", code: "§ 10.1", titel: "Gedetailleerde Lesfasen per Bijeenkomst" },
        { id: "p10-2", code: "§ 10.2", titel: "Studentactiviteiten & Docentrollen" },
      ],
    },
    {
      step: 11 as CurriculumStep,
      id: "h11",
      number: "11",
      titel: "NVAO Accreditatie & Kwaliteitsborging",
      icon: ShieldCheck,
      countLabel: `4 NVAO Standaarden`,
      paragraphs: [
        { id: "p11-1", code: "§ 11.1", titel: "Kwaliteitskader & Zelfevaluatie Opzet" },
        { id: "p11-2", code: "§ 11.2", titel: "Standaard 1: Beoogde Eindkwalificaties" },
        { id: "p11-3", code: "§ 11.3", titel: "Standaard 2: Onderwijsleeromgeving" },
        { id: "p11-4", code: "§ 11.4", titel: "Standaard 3: Toetsing" },
        { id: "p11-5", code: "§ 11.5", titel: "Standaard 4: Gerealiseerde Eindkwalificaties" },
        { id: "p11-6", code: "§ 11.6", titel: "Examencommissie, Werkveld & Eindrapport" },
      ],
    },
  ];

  // Filter chapters based on search
  const filteredChapters = chapters.filter((ch) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      ch.titel.toLowerCase().includes(q) ||
      ch.number.includes(q) ||
      ch.paragraphs.some((p) => p.titel.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
    );
  });

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-stone-900/40 z-30 lg:hidden backdrop-blur-2xs"
          onClick={onToggle}
        />
      )}

      <aside
        id="document-inhoudsopgave-sidebar"
        className={`fixed lg:sticky top-0 lg:top-[65px] h-full lg:h-[calc(100vh-65px)] z-40 bg-white border-r border-stone-200 transition-all duration-300 flex flex-col shadow-lg lg:shadow-none ${
          isOpen ? "w-80 translate-x-0" : "w-0 -translate-x-full lg:w-0 lg:-translate-x-full overflow-hidden"
        }`}
      >
        {/* Sidebar Header */}
        <div className="p-3.5 border-b border-stone-200 bg-stone-50/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-stone-900 text-white">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-stone-900 leading-tight">
                Inhoudsopgave
              </h3>
              <p className="text-[10px] text-stone-500 line-clamp-1">
                {profile?.opleiding || "Curriculumdossier"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggle}
            className="p-1.5 rounded-md text-stone-500 hover:text-stone-900 hover:bg-stone-200 transition"
            title="Inhoudsopgave sluiten"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* View Mode Switcher */}
        <div className="p-2.5 bg-stone-100/60 border-b border-stone-200 space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Weergavemodus
          </div>
          <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-lg border border-stone-200 shadow-2xs">
            <button
              type="button"
              onClick={() => onChangeViewMode("document")}
              className={`py-1.5 px-2 rounded-md text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                viewMode === "document"
                  ? "bg-stone-900 text-white shadow-2xs"
                  : "text-stone-600 hover:text-stone-900 hover:bg-stone-50"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Volledig Dossier</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode("chapter")}
              className={`py-1.5 px-2 rounded-md text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                viewMode === "chapter"
                  ? "bg-stone-900 text-white shadow-2xs"
                  : "text-stone-600 hover:text-stone-900 hover:bg-stone-50"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Per Stap</span>
            </button>
          </div>

          {/* Quick Expand/Collapse all */}
          <div className="flex items-center justify-between pt-1 text-[11px] text-stone-600">
            <span>Secties in document:</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExpandAll}
                className="font-semibold text-emerald-700 hover:underline inline-flex items-center gap-0.5"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Alles uit</span>
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={onCollapseAll}
                className="font-semibold text-stone-600 hover:underline inline-flex items-center gap-0.5"
              >
                <Minimize2 className="w-3 h-3" />
                <span>Alles in</span>
              </button>
            </div>
          </div>
        </div>

        {/* Search input in Inhoudsopgave */}
        <div className="p-2.5 border-b border-stone-200">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Zoek in stappen en paragrafen..."
              className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 bg-stone-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
            />
          </div>
        </div>

        {/* Quick Link to Brondocumenten Beheer */}
        <div className="px-2.5 pt-2 pb-1 border-b border-stone-100">
          <button
            id="btn-sidebar-open-brondocs"
            type="button"
            onClick={() => setIsBrondocumentenModalOpen(true)}
            className="w-full p-2 rounded-lg bg-indigo-50/80 hover:bg-indigo-100 border border-indigo-200 text-indigo-950 flex items-center justify-between text-xs font-bold transition shadow-2xs group cursor-pointer"
            title="Open het scherm om brondocumenten te uploaden, in te zien en te duiden"
          >
            <div className="flex items-center gap-2">
              <FolderOpen className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
              <span>Brondocumenten & Duiden</span>
            </div>
            <span className="text-[10px] font-bold px-1.5 py-0.2 bg-indigo-200 text-indigo-900 rounded-full">
              {(dossier?.aanvullendeDocumenten || []).length + (dossier?.beroepsprofiel?.uploadedProfileDoc ? 1 : 0)}
            </span>
          </button>
        </div>

        {/* Scrollable Chapters List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 text-xs">
          {filteredChapters.map((ch) => {
            const isUnlocked = isStepUnlocked(ch.step);
            const status = stepStatuses[ch.step];
            const isApproved = status?.isApproved;
            const isCurrent = currentStep === ch.step;
            const isExpanded = expandedSections[ch.id] !== false; // default expanded

            const Icon = ch.icon;

            return (
              <div
                key={ch.id}
                className={`rounded-lg border transition-all ${
                  isCurrent
                    ? "border-emerald-500/80 bg-emerald-50/40 shadow-2xs"
                    : isApproved
                    ? "border-stone-200 bg-white hover:bg-stone-50"
                    : "border-stone-200/80 bg-white/70"
                }`}
              >
                {/* Chapter Title Row */}
                <div className="p-2 flex items-start justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectChapter(ch.step, ch.id)}
                    className="flex-1 text-left flex items-start gap-2"
                  >
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded text-[11px] font-bold shrink-0 mt-0.5 ${
                        isApproved
                          ? "bg-emerald-600 text-white"
                          : isCurrent
                          ? "bg-stone-900 text-white"
                          : "bg-stone-200 text-stone-700"
                      }`}
                    >
                      {ch.number}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-stone-900 leading-tight line-clamp-1">
                        {ch.titel}
                      </div>
                      <div className="text-[10px] text-stone-500 mt-0.5 flex items-center gap-1.5">
                        <span>{ch.countLabel}</span>
                        {isApproved && (
                          <span className="text-emerald-700 font-semibold inline-flex items-center gap-0.5">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            {status.dekkingScore}%
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleSectionExpand(ch.id)}
                    className="p-1 rounded text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 transition"
                    title={isExpanded ? "Inklappen" : "Uitklappen"}
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Sub-paragraphs when chapter is expanded */}
                {isExpanded && (
                  <div className="px-2.5 pb-2 pt-0.5 space-y-0.5 border-t border-stone-100">
                    {ch.paragraphs.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectChapter(ch.step, p.id)}
                        className="w-full text-left py-1 px-1.5 rounded hover:bg-stone-100 flex items-center justify-between text-[11px] text-stone-600 hover:text-stone-900 transition"
                      >
                        <span className="truncate">
                          <strong className="text-stone-700 font-mono text-[10px] mr-1">
                            {p.code}
                          </strong>
                          {p.titel}
                        </span>
                        <ChevronRight className="w-3 h-3 text-stone-300 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sidebar Footer: Document Meta */}
        <div className="p-3 border-t border-stone-200 bg-stone-50 text-[11px] text-stone-600 flex items-center justify-between">
          <span>HBO Curriculumdossier</span>
          <span className="font-mono font-bold text-stone-800">
            {stats?.totalEC || 240} EC • NLQF 6
          </span>
        </div>
      </aside>
    </>
  );
};
