import React, { useState, useEffect } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { STEP_DEFINITIONS, ORDERED_STEPS } from "../../types";
import {
  Download,
  Upload,
  Copy,
  Check,
  X,
  FileCode,
  AlertCircle,
  FileText,
  Cloud,
  FolderOpen,
  RefreshCw,
  ExternalLink,
  Loader2,
  LogOut,
  Users,
} from "lucide-react";
import {
  downloadReadableStepWord,
  downloadReadableAndJsonStep,
  downloadJsonFile,
  generateStepReadableHtml,
  sanitizeExportBaseName,
} from "../../utils/dossierReadableExport";
import {
  googleSignIn,
  googleSignInViaGis,
  formatGoogleAuthError,
  subscribeGoogleConnection,
  isGoogleConnected,
  isGoogleSessionError,
  isValidOpleidingName,
  ROOT_PROJECTS_FOLDER_NAME,
  getStepFileBaseName,
  getStepJsonFileName,
  saveApprovedStepJsonToDrive,
  createOrUpdateGoogleDoc,
  locateCurriculumFolderAndFiles,
  readJsonTextFromDrive,
  switchGoogleAccount,
  logout,
  getConnectedUser,
  buildDriveFolderUrl,
  GoogleConnectedUser,
  GoogleDriveFolder,
  GoogleDriveFile,
} from "../../services/googleDriveDocsService";

interface StepImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GoogleGLogo: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

