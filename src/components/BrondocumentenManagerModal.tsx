import React, { useState, useRef, useEffect } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { UploadedDocumentItem } from "../types";
import { duidDocumentWithAI } from "../services/geminiService";
import {
  googleSignIn,
  googleSignInViaGis,
  switchGoogleAccount,
  logout,
  formatGoogleAuthError,
  subscribeGoogleConnection,
  getConnectedUser,
  GoogleConnectedUser,
  isGoogleConnected,
  isGoogleSessionError,
  isValidOpleidingName,
  getOrCreateProjectFolder,
  syncAllBrondocumentenToDrive,
  listDriveProjectFolders,
  readAndImportCurriculumFilesFromDrive,
  readJsonTextFromDrive,
  importBrondocumentenFromDrive,
  shareDriveFolderWithTeam,
  extractDriveFolderId,
  buildDriveFolderUrl,
  ROOT_PROJECTS_FOLDER_NAME,
  GoogleDriveFolder,
  GoogleDriveFile,
} from "../services/googleDriveDocsService";
import {
  FolderOpen,
  FileText,
  Upload,
  Plus,
  Trash2,
  Edit3,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  BookOpen,
  Loader2,
  RotateCcw,
  Eye,
  Search,
  Filter,
  Cloud,
  ExternalLink,
  Share2,
  RefreshCw,
  Download,
  Copy,
  Check,
  AlertTriangle,
  LogOut,
  Users,
  Link2,
} from "lucide-react";

