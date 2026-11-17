import React, { useState } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { buildDriveFolderUrl } from "../services/googleDriveDocsService";
import {
  Share2,
  Copy,
  Check,
  ExternalLink,
  X,
  Users,
  BookOpen,
  GitFork,
  FolderOpen,
} from "lucide-react";

interface ShareCurriculumModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShareCurriculumModal: React.FC<ShareCurriculumModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    dossier,
    currentProjectId,
    getShareableLink,
    duplicateProject,
    showNotification,
    stats,
  } = useCurriculum();

  const [copied, setCopied] = useState(false);
  const [copiedFolderId, setCopiedFolderId] = useState<string | null>(null);
  const [isForking, setIsForking] = useState(false);

  if (!isOpen) return null;

  const shareLink = getShareableLink(currentProjectId, true);
  const profileTitle =
    dossier.beroepsprofiel?.opleiding ||
    dossier.beroepsprofiel?.titel ||
    dossier.titel ||
    "HBO Opleidingsprofiel";

  const linkedDriveFolders = (() => {
    const list = Array.isArray(dossier.driveFolders) ? [...dossier.driveFolders] : [];
    const fallbackId = dossier.brondocumentenDriveFolderId;
    const fallbackUrl =
      dossier.brondocumentenDriveFolderUrl ||
      (fallbackId ? buildDriveFolderUrl(fallbackId) : undefined);
    if (fallbackId && !list.some((f) => f.folderId === fallbackId)) {
      list.unshift({
        folderId: fallbackId,
        folderName: profileTitle,
        folderUrl: fallbackUrl || buildDriveFolderUrl(fallbackId),
        rootFolderUrl: dossier.driveRootFolderUrl,
        sharedViaLink: dossier.driveFolderSharedViaLink,
        updatedAt: dossier.updatedAt,
      });
    }
    return list;
  })();

  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(shareLink);
      setCopied(true);
      showNotification("Deel-link gekopieerd naar klembord!", "success");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const input = document.getElementById("input-share-link-copy") as HTMLInputElement;
      if (input) {
        input.select();
        document.execCommand("copy");
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  };

  const handleCopyDriveFolderLink = (folderId: string, url: string) => {
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedFolderId(folderId);
    showNotification("Google Drive maplink gekopieerd naar klembord!", "success");
    setTimeout(() => setCopiedFolderId(null), 2200);
  };

  const handleFork = async () => {
    setIsForking(true);
    try {
      const newId = await duplicateProject(currentProjectId);
      if (newId) {
        showNotification("Nieuwe onafhankelijke versie aangemaakt!", "success");
      }
    } finally {
      setIsForking(false);
    }
  };

  return (
    <div
      id="share-curriculum-modal-overlay"
      className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        id="share-curriculum-modal-box"
        className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 space-y-5 animate-scaleUp my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 shadow-2xs">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">
                Uitwerking Delen &amp; Samenwerken
              </h3>
              <p className="text-xs text-stone-500">
                Deel de volledige opleidingsuitwerking en gekoppelde Google Drive mappen via een link
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-700 p-1.5 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer"
            title="Sluiten"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Project Card summary */}
        <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              Actief Curriculum
            </span>
            <span className="text-[10px] font-mono bg-stone-200 text-stone-700 px-2 py-0.5 rounded-md font-semibold">
              ID: {currentProjectId}
            </span>
          </div>
          <div className="text-sm font-bold text-stone-900 truncate">
            {profileTitle}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-600 pt-1 border-t border-stone-200/60">
            <span>
              <strong>{dossier.beroepsprofiel?.kerntaken?.length || 0}</strong> kerntaken
            </span>
            <span>•</span>
            <span>
              <strong>{stats.totalModulesCount}</strong> cursussen
            </span>
            <span>•</span>
            <span>
              <strong>{stats.totalEC}</strong> EC
            </span>
            <span>•</span>
            <span className="text-emerald-700 font-semibold">
              Volledig dossier
            </span>
          </div>
        </div>

        {/* Share Link input with Copy button */}
        <div className="space-y-2">
          <label
            htmlFor="input-share-link-copy"
            className="block text-xs font-bold text-stone-800"
          >
            Deelbare koppeling voor collega&apos;s (incl. gekoppelde Drive-map):
          </label>
          <div className="flex items-center gap-2">
            <input
              id="input-share-link-copy"
              type="text"
              readOnly
              value={shareLink}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="flex-1 text-xs font-mono bg-stone-50 border border-stone-300 rounded-xl px-3 py-2.5 text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 select-all"
            />
            <button
              id="btn-copy-share-link"
              type="button"
              onClick={handleCopyLink}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl transition-all shadow-xs shrink-0 cursor-pointer ${
                copied
                  ? "bg-emerald-600 text-white"
                  : "bg-emerald-700 hover:bg-emerald-800 text-white active:bg-emerald-900"
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Gekopieerd!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Kopieer Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Linked Google Drive Folders via link */}
        <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
              <FolderOpen className="w-4 h-4 text-indigo-700 shrink-0" />
              <span>Gekoppelde Google Drive Mappen (via link)</span>
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-800">
              {linkedDriveFolders.length} {linkedDriveFolders.length === 1 ? "map" : "mappen"}
            </span>
          </div>

          {linkedDriveFolders.length === 0 ? (
            <p className="text-[11px] text-indigo-900/80 leading-relaxed">
              Nog geen Google Drive projectmap gekoppeld. Zodra iemand opslaat in Google Drive met zijn of haar eigen Google-account, verschijnt de directe maplink hier voor alle gebruikers van dit curriculum.
            </p>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {linkedDriveFolders.map((folder) => (
                <div
                  key={folder.folderId}
                  className="p-2.5 rounded-lg bg-white border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-stone-900 truncate">
                        {folder.folderName}
                      </span>
                      {folder.sharedViaLink ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          Via link deelbaar
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-stone-100 text-stone-700">
                          Drive-koppeling
                        </span>
                      )}
                    </div>
                    {folder.ownerEmail && (
                      <div className="text-[10px] text-stone-500 truncate">
                        Aangemaakt door: {folder.ownerEmail}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyDriveFolderLink(folder.folderId, folder.folderUrl)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold text-[11px] cursor-pointer"
                    >
                      {copiedFolderId === folder.folderId ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span>Gekopieerd</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Kopieer</span>
                        </>
                      )}
                    </button>
                    <a
                      href={folder.folderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open Drive Map</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Explanatory note */}
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-start gap-2.5 leading-relaxed">
          <Users className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <strong className="block text-emerald-900">Eigen Google-account per gebruiker</strong>
            Elke gebruiker kan inloggen met zijn of haar eigen Google-account om bestanden op te slaan in de eigen Google Drive. De aangemaakte mappen worden automatisch als link in deze applicatie beschikbaar gesteld.
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-stone-100 gap-2">
          <button
            type="button"
            onClick={handleFork}
            disabled={isForking}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
            title="Maak een onafhankelijke kopie van dit project"
          >
            <GitFork className="w-3.5 h-3.5 text-stone-500" />
            <span>Kopieer als eigen versie</span>
          </button>

          <div className="flex items-center gap-2">
            <a
              href={shareLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-200 hover:bg-stone-50 rounded-xl transition-colors shadow-2xs"
            >
              <ExternalLink className="w-3.5 h-3.5 text-stone-500" />
              <span>Openen in nieuw tabblad</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold bg-stone-900 text-white hover:bg-stone-800 rounded-xl transition-colors shadow-xs cursor-pointer"
            >
              Klaar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