export const StepImportExportModal: React.FC<StepImportExportModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    dossier,
    currentStep,
    exportComponentJSON,
    exportJSON,
    importComponentJSON,
    syncDriveMetadata,
    showNotification,
  } = useCurriculum();

  const [activeTab, setActiveTab] = useState<"export" | "import">("export");
  const [importJsonText, setImportJsonText] = useState("");
  const [importFeedback, setImportFeedback] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Google Drive state (project folder inside "Curriculum Planner HBO Projecten")
  const [driveConnected, setDriveConnected] = useState<boolean>(isGoogleConnected());
  const [connectedUser, setConnectedUser] = useState<GoogleConnectedUser | null>(getConnectedUser());
  const [isConnectingDrive, setIsConnectingDrive] = useState(false);
  const [showAltDriveAuth, setShowAltDriveAuth] = useState(false);
  const [isLoadingDriveFiles, setIsLoadingDriveFiles] = useState(false);
  const [driveFolder, setDriveFolder] = useState<GoogleDriveFolder | null>(null);
  const [driveJsonFiles, setDriveJsonFiles] = useState<GoogleDriveFile[]>([]);
  const [copiedFolderId, setCopiedFolderId] = useState<string | null>(null);
  const [driveFeedback, setDriveFeedback] = useState<{
    type: "success" | "error" | "info";
    message: string;
    folderUrl?: string;
  } | null>(null);
  const [showConfirmDriveExport, setShowConfirmDriveExport] = useState(false);
  const [isSavingToDrive, setIsSavingToDrive] = useState(false);
  const [importingFileId, setImportingFileId] = useState<string | null>(null);

  const activeDef =
    STEP_DEFINITIONS.find((d) => d.step === currentStep) || STEP_DEFINITIONS[0];
  const opleidingNaam = dossier.beroepsprofiel?.opleiding?.trim() || "";
  const hasValidOpleiding = isValidOpleidingName(opleidingNaam);

  useEffect(() => {
    const unsub = subscribeGoogleConnection((connected, user) => {
      setDriveConnected(connected);
      setConnectedUser((prev) => {
        const prevEmail = (prev?.email || "").toLowerCase();
        const nextEmail = (user?.email || "").toLowerCase();
        if (prevEmail !== nextEmail) {
          setDriveFolder(null);
          setDriveJsonFiles([]);
        }
        return user || null;
      });
    });
    return () => unsub();
  }, []);

  const loadDriveProjectJsonFiles = async () => {
    if (!isGoogleConnected()) return;
    setIsLoadingDriveFiles(true);
    setDriveFeedback(null);
    try {
      const located = await locateCurriculumFolderAndFiles(dossier);
      setDriveFolder(located.folder);
      const jsons = located.files.filter(
        (f) => f.name.toLowerCase().endsWith(".json") || f.mimeType.includes("json")
      );
      setDriveJsonFiles(jsons);
      if (located.folder) {
        syncDriveMetadata({
          folderId: located.folder.id,
          folderName: located.folder.name,
          folderUrl: located.folder.webViewLink || buildDriveFolderUrl(located.folder.id),
          rootFolderId: located.folder.rootFolderId,
          rootFolderUrl: located.folder.rootFolderUrl,
          ownerEmail: located.folder.ownerEmail || getConnectedUser()?.email || undefined,
          sharedViaLink: located.folder.sharedViaLink,
          shareRole: located.folder.shareRole,
        });
      }
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setDriveConnected(false);
        setShowAltDriveAuth(true);
      }
      setDriveFeedback({
        type: "error",
        message: err?.message || "Kon Google Drive projectmap niet uitlezen.",
      });
    } finally {
      setIsLoadingDriveFiles(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setImportFeedback(null);
    setDriveFeedback(null);
    setShowConfirmDriveExport(false);
    const connected = isGoogleConnected();
    setDriveConnected(connected);
    setConnectedUser(getConnectedUser());
    if (connected) {
      loadDriveProjectJsonFiles();
    } else {
      setDriveFolder(null);
      setDriveJsonFiles([]);
    }
  }, [isOpen, currentStep, dossier.id, opleidingNaam, connectedUser?.email]);

  if (!isOpen) return null;

  const exportedString = exportComponentJSON(currentStep);

  const handleCopy = () => {
    navigator.clipboard.writeText(exportedString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadJson = () => {
    const baseName = sanitizeExportBaseName(
      `${opleidingNaam || "curriculum"}_${activeDef.korteNaam}`
    );
    downloadJsonFile(exportedString, `${baseName}.json`);
  };

  const handleDownloadReadable = () => {
    downloadReadableStepWord(currentStep, dossier);
  };

  const handleDownloadBoth = () => {
    downloadReadableAndJsonStep(currentStep, dossier, exportedString);
  };

  const handleConnectDrive = async () => {
    setIsConnectingDrive(true);
    setDriveFeedback(null);
    setShowAltDriveAuth(false);
    try {
      const res = await googleSignIn();
      if (res) {
        setDriveConnected(true);
        await loadDriveProjectJsonFiles();
      }
    } catch (err: any) {
      setDriveFeedback({
        type: "error",
        message: formatGoogleAuthError(err),
      });
      setShowAltDriveAuth(true);
    } finally {
      setIsConnectingDrive(false);
    }
  };

  const handleAltConnectDrive = async () => {
    setIsConnectingDrive(true);
    setDriveFeedback(null);
    try {
      const res = await googleSignInViaGis();
      if (res) {
        setDriveConnected(true);
        setConnectedUser(res.user);
        setShowAltDriveAuth(false);
        await loadDriveProjectJsonFiles();
      }
    } catch (err: any) {
      setDriveFeedback({
        type: "error",
        message: formatGoogleAuthError(err),
      });
    } finally {
      setIsConnectingDrive(false);
    }
  };

  const handleSwitchAccount = async () => {
    setIsConnectingDrive(true);
    setDriveFeedback(null);
    setDriveFolder(null);
    setDriveJsonFiles([]);
    try {
      const res = await switchGoogleAccount();
      if (res) {
        setDriveConnected(true);
        setConnectedUser(res.user);
        setShowAltDriveAuth(false);
        await loadDriveProjectJsonFiles();
      }
    } catch (err: any) {
      setDriveFeedback({
        type: "error",
        message: formatGoogleAuthError(err),
      });
      setShowAltDriveAuth(true);
    } finally {
      setIsConnectingDrive(false);
    }
  };

  const handleLogoutDrive = async () => {
    await logout();
    setDriveConnected(false);
    setConnectedUser(null);
    setDriveFolder(null);
    setDriveJsonFiles([]);
  };

  const handleCopyLinkedFolderUrl = (folderId: string, url: string) => {
    navigator.clipboard?.writeText(url);
    setCopiedFolderId(folderId);
    setTimeout(() => setCopiedFolderId(null), 2200);
  };

  const handleConfirmSaveToDrive = async () => {
    if (!hasValidOpleiding) {
      setDriveFeedback({
        type: "error",
        message:
          "Geef eerst de naam van de opleiding op voordat u bestanden opslaat in de projectmap op Google Drive.",
      });
      setShowConfirmDriveExport(false);
      return;
    }
    if (!isGoogleConnected()) {
      setDriveFeedback({
        type: "error",
        message: "Herstel eerst de Google Drive koppeling.",
      });
      setShowConfirmDriveExport(false);
      return;
    }

    setIsSavingToDrive(true);
    setDriveFeedback(null);
    try {
      const fullDossierJson = exportJSON();
      const res = await saveApprovedStepJsonToDrive(
        dossier,
        currentStep,
        exportedString,
        fullDossierJson,
        { autoShare: true }
      );
      const docBaseName = getStepFileBaseName(currentStep, opleidingNaam);
      const html = generateStepReadableHtml(currentStep, dossier);
      await createOrUpdateGoogleDoc(res.folder.id, docBaseName, html, true);

      const resolvedFolderUrl = res.folder.webViewLink || buildDriveFolderUrl(res.folder.id);

      setDriveFolder({ ...res.folder, webViewLink: resolvedFolderUrl });
      syncDriveMetadata({
        folderId: res.folder.id,
        folderName: res.folder.name,
        folderUrl: resolvedFolderUrl,
        rootFolderId: res.folder.rootFolderId,
        rootFolderUrl: res.folder.rootFolderUrl,
        ownerEmail: res.folder.ownerEmail || getConnectedUser()?.email || undefined,
        sharedViaLink: res.folder.sharedViaLink,
        shareRole: res.folder.shareRole,
      });
      await loadDriveProjectJsonFiles();
      setShowConfirmDriveExport(false);
      setDriveFeedback({
        type: "success",
        message: `Opgeslagen in "${ROOT_PROJECTS_FOLDER_NAME} / ${res.folder.name}": ${res.stepFile.name}, leesbaar Google Doc en bijgewerkt curriculumdossier.${
          res.folder.sharedViaLink ? " Map is direct via deellink beschikbaar in de applicatie." : ""
        }`,
        folderUrl: resolvedFolderUrl,
      });
      showNotification(
        `Stap-export (leesbaar Google Doc + JSON) opgeslagen in "${ROOT_PROJECTS_FOLDER_NAME} / ${res.folder.name}".`,
        "success"
      );
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setDriveConnected(false);
        setShowAltDriveAuth(true);
        setShowConfirmDriveExport(false);
      }
      setDriveFeedback({
        type: "error",
        message: err?.message || "Opslaan in Google Drive mislukt.",
      });
    } finally {
      setIsSavingToDrive(false);
    }
  };

  const handleImportFromDriveFile = async (file: GoogleDriveFile) => {
    setImportingFileId(file.id);
    setImportFeedback(null);
    try {
      const text = await readJsonTextFromDrive(file.id);
      setImportJsonText(text);
      const result = importComponentJSON(currentStep, text);
      setImportFeedback(result);
      if (result.success) {
        showNotification(`JSON '${file.name}' succesvol geïmporteerd uit Google Drive.`, "success");
        setTimeout(() => {
          onClose();
        }, 1400);
      }
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setDriveConnected(false);
        setShowAltDriveAuth(true);
        setDriveFeedback({
          type: "error",
          message: err?.message || "Uw Google Drive-sessie is verlopen. Log opnieuw in.",
        });
      }
      setImportFeedback({
        success: false,
        message: err?.message || `Kon bestand '${file.name}' niet inlezen uit Google Drive.`,
      });
    } finally {
      setImportingFileId(null);
    }
  };

  const handleImport = () => {
    if (!importJsonText.trim()) {
      setImportFeedback({ success: false, message: "Plak eerst geldige JSON-inhoud." });
      return;
    }
    const result = importComponentJSON(currentStep, importJsonText);
    setImportFeedback(result);
    if (result.success) {
      setTimeout(() => {
        onClose();
      }, 1500);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setImportJsonText(text);
      setImportFeedback(null);
    };
    reader.readAsText(file);
  };

  const projectPathLabel = `${ROOT_PROJECTS_FOLDER_NAME} / ${
    hasValidOpleiding ? opleidingNaam : "<Opleidingsnaam>"
  }`;

  return (
    <div
      id="step-import-export-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="step-import-export-modal-content"
        className="relative bg-white rounded-xl shadow-2xl max-w-xl w-full border border-stone-200 overflow-hidden my-8 max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-stone-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FileCode className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold">Import & Export: {activeDef.korteNaam}</h3>
          </div>
          <button
            id="btn-close-import-export"
            type="button"
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-white rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="flex border-b border-stone-200 bg-stone-50 text-xs font-semibold shrink-0">
          <button
            id="tab-btn-export"
            type="button"
            onClick={() => setActiveTab("export")}
            className={`flex-1 py-3 px-4 text-center border-b-2 transition-colors ${
              activeTab === "export"
                ? "border-emerald-600 text-emerald-900 bg-white"
                : "border-transparent text-stone-600 hover:text-stone-900"
            }`}
          >
            <Download className="w-3.5 h-3.5 inline mr-1.5" />
            Exporteer Component &amp; Drive
          </button>
          <button
            id="tab-btn-import"
            type="button"
            onClick={() => setActiveTab("import")}
            className={`flex-1 py-3 px-4 text-center border-b-2 transition-colors ${
              activeTab === "import"
                ? "border-emerald-600 text-emerald-900 bg-white"
                : "border-transparent text-stone-600 hover:text-stone-900"
            }`}
          >
            <Upload className="w-3.5 h-3.5 inline mr-1.5" />
            Importeer Component JSON
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {/* Google Drive Standaard Projectmap Banner */}
          <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-stone-800">
                <FolderOpen className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="font-semibold">Standaard Drive Projectmap:</span>
                <code className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-stone-200">
                  {projectPathLabel}
                </code>
              </div>

              {driveConnected ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold text-[10px]">
                    {connectedUser?.email || connectedUser?.displayName || "Verbonden"}
                  </span>
                  {driveFolder?.webViewLink && (
                    <a
                      href={driveFolder.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-stone-300 rounded text-stone-700 hover:bg-stone-100"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open Map</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={loadDriveProjectJsonFiles}
                    disabled={isLoadingDriveFiles}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-stone-300 rounded text-stone-700 hover:bg-stone-100 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${isLoadingDriveFiles ? "animate-spin" : ""}`}
                    />
                    <span>Verversen</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSwitchAccount}
                    disabled={isConnectingDrive}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-stone-300 rounded text-stone-700 hover:bg-stone-100 cursor-pointer disabled:opacity-50"
                    title="Wisselen naar een ander Google-account"
                  >
                    <Users className="w-3 h-3" />
                    <span>Ander account</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogoutDrive}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-stone-300 rounded text-stone-700 hover:bg-stone-100 cursor-pointer"
                    title="Afmelden bij Google"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Afmelden</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    id="btn-import-export-google-signin"
                    type="button"
                    onClick={handleConnectDrive}
                    disabled={isConnectingDrive}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white text-[#1F1F1F] border border-[#747775] hover:bg-stone-50 text-[11px] font-semibold shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    {isConnectingDrive ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <GoogleGLogo />
                    )}
                    <span>Koppeling Herstellen met Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAltConnectDrive}
                    disabled={isConnectingDrive}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-indigo-300 text-indigo-900 hover:bg-indigo-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <span>Directe login</span>
                  </button>
                </div>
              )}
            </div>

            {((dossier.driveFolders && dossier.driveFolders.length > 0) ||
              dossier.brondocumentenDriveFolderUrl ||
              dossier.brondocumentenDriveFolderId) && (
              <div className="pt-2 border-t border-stone-200 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-600">
                  Gekoppelde Google Drive Mappen (via link beschikbaar)
                </div>
                <div className="space-y-1">
                  {(dossier.driveFolders && dossier.driveFolders.length > 0
                    ? dossier.driveFolders
                    : [
                        {
                          folderId: dossier.brondocumentenDriveFolderId || "",
                          folderName: projectPathLabel,
                          folderUrl:
                            dossier.brondocumentenDriveFolderUrl ||
                            (dossier.brondocumentenDriveFolderId
                              ? buildDriveFolderUrl(dossier.brondocumentenDriveFolderId)
                              : ""),
                          sharedViaLink: dossier.driveFolderSharedViaLink,
                          updatedAt: new Date().toISOString(),
                        },
                      ]
                  )
                    .filter((f) => Boolean(f.folderId && f.folderUrl))
                    .map((lf) => (
                      <div
                        key={lf.folderId}
                        className="flex flex-wrap items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-stone-200 text-[11px]"
                      >
                        <div className="min-w-0 flex items-center gap-1.5">
                          <FolderOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span className="font-semibold text-stone-800 truncate max-w-[200px]">
                            {lf.folderName}
                          </span>
                          {lf.ownerEmail && (
                            <span className="text-[10px] text-stone-500 truncate">
                              ({lf.ownerEmail})
                            </span>
                          )}
                          {lf.sharedViaLink && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                              Via link gedeeld
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyLinkedFolderUrl(lf.folderId, lf.folderUrl)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-stone-300 text-stone-700 hover:bg-stone-50 font-semibold text-[10px] cursor-pointer"
                          >
                            {copiedFolderId === lf.folderId ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedFolderId === lf.folderId ? "Gekopieerd" : "Kopieer"}</span>
                          </button>
                          <a
                            href={lf.folderUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 hover:bg-indigo-100 font-semibold text-[10px]"
                          >
                            <span>Open in Drive</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {driveFeedback && (
              <div
                className={`p-2.5 rounded text-xs flex flex-wrap items-center justify-between gap-2 ${
                  driveFeedback.type === "success"
                    ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                    : driveFeedback.type === "error"
                    ? "bg-rose-50 text-rose-900 border border-rose-200"
                    : "bg-sky-50 text-sky-900 border border-sky-200"
                }`}
              >
                <span>{driveFeedback.message}</span>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {driveFeedback.type === "error" && !driveConnected && (
                    <button
                      type="button"
                      onClick={handleConnectDrive}
                      disabled={isConnectingDrive}
                      className="px-2 py-1 rounded bg-rose-700 hover:bg-rose-800 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                    >
                      Opnieuw inloggen
                    </button>
                  )}
                  {driveFeedback.type === "error" && showAltDriveAuth && !driveConnected && (
                    <button
                      type="button"
                      onClick={handleAltConnectDrive}
                      disabled={isConnectingDrive}
                      className="px-2 py-1 rounded bg-white border border-rose-300 text-rose-900 hover:bg-rose-100 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                    >
                      Directe login
                    </button>
                  )}
                  {driveFeedback.folderUrl && (
                    <a
                      href={driveFeedback.folderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold underline shrink-0"
                    >
                      <span>Open Drive</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {activeTab === "export" ? (
            <div className="space-y-4">
              <div className="bg-emerald-50/80 border border-emerald-200 rounded-lg p-3">
                <p className="text-xs text-emerald-900 font-medium leading-relaxed">
                  <strong>Cumulatieve Export:</strong> Deze export bevat zowel{" "}
                  <strong>{activeDef.titel}</strong> als alle voorgaande stappen zodat de volledige
                  curriculumketen bewaard blijft.
                </p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {ORDERED_STEPS.slice(0, ORDERED_STEPS.indexOf(currentStep) + 1).map((s) => {
                    const d = STEP_DEFINITIONS.find((item) => item.step === s);
                    return (
                      <span
                        key={s}
                        className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200"
                      >
                        ✓ {d?.korteNaam || `Stap ${s}`}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="relative">
                <textarea
                  id="textarea-export-json"
                  readOnly
                  rows={8}
                  value={exportedString}
                  className="w-full text-xs font-mono p-3 bg-stone-900 text-stone-100 rounded-lg border border-stone-800 focus:outline-none"
                />
              </div>

              {showConfirmDriveExport && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 space-y-2.5 text-xs">
                  <p className="font-bold text-amber-950">
                    Bevestig opslaan naar Google Drive projectmap
                  </p>
                  <p className="text-amber-900 leading-relaxed">
                    Hiermee worden{" "}
                    <code className="font-mono bg-white px-1 rounded">
                      {getStepJsonFileName(currentStep, opleidingNaam)}
                    </code>
                    , het leesbare Google Doc en het bijgewerkte dossier-JSON opgeslagen in{" "}
                    <strong>{projectPathLabel}</strong>.
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowConfirmDriveExport(false)}
                      className="px-3 py-1.5 rounded bg-white border border-stone-300 text-stone-700 font-semibold cursor-pointer"
                    >
                      Annuleren
                    </button>
                    <button
                      id="btn-confirm-step-drive-export"
                      type="button"
                      disabled={isSavingToDrive}
                      onClick={handleConfirmSaveToDrive}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isSavingToDrive ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Cloud className="w-3.5 h-3.5" />
                      )}
                      <span>Bevestigen &amp; Opslaan</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  id="btn-copy-export-json"
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 transition-colors shadow-2xs"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Gekopieerd!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Kopieer JSON</span>
                    </>
                  )}
                </button>

                <button
                  id="btn-download-export-readable"
                  type="button"
                  onClick={handleDownloadReadable}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 transition-colors shadow-2xs"
                >
                  <FileText className="w-3.5 h-3.5 text-indigo-700" />
                  <span>Leesbaar (.doc)</span>
                </button>

                <button
                  id="btn-download-export-json"
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 transition-colors shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5 text-stone-700" />
                  <span>.JSON</span>
                </button>

                <button
                  id="btn-download-export-both"
                  type="button"
                  onClick={handleDownloadBoth}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-md bg-stone-800 text-white hover:bg-stone-700 transition-colors shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Beide</span>
                </button>

                <button
                  id="btn-export-to-drive-folder"
                  type="button"
                  disabled={!driveConnected || !hasValidOpleiding || isSavingToDrive}
                  onClick={() => setShowConfirmDriveExport(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-md bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                  title={
                    !driveConnected
                      ? "Herstel eerst de Google Drive koppeling hierboven"
                      : !hasValidOpleiding
                      ? "Geef eerst de opleidingsnaam op"
                      : `Opslaan in ${projectPathLabel}`
                  }
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Opslaan naar Drive Projectmap</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-sky-50/80 border border-sky-200 rounded-lg p-3">
                <p className="text-xs text-sky-900 font-medium leading-relaxed">
                  <strong>Cumulatieve Import:</strong> Laad direct een JSON-bestand vanuit de{" "}
                  <strong>Google Drive projectmap</strong>, upload een lokaal bestand of plak JSON.
                </p>
              </div>

              {/* Importeren uit Google Drive projectmap */}
              {driveConnected && (
                <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/40 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                      <Cloud className="w-3.5 h-3.5 text-indigo-700" />
                      <span>JSON-bestanden in Google Drive projectmap ({driveJsonFiles.length})</span>
                    </span>
                  </div>
                  {isLoadingDriveFiles ? (
                    <div className="text-xs text-stone-600 flex items-center gap-1.5 py-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Bestanden ophalen uit Google Drive...</span>
                    </div>
                  ) : driveJsonFiles.length === 0 ? (
                    <p className="text-[11px] text-stone-600">
                      Nog geen .json-bestanden aangetroffen in {projectPathLabel}.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {driveJsonFiles.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-indigo-200 text-xs"
                        >
                          <span className="font-mono text-[11px] text-stone-800 truncate">
                            {file.name}
                          </span>
                          <button
                            type="button"
                            disabled={importingFileId === file.id}
                            onClick={() => handleImportFromDriveFile(file)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {importingFileId === file.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>Inlezen</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <input
                  id="file-upload-input"
                  type="file"
                  accept=".json"
                  onChange={handleFileUpload}
                  className="block w-full text-xs text-stone-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-stone-300 file:text-xs file:font-semibold file:bg-white file:text-stone-700 hover:file:bg-stone-50 cursor-pointer"
                />
              </div>

              <div>
                <textarea
                  id="textarea-import-json"
                  rows={6}
                  placeholder="Plak hier de cumulatieve of component JSON..."
                  value={importJsonText}
                  onChange={(e) => setImportJsonText(e.target.value)}
                  className="w-full text-xs font-mono p-3 bg-white text-stone-900 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {importFeedback && (
                <div
                  className={`p-3 rounded-lg text-xs flex items-start gap-2.5 ${
                    importFeedback.success
                      ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                      : "bg-rose-50 text-rose-900 border border-rose-200"
                  }`}
                >
                  {importFeedback.success ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-relaxed">{importFeedback.message}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  id="btn-cancel-import"
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 text-xs font-medium text-stone-600 hover:text-stone-900"
                >
                  Annuleren
                </button>
                <button
                  id="btn-apply-import"
                  type="button"
                  onClick={handleImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-md bg-stone-900 text-white hover:bg-stone-800 transition-colors shadow-xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import & Synchroniseer Stappen</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
