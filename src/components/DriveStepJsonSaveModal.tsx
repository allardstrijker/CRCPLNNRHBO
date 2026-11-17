import React, { useState, useEffect } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import {
  googleSignIn,
  googleSignInViaGis,
  formatGoogleAuthError,
  subscribeGoogleConnection,
  isGoogleConnected,
  isGoogleSessionError,
  isValidOpleidingName,
  getStepJsonFileName,
  getDossierJsonFileName,
  saveApprovedStepJsonToDrive,
  switchGoogleAccount,
  logout,
  getConnectedUser,
  buildDriveFolderUrl,
  ROOT_PROJECTS_FOLDER_NAME,
  GoogleConnectedUser,
  GoogleDriveFolder,
  GoogleDriveFile,
} from "../services/googleDriveDocsService";
import {
  Cloud,
  CheckCircle2,
  ExternalLink,
  FileCode,
  FolderOpen,
  Loader2,
  X,
  AlertTriangle,
  Upload,
  LogOut,
  Users,
  Copy,
  Check,
} from "lucide-react";

const GoogleGLogo: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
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

export const DriveStepJsonSaveModal: React.FC = () => {
  const {
    dossier,
    pendingDriveJsonSave,
    dismissPendingDriveJsonSave,
    updateBeroepsprofiel,
    exportComponentJSON,
    exportJSON,
    syncDriveMetadata,
    showNotification,
  } = useCurriculum();

  const [driveConnected, setDriveConnected] = useState(isGoogleConnected());
  const [connectedUser, setConnectedUser] = useState<GoogleConnectedUser | null>(getConnectedUser());
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showAltSignIn, setShowAltSignIn] = useState(false);
  const [autoShareFolder, setAutoShareFolder] = useState(true);
  const [copiedMapLink, setCopiedMapLink] = useState(false);
  const [opleidingDraft, setOpleidingDraft] = useState("");
  const [savedResult, setSavedResult] = useState<{
    folder: GoogleDriveFolder;
    stepFile: GoogleDriveFile;
    dossierFile: GoogleDriveFile;
  } | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeGoogleConnection((connected, user) => {
      setDriveConnected(connected);
      setConnectedUser(user || null);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (pendingDriveJsonSave) {
      setErrorMsg(null);
      setShowAltSignIn(false);
      setSavedResult(null);
      setCopiedMapLink(false);
      setDriveConnected(isGoogleConnected());
      setConnectedUser(getConnectedUser());
      const currentName = dossier.beroepsprofiel?.opleiding || "";
      setOpleidingDraft(isValidOpleidingName(currentName) ? currentName : "");
    }
  }, [pendingDriveJsonSave?.step, pendingDriveJsonSave?.approvedAt]);

  if (!pendingDriveJsonSave) return null;

  const hasValidOpleiding = isValidOpleidingName(dossier.beroepsprofiel?.opleiding);
  const effectiveOpleiding = hasValidOpleiding
    ? dossier.beroepsprofiel.opleiding
    : opleidingDraft.trim();

  const stepFileName = getStepJsonFileName(
    pendingDriveJsonSave.step,
    effectiveOpleiding
  );
  const dossierFileName = getDossierJsonFileName(effectiveOpleiding);

  const handleSaveOpleidingNaam = () => {
    const trimmed = opleidingDraft.trim();
    if (!isValidOpleidingName(trimmed)) {
      setErrorMsg(
        `Geef eerst de naam van de opleiding op (minimaal 2 tekens). Deze wordt aangemaakt als projectmap binnen "${ROOT_PROJECTS_FOLDER_NAME}".`
      );
      return;
    }
    setErrorMsg(null);
    updateBeroepsprofiel({ opleiding: trimmed, titel: trimmed });
  };

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    setShowAltSignIn(false);
    try {
      const res = await googleSignIn();
      if (res) {
        setDriveConnected(true);
      }
    } catch (err: any) {
      setErrorMsg(formatGoogleAuthError(err));
      setShowAltSignIn(true);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleAltSignIn = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    try {
      const res = await googleSignInViaGis();
      if (res) {
        setDriveConnected(true);
        setConnectedUser(res.user);
        setShowAltSignIn(false);
      }
    } catch (err: any) {
      setErrorMsg(formatGoogleAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSwitchAccount = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    setSavedResult(null);
    try {
      const res = await switchGoogleAccount();
      if (res) {
        setDriveConnected(true);
        setConnectedUser(res.user);
        setShowAltSignIn(false);
      }
    } catch (err: any) {
      setErrorMsg(formatGoogleAuthError(err));
      setShowAltSignIn(true);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setDriveConnected(false);
    setConnectedUser(null);
    setSavedResult(null);
  };

  const handleCopyMapLink = (url: string) => {
    navigator.clipboard?.writeText(url);
    setCopiedMapLink(true);
    setTimeout(() => setCopiedMapLink(false), 2200);
  };

  const handleConfirmSave = async () => {
    if (!isValidOpleidingName(dossier.beroepsprofiel?.opleiding)) {
      if (isValidOpleidingName(opleidingDraft)) {
        updateBeroepsprofiel({
          opleiding: opleidingDraft.trim(),
          titel: opleidingDraft.trim(),
        });
      } else {
        setErrorMsg(
          "Geef eerst de naam van de opleiding op voordat u JSON-bestanden opslaat in Google Drive."
        );
        return;
      }
    }

    if (!isGoogleConnected()) {
      setErrorMsg("Log eerst in met Google om de JSON-bestanden op te slaan in Google Drive.");
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const dossierToSave = hasValidOpleiding
        ? dossier
        : {
            ...dossier,
            beroepsprofiel: {
              ...dossier.beroepsprofiel,
              opleiding: opleidingDraft.trim(),
              titel: opleidingDraft.trim(),
            },
          };

      const stepJsonStr = exportComponentJSON(pendingDriveJsonSave.step);
      const fullDossierJsonStr = exportJSON();

      const res = await saveApprovedStepJsonToDrive(
        dossierToSave,
        pendingDriveJsonSave.step,
        stepJsonStr,
        fullDossierJsonStr,
        { autoShare: autoShareFolder }
      );

      const resolvedFolderUrl = res.folder.webViewLink || buildDriveFolderUrl(res.folder.id);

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

      setSavedResult({
        ...res,
        folder: {
          ...res.folder,
          webViewLink: resolvedFolderUrl,
        },
      });
      showNotification(
        `JSON-bestanden (${res.stepFile.name} en ${res.dossierFile.name}) opgeslagen in "${ROOT_PROJECTS_FOLDER_NAME} / ${res.folder.name}".`,
        "success"
      );
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setDriveConnected(false);
        setShowAltSignIn(true);
      }
      setErrorMsg(err?.message || "Kon JSON-bestanden niet opslaan in Google Drive.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      id="modal-drive-step-json-save"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/65 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={dismissPendingDriveJsonSave}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full border border-stone-200 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-stone-900 text-white flex items-start justify-between gap-3 border-b border-stone-800">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Stap Goedgekeurd • Google Drive JSON-opslag
              </div>
              <h3 className="text-base font-bold text-white leading-snug">
                JSON-bestanden opslaan in Google Drive
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissPendingDriveJsonSave}
            className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition cursor-pointer"
            title="Sluiten"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-emerald-950">
                Goedgekeurd: {pendingDriveJsonSave.stepTitle}
              </p>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                Sla de bijbehorende JSON-bestanden direct op in de projectmap onder &ldquo;{ROOT_PROJECTS_FOLDER_NAME}&rdquo; op Google Drive zodat het dossier op iedere locatie actueel blijft.
              </p>
            </div>
          </div>

          {!hasValidOpleiding && !savedResult && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Naam van de opleiding eerst opgeven (projectmap):</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={opleidingDraft}
                  onChange={(e) => setOpleidingDraft(e.target.value)}
                  placeholder="bijv. HBO Technische Bedrijfskunde"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={handleSaveOpleidingNaam}
                  className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs cursor-pointer"
                >
                  Vastleggen
                </button>
              </div>
            </div>
          )}

          {/* Files to be saved */}
          <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-stone-700 flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                Google Drive Projectmap:
              </span>
              <code className="font-mono font-bold text-stone-900 bg-white px-2 py-0.5 rounded border border-stone-200 truncate max-w-[270px]">
                {ROOT_PROJECTS_FOLDER_NAME} / {effectiveOpleiding || "(Opleiding opgeven)"}
              </code>
            </div>

            <div className="space-y-1.5 pt-1 border-t border-stone-200">
              <div className="flex items-center gap-2 text-[11px] text-stone-800">
                <FileCode className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="font-semibold">Stap JSON:</span>
                <code className="font-mono text-[10px] bg-white px-1.5 py-0.5 rounded border border-stone-200 truncate">
                  {stepFileName}
                </code>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-stone-800">
                <FileCode className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="font-semibold">Volledig Dossier JSON:</span>
                <code className="font-mono text-[10px] bg-white px-1.5 py-0.5 rounded border border-stone-200 truncate">
                  {dossierFileName}
                </code>
              </div>
            </div>
          </div>

          {/* Google Auth Status / Multi-Account & Direct Sign-in */}
          {!savedResult && (
            driveConnected ? (
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Verbonden Google-account
                    </div>
                    <div className="text-xs font-bold text-stone-900 truncate">
                      {connectedUser?.email || connectedUser?.displayName || "Google-sessie actief"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      disabled={isSigningIn}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-300 hover:bg-stone-50 text-stone-800 font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                      title="Inloggen met een ander Google-account"
                    >
                      <Users className="w-3 h-3" />
                      <span>Ander Google-account</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={isSigningIn}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-300 hover:bg-stone-50 text-stone-700 font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                      title="Google-account afmelden"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Afmelden</span>
                    </button>
                  </div>
                </div>
                <label className="flex items-start gap-2 pt-2 border-t border-emerald-200/70 text-[11px] text-emerald-950 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoShareFolder}
                    onChange={(e) => setAutoShareFolder(e.target.checked)}
                    className="mt-0.5 rounded border-emerald-400 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>
                    Projectmap automatisch via deellink beschikbaar maken in de applicatie (zodat collega&apos;s of andere gebruikers de map direct via de applink kunnen openen).
                  </span>
                </label>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
                <p className="text-[11px] text-indigo-950 leading-relaxed">
                  Koppel uw eigen Google-account om de JSON-bestanden direct op te slaan in uw Google Drive en de maplink te koppelen aan deze applicatie.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    id="btn-step-json-google-signin"
                    type="button"
                    onClick={handleSignIn}
                    disabled={isSigningIn}
                    className="inline-flex items-center justify-center gap-2.5 h-9 px-4 rounded-full bg-white text-[#1F1F1F] border border-[#747775] hover:bg-stone-50 font-medium text-xs shadow-2xs transition cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {isSigningIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleGLogo />}
                    <span>Sign in with Google</span>
                  </button>
                  <button
                    id="btn-step-json-google-direct"
                    type="button"
                    onClick={handleAltSignIn}
                    disabled={isSigningIn}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white border border-indigo-300 text-indigo-900 hover:bg-indigo-100 font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                  >
                    <span>Directe Google-login</span>
                  </button>
                </div>
              </div>
            )
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-[11px] font-medium space-y-2">
              <p>{errorMsg}</p>
              {!driveConnected && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={isSigningIn}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                  >
                    <span>Opnieuw inloggen met Google</span>
                  </button>
                  {showAltSignIn && (
                    <button
                      type="button"
                      onClick={handleAltSignIn}
                      disabled={isSigningIn}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-900 hover:bg-rose-100 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                    >
                      <span>Directe Google-login proberen</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Success State with direct Drive Links */}
          {savedResult && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-emerald-950">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>JSON-bestanden succesvol opgeslagen in Google Drive!</span>
                </div>
                {savedResult.folder.sharedViaLink && (
                  <span className="px-2 py-0.5 rounded bg-emerald-200/80 text-emerald-900 text-[10px] font-bold">
                    Gedeeld via link
                  </span>
                )}
              </div>
              {savedResult.folder.shareWarning && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                  {savedResult.folder.shareWarning}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {(savedResult.folder.webViewLink || buildDriveFolderUrl(savedResult.folder.id)) && (
                  <>
                    <a
                      href={savedResult.folder.webViewLink || buildDriveFolderUrl(savedResult.folder.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 font-bold text-[11px] hover:bg-emerald-100 transition"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                      <span>Open Map</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyMapLink(
                          savedResult.folder.webViewLink || buildDriveFolderUrl(savedResult.folder.id)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 font-bold text-[11px] hover:bg-emerald-100 transition cursor-pointer"
                    >
                      {copiedMapLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedMapLink ? "Maplink gekopieerd!" : "Kopieer Maplink"}</span>
                    </button>
                  </>
                )}
                {savedResult.stepFile.webViewLink && (
                  <a
                    href={savedResult.stepFile.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-900 font-bold text-[11px] hover:bg-indigo-50 transition"
                  >
                    <FileCode className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Open Stap-JSON</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {savedResult.dossierFile.webViewLink && (
                  <a
                    href={savedResult.dossierFile.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-800 font-bold text-[11px] hover:bg-stone-100 transition"
                  >
                    <FileCode className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Open Dossier-JSON</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-stone-50 border-t border-stone-200 flex items-center justify-end gap-2">
          {savedResult ? (
            <button
              type="button"
              onClick={dismissPendingDriveJsonSave}
              className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs cursor-pointer"
            >
              Sluiten &amp; Verdergaan
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={dismissPendingDriveJsonSave}
                className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 font-semibold text-xs cursor-pointer"
              >
                Overslaan
              </button>
              <button
                id="btn-confirm-save-step-json-drive"
                type="button"
                disabled={isSaving || !driveConnected || !isValidOpleidingName(effectiveOpleiding)}
                onClick={handleConfirmSave}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Opslaan in Drive...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Bevestigen &amp; Opslaan in Drive</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
