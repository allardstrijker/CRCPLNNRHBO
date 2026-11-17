import React, { useState, useMemo, useEffect } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { OFFICIAL_HBO_PROFILES, HBO_SECTOREN } from "../data/officialHBOProfiles";
import { STEP_DEFINITIONS } from "../types";
import { downloadReadableAndJsonDossier } from "../utils/dossierReadableExport";
import { isGoogleConnected, googleSignIn } from "../services/googleDriveDocsService";
import {
  FolderKanban,
  Search,
  Plus,
  CheckCircle2,
  Calendar,
  Layers,
  Award,
  BookOpen,
  ArrowRight,
  Copy,
  Trash2,
  Share2,
  Download,
  Edit2,
  Check,
  X,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  Building2,
  RefreshCw,
  Upload,
} from "lucide-react";

interface CurriculaOverviewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CurriculaOverviewModal: React.FC<CurriculaOverviewModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    savedProjects,
    currentProjectId,
    loadProject,
    loadOfficialProfile,
    createNewProject,
    deleteProject,
    duplicateProject,
    saveCurrentProject,
    refreshProjectsList,
    setIsShareModalOpen,
    selectBeroepsprofiel,
    showNotification,
    isLoadingProject,
    setIsImportCurriculumModalOpen,
    openBrondocumentenWithDrive,
    setViewMode,
  } = useCurriculum();

  const [activeTab, setActiveTab] = useState<"saved" | "catalog">("saved");
  const [savedSearchQuery, setSavedSearchQuery] = useState("");
  const [catalogSearchQuery, setCatalogSearchQuery] = useState("");
  const [selectedSector, setSelectedSector] = useState<string>("alle");
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [tempTitle, setTempTitle] = useState("");

  useEffect(() => {
    if (isOpen) {
      refreshProjectsList();
    }
  }, [isOpen]);

  // Filter saved projects
  const filteredSavedProjects = useMemo(() => {
    const list = savedProjects || [];
    if (!savedSearchQuery.trim()) return list;
    const q = savedSearchQuery.toLowerCase();
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.opleiding && p.opleiding.toLowerCase().includes(q)) ||
        (p.domain && p.domain.toLowerCase().includes(q)) ||
        (p.institution && p.institution.toLowerCase().includes(q))
    );
  }, [savedProjects, savedSearchQuery]);

  // Filter catalog profiles
  const filteredCatalogProfiles = useMemo(() => {
    return OFFICIAL_HBO_PROFILES.filter((prof) => {
      const matchesSector = selectedSector === "alle" || prof.sectorId === selectedSector;
      if (!matchesSector) return false;
      if (!catalogSearchQuery.trim()) return true;
      const q = catalogSearchQuery.toLowerCase();
      return (
        prof.titel.toLowerCase().includes(q) ||
        prof.opleiding.toLowerCase().includes(q) ||
        prof.domein.toLowerCase().includes(q) ||
        (prof.tags && prof.tags.some((tag) => tag.toLowerCase().includes(q)))
      );
    });
  }, [selectedSector, catalogSearchQuery]);

  if (!isOpen) return null;

  const tryRestoreDriveConnection = async () => {
    if (isGoogleConnected()) return;
    try {
      await googleSignIn({ silentOnCancel: true });
    } catch {
      // Fallback handled in BrondocumentenManagerModal
    }
  };

  const handleOpenProject = async (id: string) => {
    const ok = await loadProject(id, true);
    if (ok) {
      setViewMode("chapter");
      onClose();
    }
  };

  const handleDuplicate = async (id: string) => {
    const newId = await duplicateProject(id);
    if (newId) {
      await refreshProjectsList();
      showNotification("Curriculum succesvol gedupliceerd.", "success");
    }
  };

  const handleDeleteConfirm = async (id: string) => {
    await deleteProject(id);
    setDeletingProjectId(null);
  };

  const handleStartNew = async () => {
    setIsCreatingNew(true);
    try {
      await tryRestoreDriveConnection();
      await createNewProject("Nieuw HBO Curriculum");
      setViewMode("chapter");
      onClose();
      openBrondocumentenWithDrive();
    } finally {
      setIsCreatingNew(false);
    }
  };

  const handleLoadOfficialProfile = async (prof: any) => {
    setIsCreatingNew(true);
    try {
      await loadOfficialProfile(prof.id);
      setViewMode("chapter");
      onClose();
    } finally {
      setIsCreatingNew(false);
    }
  };

  const handleDownloadProjectBundle = async (id: string) => {
    try {
      const res = await fetch(`/api/projects/${id}`);
      if (res.ok) {
        const data = await res.json();
        const loadedDossier = data.project?.dossier || data.project;
        downloadReadableAndJsonDossier(
          loadedDossier,
          JSON.stringify(loadedDossier, null, 2)
        );
        showNotification("Leesbaar document (.doc) en JSON-dossier gedownload!", "success");
      }
    } catch {
      showNotification("Kon curriculum niet exporteren.", "warning");
    }
  };

  const handleSaveTitle = async (projectId: string) => {
    if (!tempTitle.trim()) {
      setEditingTitleId(null);
      return;
    }
    try {
      const res = await fetch(`/api/projects/${projectId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.project) {
          const updated = {
            ...data.project,
            title: tempTitle.trim(),
            updatedAt: new Date().toISOString(),
          };
          if (updated.dossier) {
            updated.dossier.titel = tempTitle.trim();
          }
          await fetch(`/api/projects/${projectId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updated),
          });
          await refreshProjectsList();
          showNotification("Titel bijgewerkt!", "success");
        }
      }
    } catch {
      showNotification("Kon titel niet bijwerken.", "warning");
    } finally {
      setEditingTitleId(null);
    }
  };

  return (
    <div
      id="curricula-overview-modal-overlay"
      className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-fadeIn overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        id="curricula-overview-modal-box"
        className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-stone-200 flex flex-col max-h-[90vh] overflow-hidden my-auto animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-stone-900 text-white p-5 sm:p-6 border-b border-stone-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                  Overzicht Eerder Gemaakte Curricula
                </h2>
                <span className="text-xs font-semibold bg-white/15 px-2.5 py-0.5 rounded-full text-stone-200">
                  {savedProjects.length} {savedProjects.length === 1 ? "curriculum" : "curricula"}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-stone-300 mt-1 max-w-2xl leading-relaxed">
                Wissel direct tussen uitgewerkte opleidingscurricula (zoals Facility Management of Tourism Management), beheer versies, of laad een landelijk gevalideerd HBO-profiel.
              </p>
            </div>
          </div>

          <button
            id="btn-close-curricula-modal"
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            title="Sluiten"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs & Actions */}
        <div className="bg-stone-50 border-b border-stone-200 px-5 sm:px-6 pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center space-x-2">
            <button
              id="tab-btn-saved-curricula"
              type="button"
              onClick={() => setActiveTab("saved")}
              className={`pb-3 px-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 transition-colors ${
                activeTab === "saved"
                  ? "border-emerald-600 text-emerald-800"
                  : "border-transparent text-stone-500 hover:text-stone-800"
              }`}
            >
              <FolderKanban className="w-4 h-4" />
              <span>Mijn Opgeslagen Curricula</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${activeTab === "saved" ? "bg-emerald-100 text-emerald-800" : "bg-stone-200 text-stone-700"}`}>
                {(savedProjects || []).length}
              </span>
            </button>

            <button
              id="tab-btn-catalog-curricula"
              type="button"
              onClick={() => setActiveTab("catalog")}
              className={`pb-3 px-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 transition-colors ${
                activeTab === "catalog"
                  ? "border-emerald-600 text-emerald-800"
                  : "border-transparent text-stone-500 hover:text-stone-800"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Officiële HBO Opleidingsprofielen</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${activeTab === "catalog" ? "bg-emerald-100 text-emerald-800" : "bg-stone-200 text-stone-700"}`}>
                {OFFICIAL_HBO_PROFILES.length}
              </span>
            </button>
          </div>

          <div className="pb-3 flex items-center gap-2">
            <button
              id="btn-modal-import-curriculum"
              type="button"
              onClick={() => {
                onClose();
                setIsImportCurriculumModalOpen(true);
              }}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center gap-1.5 border border-stone-300 shadow-2xs transition-colors"
              title="Importeer een JSON-bestand of converteer een opleidingsdocument met 1-op-1 overname"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-700" />
              <span>Importeer Doc / JSON</span>
            </button>

            <button
              id="btn-modal-refresh-projects"
              type="button"
              onClick={() => refreshProjectsList()}
              className="p-2 text-stone-600 hover:text-stone-900 bg-white hover:bg-stone-100 border border-stone-200 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-2xs"
              title="Herlaad projectenlijst"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Vernieuwen</span>
            </button>

            <button
              id="btn-modal-start-new-curriculum"
              type="button"
              onClick={handleStartNew}
              disabled={isCreatingNew}
              className="px-3 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-2xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nieuw Curriculum</span>
            </button>
          </div>
        </div>

        {/* Modal Body Content */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {activeTab === "saved" ? (
            /* TAB 1: SAVED CURRICULA */
            <div className="space-y-4">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="input-search-saved-curricula"
                  type="text"
                  placeholder="Zoek op curriculumnaam, opleiding of domein (bijv. Facility Management, Tourism, ICT)..."
                  value={savedSearchQuery}
                  onChange={(e) => setSavedSearchQuery(e.target.value)}
                  className="w-full text-xs sm:text-sm bg-stone-50 border border-stone-300 rounded-xl pl-10 pr-4 py-2 text-stone-900 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all"
                />
              </div>

              {/* Quick Spotlight: Eerder gemaakt Facility Management curriculum */}
              {(() => {
                const fmProject = (savedProjects || []).find((p) => p.id === "p-facility-management");

                return (
                  <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50/90 via-teal-50/70 to-emerald-50/90 border border-emerald-300 shadow-2xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs font-black text-sm">
                          FM
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-bold text-emerald-950">
                              {fmProject?.title || "HBO Facility Management (LOFM Referentiecurriculum)"}
                            </h4>
                            <span className="text-[10px] font-bold bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded-full">
                              {fmProject?.totalEC || 240} EC • {fmProject?.modulesCount || 12} Cursussen
                            </span>
                          </div>
                          <p className="text-xs text-emerald-800 mt-0.5">
                            Landelijke HBO referentie-uitwerking met {fmProject?.kerntakenCount || 5} kerntaken, {fmProject?.deeltakenCount || 15} deeltaken en constructive alignment.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {fmProject && fmProject.id === currentProjectId ? (
                          <span className="text-xs font-bold text-emerald-800 bg-white px-3 py-1.5 rounded-lg border border-emerald-300 flex items-center gap-1.5 shadow-2xs">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Momenteel Actief
                          </span>
                        ) : (
                          <button
                            id="btn-overview-open-facility-management"
                            type="button"
                            onClick={() => {
                              if (fmProject) {
                                handleOpenProject(fmProject.id);
                              } else {
                                const prof = OFFICIAL_HBO_PROFILES.find(
                                  (p) => p.id === "hbo-facility-management" || p.opleiding.toLowerCase().includes("facility")
                                );
                                if (prof) handleLoadOfficialProfile(prof);
                              }
                            }}
                            className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition shadow-2xs flex items-center gap-1.5"
                            title="Direct openen van het landelijke Facility Management referentiecurriculum"
                          >
                            <span>Open Referentiecurriculum FM</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Projects Grid / List */}
              {filteredSavedProjects.length === 0 ? (
                <div className="text-center py-12 px-4 bg-stone-50 rounded-xl border border-dashed border-stone-300 space-y-3">
                  <FolderKanban className="w-10 h-10 text-stone-400 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-stone-800">
                      Geen opgeslagen curricula gevonden
                    </p>
                    <p className="text-xs text-stone-500 max-w-md mx-auto">
                      {savedSearchQuery
                        ? `Geen resultaten voor '${savedSearchQuery}'. Wis het zoekveld of selecteer een profiel uit de HBO catalogus.`
                        : "Er zijn momenteel geen eerdere versies opgeslagen. Start een nieuw curriculum of kies een officieel profiel."}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab("catalog")}
                      className="px-3.5 py-2 text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 rounded-lg transition"
                    >
                      Bekijk Officiële HBO Profielen
                    </button>
                    <button
                      type="button"
                      onClick={() => saveCurrentProject()}
                      className="px-3.5 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-stone-100 border border-stone-200 rounded-lg transition shadow-2xs"
                    >
                      Huidige Uitwerking Opslaan
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5">
                  {filteredSavedProjects.map((project) => {
                    const isCurrent = project.id === currentProjectId;
                    const stepTitle =
                      STEP_DEFINITIONS.find((d) => d.step === project.huidigeStap)?.korteNaam ||
                      `${project.huidigeStap}. Stap`;
                    const isEditing = editingTitleId === project.id;

                    return (
                      <div
                        key={project.id}
                        id={`card-saved-project-${project.id}`}
                        className={`p-4 sm:p-5 rounded-xl border transition-all ${
                          isCurrent
                            ? "bg-emerald-50/40 border-emerald-300 ring-1 ring-emerald-400/30 shadow-xs"
                            : "bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50/50 shadow-2xs"
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                          {/* Left Column: Details */}
                          <div className="space-y-2 min-w-0 flex-1">
                            {/* Badges */}
                            <div className="flex flex-wrap items-center gap-2">
                              {isCurrent ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide bg-emerald-600 text-white px-2.5 py-0.5 rounded-full">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Actief in bewerking
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold bg-stone-100 text-stone-600 px-2 py-0.5 rounded-full border border-stone-200">
                                  Opgeslagen versie
                                </span>
                              )}

                              <span className="text-[10px] font-medium bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                                {stepTitle}
                              </span>

                              {project.totalEC && (
                                <span className="text-[10px] font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200">
                                  {project.totalEC} EC
                                </span>
                              )}

                              {project.driveFolderUrl && (
                                <a
                                  href={project.driveFolderUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-bold bg-indigo-50 text-indigo-800 hover:bg-indigo-100 px-2 py-0.5 rounded-full border border-indigo-200 transition"
                                  title="Open gekoppelde Google Drive projectmap"
                                >
                                  <ExternalLink className="w-2.5 h-2.5" />
                                  <span>Drive Map</span>
                                </a>
                              )}
                            </div>

                            {/* Title with edit mode */}
                            {isEditing ? (
                              <div className="flex items-center gap-2 pt-1">
                                <input
                                  type="text"
                                  value={tempTitle}
                                  onChange={(e) => setTempTitle(e.target.value)}
                                  onKeyDown={(e) => e.key === "Enter" && handleSaveTitle(project.id)}
                                  className="text-sm font-bold text-stone-900 bg-white border border-stone-300 rounded-lg px-2.5 py-1 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveTitle(project.id)}
                                  className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                                  title="Opslaan"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTitleId(null)}
                                  className="p-1.5 rounded-lg bg-stone-200 text-stone-700 hover:bg-stone-300"
                                  title="Annuleren"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-stone-900 truncate">
                                  {project.title}
                                </h3>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTitleId(project.id);
                                    setTempTitle(project.title);
                                  }}
                                  className="p-1 text-stone-400 hover:text-stone-700 rounded hover:bg-stone-100"
                                  title="Titel hernoemen"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}

                            {/* Opleiding & Domein */}
                            <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-stone-600">
                              {project.opleiding && (
                                <span className="flex items-center gap-1 font-medium text-stone-800">
                                  <Building2 className="w-3.5 h-3.5 text-stone-400" />
                                  <span>{project.opleiding}</span>
                                </span>
                              )}
                              {project.domain && (
                                <span className="flex items-center gap-1 text-stone-500">
                                  <span>Domein: {project.domain}</span>
                                </span>
                              )}
                            </div>

                            {/* Metrics row */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 pt-0.5">
                              <span className="flex items-center gap-1">
                                <Layers className="w-3 h-3 text-stone-400" />
                                <strong>{project.kerntakenCount}</strong> kerntaken
                              </span>
                              <span className="flex items-center gap-1">
                                <strong>{project.deeltakenCount}</strong> deeltaken
                              </span>
                              <span className="flex items-center gap-1">
                                <BookOpen className="w-3 h-3 text-stone-400" />
                                <strong>{project.modulesCount}</strong> cursussen
                              </span>
                              <span className="flex items-center gap-1 text-[11px] text-stone-400">
                                <Calendar className="w-3 h-3" />
                                Bijgewerkt: {new Date(project.updatedAt).toLocaleDateString("nl-NL")}
                              </span>
                            </div>
                          </div>

                          {/* Right Column: Actions */}
                          <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0 shrink-0">
                            {isCurrent ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setViewMode("chapter");
                                  onClose();
                                }}
                                className="px-3.5 py-2 text-xs font-bold rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs transition flex items-center gap-1.5"
                              >
                                <span>Verder Bewerken</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenProject(project.id)}
                                disabled={isLoadingProject}
                                className="px-3.5 py-2 text-xs font-bold rounded-xl bg-stone-900 hover:bg-stone-800 text-white shadow-xs transition flex items-center gap-1.5"
                              >
                                <span>Open & Verder Bewerken</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Dupliceren */}
                            <button
                              type="button"
                              onClick={() => handleDuplicate(project.id)}
                              className="p-2 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-600 hover:text-stone-900 transition"
                              title="Curriculum dupliceren (kopie maken)"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>

                            {/* Download Leesbaar (.doc) & JSON */}
                            <button
                              type="button"
                              onClick={() => handleDownloadProjectBundle(project.id)}
                              className="p-2 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-600 hover:text-stone-900 transition"
                              title="Download Leesbaar (.doc) en JSON van dit curriculum"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>

                            {/* Deel link */}
                            <button
                              type="button"
                              onClick={() => {
                                if (project.id !== currentProjectId) {
                                  loadProject(project.id).then(() => setIsShareModalOpen(true));
                                } else {
                                  setIsShareModalOpen(true);
                                }
                              }}
                              className="p-2 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-600 hover:text-stone-900 transition"
                              title="Delen via link"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Verwijderen */}
                            {deletingProjectId === project.id ? (
                              <div className="flex items-center gap-1 bg-red-50 p-1 rounded-xl border border-red-200">
                                <span className="text-[10px] text-red-700 font-bold px-1">Zeker?</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteConfirm(project.id)}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold rounded-lg"
                                >
                                  Ja
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingProjectId(null)}
                                  className="px-2 py-1 bg-stone-200 hover:bg-stone-300 text-stone-700 text-[10px] font-bold rounded-lg"
                                >
                                  Nee
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDeletingProjectId(project.id)}
                                className="p-2 rounded-xl border border-stone-200 hover:bg-red-50 text-stone-400 hover:text-red-600 transition"
                                title="Verwijder dit curriculum"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* TAB 2: OFFICIAL HBO CATALOG */
            <div className="space-y-4">
              {/* Filter Row: Sector & Search */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="input-search-catalog-profiles"
                    type="text"
                    placeholder="Zoek in officiële HBO profielen (bijv. Facility Management, Bedrijfskunde, ICT)..."
                    value={catalogSearchQuery}
                    onChange={(e) => setCatalogSearchQuery(e.target.value)}
                    className="w-full text-xs sm:text-sm bg-stone-50 border border-stone-300 rounded-xl pl-10 pr-4 py-2 text-stone-900 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all"
                  />
                </div>

                {/* Sector Selector */}
                <select
                  id="select-catalog-sector"
                  value={selectedSector}
                  onChange={(e) => setSelectedSector(e.target.value)}
                  className="text-xs sm:text-sm bg-stone-50 border border-stone-300 rounded-xl px-3 py-2 text-stone-800 font-medium focus:ring-2 focus:ring-emerald-500 focus:bg-white focus:outline-none"
                >
                  {HBO_SECTOREN.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Profiles Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredCatalogProfiles.map((prof) => {
                  const kerntakenCount = prof.kerntaken?.length || 0;
                  const deeltakenCount = (prof.kerntaken || []).reduce(
                    (acc, k) => acc + (k.deeltaken?.length || 0),
                    0
                  );

                  return (
                    <div
                      key={prof.id}
                      id={`card-catalog-profile-${prof.id}`}
                      className="p-4 rounded-xl border border-stone-200 bg-white hover:border-emerald-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2">
                        {/* Tags */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wide bg-stone-100 text-stone-700 px-2 py-0.5 rounded-full">
                            CROHO {prof.crohoCode || "HBO"}
                          </span>
                          <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                            NLQF {prof.nlqfNiveau || 6}
                          </span>
                          {prof.tags?.slice(0, 2).map((t, idx) => (
                            <span
                              key={idx}
                              className="text-[10px] text-stone-500 bg-stone-50 px-1.5 py-0.5 rounded"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>

                        <h4 className="text-sm font-bold text-stone-900 leading-snug">
                          {prof.titel}
                        </h4>

                        <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                          {prof.beschrijving}
                        </p>

                        <div className="text-[11px] text-stone-500 flex items-center gap-3 pt-1">
                          <span>
                            <strong>{kerntakenCount}</strong> kerntaken
                          </span>
                          <span>•</span>
                          <span>
                            <strong>{deeltakenCount}</strong> deeltaken
                          </span>
                          <span>•</span>
                          <span>{prof.vaststellingsjaar || "2021-2026"}</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
                        {prof.pdfUrl && (
                          <a
                            href={prof.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-semibold text-stone-500 hover:text-stone-800 flex items-center gap-1"
                          >
                            <span>Bekijk LOP (PDF)</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => handleLoadOfficialProfile(prof)}
                          disabled={isCreatingNew}
                          className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Curriculum Starten</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-stone-50 border-t border-stone-200 flex items-center justify-end text-xs text-stone-500">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 rounded-xl transition"
          >
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
};
