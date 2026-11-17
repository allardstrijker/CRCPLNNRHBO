import React, { useState, useEffect } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { STEP_DEFINITIONS } from "../../types";
import {
  googleSignIn,
  googleSignInViaGis,
  switchGoogleAccount,
  logout,
  getConnectedUser,
  GoogleConnectedUser,
  formatGoogleAuthError,
  subscribeGoogleConnection,
  isGoogleConnected,
  isValidOpleidingName,
  listDriveProjectFolders,
  listFolderFiles,
  loadDossierFromDrive,
  importBrondocumentenFromDrive,
  extractDriveFolderId,
  buildDriveFolderUrl,
  GoogleDriveFolder,
} from "../../services/googleDriveDocsService";
import {
  FolderKanban,
  PlusCircle,
  ArrowRight,
  Search,
  Upload,
  FolderOpen,
  BookOpen,
  Copy,
  Trash2,
  CheckCircle2,
  Cloud,
  RefreshCw,
  AlertTriangle,
  Sparkles,
  FileText,
  X,
  GraduationCap,
  ExternalLink,
  LogOut,
  Users,
  Link2,
  Check,
} from "lucide-react";

interface Step0CurriculaStartProps {
  onOpenDriveModal?: () => void;
}

const FEATURED_OFFICIAL_PROFILES = [
  {
    id: "hbo-facility-management",
    badge: "LOFM Referentie",
    badgeColor: "text-emerald-800 bg-emerald-100 border-emerald-200",
    title: "HBO Facility Management",
    subtitle: "240 EC • 5 Kerntaken • 15 Deeltaken",
    description: "Compleet landelijk HBO-referentiecurriculum inclusief visie, toetsing en 4-jarige leerlijn.",
  },
  {
    id: "hbo-ict-se",
    badge: "HBO-i Domein",
    badgeColor: "text-indigo-800 bg-indigo-100 border-indigo-200",
    title: "HBO-ICT Software Engineering",
    subtitle: "240 EC • 5 HBO-i Lagen",
    description: "Volledig uitgewerkt beroepsprofiel op basis van de landelijke HBO-i domeinbeschrijving.",
  },
  {
    id: "hbo-verpleegkunde",
    badge: "BN2030 Landelijk",
    badgeColor: "text-rose-800 bg-rose-100 border-rose-200",
    title: "HBO Verpleegkunde",
    subtitle: "240 EC • 7 CanMEDS-rollen",
    description: "Landelijk opleidingsprofiel Verpleegkunde met klinische beroepstaken en eindkwalificaties.",
  },
  {
    id: "hbo-bouwkunde",
    badge: "BBE Kwalificatie",
    badgeColor: "text-amber-800 bg-amber-100 border-amber-200",
    title: "HBO Bouwkunde",
    subtitle: "240 EC • 5 Kerntaken",
    description: "Built Environment curriculumprofiel met focus op circulair ontwerpen en realiseren.",
  },
  {
    id: "hbo-bedrijfskunde",
    badge: "BBA Kwalificatie",
    badgeColor: "text-sky-800 bg-sky-100 border-sky-200",
    title: "HBO Bedrijfskunde",
    subtitle: "240 EC • 6 Kerntaken",
    description: "Landelijk opleidingsprofiel gericht op instellingsontwerp, innovatie en bedrijfsvoering.",
  },
];

