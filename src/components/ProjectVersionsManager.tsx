import React, { useState } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { STEP_DEFINITIONS, CurriculumProjectSummary } from "../types";
import { ConfirmModal } from "./ConfirmModal";
import {
  FolderKanban,
  Plus,
  Share2,
  Copy,
  Trash2,
  CheckCircle2,
  Clock,
  BookOpen,
  Layers,
  ArrowRight,
  GitFork,
  FileCheck2,
  ExternalLink,
  Edit2,
  Check,
  Search,
  Upload,
} from "lucide-react";

export const ProjectVersionsManager: React.FC = () => {
  const {
    dossier,
    currentProjectId,
    savedProjects,
    isLoadingProject,
    loadProject,
    deleteProject,
    duplicateProject,
    createNewProject,
    saveCurrentProject,
    getShareableLink,
    showNotification,
    setIsShareModalOpen,
    setIsCurriculaModalOpen,
    setIsImportCurriculumModalOpen,
    setCurrentStep,
    setViewMode,
  } = useCurriculum();

  const [searchQuery, setSearchQuery] = useState("");
  const [projectToDelete, setProjectToDelete] = useState<CurriculumProjectSummary | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleVerderBewerken = async (projectId: string) => {
    try {
      const ok = await loadProject(projectId, true);
      if (ok) {
        setViewMode("chapter");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (e) {
      console.error("Fout bij verder bewerken:", e);
      showNotification("Fout bij openen van curriculum om verder te bewerken.", "warning");
    }
  };

  const currentTitle =
    dossier.titel ||
    dossier.beroepsprofiel?.opleiding ||
    dossier.beroepsprofiel?.titel ||
    "HBO Opleidingsprofiel";

  const filteredProjects = savedProjects.filter((p) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.opleiding.toLowerCase().includes(q) ||
      (p.domain && p.domain.toLowerCase().includes(q))
    );
  });

  const handleCopyLink = (projectId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const link = getShareableLink(projectId);
    try {
      navigator.clipboard.writeText(link);
      setCopiedId(projectId);
      showNotification("Deelbare link gekopieerd naar klembord!", "success");
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      showNotification("Kon link niet automatisch kopiëren. Gebruik 'Delen' knop.", "warning");
    }
  };

  const handleStartNewProject = async () => {
    setIsCreatingNew(true);
    try {
      await createNewProject();
    } finally {
      setIsCreatingNew(false);
    }
  };

  const handleSaveTitle = async () => {
    if (!editedTitle.trim()) {
      setIsEditingTitle(false);
      return;
    }
    await saveCurrentProject(editedTitle.trim());
    setIsEditingTitle(false);
  };

  const handleDuplicate = async (projectId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    await duplicateProject(projectId);
  };

  const handleDeleteConfirm = async () => {
    if (!projectToDelete) return;
    await deleteProject(projectToDelete.id);
    setProjectToDelete(null);
  };

  const formatTimestamp = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString("nl-NL", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div
      id="panel-project-versions-manager"
      className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden transition-all mb-6"
    >
      {/* Header Bar */}
      <div className="bg-gradient-to-r from-stone-900 to-stone-800 text-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-emerald-400">
              <FolderKanban className="w-4 h-4" />
            </div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Opgeslagen Opleidingsprofielen & Versies
            </h2>
            <span className="text-[11px] font-semibold bg-white/15 px-2.5 py-0.5 rounded-full text-stone-200">
              {savedProjects.length} {savedProjects.length === 1 ? "versie" : "versies"}
            </span>
          </div>
          <p className="text-xs text-stone-300 max-w-2xl leading-relaxed">
            Wissel tussen eerdere uitwerkingen, start een nieuw opleidingsprofiel, of deel een versie via een link om direct samen te werken met collega&apos;s.
          </p>
        </div>

        {/* Header Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-versions-open-curricula-overview"
            type="button"
            onClick={() => setIsCurriculaModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-white text-stone-900 hover:bg-stone-100 shadow-xs transition-colors border border-stone-200"
            title="Bekijk alle eerder gemaakte curricula (zoals Facility Management, Tourism Management, etc.)"
          >
            <FolderKanban className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Curricula Overzicht ({savedProjects.length})</span>
          </button>

          <button
            id="btn-versions-import-curriculum"
            type="button"
            onClick={() => setIsImportCurriculumModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-white/20 hover:bg-white/30 text-white transition-colors border border-white/20"
            title="Importeer een JSON-bestand of converteer een document met 1-op-1 overname"
          >
            <Upload className="w-3.5 h-3.5 text-stone-100 shrink-0" />
            <span>Importeer JSON / Doc</span>
          </button>

          <button
            id="btn-start-new-curriculum-project"
            type="button"
            onClick={handleStartNewProject}
            disabled={isCreatingNew || isLoadingProject}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition-colors"
            title="Start een geheel nieuw curriculum zonder de huidige uitwerking te verliezen"
          >
            <Plus className="w-4 h-4" />
            <span>+ Nieuwe Uitwerking Starten</span>
          </button>

          <button
            id="btn-header-share-modal"
            type="button"
            onClick={() => setIsShareModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
            title="Open het deelscherm om een link te delen"
          >
            <Share2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Delen via link</span>
          </button>
        </div>
      </div>

      {/* Filter and active status bar */}
      <div className="p-4 bg-stone-50/80 border-b border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Zoek op naam, opleiding of domein..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs bg-white border border-stone-300 rounded-xl pl-8.5 pr-3 py-1.5 text-stone-800 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
          />
        </div>

        {/* Active Project Title Info & Edit */}
        <div className="w-full sm:w-auto flex items-center justify-end gap-2 text-xs">
          <span className="text-stone-500 font-medium shrink-0">Huidige uitwerking:</span>
          {isEditingTitle ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSaveTitle()}
                className="text-xs bg-white border border-stone-300 rounded-lg px-2 py-1 font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-400"
                autoFocus
              />
              <button
                type="button"
                onClick={handleSaveTitle}
                className="p-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                title="Opslaan"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-stone-900 truncate max-w-xs" title={currentTitle}>
                {currentTitle}
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditedTitle(currentTitle);
                  setIsEditingTitle(true);
                }}
                className="p-1 text-stone-400 hover:text-stone-700 rounded-md hover:bg-stone-200/60"
                title="Titel van huidige uitwerking aanpassen"
              >
                <Edit2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Spotlight: Eerder gemaakt Facility Management curriculum */}
      {(() => {
        const facilityProject = savedProjects.find((p) => p.id === "p-facility-management");
        if (!facilityProject) return null;

        const isFMActive = facilityProject.id === currentProjectId;

        return (
          <div className="mx-4 sm:mx-5 mt-4 p-3.5 bg-emerald-50/70 border border-emerald-300 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs font-black text-xs">
                FM
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-xs sm:text-sm font-bold text-emerald-950">
                    {facilityProject.title || "HBO Facility Management (LOFM Referentiecurriculum)"}
                  </h4>
                  <span className="text-[10px] font-bold bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded-full">
                    {facilityProject.totalEC || 240} EC • {facilityProject.modulesCount || 12} Cursussen
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  Landelijke HBO referentie-uitwerking ({facilityProject.kerntakenCount || 5} kerntaken, {facilityProject.deeltakenCount || 15} deeltaken, complete 4-jarige leerlijn).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                id="btn-quick-load-facility-management"
                type="button"
                onClick={() => handleVerderBewerken(facilityProject.id)}
                disabled={isLoadingProject}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition shadow-2xs flex items-center gap-1.5"
                title="Wissel naar het landelijke Facility Management referentiecurriculum en bewerk direct verder"
              >
                <span>{isFMActive ? "Verder Bewerken (FM)" : "Open & Verder Bewerken (FM)"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Projects List */}
      <div className="p-4 sm:p-5 space-y-3">
        {filteredProjects.length === 0 ? (
          <div className="text-center py-8 px-4 bg-stone-50 rounded-xl border border-dashed border-stone-300">
            <BookOpen className="w-8 h-8 text-stone-400 mx-auto mb-2" />
            <p className="text-sm font-bold text-stone-700">Geen opgeslagen uitwerkingen gevonden</p>
            <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
              {searchQuery
                ? "Geen uitwerkingen die overeenkomen met je zoekopdracht."
                : "Sla je huidige uitwerking op of start een nieuw curriculum om hier versies te beheren."}
            </p>
            <button
              type="button"
              onClick={() => saveCurrentProject()}
              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 rounded-lg transition"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              Huidig profiel direct opslaan als versie
            </button>
          </div>
        ) : (
          filteredProjects.map((project) => {
            const isCurrent = project.id === currentProjectId;
            const stepTitle =
              STEP_DEFINITIONS.find((d) => d.step === project.huidigeStap)?.korteNaam ||
              `${project.huidigeStap}. Stap`;

            return (
              <div
                key={project.id}
                id={`card-project-version-${project.id}`}
                className={`p-4 rounded-xl border transition-all duration-150 ${
                  isCurrent
                    ? "bg-emerald-50/40 border-emerald-300 ring-1 ring-emerald-400/30 shadow-xs"
                    : "bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50/50"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  {/* Left info */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" />
                          Actief in bewerking
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold bg-stone-100 text-stone-600 px-2 py-0.5 rounded-full">
                          Opgeslagen versie
                        </span>
                      )}

                      <h3 className="text-sm font-bold text-stone-900 truncate" title={project.title}>
                        {project.title}
                      </h3>

                      <span className="text-[11px] text-stone-400 font-mono">
                        ({project.id})
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-500">
                      <span>{project.opleiding}</span>
                      {project.domain && (
                        <>
                          <span>•</span>
                          <span>{project.domain}</span>
                        </>
                      )}
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 text-stone-400">
                        <Clock className="w-3 h-3" />
                        {formatTimestamp(project.updatedAt)}
                      </span>
                    </div>

                    {/* Progress & metrics pills */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-semibold bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md border border-stone-200">
                        {stepTitle}
                      </span>
                      <span className="text-[11px] font-semibold bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md border border-stone-200">
                        {project.kerntakenCount} Kerntaken
                      </span>
                      <span className="text-[11px] font-semibold bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md border border-stone-200">
                        {project.deeltakenCount} Deeltaken
                      </span>
                      <span className="text-[11px] font-semibold bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md border border-stone-200">
                        {project.modulesCount} Cursussen
                      </span>
                      <span className="text-[11px] font-semibold bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md border border-stone-200">
                        {project.totalEC} EC
                      </span>
                    </div>
                  </div>

                  {/* Right Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-stone-200/60">
                    <button
                      type="button"
                      onClick={() => handleVerderBewerken(project.id)}
                      disabled={isLoadingProject}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white rounded-lg transition-colors shadow-2xs"
                      title="Ga direct verder met bewerken van dit curriculum"
                    >
                      <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{isCurrent ? "Verder Bewerken" : "Open & Verder Bewerken"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleCopyLink(project.id, e)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:text-emerald-700 bg-stone-100 hover:bg-emerald-50 rounded-lg transition-colors border border-stone-200"
                      title="Kopieer de deelbare link van deze versie om samen te werken"
                    >
                      {copiedId === project.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700 font-bold">Gekopieerd!</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5 text-stone-600" />
                          <span>Deel link</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleDuplicate(project.id, e)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors border border-stone-200"
                      title="Maak een kopie om een variant of nieuw alternatief te ontwerpen"
                    >
                      <GitFork className="w-3.5 h-3.5 text-stone-500" />
                      <span>Dupliceren</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setProjectToDelete(project)}
                      className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors border border-transparent hover:border-rose-200"
                      title="Verwijder deze versie"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Confirmation Modal for Project Deletion */}
      <ConfirmModal
        isOpen={Boolean(projectToDelete)}
        title="Opleidingsprofiel Verwijderen"
        message={`Weet je zeker dat je de uitwerking '${projectToDelete?.title}' wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.`}
        confirmText="Verwijderen"
        cancelText="Annuleren"
        isDestructive={true}
        onConfirm={handleDeleteConfirm}
        onClose={() => setProjectToDelete(null)}
      />
    </div>
  );
};