interface BrondocumentenManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  "Landelijk Opleidingsprofiel (LOP)": { bg: "bg-emerald-50", text: "text-emerald-800", border: "border-emerald-300" },
  "NVAO Accreditatiekader": { bg: "bg-purple-50", text: "text-purple-800", border: "border-purple-300" },
  "Instellingsagenda & Strategie": { bg: "bg-blue-50", text: "text-blue-800", border: "border-blue-300" },
  "Visie op Onderwijs": { bg: "bg-indigo-50", text: "text-indigo-800", border: "border-indigo-300" },
  "Visie op Toetsing & AI": { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-300" },
  "Opleidingskader & OER": { bg: "bg-teal-50", text: "text-teal-800", border: "border-teal-300" },
  Strategiedocument: { bg: "bg-sky-50", text: "text-sky-800", border: "border-sky-300" },
  Visie: { bg: "bg-indigo-50", text: "text-indigo-800", border: "border-indigo-300" },
  Toetskader: { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-300" },
  OER: { bg: "bg-teal-50", text: "text-teal-800", border: "border-teal-300" },
  Kwaliteitskader: { bg: "bg-purple-50", text: "text-purple-800", border: "border-purple-300" },
  Overig: { bg: "bg-stone-100", text: "text-stone-800", border: "border-stone-300" },
};

export const BrondocumentenManagerModal: React.FC<BrondocumentenManagerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    dossier,
    updateBeroepsprofiel,
    addAanvullendDocument,
    updateAanvullendDocument,
    removeAanvullendDocument,
    getRawSourceFilesMap,
    syncDriveMetadata,
    importDriveSourceDocs,
    importJSON,
    isRegeneratingVms,
    regenerateVisieMissieFromSources,
    autoOpenDriveSourcePicker,
    setAutoOpenDriveSourcePicker,
    showNotification,
  } = useCurriculum();

  const profile = dossier.beroepsprofiel;
  const docs = dossier.aanvullendeDocumenten || [];
  const totalCount = docs.length + (profile.uploadedProfileDoc ? 1 : 0);
  const hasValidOpleiding = isValidOpleidingName(profile.opleiding);
  const [opleidingDraft, setOpleidingDraft] = useState(
    hasValidOpleiding ? profile.opleiding : ""
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const drivePanelRef = useRef<HTMLDivElement>(null);

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("alle");

  // Selected document for inspection
  const [previewDoc, setPreviewDoc] = useState<UploadedDocumentItem | null>(null);

  // Upload state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<UploadedDocumentItem["category"]>(
    "Landelijk Opleidingsprofiel (LOP)"
  );
  const [uploadDuiding, setUploadDuiding] = useState("");
  const [uploadInstelling, setUploadInstelling] = useState("");

  // Editing single document state
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<UploadedDocumentItem["category"]>("Overig");
  const [editDuiding, setEditDuiding] = useState("");
  const [editStatus, setEditStatus] = useState<UploadedDocumentItem["status"]>("richtinggevend");

  // Delete confirmation modal state (React modal — no window.confirm)
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<UploadedDocumentItem | null>(null);

  // AI Duiding state
  const [duidingLoadingId, setDuidingLoadingId] = useState<string | null>(null);

  // Google Drive integration state
  const [driveConnected, setDriveConnected] = useState(isGoogleConnected());
  const [connectedUser, setConnectedUser] = useState<GoogleConnectedUser | null>(getConnectedUser());
  const [isDriveAuthLoading, setIsDriveAuthLoading] = useState(false);
  const [showAltDriveAuth, setShowAltDriveAuth] = useState(false);
  const [isDriveSyncing, setIsDriveSyncing] = useState(false);
  const [isDriveImporting, setIsDriveImporting] = useState(false);
  const [isSharingDrive, setIsSharingDrive] = useState(false);
  const [driveProjectFolders, setDriveProjectFolders] = useState<GoogleDriveFolder[]>([]);
  const [matchedDriveFolder, setMatchedDriveFolder] = useState<GoogleDriveFolder | null>(null);
  const [driveFolderFiles, setDriveFolderFiles] = useState<GoogleDriveFile[]>([]);
  const [isLoadingDrivePreview, setIsLoadingDrivePreview] = useState(false);
  const [showDriveFolderPicker, setShowDriveFolderPicker] = useState(false);
  const [driveAutoPromptHighlight, setDriveAutoPromptHighlight] = useState(false);
  const [sharedFolderLink, setSharedFolderLink] = useState<string | null>(
    dossier.brondocumentenDriveFolderUrl || null
  );
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [driveStatusBanner, setDriveStatusBanner] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [confirmDriveAction, setConfirmDriveAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    showShareOptions?: boolean;
    onConfirm: (shareOpts?: { autoShare: boolean; shareRole: "reader" | "writer" }) => Promise<void>;
  } | null>(null);
  const [autoShareOnSave, setAutoShareOnSave] = useState(true);
  const [autoShareRole, setAutoShareRole] = useState<"reader" | "writer">("reader");
  const [driveLinkInput, setDriveLinkInput] = useState("");
  const [copiedFolderId, setCopiedFolderId] = useState<string | null>(null);

  const [driveDossierJsonFile, setDriveDossierJsonFile] = useState<GoogleDriveFile | null>(null);

  const refreshCurriculumDriveFiles = async (autoImportSources: boolean = false) => {
    if (!isGoogleConnected()) return;
    setIsLoadingDrivePreview(true);
    try {
      const res = await readAndImportCurriculumFilesFromDrive(dossier);
      setMatchedDriveFolder(res.folder);
      setDriveFolderFiles(res.files);
      setDriveProjectFolders(res.allFolders);
      setDriveDossierJsonFile(res.dossierJsonFile || null);
      if (res.folder?.webViewLink) {
        setSharedFolderLink((prev) => prev || res.folder?.webViewLink || null);
      }

      if (res.folder && autoImportSources) {
        const importResult = importDriveSourceDocs({
          folderId: res.folder.id,
          folderName: res.folder.name,
          folderUrl: res.folder.webViewLink || buildDriveFolderUrl(res.folder.id),
          rootFolderId: res.folder.rootFolderId,
          rootFolderUrl: res.folder.rootFolderUrl,
          ownerEmail: res.folder.ownerEmail || connectedUser?.email || undefined,
          sharedViaLink: res.folder.sharedViaLink,
          shareRole: res.folder.shareRole,
          uploadedProfileDoc: res.uploadedProfileDoc,
          aanvullendeDocumenten: res.aanvullendeDocumenten || [],
        });

        if (importResult.addedCount > 0 || importResult.updatedCount > 0) {
          const changedTotal = importResult.addedCount + importResult.updatedCount;
          setDriveStatusBanner({
            type: "success",
            text: `${changedTotal} nieuwe of gewijzigde bronbestand(en) ingelezen uit "${ROOT_PROJECTS_FOLDER_NAME} / ${res.folder.name}".`,
          });
        } else {
          setDriveStatusBanner({
            type: "info",
            text: `Projectmap "${ROOT_PROJECTS_FOLDER_NAME} / ${res.folder.name}" gecontroleerd — alle brondocumenten zijn al actueel.`,
          });
        }
      } else if (!res.folder) {
        if (res.allFolders.length > 0) {
          setShowDriveFolderPicker(true);
        }
        if (autoImportSources) {
          setDriveStatusBanner({
            type: "info",
            text: `Nog geen projectmap gevonden in "${ROOT_PROJECTS_FOLDER_NAME}" voor "${hasValidOpleiding ? profile.opleiding : "deze opleiding"}". Kies een bestaande map of sla uw bestanden op.`,
          });
        }
      }
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setDriveConnected(false);
        setShowAltDriveAuth(true);
      }
      setDriveStatusBanner({
        type: "error",
        text: err?.message || "Kon Google Drive projectmap niet openen.",
      });
    } finally {
      setIsLoadingDrivePreview(false);
    }
  };

  const handleLoadDossierJsonFromDrive = async (file: GoogleDriveFile) => {
    setIsDriveImporting(true);
    try {
      const jsonText = await readJsonTextFromDrive(file.id);
      const ok = importJSON(jsonText);
      if (ok) {
        setDriveStatusBanner({
          type: "success",
          text: `Curriculumdossier "${file.name}" succesvol ingelezen vanuit Google Drive!`,
        });
        showNotification(`Dossier "${file.name}" ingelezen vanuit Google Drive.`, "success");
      } else {
        setDriveStatusBanner({
          type: "error",
          text: `Bestand "${file.name}" kon niet worden herkend als geldig curriculumdossier JSON.`,
        });
      }
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setDriveConnected(false);
        setShowAltDriveAuth(true);
      }
      setDriveStatusBanner({
        type: "error",
        text: err?.message || "Fout bij inlezen JSON uit Google Drive.",
      });
    } finally {
      setIsDriveImporting(false);
    }
  };

  useEffect(() => {
    let prevEmail = getConnectedUser()?.email?.toLowerCase() || "";
    const unsubscribe = subscribeGoogleConnection((connected, user) => {
      setDriveConnected(connected);
      setConnectedUser(user);
      const nextEmail = user?.email?.toLowerCase() || "";
      if (nextEmail !== prevEmail) {
        prevEmail = nextEmail;
        setMatchedDriveFolder(null);
        setDriveFolderFiles([]);
        setDriveProjectFolders([]);
        setDriveDossierJsonFile(null);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    setSharedFolderLink(
      dossier.brondocumentenDriveFolderUrl || dossier.driveFolders?.[0]?.folderUrl || null
    );
  }, [dossier.id, dossier.brondocumentenDriveFolderUrl, dossier.driveFolders]);

  useEffect(() => {
    // Reset transient modal UI states when switching to another curriculum
    setPreviewDoc(null);
    setEditingDocId(null);
    setConfirmDeleteDoc(null);
    setDriveStatusBanner(null);
    setShowDriveFolderPicker(false);
    setDriveProjectFolders([]);
    setMatchedDriveFolder(null);
    setDriveFolderFiles([]);
    setDriveDossierJsonFile(null);
    setConfirmDriveAction(null);
    setSearchQuery("");
    setFilterCategory("alle");
  }, [dossier.id]);

  useEffect(() => {
    if (isOpen && autoOpenDriveSourcePicker) {
      setDriveAutoPromptHighlight(true);
      setTimeout(() => {
        drivePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);

      const hasLocalDocs =
        Boolean(dossier.beroepsprofiel?.uploadedProfileDoc) ||
        (dossier.aanvullendeDocumenten || []).length > 0;

      if (isGoogleConnected()) {
        // Only auto-import when the dossier has no local source docs yet; otherwise just inspect folder without re-marking dirty
        refreshCurriculumDriveFiles(!hasLocalDocs || !dossier.brondocumentenDriveFolderId);
      } else if (!hasLocalDocs) {
        setDriveStatusBanner({
          type: "info",
          text: `Geen Google Drive-koppeling actief voor "${hasValidOpleiding ? profile.opleiding : "Nieuwe opleiding"}". Herstel eerst de koppeling met Google Drive om de projectmap in "${ROOT_PROJECTS_FOLDER_NAME}" te openen en de bestanden in te lezen.`,
        });
      }
      setAutoOpenDriveSourcePicker(false);
    }
  }, [isOpen, autoOpenDriveSourcePicker, dossier.id]);

  useEffect(() => {
    setOpleidingDraft(isValidOpleidingName(profile.opleiding) ? profile.opleiding : "");
  }, [profile.opleiding]);

  if (!isOpen) return null;

  const handleSaveOpleidingNaam = () => {
    const trimmed = opleidingDraft.trim();
    if (!isValidOpleidingName(trimmed)) {
      setDriveStatusBanner({
        type: "error",
        text: `Geef eerst een geldige opleidingsnaam op (minimaal 2 tekens). Deze naam wordt uw projectmap binnen "${ROOT_PROJECTS_FOLDER_NAME}" op Google Drive.`,
      });
      return;
    }
    updateBeroepsprofiel({ opleiding: trimmed, titel: trimmed });
    setDriveStatusBanner({
      type: "success",
      text: `Opleidingsnaam vastgelegd op "${trimmed}". Alle bronbestanden, JSON's en geëxporteerde documenten komen in "${ROOT_PROJECTS_FOLDER_NAME} / ${trimmed}".`,
    });
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isBinary =
          file.name.toLowerCase().endsWith(".pdf") ||
          file.name.toLowerCase().endsWith(".docx") ||
          file.type.includes("pdf") ||
          file.type.includes("word") ||
          file.type.includes("officedocument");

        let base64: string | undefined = undefined;
        let text: string | undefined = undefined;
        const detectedMime =
          file.type ||
          (file.name.toLowerCase().endsWith(".pdf")
            ? "application/pdf"
            : file.name.toLowerCase().endsWith(".docx")
            ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : "text/plain");

        if (isBinary) {
          const buffer = await file.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          let binary = "";
          for (let j = 0; j < bytes.byteLength; j++) {
            binary += String.fromCharCode(bytes[j]);
          }
          base64 = btoa(binary);
        } else {
          text = await file.text();
        }

        let cleanContent = text || "";
        let pageCount: number | undefined = undefined;

        if (base64) {
          try {
            const extRes = await fetch("/api/extract-document-text", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                fileBase64: base64,
                fileName: file.name,
                mimeType: detectedMime,
              }),
            });
            if (extRes.ok) {
              const extData = await extRes.json();
              cleanContent = extData.text || "";
              pageCount = extData.pageCount;
            }
          } catch (e) {
            console.warn("PDF extract error", e);
          }
        }

        const initialDuiding =
          uploadDuiding.trim() ||
          `Kaderdocument '${file.name}' ingedeeld onder ${uploadCategory}. Dient als inhoudelijke basis voor het curriculum.`;

        addAanvullendDocument({
          name: file.name,
          category: uploadCategory,
          size: file.size,
          content: cleanContent,
          pageCount,
          duiding: initialDuiding,
          instellingOfBron: uploadInstelling.trim() || undefined,
          status:
            uploadCategory.includes("LOP") || uploadCategory.includes("NVAO")
              ? "primair"
              : "richtinggevend",
          mimeType: detectedMime,
          rawData: {
            base64,
            mimeType: detectedMime,
            text: cleanContent,
          },
        });
      }

      showNotification(
        `${files.length} document(en) toegevoegd! Klik op 'Visie & Missie opnieuw genereren' om deze direct te verwerken, of sla op in Google Drive.`,
        "success"
      );
      setUploadDuiding("");
      setUploadInstelling("");
    } catch (err: any) {
      showNotification(`Fout bij uploaden document: ${err?.message || err}`, "error");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // AI Duidingsanalyse voor één specifiek document
  const handleAIBeslisDuiding = async (doc: UploadedDocumentItem) => {
    setDuidingLoadingId(doc.id);
    try {
      showNotification(`AI analyseert inhoud van "${doc.name}"...`, "info");
      const res = await duidDocumentWithAI({
        documentName: doc.name,
        category: doc.category,
        documentText: doc.content || "",
        opleidingTitle: profile.opleiding || profile.titel,
      });

      if (res.duiding) {
        updateAanvullendDocument(doc.id, {
          duiding: res.duiding,
          status: res.status || doc.status,
        });
        showNotification(`Duiding voor "${doc.name}" bijgewerkt!`, "success");
      }
    } catch (err: any) {
      showNotification(`Fout bij duiding: ${err?.message || err}`, "error");
    } finally {
      setDuidingLoadingId(null);
    }
  };

  // Visie & Missie opnieuw genereren o.b.v. alle bronnen + duidingen
  const handleRegenerateVms = async () => {
    await regenerateVisieMissieFromSources();
  };

  // Google Drive Sign-In
  const handleGoogleSignIn = async () => {
    setIsDriveAuthLoading(true);
    setDriveStatusBanner(null);
    setShowAltDriveAuth(false);
    try {
      const res = await googleSignIn();
      if (res) {
        setDriveConnected(true);
        setConnectedUser(res.user);
        setDriveStatusBanner({
          type: "success",
          text: `Verbonden met Google Drive als ${res.user.displayName || res.user.email}. Projectmap en bestanden worden ingelezen...`,
        });
        await refreshCurriculumDriveFiles(true);
      }
    } catch (err: any) {
      setDriveStatusBanner({
        type: "error",
        text: formatGoogleAuthError(err),
      });
      setShowAltDriveAuth(true);
    } finally {
      setIsDriveAuthLoading(false);
    }
  };

  const handleAltGoogleSignIn = async () => {
    setIsDriveAuthLoading(true);
    setDriveStatusBanner(null);
    try {
      const res = await googleSignInViaGis();
      if (res) {
        setDriveConnected(true);
        setConnectedUser(res.user);
        setShowAltDriveAuth(false);
        setDriveStatusBanner({
          type: "success",
          text: `Verbonden met Google Drive als ${res.user.displayName || res.user.email}. Projectmap en bestanden worden ingelezen...`,
        });
        await refreshCurriculumDriveFiles(true);
      }
    } catch (err: any) {
      setDriveStatusBanner({
        type: "error",
        text: formatGoogleAuthError(err),
      });
    } finally {
      setIsDriveAuthLoading(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    setIsDriveAuthLoading(true);
    setDriveStatusBanner(null);
    try {
      const res = await switchGoogleAccount();
      setDriveConnected(true);
      setConnectedUser(res.user);
      setMatchedDriveFolder(null);
      setDriveFolderFiles([]);
      setDriveProjectFolders([]);
      setDriveStatusBanner({
        type: "success",
        text: `Gewisseld naar Google-account ${res.user.email || res.user.displayName}.`,
      });
      await refreshCurriculumDriveFiles(false);
    } catch (err: any) {
      setDriveStatusBanner({
        type: "error",
        text: formatGoogleAuthError(err),
      });
    } finally {
      setIsDriveAuthLoading(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logout();
    setDriveConnected(false);
    setConnectedUser(null);
    setMatchedDriveFolder(null);
    setDriveFolderFiles([]);
    setDriveProjectFolders([]);
    setDriveStatusBanner({
      type: "info",
      text: "U bent afgemeld van Google Drive. Log in met een ander Google-account om verder te werken.",
    });
  };

  const handleAttachDriveLink = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const id = extractDriveFolderId(driveLinkInput);
    if (!id) {
      setDriveStatusBanner({
        type: "error",
        text: "Plak een geldige Google Drive maplink (bijv. https://drive.google.com/drive/folders/...) of map-ID.",
      });
      return;
    }
    const url = buildDriveFolderUrl(id);
    syncDriveMetadata({
      folderId: id,
      folderName: hasValidOpleiding ? profile.opleiding : "Gekoppelde Google Drive Map",
      folderUrl: url,
      sharedViaLink: true,
    });
    setSharedFolderLink(url);
    setDriveLinkInput("");
    setDriveStatusBanner({
      type: "success",
      text: "Google Drive maplink is gekoppeld en nu zichtbaar voor alle gebruikers in de applicatie.",
    });
  };

  // Sync all source files to Google Drive (gated by user confirmation modal)
  const triggerSyncToDrive = () => {
    if (!isGoogleConnected()) {
      setDriveConnected(false);
      setShowAltDriveAuth(true);
      setDriveStatusBanner({
        type: "error",
        text: "Uw Google Drive-sessie is verlopen of niet gekoppeld. Klik op 'Koppeling Herstellen met Google' om opnieuw in te loggen.",
      });
      return;
    }
    if (!hasValidOpleiding) {
      setDriveStatusBanner({
        type: "error",
        text: "Geef eerst hierboven de naam van de opleiding op voordat u bestanden opslaat in Google Drive.",
      });
      return;
    }

    setConfirmDriveAction({
      title: "Brondocumenten opslaan in Google Drive",
      description: `Alle ${totalCount} brondocument(en) en duidingen worden opgeslagen in "${ROOT_PROJECTS_FOLDER_NAME} / ${profile.opleiding}" op uw Google Drive (${connectedUser?.email || "huidig Google-account"}).`,
      confirmLabel: "Opslaan in Google Drive",
      showShareOptions: true,
      onConfirm: async (shareOpts) => {
        setConfirmDriveAction(null);
        if (!isGoogleConnected()) {
          setDriveConnected(false);
          setShowAltDriveAuth(true);
          setDriveStatusBanner({
            type: "error",
            text: "Uw Google Drive-sessie is verlopen. Log eerst opnieuw in met Google.",
          });
          return;
        }
        setIsDriveSyncing(true);
        setDriveStatusBanner(null);
        try {
          const result = await syncAllBrondocumentenToDrive(dossier, getRawSourceFilesMap(), {
            autoShare: shareOpts ? shareOpts.autoShare : autoShareOnSave,
            shareRole: shareOpts ? shareOpts.shareRole : autoShareRole,
          });
          setMatchedDriveFolder(result.folder);
          syncDriveMetadata({
            folderId: result.folder.id,
            folderName: result.folder.name,
            folderUrl: result.folder.webViewLink || buildDriveFolderUrl(result.folder.id),
            rootFolderId: result.folder.rootFolderId,
            rootFolderUrl: result.folder.rootFolderUrl,
            ownerEmail: result.folder.ownerEmail || connectedUser?.email || undefined,
            sharedViaLink: result.folder.sharedViaLink,
            shareRole: result.folder.shareRole,
            updatedProfileDoc: result.updatedProfileDoc,
            updatedAanvullendeDocs: result.updatedAanvullendeDocs,
          });
          setSharedFolderLink(result.folder.webViewLink || buildDriveFolderUrl(result.folder.id));
          setDriveStatusBanner({
            type: result.folder.shareWarning ? "info" : "success",
            text: result.folder.shareWarning
              ? `${result.syncedCount} bronbestand(en) opgeslagen en maplink gekoppeld aan de app. (${result.folder.shareWarning})`
              : `${result.syncedCount} bronbestand(en) opgeslagen en Google Drive map direct beschikbaar gesteld via link in de applicatie!`,
          });
          showNotification(
            `${result.syncedCount} brondocument(en) succesvol opgeslagen in Google Drive.`,
            "success"
          );
        } catch (err: any) {
          if (isGoogleSessionError(err)) {
            setDriveConnected(false);
            setShowAltDriveAuth(true);
          }
          setDriveStatusBanner({
            type: "error",
            text: err?.message || "Opslaan in Google Drive is mislukt.",
          });
        } finally {
          setIsDriveSyncing(false);
        }
      },
    });
  };

  // List Drive project folders for cross-location import
  const handleOpenDriveImportPicker = async () => {
    if (!isGoogleConnected()) {
      setDriveConnected(false);
      setShowAltDriveAuth(true);
      setDriveStatusBanner({
        type: "error",
        text: "Uw Google Drive-sessie is verlopen of niet gekoppeld. Log opnieuw in met Google.",
      });
      return;
    }
    setIsDriveImporting(true);
    setDriveStatusBanner(null);
    try {
      const folders = await listDriveProjectFolders();
      setDriveProjectFolders(folders);
      setShowDriveFolderPicker(true);
      if (folders.length === 0) {
        setDriveStatusBanner({
          type: "info",
          text: "Geen opleidingsmappen gevonden in uw Google Drive.",
        });
      }
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setDriveConnected(false);
        setShowAltDriveAuth(true);
      }
      setDriveStatusBanner({
        type: "error",
        text: err?.message || "Kon Google Drive mappen niet ophalen.",
      });
    } finally {
      setIsDriveImporting(false);
    }
  };

  const handleImportFromFolder = async (folder: GoogleDriveFolder) => {
    setIsDriveImporting(true);
    setDriveStatusBanner(null);
    try {
      const result = await importBrondocumentenFromDrive(folder.id);
      importDriveSourceDocs({
        folderId: result.folder?.id || folder.id,
        folderName: result.folder?.name || folder.name,
        folderUrl: result.folder?.webViewLink || folder.webViewLink || buildDriveFolderUrl(folder.id),
        rootFolderId: result.folder?.rootFolderId || folder.rootFolderId,
        rootFolderUrl: result.folder?.rootFolderUrl || folder.rootFolderUrl,
        ownerEmail: result.folder?.ownerEmail || connectedUser?.email || undefined,
        sharedViaLink: result.folder?.sharedViaLink ?? folder.sharedViaLink ?? true,
        aanvullendeDocumenten: result.aanvullendeDocumenten,
      });
      setShowDriveFolderPicker(false);
      setDriveStatusBanner({
        type: "success",
        text: `${result.aanvullendeDocumenten.length} brondocument(en) opgehaald uit "${folder.name}".`,
      });
      showNotification(
        `${result.aanvullendeDocumenten.length} brondocument(en) opgehaald uit Google Drive.`,
        "success"
      );
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setDriveConnected(false);
        setShowAltDriveAuth(true);
      }
      setDriveStatusBanner({
        type: "error",
        text: err?.message || "Fout bij ophalen uit Google Drive.",
      });
    } finally {
      setIsDriveImporting(false);
    }
  };

  // Share Drive opleiding folder with team (gated by explicit confirmation)
  const triggerShareFolder = () => {
    if (!isGoogleConnected()) {
      setDriveConnected(false);
      setShowAltDriveAuth(true);
      setDriveStatusBanner({
        type: "error",
        text: "Uw Google Drive-sessie is verlopen of niet gekoppeld. Log opnieuw in met Google.",
      });
      return;
    }
    if (!hasValidOpleiding) {
      setDriveStatusBanner({
        type: "error",
        text: `Geef eerst de naam van de opleiding op om de projectmap binnen "${ROOT_PROJECTS_FOLDER_NAME}" aan te maken.`,
      });
      return;
    }

    setConfirmDriveAction({
      title: "Deellink voor team activeren (Google Drive)",
      description:
        `Maak de projectmap "${ROOT_PROJECTS_FOLDER_NAME} / ${profile.opleiding}" in uw Google Drive beschikbaar via een deellink zodat alle gebruikers de map en bestanden in de applicatie kunnen openen.`,
      confirmLabel: "Deellink Activeren",
      showShareOptions: true,
      onConfirm: async (shareOpts) => {
        setConfirmDriveAction(null);
        setIsSharingDrive(true);
        setDriveStatusBanner(null);
        try {
          const targetFolder =
            matchedDriveFolder || (await getOrCreateProjectFolder(dossier, { autoShare: false }));
          setMatchedDriveFolder(targetFolder);
          const role = shareOpts?.shareRole || autoShareRole || "reader";
          const shareRes = await shareDriveFolderWithTeam(targetFolder.id, role);
          setSharedFolderLink(shareRes.webViewLink);
          syncDriveMetadata({
            folderId: targetFolder.id,
            folderName: targetFolder.name,
            folderUrl: shareRes.webViewLink,
            rootFolderId: targetFolder.rootFolderId,
            rootFolderUrl: targetFolder.rootFolderUrl,
            ownerEmail: connectedUser?.email || undefined,
            sharedViaLink: shareRes.sharedViaLink,
            shareRole: role,
          });
          setDriveStatusBanner({
            type: shareRes.shareWarning ? "info" : "success",
            text:
              shareRes.shareWarning ||
              "Deellink geactiveerd en vastgelegd in de applicatie! Collega's kunnen deze map nu direct openen.",
          });
        } catch (err: any) {
          if (isGoogleSessionError(err)) {
            setDriveConnected(false);
            setShowAltDriveAuth(true);
          }
          setDriveStatusBanner({
            type: "error",
            text: err?.message || "Kon deellink niet activeren.",
          });
        } finally {
          setIsSharingDrive(false);
        }
      },
    });
  };

  const handleCopyShareLink = () => {
    if (!sharedFolderLink) return;
    navigator.clipboard.writeText(sharedFolderLink);
    setCopiedShareLink(true);
    setTimeout(() => setCopiedShareLink(false), 2000);
  };

  const handleStartEdit = (doc: UploadedDocumentItem) => {
    setEditingDocId(doc.id);
    setEditCategory(doc.category);
    setEditDuiding(doc.duiding || "");
    setEditStatus(doc.status || "richtinggevend");
  };

  const handleSaveEdit = (id: string) => {
    updateAanvullendDocument(id, {
      category: editCategory,
      duiding: editDuiding.trim(),
      status: editStatus,
    });
    setEditingDocId(null);
    showNotification(
      "Documentduiding bijgewerkt! Gebruik desgewenst 'Visie & Missie opnieuw genereren'.",
      "success"
    );
  };

  const filteredDocs = docs.filter((d) => {
    const matchCat = filterCategory === "alle" || d.category === filterCategory;
    const matchSearch =
      searchQuery.trim() === "" ||
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.duiding && d.duiding.toLowerCase().includes(searchQuery.toLowerCase())) ||
      d.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div
      id="modal-brondocumenten-manager"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-900/80 backdrop-blur-xs overflow-y-auto"
    >
      <div className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl border border-stone-200 flex flex-col max-h-[92vh] overflow-hidden my-auto">
        {/* Header */}
        <div className="p-5 bg-stone-900 text-white flex flex-wrap items-center justify-between gap-4 border-b border-stone-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-semibold flex flex-wrap items-center gap-2">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Brondocumenten Beheer, Duiding &amp; Google Drive</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 font-sans text-[10px]">
                  Curriculum: {hasValidOpleiding ? profile.opleiding : "Nieuwe opleiding"}
                </span>
              </div>
              <h2 className="text-lg font-bold text-white">
                Kader- en Beleidsdocumenten Inlezen, Duiden &amp; Opslaan in Drive
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-brondocs-regenerate-vms"
              type="button"
              disabled={isRegeneratingVms || totalCount === 0}
              onClick={handleRegenerateVms}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] disabled:opacity-50 text-white text-xs font-bold transition shadow-xs cursor-pointer"
              title="Genereer Visie (4-luik), Missie, Strategie en Kadersamenhang opnieuw op basis van alle bronnen en duidingen"
            >
              {isRegeneratingVms ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Visie &amp; Missie genereren...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Visie &amp; Missie Opnieuw Genereren ({totalCount})</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition cursor-pointer"
              title="Sluiten"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Subheader info & Category Summary badges */}
        <div className="p-4 bg-stone-50 border-b border-stone-200 text-xs flex flex-wrap items-center justify-between gap-3">
          <p className="text-stone-600 max-w-2xl leading-relaxed">
            Upload documenten (LOP, NVAO, strategische agenda, toets- &amp; AI-visie, OER), voeg{" "}
            <strong>duiding</strong> toe en sla ze direct op in <strong>Google Drive</strong> zodat
            collega&apos;s vanaf elke locatie over dezelfde bronbestanden beschikken.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-stone-700 text-[11px]">
              Totaal: <strong>{totalCount}</strong> document(en)
            </span>
            <span className="text-stone-300">•</span>
            <span className="text-[11px] text-emerald-700 font-bold">
              {docs.filter((d) => d.driveFileId).length + (profile.uploadedProfileDoc?.driveFileId ? 1 : 0)}{" "}
              in Google Drive
            </span>
          </div>
        </div>

        {/* Body (scrollable) */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
          {/* Dirty banner when sources changed after last Visie/Missie generation */}
          {dossier.brondocumentenGewijzigdNaVms && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-950 block">
                    Brondocumenten of duidingen zijn gewijzigd
                  </strong>
                  <span className="text-amber-900 text-[11px]">
                    Genereer de Visie (4-luik), Missie en Kadersamenhang opnieuw om de nieuwe broninformatie te verwerken.
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={isRegeneratingVms}
                onClick={handleRegenerateVms}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white font-bold text-xs shadow-2xs transition cursor-pointer disabled:opacity-50"
              >
                {isRegeneratingVms ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                <span>Nu Opnieuw Genereren</span>
              </button>
            </div>
          )}

          {/* GOOGLE DRIVE OPSLAG & DELEN PANEL */}
          <div
            ref={drivePanelRef}
            className={`p-4 rounded-xl border space-y-3 transition-all ${
              driveAutoPromptHighlight
                ? "border-indigo-400 bg-indigo-50/70 ring-2 ring-indigo-300"
                : "border-indigo-200 bg-indigo-50/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-stone-900">
                      Google Drive Bronbestanden, Opslag &amp; Teamdeling
                    </span>
                    {driveConnected ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Verbonden ({connectedUser?.email || connectedUser?.displayName || "Google"})
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-200 text-stone-700">
                        Niet gekoppeld
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-600">
                    Projectmap:{" "}
                    <code className="font-mono text-[10px] bg-white px-1.5 py-0.5 rounded border border-indigo-100">
                      {hasValidOpleiding
                        ? `${ROOT_PROJECTS_FOLDER_NAME} / ${profile.opleiding}`
                        : `${ROOT_PROJECTS_FOLDER_NAME} / (Eerst opleidingsnaam opgeven)`}
                    </code>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!driveConnected ? (
                  <>
                    <button
                      id="btn-brondocs-google-signin"
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={isDriveAuthLoading}
                      className="inline-flex items-center gap-2.5 h-9 px-4 rounded-full bg-white text-[#1F1F1F] border border-[#747775] hover:bg-stone-50 font-semibold text-xs shadow-2xs transition cursor-pointer disabled:opacity-50"
                    >
                      {isDriveAuthLoading ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                      ) : (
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
                      )}
                      <span>Eigen Google-account Koppelen</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAltGoogleSignIn}
                      disabled={isDriveAuthLoading}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-300 font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                      title="Directe Google-account keuze zonder popup-blokkade"
                    >
                      <span>Directe Google-login</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      id="btn-brondocs-save-drive"
                      type="button"
                      disabled={isDriveSyncing || totalCount === 0 || !hasValidOpleiding}
                      onClick={triggerSyncToDrive}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs shadow-2xs transition cursor-pointer"
                    >
                      {isDriveSyncing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Opslaan in Google Drive</span>
                    </button>

                    <button
                      id="btn-brondocs-import-drive"
                      type="button"
                      disabled={isDriveImporting}
                      onClick={handleOpenDriveImportPicker}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-stone-100 border border-stone-300 text-stone-800 font-bold text-xs transition cursor-pointer disabled:opacity-50"
                    >
                      {isDriveImporting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5 text-indigo-600" />
                      )}
                      <span>Ophalen uit Drive</span>
                    </button>

                    <button
                      id="btn-brondocs-share-drive"
                      type="button"
                      disabled={isSharingDrive || !hasValidOpleiding}
                      onClick={triggerShareFolder}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs transition cursor-pointer"
                    >
                      {isSharingDrive ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                      <span>Deellink Team</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSwitchGoogleAccount}
                      disabled={isDriveAuthLoading}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-stone-100 border border-stone-300 text-stone-800 font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                      title="Wissel naar een ander Google-account"
                    >
                      <Users className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Ander account</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGoogleLogout}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 hover:text-rose-700 border border-stone-300 text-stone-700 font-semibold text-xs transition cursor-pointer"
                      title="Afmelden van Google Drive"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Afmelden</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {!hasValidOpleiding && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 space-y-2">
                <p className="text-[11px] font-bold text-amber-950">
                  Geef eerst de naam van de opleiding aan (wordt uw projectmap in &ldquo;{ROOT_PROJECTS_FOLDER_NAME}&rdquo;):
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="input-brondocs-opleidingsnaam"
                    type="text"
                    value={opleidingDraft}
                    onChange={(e) => setOpleidingDraft(e.target.value)}
                    placeholder="bijv. HBO Technische Bedrijfskunde"
                    className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <button
                    id="btn-brondocs-save-opleidingsnaam"
                    type="button"
                    onClick={handleSaveOpleidingNaam}
                    className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs cursor-pointer"
                  >
                    Opleidingsnaam Vastleggen
                  </button>
                </div>
              </div>
            )}

            {driveStatusBanner && (
              <div
                className={`p-2.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  driveStatusBanner.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : driveStatusBanner.type === "error"
                    ? "bg-rose-50 border-rose-200 text-rose-900"
                    : "bg-blue-50 border-blue-200 text-blue-900"
                }`}
              >
                <div className="flex items-start gap-2">
                  {driveStatusBanner.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{driveStatusBanner.text}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {driveStatusBanner.type === "error" && !driveConnected && (
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={isDriveAuthLoading}
                      className="px-2.5 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Opnieuw inloggen
                    </button>
                  )}
                  {driveStatusBanner.type === "error" && showAltDriveAuth && !driveConnected && (
                    <button
                      type="button"
                      onClick={handleAltGoogleSignIn}
                      disabled={isDriveAuthLoading}
                      className="px-2.5 py-1 rounded-md bg-white border border-rose-300 text-rose-900 hover:bg-rose-100 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Alternatieve login
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDriveStatusBanner(null)}
                    className="text-[11px] underline"
                  >
                    Sluiten
                  </button>
                </div>
              </div>
            )}

            {/* Gekoppelde Google Drive Mappen beschikbaar via link + handmatig koppelen */}
            {((dossier.driveFolders && dossier.driveFolders.length > 0) || sharedFolderLink) && (
              <div className="p-2.5 bg-white rounded-lg border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                  <span>Beschikbare Google Drive Mappen (via link)</span>
                  <span>
                    {(dossier.driveFolders?.length || 0) > 0
                      ? `${dossier.driveFolders?.length} map(pen)`
                      : "1 map"}
                  </span>
                </div>
                {(dossier.driveFolders && dossier.driveFolders.length > 0
                  ? dossier.driveFolders
                  : [
                      {
                        folderId: dossier.brondocumentenDriveFolderId || "default",
                        folderName: profile.opleiding || "Projectmap",
                        folderUrl: sharedFolderLink!,
                        ownerEmail: undefined,
                        sharedViaLink: dossier.driveFolderSharedViaLink,
                        updatedAt: dossier.updatedAt,
                      },
                    ]
                ).map((lf) => (
                  <div
                    key={lf.folderId}
                    className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-100 first:border-t-0 first:pt-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ExternalLink className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <a
                          href={lf.folderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-indigo-800 hover:underline truncate"
                        >
                          {lf.folderName}
                          {lf.ownerEmail ? ` (${lf.ownerEmail})` : ""}
                        </a>
                        {lf.sharedViaLink && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            Deelbaar via link
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(lf.folderUrl).catch(() => {});
                          setCopiedFolderId(lf.folderId);
                          setCopiedShareLink(true);
                          setTimeout(() => {
                            setCopiedFolderId(null);
                            setCopiedShareLink(false);
                          }, 2000);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold text-[11px] border border-indigo-200 cursor-pointer"
                      >
                        {copiedFolderId === lf.folderId || copiedShareLink ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Gekopieerd</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Kopieer Link</span>
                          </>
                        )}
                      </button>
                      <a
                        href={lf.folderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px]"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Openen</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAttachDriveLink} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={driveLinkInput}
                  onChange={(e) => setDriveLinkInput(e.target.value)}
                  placeholder="Plak een Google Drive maplink om beschikbaar te stellen in deze applicatie..."
                  className="w-full pl-8 pr-3 py-1.5 text-[11px] rounded-lg border border-indigo-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                type="submit"
                disabled={!driveLinkInput.trim()}
                className="px-3 py-1.5 text-[11px] font-bold rounded-lg bg-stone-800 hover:bg-stone-900 disabled:opacity-40 text-white cursor-pointer shrink-0"
              >
                Koppel Maplink
              </button>
            </form>

            {/* Live preview of matched Google Drive folder & source files for quick opening */}
            {driveConnected && isLoadingDrivePreview && (
              <div className="p-3 bg-white rounded-lg border border-indigo-200 flex items-center gap-2 text-xs text-indigo-800">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                <span>Google Drive map en bronbestanden voor &ldquo;{profile.opleiding}&rdquo; openen...</span>
              </div>
            )}

            {driveConnected && !isLoadingDrivePreview && matchedDriveFolder && (
              <div className="p-3 bg-white rounded-lg border border-indigo-300 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-bold text-stone-900">
                      Google Drive map: {matchedDriveFolder.name} ({driveFolderFiles.length} bestanden)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {matchedDriveFolder.webViewLink && (
                      <a
                        href={matchedDriveFolder.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] transition"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open Map in Google Drive</span>
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={isDriveImporting}
                      onClick={() => handleImportFromFolder(matchedDriveFolder)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3 h-3" />
                      <span>Bronbestanden Opnieuw Inlezen</span>
                    </button>
                    {driveDossierJsonFile && (
                      <button
                        type="button"
                        disabled={isDriveImporting}
                        onClick={() => handleLoadDossierJsonFromDrive(driveDossierJsonFile)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-stone-900 hover:bg-stone-800 text-white font-bold text-[11px] transition cursor-pointer disabled:opacity-50"
                        title={`Lees ${driveDossierJsonFile.name} in dit curriculum`}
                      >
                        <Download className="w-3 h-3 text-emerald-400" />
                        <span>Dossier JSON Inlezen</span>
                      </button>
                    )}
                  </div>
                </div>

                {driveFolderFiles.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pt-1 border-t border-stone-100">
                    {driveFolderFiles.map((file) => (
                      <a
                        key={file.id}
                        href={file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg border border-stone-200 hover:border-indigo-400 hover:bg-indigo-50/40 flex items-center justify-between gap-2 text-[11px] transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span className="font-semibold text-stone-800 truncate">{file.name}</span>
                        </div>
                        <span className="text-indigo-700 font-bold inline-flex items-center gap-1 shrink-0">
                          Open <ExternalLink className="w-3 h-3" />
                        </span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-stone-500">
                    Deze Google Drive-map bestaat al, maar bevat nog geen bestanden. Upload hieronder bronbestanden of haal uit een andere map op.
                  </p>
                )}
              </div>
            )}

            {/* Picker for choosing which Drive project folder to restore source files from */}
            {showDriveFolderPicker && driveProjectFolders.length > 0 && (
              <div className="p-3 bg-white rounded-lg border border-indigo-300 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900">
                    Kies een Google Drive projectmap om bronbestanden te openen:
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDriveFolderPicker(false)}
                    className="text-stone-400 hover:text-stone-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                  {driveProjectFolders.map((folder) => (
                    <div
                      key={folder.id}
                      className="p-2 rounded-lg border border-stone-200 hover:border-indigo-400 hover:bg-indigo-50/30 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        disabled={isDriveImporting}
                        onClick={() => handleImportFromFolder(folder)}
                        className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-semibold text-stone-800 truncate">{folder.name}</span>
                        <span className="text-[11px] font-bold text-indigo-700 shrink-0">
                          Ophalen &rarr;
                        </span>
                      </button>
                      {folder.webViewLink && (
                        <a
                          href={folder.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 text-stone-500 hover:text-indigo-700 shrink-0"
                          title="Open map in Google Drive"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* UPLOAD & DUIDINGSFORMULIER */}
          <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50/30 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-stone-900 uppercase tracking-wide flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-emerald-600" />
                <span>Nieuw Kaderdocument Uploaden &amp; Duiden</span>
              </span>
              <span className="text-[10px] text-stone-500">Ondersteunt PDF, DOCX, TXT, MD</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-1">
                  1. Kies Kadercategorie:
                </label>
                <select
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value as any)}
                  className="w-full p-2 rounded-lg border border-stone-300 bg-white text-stone-800 text-xs focus:ring-2 focus:ring-emerald-500"
                >
                  <optgroup label="Landelijke kaders">
                    <option value="Landelijk Opleidingsprofiel (LOP)">Landelijk Opleidingsprofiel (LOP)</option>
                    <option value="NVAO Accreditatiekader">NVAO Accreditatiekader (Standaard 1-4)</option>
                  </optgroup>
                  <optgroup label="Instellingskaders">
                    <option value="Instellingsagenda & Strategie">Strategische Agenda / Instellingsvisie</option>
                    <option value="Visie op Onderwijs">Visie op Onderwijs / Didactiek</option>
                    <option value="Visie op Toetsing & AI">Visie op Toetsing &amp; AI-inzet</option>
                  </optgroup>
                  <optgroup label="Opleidingskaders">
                    <option value="Opleidingskader & OER">Opleidingskader / OER</option>
                    <option value="Overig">Overig document / Werkveldonderzoek</option>
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-1">
                  2. Instelling / Bron (optioneel):
                </label>
                <input
                  type="text"
                  value={uploadInstelling}
                  onChange={(e) => setUploadInstelling(e.target.value)}
                  placeholder="bijv. Vereniging Hogescholen, Saxion..."
                  className="w-full p-2 rounded-lg border border-stone-300 bg-white text-stone-800 text-xs focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex flex-col justify-end">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.json,.md"
                  onChange={(e) => handleFileUpload(e.target.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full p-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Bestand(en) inlezen...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 text-emerald-400" />
                      <span>Selecteer &amp; Upload Bestand(en)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold text-stone-700 mb-1">
                  3. Inhoudelijke Duiding / Toelichting (optioneel, kan ook achteraf met AI worden gegenereerd):
                </label>
                <input
                  type="text"
                  value={uploadDuiding}
                  onChange={(e) => setUploadDuiding(e.target.value)}
                  placeholder="bijv. Landelijke eindkwalificaties voor de startbekwame bachelor..."
                  className="w-full p-2 rounded-lg border border-stone-300 bg-white text-stone-800 text-xs focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Primair Opleidingsprofiel Card (indien geüpload in Stap 1) */}
          {profile.uploadedProfileDoc && (
            <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50/50 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="font-bold text-stone-900 truncate">
                    {profile.uploadedProfileDoc.name}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                    Primair LOP-document
                  </span>
                  {profile.uploadedProfileDoc.driveWebViewLink && (
                    <a
                      href={profile.uploadedProfileDoc.driveWebViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50"
                    >
                      <Cloud className="w-3 h-3" />
                      <span>In Drive</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
                <span className="text-[10px] text-stone-500">
                  {profile.uploadedProfileDoc.size
                    ? `${(profile.uploadedProfileDoc.size / 1024).toFixed(1)} KB`
                    : ""}
                </span>
              </div>
            </div>
          )}

          {/* FILTER & ZOEK BALK */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 flex-1 max-w-sm">
              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Zoek in documentnaam of duiding..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs bg-white focus:ring-1 focus:ring-stone-900"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-stone-500" />
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="p-1.5 rounded-lg border border-stone-300 text-xs bg-white text-stone-700"
              >
                <option value="alle">Alle categorieën ({docs.length})</option>
                <option value="Landelijk Opleidingsprofiel (LOP)">Landelijk Opleidingsprofiel (LOP)</option>
                <option value="NVAO Accreditatiekader">NVAO Accreditatiekader</option>
                <option value="Instellingsagenda & Strategie">Instellingsagenda &amp; Strategie</option>
                <option value="Visie op Onderwijs">Visie op Onderwijs</option>
                <option value="Visie op Toetsing & AI">Visie op Toetsing &amp; AI</option>
                <option value="Opleidingskader & OER">Opleidingskader &amp; OER</option>
                <option value="Overig">Overig</option>
              </select>
            </div>
          </div>

          {/* DOCUMENTEN OVERZICHT & DUIDINGSLIJST */}
          <div className="space-y-3">
            {filteredDocs.length === 0 ? (
              <div className="p-8 text-center text-stone-400 bg-stone-50 rounded-2xl border-2 border-dashed border-stone-200 space-y-2">
                <FileText className="w-8 h-8 mx-auto text-stone-300" />
                <p className="font-semibold text-stone-600 text-xs">
                  {docs.length === 0
                    ? "Nog geen aanvullende kader- en beleidsdocumenten geüpload."
                    : "Geen documenten gevonden die aan de zoekfilters voldoen."}
                </p>
                <p className="text-[11px] text-stone-400">
                  Upload hierboven je Landelijk Opleidingsprofiel, NVAO-kaders of instellingsvisies.
                </p>
              </div>
            ) : (
              filteredDocs.map((doc, docIdx) => {
                const color = CATEGORY_COLORS[doc.category] || CATEGORY_COLORS["Overig"];
                const isEditingThis = editingDocId === doc.id;
                const isDuidingLoading = duidingLoadingId === doc.id;

                return (
                  <div
                    key={`${doc.id || "doc"}::${docIdx}`}
                    className="p-4 rounded-xl border border-stone-200 bg-white hover:border-stone-300 shadow-2xs space-y-3 transition"
                  >
                    {/* Top Row: Title, Category Badge, Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-xl">
                        <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-bold text-stone-900 text-xs truncate">
                          {doc.name}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${color.bg} ${color.text} ${color.border} shrink-0`}
                        >
                          {doc.category}
                        </span>
                        {doc.driveWebViewLink && (
                          <a
                            href={doc.driveWebViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 shrink-0"
                            title="Open bestand in Google Drive"
                          >
                            <Cloud className="w-3 h-3" />
                            <span>Drive</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isDuidingLoading}
                          onClick={() => handleAIBeslisDuiding(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition cursor-pointer disabled:opacity-50"
                          title="Laat AI een treffende duiding en relevantie voor het curriculum formuleren"
                        >
                          {isDuidingLoading ? (
                            <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                          ) : (
                            <Sparkles className="w-3 h-3 text-emerald-600" />
                          )}
                          <span>AI Duiden</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-stone-50 hover:bg-stone-100 text-stone-700 border border-stone-200 transition cursor-pointer"
                          title="Bekijk de geëxtraheerde tekstlaag"
                        >
                          <Eye className="w-3 h-3 text-stone-500" />
                          <span>Inzien</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => (isEditingThis ? setEditingDocId(null) : handleStartEdit(doc))}
                          className="p-1.5 text-stone-500 hover:text-stone-800 hover:bg-stone-100 rounded-lg transition cursor-pointer"
                          title="Duiding & Categorie bewerken"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDoc(doc)}
                          className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Document verwijderen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditingThis ? (
                      <div className="p-3 bg-stone-50 rounded-lg border border-stone-300 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          <div>
                            <label className="font-bold text-stone-700 block mb-0.5 text-[11px]">
                              Categorie wijzigen:
                            </label>
                            <select
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value as any)}
                              className="w-full p-1.5 rounded border border-stone-300 bg-white text-xs"
                            >
                              <option value="Landelijk Opleidingsprofiel (LOP)">Landelijk Opleidingsprofiel (LOP)</option>
                              <option value="NVAO Accreditatiekader">NVAO Accreditatiekader</option>
                              <option value="Instellingsagenda & Strategie">Instellingsagenda &amp; Strategie</option>
                              <option value="Visie op Onderwijs">Visie op Onderwijs</option>
                              <option value="Visie op Toetsing & AI">Visie op Toetsing &amp; AI</option>
                              <option value="Opleidingskader & OER">Opleidingskader &amp; OER</option>
                              <option value="Overig">Overig</option>
                            </select>
                          </div>

                          <div>
                            <label className="font-bold text-stone-700 block mb-0.5 text-[11px]">
                              Status / Rol:
                            </label>
                            <select
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value as any)}
                              className="w-full p-1.5 rounded border border-stone-300 bg-white text-xs"
                            >
                              <option value="primair">Primair kader (landelijke kaders)</option>
                              <option value="richtinggevend">Richtinggevend (visie &amp; strategie)</option>
                              <option value="toetsend">Toetsend (accreditatie &amp; OER)</option>
                              <option value="contextueel">Contextueel (achtergrond &amp; werkveld)</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="font-bold text-stone-700 block mb-0.5 text-[11px]">
                            Inhoudelijke Duiding &amp; Toelichting:
                          </label>
                          <textarea
                            rows={3}
                            value={editDuiding}
                            onChange={(e) => setEditDuiding(e.target.value)}
                            className="w-full p-2 rounded border border-stone-300 bg-white text-xs focus:ring-1 focus:ring-emerald-500"
                            placeholder="Beschrijf wat er in dit document staat en hoe het bijdraagt aan de visie, eindkwalificaties of toetsing..."
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingDocId(null)}
                            className="px-3 py-1 rounded text-stone-600 hover:bg-stone-200"
                          >
                            Annuleren
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(doc.id)}
                            className="px-3.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                          >
                            Opslaan
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-start gap-2">
                          <span className="font-bold text-stone-800 text-[11px] shrink-0">
                            Duiding &amp; Rol:
                          </span>
                          <p className="text-stone-700 text-xs leading-relaxed">
                            {doc.duiding || (
                              <span className="text-stone-400 italic">
                                Nog geen duiding toegevoegd. Klik op &lsquo;AI Duiden&rsquo; om automatisch de betekenis te analyseren.
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="text-[10px] text-stone-500 flex flex-wrap items-center gap-3 pt-1 border-t border-stone-100">
                          {doc.size && <span>Grootte: {(doc.size / 1024).toFixed(1)} KB</span>}
                          {doc.pageCount && <span>Pagina&apos;s: {doc.pageCount}</span>}
                          {(doc.instellingOfBron || (doc as any)["org" + "anisatieOfBron"]) && (
                            <span>Bron: {doc.instellingOfBron || (doc as any)["org" + "anisatieOfBron"]}</span>
                          )}
                          <span>Geüpload: {new Date(doc.uploadedAt).toLocaleDateString("nl-NL")}</span>
                          {doc.content && (
                            <span className="text-emerald-700 font-semibold">
                              ✓ Tekstlaag geëxtraheerd (ca. {Math.round(doc.content.length / 5)} woorden)
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-stone-100 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-stone-600">
            Alle brondocumenten en duidingen worden meegenomen bij het hergenereren van Visie &amp; Missie en de vervolgstappen.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold rounded-xl bg-stone-900 text-white hover:bg-stone-800 transition cursor-pointer"
          >
            Klaar met Beheren
          </button>
        </div>
      </div>

      {/* Text Preview Modal Drawer */}
      {previewDoc && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-stone-950/70">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-stone-200">
            <div className="p-4 bg-stone-900 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-emerald-400 uppercase">Document Inzien</span>
                <h3 className="font-bold text-sm text-white">{previewDoc.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 text-stone-400 hover:text-white rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 font-mono text-xs text-stone-800 whitespace-pre-wrap leading-relaxed bg-stone-50">
              {previewDoc.content || "Geen platte tekstlaag beschikbaar voor dit bestand."}
            </div>
            <div className="p-3 bg-stone-100 border-t border-stone-200 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-1.5 text-xs font-bold rounded-lg bg-stone-800 text-white hover:bg-stone-700"
              >
                Sluiten
              </button>
            </div>
          </div>
        </div>
      )}

      {/* React Confirmation Dialog: Delete Document */}
      {confirmDeleteDoc && (
        <div
          className="fixed inset-0 z-60 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteDoc(null)}
        >
          <div
            className="bg-white rounded-2xl border border-stone-200 max-w-md w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-stone-900">Brondocument verwijderen?</h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Weet je zeker dat je <strong>&ldquo;{confirmDeleteDoc.name}&rdquo;</strong> wilt
              verwijderen uit het curriculumdossier?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDoc(null)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg text-stone-600 hover:bg-stone-100"
              >
                Annuleren
              </button>
              <button
                type="button"
                onClick={() => {
                  const docToRemove = confirmDeleteDoc;
                  setConfirmDeleteDoc(null);
                  removeAanvullendDocument(docToRemove.id);
                  showNotification(`Document "${docToRemove.name}" verwijderd`, "info");
                }}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
              >
                Verwijderen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* React Confirmation Dialog: Google Drive Write / Permission */}
      {confirmDriveAction && (
        <div
          className="fixed inset-0 z-60 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmDriveAction(null)}
        >
          <div
            className="bg-white rounded-2xl border border-stone-200 max-w-md w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <Cloud className="w-5 h-5 text-indigo-600 shrink-0" />
              <h3 className="text-sm font-bold text-stone-900">{confirmDriveAction.title}</h3>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              {confirmDriveAction.description}
            </p>
            {confirmDriveAction.showShareOptions && (
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2 text-xs">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoShareOnSave}
                    onChange={(e) => setAutoShareOnSave(e.target.checked)}
                    className="mt-0.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-semibold text-indigo-950">
                    Google Drive map automatisch via deellink beschikbaar maken in de applicatie
                  </span>
                </label>
                {autoShareOnSave && (
                  <div className="flex items-center gap-2 pl-5">
                    <span className="text-[11px] text-indigo-900">Toegang voor bezoekers:</span>
                    <select
                      value={autoShareRole}
                      onChange={(e) => setAutoShareRole(e.target.value as "reader" | "writer")}
                      className="px-2 py-1 text-[11px] rounded border border-indigo-200 bg-white text-stone-800 font-semibold"
                    >
                      <option value="reader">Alleen lezen (aanbevolen)</option>
                      <option value="writer">Bewerken</option>
                    </select>
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDriveAction(null)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                Annuleren
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmDriveAction.onConfirm({
                    autoShare: autoShareOnSave,
                    shareRole: autoShareRole,
                  })
                }
                className="px-4 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs cursor-pointer"
              >
                {confirmDriveAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