export const Step0CurriculaStart: React.FC<Step0CurriculaStartProps> = ({
  onOpenDriveModal,
}) => {
  const {
    dossier,
    currentProjectId,
    savedProjects,
    isLoadingProject,
    createNewProject,
    loadProject,
    duplicateProject,
    deleteProject,
    loadOfficialProfile,
    setCurrentStep,
    setIsCurriculaModalOpen,
    setIsImportCurriculumModalOpen,
    setIsBrondocumentenModalOpen,
    openBrondocumentenWithDrive,
    importCurriculumDossier,
    importDriveSourceDocs,
    syncDriveMetadata,
    refreshProjectsList,
    showNotification,
  } = useCurriculum();

  const [newCurriculumTitle, setNewCurriculumTitle] = useState("");
  const [newTitleError, setNewTitleError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingPresetId, setLoadingPresetId] = useState<string | null>(null);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<{
    id: string;
    title: string;
  } | null>(null);

  // Google Drive Cross-location sync state
  const [driveConnected, setDriveConnected] = useState(isGoogleConnected());
  const [connectedUser, setConnectedUser] = useState<GoogleConnectedUser | null>(
    getConnectedUser()
  );
  const [isDriveLoading, setIsDriveLoading] = useState(false);
  const [showAltSignIn, setShowAltSignIn] = useState(false);
  const [driveFolders, setDriveFolders] = useState<GoogleDriveFolder[]>([]);
  const [hasSearchedDrive, setHasSearchedDrive] = useState(false);
  const [importingDriveFolderId, setImportingDriveFolderId] = useState<string | null>(null);
  const [driveLinkInput, setDriveLinkInput] = useState("");
  const [copiedFolderUrlId, setCopiedFolderUrlId] = useState<string | null>(null);

  useEffect(() => {
    refreshProjectsList();
    let prevEmail = getConnectedUser()?.email?.toLowerCase() || "";
    const unsubscribe = subscribeGoogleConnection((connected, user) => {
      setDriveConnected(connected);
      setConnectedUser(user);
      const nextEmail = user?.email?.toLowerCase() || "";
      if (nextEmail !== prevEmail) {
        prevEmail = nextEmail;
        setDriveFolders([]);
        setHasSearchedDrive(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const hasActiveProgram =
    Boolean(dossier?.beroepsprofiel?.opleiding) &&
    isValidOpleidingName(dossier.beroepsprofiel.opleiding);

  const tryRestoreDriveConnection = async () => {
    if (isGoogleConnected()) return true;
    try {
      const res = await googleSignIn({ silentOnCancel: true });
      if (res) {
        setDriveConnected(true);
        return true;
      }
    } catch {
      // User closed popup or popup was blocked; Brondocumenten modal will guide restoration
    }
    return false;
  };

  const handleStartNew = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newCurriculumTitle.trim();
    if (!isValidOpleidingName(trimmed)) {
      setNewTitleError(
        'Geef eerst de naam van de opleiding op (minimaal 2 tekens). Deze naam wordt uw projectmap binnen "Curriculum Planner HBO Projecten" op Google Drive.'
      );
      return;
    }
    setNewTitleError(null);
    setIsCreating(true);
    try {
      await tryRestoreDriveConnection();
      await createNewProject(trimmed);
      setNewCurriculumTitle("");
      window.scrollTo({ top: 0, behavior: "smooth" });
      openBrondocumentenWithDrive();
    } finally {
      setIsCreating(false);
    }
  };

  const handleContinueExisting = async (projectId: string) => {
    const ok = await loadProject(projectId, true);
    if (ok) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleLoadPreset = async (presetId: string) => {
    setLoadingPresetId(presetId);
    try {
      const ok = await loadOfficialProfile(presetId);
      if (ok) {
        setCurrentStep(1);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } finally {
      setLoadingPresetId(null);
    }
  };

  const handleConnectAndFetchDrive = async (useDirectGis: boolean = false) => {
    setIsDriveLoading(true);
    try {
      if (!isGoogleConnected()) {
        if (useDirectGis) {
          await googleSignInViaGis();
        } else {
          await googleSignIn();
        }
        setDriveConnected(true);
        setShowAltSignIn(false);
      }
      const folders = await listDriveProjectFolders();
      setDriveFolders(folders);
      setHasSearchedDrive(true);
      if (folders.length === 0) {
        showNotification(
          "Geen opleidingsmappen gevonden in uw Google Drive.",
          "info"
        );
      }
    } catch (err: any) {
      setShowAltSignIn(true);
      showNotification(formatGoogleAuthError(err), "warning");
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    setIsDriveLoading(true);
    try {
      const res = await switchGoogleAccount();
      setDriveConnected(true);
      setConnectedUser(res.user);
      const folders = await listDriveProjectFolders();
      setDriveFolders(folders);
      setHasSearchedDrive(true);
      showNotification(
        `Aangemeld als ${res.user.email || res.user.displayName || "Google-gebruiker"}.`,
        "success"
      );
    } catch (err: any) {
      showNotification(formatGoogleAuthError(err), "warning");
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleAttachDriveFolderLink = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const folderId = extractDriveFolderId(driveLinkInput);
    if (!folderId) {
      showNotification(
        "Plak een geldige Google Drive maplink (https://drive.google.com/drive/folders/...) of map-ID.",
        "warning"
      );
      return;
    }
    const folderUrl = buildDriveFolderUrl(folderId);
    syncDriveMetadata({
      folderId,
      folderName: hasActiveProgram
        ? dossier.beroepsprofiel.opleiding
        : "Gekoppelde Google Drive Map",
      folderUrl,
      sharedViaLink: true,
    });
    setDriveLinkInput("");
    showNotification(
      "Google Drive maplink is gekoppeld aan de applicatie en zichtbaar voor gebruikers.",
      "success"
    );
  };

  const handleImportFromDriveFolder = async (folder: GoogleDriveFolder) => {
    setImportingDriveFolderId(folder.id);
    try {
      const files = await listFolderFiles(folder.id);
      const jsonFile = files.find(
        (f) =>
          (f.name.toLowerCase().includes("curriculumdossier") ||
            f.name.toLowerCase().includes("curriculum_dossier")) &&
          (f.mimeType.includes("json") || f.name.toLowerCase().endsWith(".json"))
      );

      if (jsonFile) {
        const loadedDossier = await loadDossierFromDrive(jsonFile.id);
        importCurriculumDossier(loadedDossier, true);
      } else {
        await createNewProject(folder.name);
      }

      // Import source documents from the exact same hoofdfolder
      const sourceImport = await importBrondocumentenFromDrive(folder.id);
      importDriveSourceDocs({
        folderId: sourceImport.folder?.id || folder.id,
        folderName: sourceImport.folder?.name || folder.name,
        folderUrl: sourceImport.folder?.webViewLink || folder.webViewLink || buildDriveFolderUrl(folder.id),
        ownerEmail: connectedUser?.email || undefined,
        sharedViaLink: folder.sharedViaLink ?? true,
        aanvullendeDocumenten: sourceImport.aanvullendeDocumenten,
      });

      showNotification(
        `Curriculum en ${sourceImport.aanvullendeDocumenten.length} brondocument(en) succesvol opgehaald uit "${folder.name}"!`,
        "success"
      );
      if (!jsonFile) {
        setCurrentStep(1);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      showNotification(err?.message || "Fout bij ophalen uit Google Drive.", "warning");
    } finally {
      setImportingDriveFolderId(null);
    }
  };

  const filteredProjects = (savedProjects || []).filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (p.title || "").toLowerCase().includes(q) ||
      (p.opleiding || "").toLowerCase().includes(q) ||
      (p.domain || (p as any).domein || "").toLowerCase().includes(q)
    );
  });

  const getStepLabel = (stepNum: number) => {
    const def = STEP_DEFINITIONS.find((d) => d.step === stepNum);
    return def?.korteNaam || `${stepNum}. Stap`;
  };

  return (
    <div id="step-0-curricula-start-view" className="max-w-5xl mx-auto px-4 py-6 space-y-8">
      {/* Hero Header */}
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
          <FolderKanban className="w-4 h-4 text-emerald-700" />
          <span>0. Start & Curricula Overzicht</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
          Kies een Nieuw of Bestaand Curriculum
        </h1>
        <p className="text-sm text-stone-600 max-w-3xl leading-relaxed">
          Start hier vanuit het curriculaoverzicht voordat je een opleiding verder uitwerkt in{" "}
          <strong>1. Kaders &amp; Visie</strong>. Je kunt een nieuw curriculum opzetten, een eerder
          opgeslagen uitwerking hervatten, bestanden ophalen uit Google Drive of vertrekken vanuit een
          landelijk HBO-referentieprofiel.
        </p>
      </div>

      {/* Active Workspace Shortcut Banner */}
      {hasActiveProgram && (
        <div className="p-4 bg-emerald-50/90 border border-emerald-300 rounded-2xl shadow-2xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Actieve Werksessie Geladen
              </div>
              <h2 className="text-base font-bold text-stone-900">
                {dossier.beroepsprofiel.opleiding}
              </h2>
              <p className="text-xs text-stone-600">
                {dossier.beroepsprofiel.domein || "HBO Domein"} •{" "}
                {dossier.kwaliteitskader?.totaalEC || dossier.beroepsprofiel.totaalEC || 240} EC •{" "}
                {(dossier.aanvullendeDocumenten || []).length +
                  (dossier.beroepsprofiel.uploadedProfileDoc ? 1 : 0)}{" "}
                brondocument(en)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(dossier.brondocumentenDriveFolderUrl || dossier.driveFolders?.[0]?.folderUrl) && (
              <a
                href={
                  dossier.brondocumentenDriveFolderUrl ||
                  dossier.driveFolders?.[0]?.folderUrl
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-emerald-400 bg-white text-emerald-900 hover:bg-emerald-100 transition"
                title="Open gekoppelde Google Drive projectmap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-700" />
                <span>Drive Map</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setIsBrondocumentenModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-indigo-300 bg-white text-indigo-900 hover:bg-indigo-50 transition cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-indigo-600" />
              <span>Brondocumenten</span>
            </button>
            <button
              id="btn-step0-continue-active"
              type="button"
              onClick={() => {
                const target =
                  dossier.stappenStatus?.laatsteWerkStap &&
                  dossier.stappenStatus.laatsteWerkStap >= 1
                    ? dossier.stappenStatus.laatsteWerkStap
                    : 1;
                setCurrentStep(target);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs transition cursor-pointer"
            >
              <span>
                {dossier.stappenStatus?.laatsteWerkStap &&
                dossier.stappenStatus.laatsteWerkStap > 1
                  ? `Verdergaan naar ${getStepLabel(dossier.stappenStatus.laatsteWerkStap)}`
                  : "Verdergaan naar 1. Kaders & Visie"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Primary Choice Grid: NIEUW vs BESTAAND */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Card 1: NIEUW CURRICULUM STARTEN */}
        <section
          id="card-step0-new-curriculum"
          className="lg:col-span-5 p-6 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-5"
        >
          <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#D91E0F]/10 text-[#D91E0F] flex items-center justify-center shrink-0">
                <PlusCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-stone-900">Nieuw Curriculum Starten</h2>
                <p className="text-xs text-stone-500">
                  Begin met een schoon dossier en voeg je eigen kaders toe
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleStartNew} className="space-y-4">
            <div>
              <label
                htmlFor="input-new-curriculum-title"
                className="block text-xs font-bold text-stone-700 mb-1.5"
              >
                Naam van de opleiding (verplicht, wordt projectmap in &ldquo;Curriculum Planner HBO Projecten&rdquo;):
              </label>
              <input
                id="input-new-curriculum-title"
                type="text"
                required
                value={newCurriculumTitle}
                onChange={(e) => {
                  setNewCurriculumTitle(e.target.value);
                  if (newTitleError) setNewTitleError(null);
                }}
                placeholder="bijv. HBO Technische Bedrijfskunde"
                className={`w-full px-3.5 py-2.5 text-xs rounded-xl border bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 ${
                  newTitleError
                    ? "border-rose-400 focus:ring-rose-500"
                    : "border-stone-300 focus:ring-emerald-600"
                }`}
              />
              {newTitleError && (
                <p className="text-[11px] font-semibold text-rose-700 mt-1.5">
                  {newTitleError}
                </p>
              )}
              <p className="text-[11px] text-stone-500 mt-1.5">
                Na het opgeven van de opleidingsnaam ga je naar <strong>1. Kaders &amp; Visie</strong>. Alle bronbestanden, JSON&apos;s en geëxporteerde documenten worden opgeslagen in{" "}
                <strong>Curriculum Planner HBO Projecten / &lt;Opleiding&gt;</strong>.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                id="btn-step0-create-new"
                type="submit"
                disabled={isCreating}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-stone-900 hover:bg-stone-800 text-white shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                {isCreating ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <PlusCircle className="w-4 h-4 text-emerald-400" />
                )}
                <span>Start Nieuw Curriculum</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                id="btn-step0-import-existing"
                type="button"
                onClick={() => setIsImportCurriculumModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 transition cursor-pointer"
              >
                <Upload className="w-4 h-4 text-emerald-700" />
                <span>Importeren uit JSON / PDF / Word</span>
              </button>
            </div>
          </form>

          {/* Google Drive Cross-location Sync Box */}
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="text-xs font-bold text-stone-900">
                  Google Drive (eigen Google-account &amp; maplinks)
                </span>
              </div>
              {driveConnected && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 max-w-[200px] truncate">
                  {connectedUser?.email || "Verbonden"}
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-600 leading-relaxed">
              Elke gebruiker kan met zijn eigen Google-account inloggen. Aangemaakte mappen in{" "}
              <strong>Curriculum Planner HBO Projecten</strong> worden automatisch via een link in de applicatie beschikbaar gesteld.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                id="btn-step0-fetch-drive"
                type="button"
                onClick={() => handleConnectAndFetchDrive(false)}
                disabled={isDriveLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition cursor-pointer disabled:opacity-50"
              >
                {isDriveLoading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Cloud className="w-3.5 h-3.5" />
                )}
                <span>
                  {driveConnected ? "Mijn Projectmappen Ophalen" : "Eigen Google-account Koppelen"}
                </span>
              </button>

              {!driveConnected && (showAltSignIn || true) && (
                <button
                  type="button"
                  onClick={() => handleConnectAndFetchDrive(true)}
                  disabled={isDriveLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-800 transition cursor-pointer disabled:opacity-50"
                  title="Directe Google-login openen"
                >
                  <span>Directe Google-login</span>
                </button>
              )}

              {driveConnected && (
                <>
                  <button
                    type="button"
                    onClick={handleSwitchGoogleAccount}
                    disabled={isDriveLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 transition cursor-pointer disabled:opacity-50"
                    title="Wissel naar een ander Google-account"
                  >
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Ander Google-account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => logout()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white hover:bg-rose-50 hover:text-rose-700 text-stone-700 transition cursor-pointer"
                    title="Afmelden van Google Drive"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Afmelden</span>
                  </button>
                </>
              )}

              {onOpenDriveModal && (
                <button
                  type="button"
                  onClick={onOpenDriveModal}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 transition cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Drive Hub</span>
                </button>
              )}
            </div>

            {/* Gekoppelde Drive mappen in dit curriculum + Handmatig maplink koppelen */}
            {((dossier.driveFolders && dossier.driveFolders.length > 0) ||
              dossier.brondocumentenDriveFolderUrl) && (
              <div className="p-2.5 rounded-lg bg-white border border-indigo-200 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                  Beschikbare Drive Maplinks in dit Curriculum
                </div>
                {(dossier.driveFolders && dossier.driveFolders.length > 0
                  ? dossier.driveFolders
                  : [
                      {
                        folderId: dossier.brondocumentenDriveFolderId || "default",
                        folderName: dossier.beroepsprofiel?.opleiding || "Projectmap",
                        folderUrl: dossier.brondocumentenDriveFolderUrl!,
                        ownerEmail: undefined,
                        sharedViaLink: dossier.driveFolderSharedViaLink,
                        updatedAt: dossier.updatedAt,
                      },
                    ]
                ).map((lf) => (
                  <div
                    key={lf.folderId}
                    className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-stone-100 first:border-t-0 first:pt-0"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-stone-900 truncate block">
                        {lf.folderName}
                        {lf.ownerEmail ? ` (${lf.ownerEmail})` : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(lf.folderUrl).catch(() => {});
                          setCopiedFolderUrlId(lf.folderId);
                          setTimeout(() => setCopiedFolderUrlId(null), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 font-semibold cursor-pointer"
                      >
                        {copiedFolderUrlId === lf.folderId ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedFolderUrlId === lf.folderId ? "Gekopieerd" : "Kopieer"}</span>
                      </button>
                      <a
                        href={lf.folderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open in Drive</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAttachDriveFolderLink} className="flex items-center gap-1.5 pt-1">
              <div className="relative flex-1">
                <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={driveLinkInput}
                  onChange={(e) => setDriveLinkInput(e.target.value)}
                  placeholder="Plak Google Drive maplink om te koppelen..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-[11px] rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                type="submit"
                disabled={!driveLinkInput.trim()}
                className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-stone-800 hover:bg-stone-900 disabled:opacity-40 text-white cursor-pointer shrink-0"
              >
                Koppel Link
              </button>
            </form>

            {hasSearchedDrive && driveFolders.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-stone-200 max-h-44 overflow-y-auto">
                {driveFolders.map((folder) => (
                  <div
                    key={folder.id}
                    className="p-2 bg-white rounded-lg border border-stone-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="font-semibold text-stone-800 truncate">{folder.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {folder.webViewLink && (
                        <a
                          href={folder.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 rounded border border-stone-200 text-indigo-700 hover:bg-indigo-50"
                          title="Open map in Google Drive"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={importingDriveFolderId === folder.id}
                        onClick={() => handleImportFromDriveFolder(folder)}
                        className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 transition cursor-pointer disabled:opacity-50"
                      >
                        {importingDriveFolderId === folder.id ? "Ophalen..." : "Openen"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Card 2: BESTAAND CURRICULUM UITWERKEN */}
        <section
          id="card-step0-existing-curricula"
          className="lg:col-span-7 p-6 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                <FolderKanban className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Bestaand Curriculum Uitwerken ({(savedProjects || []).length})
                </h2>
                <p className="text-xs text-stone-500">
                  Kies een opgeslagen opleiding om verder te werken aan het dossier
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCurriculaModalOpen(true)}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 cursor-pointer"
            >
              Volledig overzicht openen
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="input-step0-search-curricula"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Zoek op opleidingsnaam, domein of titel..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {/* Saved Curricula List */}
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {filteredProjects.length === 0 ? (
              <div className="p-8 text-center bg-stone-50 rounded-xl border border-dashed border-stone-300 space-y-2">
                <FileText className="w-8 h-8 text-stone-400 mx-auto" />
                <p className="text-xs font-bold text-stone-700">
                  Geen opgeslagen curricula gevonden
                </p>
                <p className="text-[11px] text-stone-500">
                  Start links een nieuw curriculum of laad hieronder een landelijk referentieprofiel.
                </p>
              </div>
            ) : (
              filteredProjects.map((project) => {
                const isCurrent = project.id === currentProjectId;
                return (
                  <div
                    key={project.id}
                    className={`p-3.5 rounded-xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isCurrent
                        ? "bg-emerald-50/60 border-emerald-300 shadow-2xs"
                        : "bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50/70"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isCurrent && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                            <CheckCircle2 className="w-3 h-3" />
                            Actief
                          </span>
                        )}
                        <h3 className="text-xs font-bold text-stone-900 truncate">
                          {project.title || project.opleiding}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                        <span className="font-semibold text-stone-700">
                          {project.domain || (project as any).domein || "HBO Domein"}
                        </span>
                        <span>•</span>
                        <span>{project.totalEC || 240} EC</span>
                        <span>•</span>
                        <span>{project.kerntakenCount || 0} KT</span>
                        <span>•</span>
                        <span className="text-indigo-700 font-medium">
                          {getStepLabel(project.huidigeStap)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {project.driveFolderUrl && (
                        <a
                          href={project.driveFolderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 transition"
                          title="Open gekoppelde Google Drive projectmap"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Drive</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => duplicateProject(project.id)}
                        className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 rounded-lg transition cursor-pointer"
                        title="Curriculum dupliceren"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {savedProjects.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteProject({
                              id: project.id,
                              title: project.title || project.opleiding,
                            })
                          }
                          className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Verwijderen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isLoadingProject}
                        onClick={() => handleContinueExisting(project.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition cursor-pointer disabled:opacity-50"
                      >
                        <span>{isCurrent ? "Verder uitwerken" : "Open & uitwerken"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Section 3: Landelijke HBO Referentieprofielen */}
      <section className="p-6 bg-stone-50 rounded-2xl border border-stone-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              <span>Landelijke HBO Referentieprofielen als Startersbasis</span>
            </div>
            <h2 className="text-base font-bold text-stone-900 mt-0.5">
              Of laad direct een officieel landelijk referentiecurriculum
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setIsCurriculaModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Alle Officiële Profielen Bekijken</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {FEATURED_OFFICIAL_PROFILES.map((item) => {
            const isLoading = loadingPresetId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={isLoading}
                onClick={() => handleLoadPreset(item.id)}
                className="p-4 rounded-xl border border-stone-200 bg-white hover:border-emerald-400 hover:shadow-xs text-left transition flex flex-col justify-between gap-3 group cursor-pointer disabled:opacity-60"
              >
                <div className="space-y-2">
                  <span
                    className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${item.badgeColor}`}
                  >
                    {item.badge}
                  </span>
                  <h3 className="text-xs font-bold text-stone-900 group-hover:text-emerald-900">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-stone-600 leading-relaxed line-clamp-3">
                    {item.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-[11px] font-semibold text-emerald-700">
                  <span>{item.subtitle}</span>
                  {isLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* React Confirmation Dialog for Deleting Saved Curriculum */}
      {confirmDeleteProject && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteProject(null)}
        >
          <div
            className="bg-white rounded-2xl border border-stone-200 max-w-md w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-stone-900">Curriculum verwijderen?</h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteProject(null)}
                className="p-1 text-stone-400 hover:text-stone-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              Weet je zeker dat je het opgeslagen curriculum{" "}
              <strong>&ldquo;{confirmDeleteProject.title}&rdquo;</strong> wilt verwijderen uit dit
              overzicht? Deze actie kan niet ongedaan worden gemaakt.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProject(null)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg text-stone-600 hover:bg-stone-100"
              >
                Annuleren
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = confirmDeleteProject.id;
                  setConfirmDeleteProject(null);
                  await deleteProject(id);
                }}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white shadow-2xs"
              >
                Definitief Verwijderen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
