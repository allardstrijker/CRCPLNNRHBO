import React, { useState, useEffect } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { CurriculumStep } from "../types";
import {
  googleSignIn,
  googleSignInViaGis,
  switchGoogleAccount,
  formatGoogleAuthError,
  subscribeGoogleConnection,
  getConnectedUser,
  GoogleConnectedUser,
  logout,
  isGoogleConnected,
  isGoogleSessionError,
  isValidOpleidingName,
  getOrCreateProjectFolder,
  saveDossierJSONToDrive,
  saveNamedJSONToDrive,
  loadDossierFromDrive,
  listFolderFiles,
  createOrUpdateGoogleDoc,
  syncAllBrondocumentenToDrive,
  importBrondocumentenFromDrive,
  shareDriveFolderWithTeam,
  locateCurriculumFolderAndFiles,
  extractDriveFolderId,
  buildDriveFolderUrl,
  ROOT_PROJECTS_FOLDER_NAME,
  GoogleDriveFolder,
  GoogleDriveFile,
} from "../services/googleDriveDocsService";
import {
  generateStepReadableHtml,
  downloadReadableAndJsonDossier,
  downloadReadableDossierWord,
  downloadJsonFile,
  sanitizeExportBaseName,
} from "../utils/dossierReadableExport";
import { WordExportHubModal } from "./WordExportHubModal";
import {
  Folder,
  FileText,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  Download,
  Upload,
  LogOut,
  FolderPlus,
  X,
  FileCode,
  ShieldCheck,
  AlertTriangle,
  Users,
  Copy,
  Check,
  Link2,
} from "lucide-react";

interface StepDocItem {
  id: string;
  stepNum?: CurriculumStep;
  stepNumber: string;
  title: string;
  description: string;
  fileName: string;
  generator: (dossier: any) => string;
  docId?: string;
  webViewLink?: string;
  lastGenerated?: string;
}

interface GoogleDriveDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedStep?: number | null;
}

export const GoogleDriveDocsModal: React.FC<GoogleDriveDocsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    dossier,
    updateBeroepsprofiel,
    exportComponentJSON,
    exportJSON,
    importJSON,
    getRawSourceFilesMap,
    syncDriveMetadata,
    importDriveSourceDocs,
  } = useCurriculum();
  const [isSyncingSourceDocs, setIsSyncingSourceDocs] = useState(false);
  const [wordHubOpen, setWordHubOpen] = useState(false);

  const hasValidOpleiding = isValidOpleidingName(dossier.beroepsprofiel?.opleiding);
  const [opleidingDraft, setOpleidingDraft] = useState(
    hasValidOpleiding ? dossier.beroepsprofiel.opleiding : ""
  );

  // Auth state
  const [currentUser, setCurrentUser] = useState<GoogleConnectedUser | null>(getConnectedUser());
  const [isConnected, setIsConnected] = useState<boolean>(isGoogleConnected());
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(false);
  const [showAltAuthRetry, setShowAltAuthRetry] = useState<boolean>(false);

  // Drive state
  const [currentFolder, setCurrentFolder] = useState<GoogleDriveFolder | null>(null);
  const [folderFiles, setFolderFiles] = useState<GoogleDriveFile[]>([]);
  const [isLoadingFolder, setIsLoadingFolder] = useState<boolean>(false);
  const [driveLinkInput, setDriveLinkInput] = useState<string>("");
  const [copiedFolderId, setCopiedFolderId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const storageKeyForDossier = `crcplnnrhbo_generated_docs_${dossier.id}`;

  // Docs Generation state (strictly scoped per curriculum dossier.id)
  const [generatingStepKey, setGeneratingStepKey] = useState<string | null>(null);
  const [isGeneratingAll, setIsGeneratingAll] = useState<boolean>(false);
  const [generatedDocs, setGeneratedDocs] = useState<
    Record<string, { docId: string; webViewLink: string; timestamp: string }>
  >(() => {
    try {
      const saved = sessionStorage.getItem(`crcplnnrhbo_generated_docs_${dossier.id}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Confirmation dialog for modifying/creating Workspace resources
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    let prevEmail = getConnectedUser()?.email?.toLowerCase() || "";
    const unsubscribe = subscribeGoogleConnection((connected, user) => {
      setCurrentUser(user);
      setIsConnected(connected);
      const nextEmail = user?.email?.toLowerCase() || "";
      if (nextEmail !== prevEmail) {
        prevEmail = nextEmail;
        setCurrentFolder(null);
        setFolderFiles([]);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    setCurrentFolder(null);
    setFolderFiles([]);
    setStatusMessage(null);
    try {
      const saved = sessionStorage.getItem(storageKeyForDossier);
      setGeneratedDocs(saved ? JSON.parse(saved) : {});
    } catch {
      setGeneratedDocs({});
    }
  }, [dossier.id, storageKeyForDossier]);

  useEffect(() => {
    setOpleidingDraft(
      isValidOpleidingName(dossier.beroepsprofiel?.opleiding)
        ? dossier.beroepsprofiel.opleiding
        : ""
    );
  }, [dossier.beroepsprofiel?.opleiding, isOpen]);

  // Read-only auto-locate project folder inside "Curriculum Planner HBO Projecten" when opened & connected
  useEffect(() => {
    if (!isOpen || !isGoogleConnected()) return;
    let active = true;
    const autoLocate = async () => {
      setIsLoadingFolder(true);
      try {
        const located = await locateCurriculumFolderAndFiles(dossier);
        if (!active) return;
        if (located.folder) {
          setCurrentFolder(located.folder);
          setFolderFiles(located.files);
        }
      } catch {
        // non-fatal read lookup
      } finally {
        if (active) setIsLoadingFolder(false);
      }
    };
    autoLocate();
    return () => {
      active = false;
    };
  }, [isOpen, isConnected, dossier.id, dossier.beroepsprofiel?.opleiding]);

  // Save generated doc records in session strictly under this curriculum's dossier.id
  const recordGeneratedDoc = (
    key: string,
    docId: string,
    webViewLink: string
  ) => {
    setGeneratedDocs((prev) => {
      const updated = {
        ...prev,
        [key]: {
          docId,
          webViewLink,
          timestamp: new Date().toLocaleTimeString("nl-NL", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      };
      sessionStorage.setItem(storageKeyForDossier, JSON.stringify(updated));
      return updated;
    });
  };

  const safeOpleiding = sanitizeExportBaseName(
    hasValidOpleiding ? dossier.beroepsprofiel.opleiding : "Opleiding"
  );

  // Step doc definitions (all 11 ontwerpstappen + Integraal Masterdossier, opgemaakt als leesbaar Google Doc + JSON)
  const stepDocItems: StepDocItem[] = [
    {
      id: "step_1",
      stepNum: 1,
      stepNumber: "1. Kaders & Visie",
      title: "Kaders, Visie (4-luik), Missie & Beroepsopdracht",
      description: "Landelijke/instellings-/opleidingskaders, visie, missie, strategie en bronvermelding.",
      fileName: `01_Kaders_en_Visie_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(1, d),
    },
    {
      id: "step_2",
      stepNum: 2,
      stepNumber: "2. Strategische Thema's",
      title: "Strategische Thema's & Koppeling",
      description: "Strategische thema's, leerlijnaccenten en doorwerking naar kerntaken.",
      fileName: `02_Strategische_Themas_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(2, d),
    },
    {
      id: "step_3",
      stepNum: 3,
      stepNumber: "3. Kerntaken",
      title: "Kerntaken & Beroepssituaties",
      description: "Alle beroepskerntaken met Miller- en Zelcom-ordening en thema-koppelingen.",
      fileName: `03_Kerntaken_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(3, d),
    },
    {
      id: "step_4",
      stepNum: 4,
      stepNumber: "4. Deeltaken",
      title: "Deeltaken & Gedragsindicatoren",
      description: "Uitgewerkte deeltaken per kerntaak met complexiteit en zelfstandigheid.",
      fileName: `04_Deeltaken_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(4, d),
    },
    {
      id: "step_5",
      stepNum: 5,
      stepNumber: "5. Eindprestaties",
      title: "Prestaties op Eindniveau (NLQF 6)",
      description: "Beroepsprestaties op eindniveau inclusief beoordelingsindicatoren per deeltaak.",
      fileName: `05_Eindprestaties_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(5, d),
    },
    {
      id: "step_6",
      stepNum: 6,
      stepNumber: "6. Opleidingsprogramma",
      title: "Opleidingsprogramma & EC-Verdeling",
      description: "Cursussen per leerjaar, kwartiel, EC-omvang en constructive alignment.",
      fileName: `06_Opleidingsprogramma_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(6, d),
    },
    {
      id: "step_7",
      stepNum: 7,
      stepNumber: "7. Kennisbasis (BOKSA)",
      title: "BOKSA Kennisbasis & Prestatie-indicatoren",
      description: "Body of Knowledge, Skills & Attitude en ontwikkelingsgerichte prestatie-indicatoren.",
      fileName: `07_Kennisbasis_BOKSA_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(7, d),
    },
    {
      id: "step_8",
      stepNum: 8,
      stepNumber: "8. Toetsplan",
      title: "Toetsplan & Toetsdossiers",
      description: "Toetsvormen, weging, cesuur, AI-richtlijnen en beoordelingscriteria per cursus.",
      fileName: `08_Toetsplan_en_Toetsdossiers_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(8, d),
    },
    {
      id: "step_9",
      stepNum: 9,
      stepNumber: "9. Leerboog",
      title: "10-Weken Leerboog per Cursus",
      description: "Week-voor-week opbouw met werkvormen, opdrachten en mijlpalen.",
      fileName: `09_Leerboog_10_Weken_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(9, d),
    },
    {
      id: "step_10",
      stepNum: 10,
      stepNumber: "10. Lesopbouw",
      title: "5-Fasen Lesopbouw & Didactiek",
      description: "Didactische 5-fasen lesplannen met docent- en studentactiviteiten.",
      fileName: `10_Lesopbouw_5_Fasen_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(10, d),
    },
    {
      id: "step_11",
      stepNum: 11,
      stepNumber: "11. NVAO Accreditatie",
      title: "NVAO Accreditatiedossier (Standaard 1-4)",
      description: "Zelfevaluatieteksten, bewijsstukken en kwaliteitsoordeel op basis van alle stappen.",
      fileName: `11_NVAO_Accreditatie_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml(11, d),
    },
    {
      id: "master",
      stepNumber: "Master Doc",
      title: "Integraal HBO Curriculumdossier (Compleet 1 t/m 11)",
      description:
        "Volledig opgemaakt en leesbaar curriculumdocument met alle kaders, leerlijnen, toetsen en NVAO-standaarden.",
      fileName: `00_Master_Curriculumdossier_${safeOpleiding}`,
      generator: (d) => generateStepReadableHtml("master", d),
    },
  ];

  const handleSaveOpleidingNaam = () => {
    const trimmed = opleidingDraft.trim();
    if (!isValidOpleidingName(trimmed)) {
      setStatusMessage({
        type: "error",
        text: "Geef eerst een geldige naam van de opleiding op (minimaal 2 tekens).",
      });
      return;
    }
    updateBeroepsprofiel({ opleiding: trimmed, titel: trimmed });
    setCurrentFolder(null);
    setFolderFiles([]);
    setStatusMessage({
      type: "success",
      text: `Opleidingsnaam vastgelegd als "${trimmed}". Dit is nu de projectmap binnen "${ROOT_PROJECTS_FOLDER_NAME}" op Google Drive.`,
    });
  };

  // Handle Google Login
  const handleSignIn = async () => {
    setIsAuthLoading(true);
    setStatusMessage(null);
    setShowAltAuthRetry(false);
    try {
      const res = await googleSignIn();
      if (res) {
        setCurrentUser(res.user);
        setIsConnected(true);
        setStatusMessage({
          type: "success",
          text: `Succesvol verbonden met Google Drive als ${res.user.displayName || res.user.email}!`,
        });
        if (isValidOpleidingName(dossier.beroepsprofiel?.opleiding)) {
          await handleEnsureFolder();
        }
      }
    } catch (err: any) {
      setStatusMessage({
        type: "error",
        text: formatGoogleAuthError(err),
      });
      setShowAltAuthRetry(true);
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleAltSignIn = async () => {
    setIsAuthLoading(true);
    setStatusMessage(null);
    try {
      const res = await googleSignInViaGis();
      if (res) {
        setCurrentUser(res.user);
        setIsConnected(true);
        setShowAltAuthRetry(false);
        setStatusMessage({
          type: "success",
          text: `Succesvol verbonden met Google Drive als ${res.user.displayName || res.user.email}!`,
        });
        if (isValidOpleidingName(dossier.beroepsprofiel?.opleiding)) {
          await handleEnsureFolder();
        }
      }
    } catch (err: any) {
      setStatusMessage({
        type: "error",
        text: formatGoogleAuthError(err),
      });
    } finally {
      setIsAuthLoading(false);
    }
  };

  // Switch Google account
  const handleSwitchAccount = async () => {
    setIsAuthLoading(true);
    setStatusMessage(null);
    try {
      const res = await switchGoogleAccount();
      setCurrentUser(res.user);
      setIsConnected(true);
      setCurrentFolder(null);
      setFolderFiles([]);
      setStatusMessage({
        type: "success",
        text: `Gewisseld naar Google-account ${res.user.displayName || res.user.email}.`,
      });
      if (isValidOpleidingName(dossier.beroepsprofiel?.opleiding)) {
        const located = await locateCurriculumFolderAndFiles(dossier);
        if (located.folder) {
          setCurrentFolder(located.folder);
          setFolderFiles(located.files);
        }
      }
    } catch (err: any) {
      setStatusMessage({
        type: "error",
        text: formatGoogleAuthError(err),
      });
    } finally {
      setIsAuthLoading(false);
    }
  };

  // Handle Logout
  const handleLogout = async () => {
    await logout();
    setCurrentUser(null);
    setIsConnected(false);
    setCurrentFolder(null);
    setFolderFiles([]);
    setStatusMessage({
      type: "info",
      text: "U bent afgemeld van Google Drive.",
    });
  };

  const syncFolderToApp = (folder: GoogleDriveFolder) => {
    syncDriveMetadata({
      folderId: folder.id,
      folderName: folder.name,
      folderUrl: folder.webViewLink || buildDriveFolderUrl(folder.id),
      rootFolderId: folder.rootFolderId,
      rootFolderUrl: folder.rootFolderUrl,
      ownerEmail: folder.ownerEmail || currentUser?.email || undefined,
      sharedViaLink: folder.sharedViaLink,
      shareRole: folder.shareRole,
    });
  };

  const handleAttachDriveFolderLink = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const id = extractDriveFolderId(driveLinkInput);
    if (!id) {
      setStatusMessage({
        type: "error",
        text: "Plak een geldige Google Drive maplink (https://drive.google.com/drive/folders/...) of map-ID.",
      });
      return;
    }
    const url = buildDriveFolderUrl(id);
    syncDriveMetadata({
      folderId: id,
      folderName: hasValidOpleiding ? dossier.beroepsprofiel.opleiding : "Gekoppelde Google Drive Map",
      folderUrl: url,
      sharedViaLink: true,
    });
    setDriveLinkInput("");
    setStatusMessage({
      type: "success",
      text: "Google Drive maplink is gekoppeld en zichtbaar in de applicatie.",
    });
  };

  // Ensure / Locate Project Folder
  const handleEnsureFolder = async () => {
    if (!isValidOpleidingName(dossier.beroepsprofiel?.opleiding)) {
      setStatusMessage({
        type: "error",
        text: `Geef eerst hieronder de naam van de opleiding op. Deze wordt aangemaakt als projectmap binnen "${ROOT_PROJECTS_FOLDER_NAME}".`,
      });
      return null;
    }
    setIsLoadingFolder(true);
    setStatusMessage(null);
    try {
      const folder = await getOrCreateProjectFolder(dossier, { autoShare: true });
      setCurrentFolder(folder);
      syncFolderToApp(folder);
      const files = await listFolderFiles(folder.id);
      setFolderFiles(files);
      setStatusMessage({
        type: folder.shareWarning ? "info" : "success",
        text: folder.shareWarning
          ? `Projectmap geopend en link vastgelegd in de applicatie. (${folder.shareWarning})`
          : `Projectmap "${folder.name}" geopend en beschikbaar gemaakt via link in de applicatie!`,
      });
      return folder;
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setIsConnected(false);
        setShowAltAuthRetry(true);
      }
      setStatusMessage({
        type: "error",
        text: err.message || `Fout bij openen projectmap in "${ROOT_PROJECTS_FOLDER_NAME}" op Google Drive.`,
      });
      return null;
    } finally {
      setIsLoadingFolder(false);
    }
  };

  // Generate a specific Google Doc + JSON (with user confirmation)
  const triggerGenerateDoc = (item: StepDocItem) => {
    if (!hasValidOpleiding) {
      setStatusMessage({
        type: "error",
        text: "Geef eerst de naam van de opleiding op voordat u bestanden aanmaakt in Google Drive.",
      });
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: `Opslaan in projectmap: ${item.stepNumber}`,
      description: `Weet u zeker dat u "${item.fileName}" (opgemaakt Google Doc én .json) wilt aanmaken/bijwerken in "${ROOT_PROJECTS_FOLDER_NAME} / ${dossier.beroepsprofiel.opleiding}" op Google Drive? De maplink wordt direct beschikbaar gesteld in de applicatie.`,
      onConfirm: async () => {
        setConfirmDialog(null);
        await executeGenerateDoc(item);
      },
    });
  };

  const executeGenerateDoc = async (item: StepDocItem) => {
    setGeneratingStepKey(item.id);
    setStatusMessage(null);
    try {
      let folder = currentFolder;
      if (!folder) {
        folder = await getOrCreateProjectFolder(dossier, { autoShare: true });
        setCurrentFolder(folder);
      }
      syncFolderToApp(folder);

      const html = item.generator(dossier);
      const res = await createOrUpdateGoogleDoc(folder.id, item.fileName, html, true);

      // Save accompanying JSON in the exact same folder
      if (item.stepNum) {
        await saveNamedJSONToDrive(
          folder.id,
          `${item.fileName}.json`,
          exportComponentJSON(item.stepNum)
        );
      } else {
        await saveDossierJSONToDrive(folder.id, dossier);
      }

      recordGeneratedDoc(item.id, res.docId, res.webViewLink);
      setStatusMessage({
        type: "success",
        text: `"${item.fileName}" is zowel als opgemaakt Google Doc als in .json-formaat opgeslagen in "${folder.name}"!`,
      });

      const files = await listFolderFiles(folder.id);
      setFolderFiles(files);
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setIsConnected(false);
        setShowAltAuthRetry(true);
      }
      setStatusMessage({
        type: "error",
        text: err.message || "Fout bij genereren van Google Doc.",
      });
    } finally {
      setGeneratingStepKey(null);
    }
  };

  // Generate All Docs + JSON in one batch
  const triggerGenerateAll = () => {
    if (!hasValidOpleiding) {
      setStatusMessage({
        type: "error",
        text: "Geef eerst de naam van de opleiding op voordat u bestanden opslaat in Google Drive.",
      });
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: "Alle Documenten Genereren (Opgemaakte Docs + JSON)",
      description: `Wilt u alle ${stepDocItems.length} opgemaakte Google Docs (Stap 1 t/m 11 + Master) en het bijbehorende JSON-dossier opslaan in "${ROOT_PROJECTS_FOLDER_NAME} / ${dossier.beroepsprofiel.opleiding}" op Google Drive? De maplink wordt direct beschikbaar gemaakt in de applicatie.`,
      onConfirm: async () => {
        setConfirmDialog(null);
        await executeGenerateAll();
      },
    });
  };

  const executeGenerateAll = async () => {
    setIsGeneratingAll(true);
    setStatusMessage({
      type: "info",
      text: "Bezig met genereren en opmaken van alle Google Docs en JSON...",
    });
    try {
      let folder = currentFolder;
      if (!folder) {
        folder = await getOrCreateProjectFolder(dossier, { autoShare: true });
        setCurrentFolder(folder);
      }
      syncFolderToApp(folder);

      for (const item of stepDocItems) {
        const html = item.generator(dossier);
        const res = await createOrUpdateGoogleDoc(folder.id, item.fileName, html, true);
        recordGeneratedDoc(item.id, res.docId, res.webViewLink);
      }

      // Save full structured JSON in the exact same folder
      await saveDossierJSONToDrive(folder.id, dossier);

      const files = await listFolderFiles(folder.id);
      setFolderFiles(files);

      setStatusMessage({
        type: "success",
        text: `Alle ${stepDocItems.length} opgemaakte Google Docs en het JSON-dossier zijn opgeslagen in "${ROOT_PROJECTS_FOLDER_NAME} / ${folder.name}"!`,
      });
    } catch (err: any) {
      if (isGoogleSessionError(err)) {
        setIsConnected(false);
        setShowAltAuthRetry(true);
      }
      setStatusMessage({
        type: "error",
        text: err.message || "Fout tijdens het genereren van de documenten.",
      });
    } finally {
      setIsGeneratingAll(false);
    }
  };

  // Save Dossier Backup JSON + Master Google Doc to Drive
  const triggerSaveJSON = () => {
    if (!hasValidOpleiding) {
      setStatusMessage({
        type: "error",
        text: "Geef eerst de naam van de opleiding op voordat u het dossier opslaat in Google Drive.",
      });
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: "Dossier Opslaan in Google Drive (Leesbaar + JSON)",
      description:
        `Wilt u zowel het leesbare Master Google Doc als het gestructureerde JSON-dossier opslaan in "${ROOT_PROJECTS_FOLDER_NAME} / ${dossier.beroepsprofiel.opleiding}" op Google Drive?`,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          let folder = currentFolder;
          if (!folder) {
            folder = await getOrCreateProjectFolder(dossier, { autoShare: true });
            setCurrentFolder(folder);
          }
          syncFolderToApp(folder);
          const masterItem = stepDocItems[stepDocItems.length - 1];
          const masterHtml = masterItem.generator(dossier);
          const docRes = await createOrUpdateGoogleDoc(folder.id, masterItem.fileName, masterHtml, true);
          recordGeneratedDoc(masterItem.id, docRes.docId, docRes.webViewLink);
          await saveDossierJSONToDrive(folder.id, dossier);

          const files = await listFolderFiles(folder.id);
          setFolderFiles(files);
          setStatusMessage({
            type: "success",
            text: `Zowel het opgemaakte Master Google Doc als het JSON-dossier zijn opgeslagen in "${folder.name}".`,
          });
        } catch (err: any) {
          if (isGoogleSessionError(err)) {
            setIsConnected(false);
            setShowAltAuthRetry(true);
          }
          setStatusMessage({
            type: "error",
            text: err.message || "Fout bij opslaan in Drive.",
          });
        }
      },
    });
  };

  // Load Dossier from Drive
  const handleLoadJSON = async (fileId: string) => {
    setConfirmDialog({
      isOpen: true,
      title: "Curriculum Herstellen vanuit Google Drive",
      description:
        "Let op: dit overschrijft de huidige werksessie met de geselecteerde versie uit Google Drive. Weet u zeker dat u wilt doorgaan?",
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const loadedDossier = await loadDossierFromDrive(fileId);
          importJSON(JSON.stringify(loadedDossier));
          setStatusMessage({
            type: "success",
            text: "Dossier succesvol hersteld vanuit Google Drive!",
          });
        } catch (err: any) {
          if (isGoogleSessionError(err)) {
            setIsConnected(false);
            setShowAltAuthRetry(true);
          }
          setStatusMessage({
            type: "error",
            text: err.message || "Fout bij herstellen van dossier uit Drive.",
          });
        }
      },
    });
  };

  if (!isOpen) return null;

  return (
    <div
      id="google-drive-docs-modal"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-[#E9B6AE] rounded-2xl max-w-4xl w-full text-[#1C1917] shadow-2xl overflow-hidden my-8 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 bg-[#FBF7F5] border-b border-[#E9B6AE] flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-[#D91E0F] to-[#8A2A1C] flex items-center justify-center text-white shadow-sm">
              <Folder className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-lg font-bold text-[#8A2A1C]">
                  Google Drive & Google Docs Integratie
                </h2>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                  Live Koppeling
                </span>
              </div>
              <p className="text-xs text-[#57534E]">
                Sla uw HBO-curriculum gestructureerd op in projectmappen en genereer leesbare Google Docs.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3E7E2] rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Status notification */}
          {statusMessage && (
            <div
              className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm ${
                statusMessage.type === "success"
                  ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                  : statusMessage.type === "error"
                  ? "bg-red-50 border-red-300 text-red-900"
                  : "bg-blue-50 border-blue-300 text-blue-900"
              }`}
            >
              <div className="flex items-start space-x-2">
                {statusMessage.type === "success" ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                )}
                <span>{statusMessage.text}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {statusMessage.type === "error" && !isConnected && (
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={isAuthLoading}
                    className="px-2.5 py-1 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Opnieuw inloggen
                  </button>
                )}
                {statusMessage.type === "error" && showAltAuthRetry && !isConnected && (
                  <button
                    type="button"
                    onClick={handleAltSignIn}
                    disabled={isAuthLoading}
                    className="px-2.5 py-1 rounded-lg bg-white border border-red-300 text-red-900 hover:bg-red-100 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Alternatieve login
                  </button>
                )}
                <button
                  onClick={() => setStatusMessage(null)}
                  className="text-xs underline hover:no-underline"
                >
                  Sluiten
                </button>
              </div>
            </div>
          )}

          {/* Account Status Card */}
          <div className="p-4 rounded-xl border border-[#E9B6AE] bg-[#FBF7F5] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              {currentUser?.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName || "Google User"}
                  className="w-11 h-11 rounded-full border-2 border-white shadow-xs"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-[#E9B6AE] flex items-center justify-center text-[#8A2A1C] font-bold">
                  {currentUser?.email ? currentUser.email[0].toUpperCase() : "G"}
                </div>
              )}
              <div>
                {isConnected && currentUser ? (
                  <>
                    <div className="flex items-center space-x-2">
                      <span className="font-semibold text-sm text-[#1C1917]">
                        {currentUser.displayName || currentUser.email}
                      </span>
                      <span className="px-2 py-0.5 text-xs bg-emerald-100 text-emerald-800 rounded-full font-medium">
                        Verbonden
                      </span>
                    </div>
                    <p className="text-xs text-[#57534E]">{currentUser.email}</p>
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-sm text-[#1C1917]">
                      Google Drive niet verbonden
                    </span>
                    <p className="text-xs text-[#57534E]">
                      Meld u aan met uw Google-account om projectmappen en Google Docs aan te maken.
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
              {isConnected ? (
                <>
                  <button
                    type="button"
                    onClick={handleSwitchAccount}
                    disabled={isAuthLoading}
                    className="px-3 py-2 text-xs font-semibold text-stone-800 bg-white hover:bg-stone-100 rounded-lg transition border border-[#E9B6AE] flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Ander Google-account</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3 py-2 text-xs font-medium text-[#8A2A1C] hover:bg-[#F3D1CC] rounded-lg transition border border-[#E9B6AE] flex items-center space-x-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Afmelden</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    id="btn-drive-docs-google-signin"
                    onClick={handleSignIn}
                    disabled={isAuthLoading}
                    className="px-4 h-10 text-xs font-medium bg-white hover:bg-stone-50 text-[#1F1F1F] border border-[#747775] rounded-full transition shadow-2xs flex items-center justify-center space-x-2.5 disabled:opacity-50 cursor-pointer"
                  >
                    {isAuthLoading ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-stone-600" />
                    ) : (
                      <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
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
                    <span>Sign in with Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAltSignIn}
                    disabled={isAuthLoading}
                    className="px-3 h-10 text-xs font-semibold bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-300 rounded-full transition cursor-pointer disabled:opacity-50"
                  >
                    Directe Google-login
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Gekoppelde Google Drive Maplinks in de applicatie (altijd zichtbaar, ook vóór aanmelden) */}
          <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/60 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-xs text-indigo-950 flex items-center gap-1.5 uppercase tracking-wider">
                <ExternalLink className="w-3.5 h-3.5 text-indigo-700" />
                <span>Beschikbare Google Drive Projectmappen via Link</span>
              </h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-800">
                {(dossier.driveFolders?.length || 0) > 0
                  ? dossier.driveFolders!.length
                  : dossier.brondocumentenDriveFolderUrl
                  ? 1
                  : 0}{" "}
                gekoppelde map(pen)
              </span>
            </div>

            {((dossier.driveFolders && dossier.driveFolders.length > 0) ||
              dossier.brondocumentenDriveFolderUrl) && (
              <div className="space-y-1.5">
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
                    className="p-2.5 rounded-lg bg-white border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-stone-900 truncate">{lf.folderName}</span>
                        {lf.ownerEmail && (
                          <span className="text-[11px] text-stone-500 truncate">
                            ({lf.ownerEmail})
                          </span>
                        )}
                        {lf.sharedViaLink && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            Deellink actief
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
                          setTimeout(() => setCopiedFolderId(null), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold text-[11px] cursor-pointer"
                      >
                        {copiedFolderId === lf.folderId ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedFolderId === lf.folderId ? "Gekopieerd" : "Kopieer Link"}</span>
                      </button>
                      <a
                        href={lf.folderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px]"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open in Drive</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAttachDriveFolderLink} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={driveLinkInput}
                  onChange={(e) => setDriveLinkInput(e.target.value)}
                  placeholder="Plak Google Drive maplink om toe te voegen aan de applicatie..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-indigo-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                type="submit"
                disabled={!driveLinkInput.trim()}
                className="px-3 py-1.5 text-xs font-bold rounded-lg bg-stone-800 hover:bg-stone-900 disabled:opacity-40 text-white cursor-pointer shrink-0"
              >
                Koppel Link
              </button>
            </form>
          </div>

          {/* Local Download Bar (always available even without Google Drive) */}
          <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h4 className="font-bold text-sm text-stone-900 flex items-center gap-1.5">
                <Download className="w-4 h-4 text-emerald-700" />
                <span>Lokaal Exporteren (Leesbaar Word .doc + JSON)</span>
              </h4>
              <p className="text-xs text-stone-600">
                Download het complete dossier opgemaakt als leesbaar Word-document (.doc) én als gestructureerd JSON-bestand.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadReadableDossierWord(dossier)}
                className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 rounded-lg transition cursor-pointer"
              >
                Alleen .doc (Leesbaar)
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadJsonFile(exportJSON(), `${safeOpleiding}_Curriculumdossier.json`)
                }
                className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 rounded-lg transition cursor-pointer"
              >
                Alleen .json
              </button>
              <button
                type="button"
                onClick={() => setWordHubOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg transition cursor-pointer"
              >
                Individuele Onderdelen (.doc)...
              </button>
              <button
                type="button"
                onClick={() => downloadReadableAndJsonDossier(dossier, exportJSON())}
                className="px-3.5 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg transition flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Beide</span>
              </button>
            </div>
          </div>

          {isConnected && (
            <>
              {/* Opleidingsnaam / Hoofdfolder Bar */}
              <div
                className={`p-4 rounded-xl border space-y-2.5 ${
                  hasValidOpleiding
                    ? "border-[#E9B6AE] bg-[#FBF7F5]"
                    : "border-amber-400 bg-amber-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  {!hasValidOpleiding && <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />}
                  <span className="text-xs font-bold text-stone-900">
                    Naam van de opleiding (projectmap binnen &ldquo;{ROOT_PROJECTS_FOLDER_NAME}&rdquo;)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="input-drive-modal-opleiding"
                    type="text"
                    value={opleidingDraft}
                    onChange={(e) => setOpleidingDraft(e.target.value)}
                    placeholder="bijv. HBO Technische Bedrijfskunde"
                    className="flex-1 min-w-[220px] px-3 py-1.5 text-xs rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#D91E0F]"
                  />
                  <button
                    id="btn-drive-modal-save-opleiding"
                    type="button"
                    onClick={handleSaveOpleidingNaam}
                    className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-stone-900 hover:bg-stone-800 text-white transition cursor-pointer"
                  >
                    Projectmapnaam Vastleggen
                  </button>
                </div>
                <p className="text-[11px] text-stone-600">
                  Alle brondocumenten, opgemaakte Google Docs en JSON-bestanden worden centraal opgeslagen in{" "}
                  <strong>
                    {ROOT_PROJECTS_FOLDER_NAME} / {hasValidOpleiding ? dossier.beroepsprofiel.opleiding : "<Opleiding>"}
                  </strong>.
                </p>
              </div>

              {/* Project Folder Bar */}
              <div className="p-4 rounded-xl border border-[#E9B6AE] bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-lg bg-[#F3D1CC] text-[#8A2A1C] flex items-center justify-center">
                    <FolderPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-[#57534E] uppercase tracking-wider">
                      Google Drive Projectmap (alle bestanden &amp; documenten)
                    </span>
                    <h3 className="font-bold text-[#8A2A1C] text-sm">
                      {ROOT_PROJECTS_FOLDER_NAME} /{" "}
                      {currentFolder
                        ? currentFolder.name
                        : hasValidOpleiding
                        ? dossier.beroepsprofiel.opleiding
                        : "(Geef eerst hierboven de opleidingsnaam op)"}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  {currentFolder?.webViewLink ? (
                    <a
                      href={currentFolder.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 text-xs font-semibold bg-[#F3E7E2] hover:bg-[#F3D1CC] text-[#8A2A1C] border border-[#E9B6AE] rounded-lg transition flex items-center space-x-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open in Google Drive</span>
                    </a>
                  ) : (
                    <button
                      onClick={handleEnsureFolder}
                      disabled={isLoadingFolder || !hasValidOpleiding}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#8A2A1C] hover:bg-[#682015] text-white rounded-lg transition flex items-center space-x-1.5 disabled:opacity-50"
                    >
                      {isLoadingFolder ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FolderPlus className="w-3.5 h-3.5" />
                      )}
                      <span>Projectmap Initialiseren</span>
                    </button>
                  )}

                  <button
                    onClick={triggerSaveJSON}
                    disabled={!hasValidOpleiding}
                    className="px-3 py-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3E7E2] rounded-lg transition border border-[#E9B6AE] flex items-center space-x-1 disabled:opacity-50"
                    title="Opgemaakt Master Doc + JSON opslaan in de projectmap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Dossier Opslaan (.doc + .json)</span>
                  </button>
                </div>
              </div>

              {/* Brondocumenten (PDF/DOCX) Drive Sync Bar */}
              <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-sm text-indigo-950 flex items-center gap-1.5">
                    <Folder className="w-4 h-4 text-indigo-700" />
                    <span>Brondocumenten in dezelfde Projectmap</span>
                  </h4>
                  <p className="text-xs text-stone-600">
                    Sla geüploade bronbestanden (PDF/Word/beleidskaders) op in{" "}
                    <strong>
                      {ROOT_PROJECTS_FOLDER_NAME} /{" "}
                      {hasValidOpleiding ? dossier.beroepsprofiel.opleiding : "(opleidingsnaam)"}
                    </strong>{" "}
                    samen met alle geëxporteerde documenten.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isSyncingSourceDocs || !hasValidOpleiding}
                    onClick={() =>
                      setConfirmDialog({
                        isOpen: true,
                        title: "Brondocumenten opslaan in Google Drive",
                        description:
                          `Alle geüploade brondocumenten en duidingen worden opgeslagen in "${ROOT_PROJECTS_FOLDER_NAME} / ${dossier.beroepsprofiel.opleiding}" op Google Drive (zelfde projectmap als de overige documenten).`,
                        onConfirm: async () => {
                          setConfirmDialog(null);
                          setIsSyncingSourceDocs(true);
                          try {
                            const res = await syncAllBrondocumentenToDrive(
                              dossier,
                              getRawSourceFilesMap()
                            );
                            setCurrentFolder(res.folder);
                            syncDriveMetadata({
                              folderId: res.folder.id,
                              folderName: res.folder.name,
                              folderUrl: res.folder.webViewLink || buildDriveFolderUrl(res.folder.id),
                              rootFolderId: res.folder.rootFolderId,
                              rootFolderUrl: res.folder.rootFolderUrl,
                              ownerEmail: res.folder.ownerEmail || currentUser?.email || undefined,
                              sharedViaLink: res.folder.sharedViaLink,
                              shareRole: res.folder.shareRole,
                              updatedProfileDoc: res.updatedProfileDoc,
                              updatedAanvullendeDocs: res.updatedAanvullendeDocs,
                            });
                            const files = await listFolderFiles(res.folder.id);
                            setFolderFiles(files);
                            setStatusMessage({
                              type: "success",
                              text: `${res.syncedCount} bronbestand(en) succesvol opgeslagen in "${res.folder.name}"!`,
                            });
                          } catch (err: any) {
                            if (isGoogleSessionError(err)) {
                              setIsConnected(false);
                              setShowAltAuthRetry(true);
                            }
                            setStatusMessage({
                              type: "error",
                              text: err.message || "Fout bij opslaan brondocumenten.",
                            });
                          } finally {
                            setIsSyncingSourceDocs(false);
                          }
                        },
                      })
                    }
                    className="px-3 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isSyncingSourceDocs ? "Bezig..." : "Brondocumenten Opslaan"}</span>
                  </button>

                  {currentFolder && (
                    <button
                      type="button"
                      disabled={isSyncingSourceDocs}
                      onClick={async () => {
                        setIsSyncingSourceDocs(true);
                        try {
                          const res = await importBrondocumentenFromDrive(currentFolder.id);
                          importDriveSourceDocs({
                            folderId: res.folder?.id || currentFolder.id,
                            folderName: res.folder?.name || currentFolder.name,
                            folderUrl:
                              res.folder?.webViewLink ||
                              currentFolder.webViewLink ||
                              buildDriveFolderUrl(currentFolder.id),
                            rootFolderId: res.folder?.rootFolderId || currentFolder.rootFolderId,
                            rootFolderUrl: res.folder?.rootFolderUrl || currentFolder.rootFolderUrl,
                            ownerEmail: currentUser?.email || undefined,
                            sharedViaLink: res.folder?.sharedViaLink ?? currentFolder.sharedViaLink,
                            aanvullendeDocumenten: res.aanvullendeDocumenten,
                          });
                          setStatusMessage({
                            type: "success",
                            text: `${res.aanvullendeDocumenten.length} brondocument(en) opgehaald uit Drive.`,
                          });
                        } catch (err: any) {
                          if (isGoogleSessionError(err)) {
                            setIsConnected(false);
                            setShowAltAuthRetry(true);
                          }
                          setStatusMessage({
                            type: "error",
                            text: err.message || "Kon brondocumenten niet ophalen uit Drive.",
                          });
                        } finally {
                          setIsSyncingSourceDocs(false);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-stone-100 text-indigo-900 border border-indigo-200 rounded-lg transition flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Ophalen uit Drive</span>
                    </button>
                  )}

                  {hasValidOpleiding && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDialog({
                          isOpen: true,
                          title: "Deellink Projectmap activeren",
                          description:
                            `Iedereen met de link krijgt leesrechten op de projectmap "${ROOT_PROJECTS_FOLDER_NAME} / ${dossier.beroepsprofiel.opleiding}" in uw Google Drive en de link wordt zichtbaar in deze applicatie.`,
                          onConfirm: async () => {
                            setConfirmDialog(null);
                            try {
                              const folder =
                                currentFolder ||
                                (await getOrCreateProjectFolder(dossier, { autoShare: false }));
                              setCurrentFolder(folder);
                              const share = await shareDriveFolderWithTeam(folder.id);
                              syncDriveMetadata({
                                folderId: folder.id,
                                folderName: folder.name,
                                folderUrl: share.webViewLink,
                                rootFolderId: folder.rootFolderId,
                                rootFolderUrl: folder.rootFolderUrl,
                                ownerEmail: currentUser?.email || undefined,
                                sharedViaLink: share.sharedViaLink,
                                shareRole: "reader",
                              });
                              setStatusMessage({
                                type: share.shareWarning ? "info" : "success",
                                text:
                                  share.shareWarning ||
                                  `Deellink geactiveerd en vastgelegd in de app: ${share.webViewLink}`,
                              });
                            } catch (err: any) {
                              if (isGoogleSessionError(err)) {
                                setIsConnected(false);
                                setShowAltAuthRetry(true);
                              }
                              setStatusMessage({
                                type: "error",
                                text: err.message || "Delen mislukt.",
                              });
                            }
                          },
                        });
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition cursor-pointer"
                    >
                      Team Deellink
                    </button>
                  )}
                </div>
              </div>

              {/* Master Actions Bar */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl bg-gradient-to-r from-[#FBF7F5] to-[#F3D1CC]/30 border border-[#E9B6AE]">
                <div>
                  <h4 className="font-bold text-sm text-[#8A2A1C] flex items-center space-x-1.5">
                    <Sparkles className="w-4 h-4 text-[#D91E0F]" />
                    <span>Google Docs &amp; JSON Export Hub</span>
                  </h4>
                  <p className="text-xs text-[#57534E]">
                    Genereer voor elke stap (1 t/m 11) een opgemaakt, direct leesbaar Google Doc én JSON-bestand in dezelfde opleidingsfolder.
                  </p>
                </div>

                <button
                  onClick={triggerGenerateAll}
                  disabled={isGeneratingAll || !hasValidOpleiding}
                  className="px-4 py-2.5 text-xs font-bold bg-[#D91E0F] hover:bg-[#B91A10] text-white rounded-xl shadow-sm transition flex items-center space-x-2 shrink-0 disabled:opacity-50"
                >
                  {isGeneratingAll ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                  <span>Genereer Alle Docs (1 t/m 11 + Master + JSON)</span>
                </button>
              </div>

              {/* Documents Grid */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[#8A2A1C] uppercase tracking-wider">
                  Resultaatdocumenten per Ontwerpstap
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {stepDocItems.map((item) => {
                    const isMaster = item.id === "master";
                    const isGenerating = generatingStepKey === item.id;
                    const docMeta = generatedDocs[item.id];

                    return (
                      <div
                        key={item.id}
                        className={`p-4 rounded-xl border transition flex flex-col justify-between ${
                          isMaster
                            ? "bg-amber-50/50 border-amber-300 md:col-span-2 shadow-xs"
                            : "bg-white border-[#E9B6AE] hover:border-[#D91E0F]"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="flex items-center space-x-2">
                              <span
                                className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                                  isMaster
                                    ? "bg-amber-600 text-white"
                                    : "bg-[#F3D1CC] text-[#8A2A1C]"
                                }`}
                              >
                                {item.stepNumber}
                              </span>
                              <h5 className="text-sm font-bold text-[#1C1917]">
                                {item.title}
                              </h5>
                            </div>
                            {docMeta && (
                              <span className="text-[10px] text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full font-medium flex items-center space-x-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Klaar ({docMeta.timestamp})</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#57534E] mb-3">
                            {item.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-[#E9B6AE]/50 mt-auto">
                          <span className="text-[11px] text-[#57534E] truncate max-w-[200px] font-mono">
                            {item.fileName}
                          </span>

                          <div className="flex items-center space-x-2">
                            {docMeta?.webViewLink && (
                              <a
                                href={docMeta.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg hover:bg-emerald-100 transition flex items-center space-x-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Open Doc</span>
                              </a>
                            )}

                            <button
                              onClick={() => triggerGenerateDoc(item)}
                              disabled={isGenerating || isGeneratingAll}
                              className={`px-2.5 py-1.5 text-xs font-bold rounded-lg transition flex items-center space-x-1 cursor-pointer ${
                                docMeta
                                  ? "bg-[#B91A10] hover:bg-[#99150C] text-white"
                                  : "bg-[#D91E0F] hover:bg-[#B91A10] text-white"
                              } disabled:opacity-50`}
                            >
                              {isGenerating ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <FileText className="w-3 h-3" />
                              )}
                              <span>{docMeta ? "Bijwerken" : "Genereer Doc"}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Existing Folder Files Section */}
              {folderFiles.length > 0 && (
                <div className="p-4 rounded-xl border border-[#E9B6AE] bg-[#FBF7F5]">
                  <h4 className="text-xs font-bold text-[#8A2A1C] uppercase tracking-wider mb-2 flex items-center space-x-1.5">
                    <Folder className="w-3.5 h-3.5 text-[#D91E0F]" />
                    <span>Bestanden in deze Projectmap ({folderFiles.length})</span>
                  </h4>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {folderFiles.map((f) => {
                      const isJson = f.mimeType.includes("json");
                      const isDoc = f.mimeType.includes("document");

                      return (
                        <div
                          key={f.id}
                          className="flex items-center justify-between px-3 py-2 bg-white rounded-lg border border-[#E9B6AE] text-xs"
                        >
                          <div className="flex items-center space-x-2 truncate mr-2">
                            {isDoc ? (
                              <FileText className="w-4 h-4 text-[#D91E0F] shrink-0" />
                            ) : isJson ? (
                              <FileCode className="w-4 h-4 text-blue-600 shrink-0" />
                            ) : (
                              <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                            )}
                            <span className="font-medium text-[#1C1917] truncate">
                              {f.name}
                            </span>
                          </div>

                          <div className="flex items-center space-x-2 shrink-0">
                            {isJson && (
                              <button
                                onClick={() => handleLoadJSON(f.id)}
                                className="px-2 py-1 bg-[#F3E7E2] hover:bg-[#F3D1CC] text-[#8A2A1C] rounded border border-[#E9B6AE] transition flex items-center space-x-1 font-medium"
                                title="Herstel dossier vanuit deze JSON"
                              >
                                <Upload className="w-3 h-3" />
                                <span>Laden</span>
                              </button>
                            )}
                            {f.webViewLink && (
                              <a
                                href={f.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 text-[#57534E] hover:text-[#8A2A1C]"
                                title="Openen in Google"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#FBF7F5] border-t border-[#E9B6AE] flex items-center justify-between">
          <div className="flex items-center space-x-2 text-xs text-[#57534E]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Beveiligd via Google OAuth (Drive & Docs scopes)</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold bg-[#F3E7E2] hover:bg-[#F3D1CC] text-[#8A2A1C] border border-[#E9B6AE] rounded-lg transition"
          >
            Sluiten
          </button>
        </div>
      </div>

      {/* Explicit User Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E9B6AE] rounded-xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-[#8A2A1C] mb-2">
              {confirmDialog.title}
            </h3>
            <p className="text-xs text-[#57534E] mb-5 leading-relaxed">
              {confirmDialog.description}
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] transition"
              >
                Annuleren
              </button>
              <button
                onClick={confirmDialog.onConfirm}
                className="px-4 py-2 text-xs font-semibold bg-[#D91E0F] hover:bg-[#B91A10] text-white rounded-lg shadow-sm transition"
              >
                Bevestigen & Uitvoeren
              </button>
            </div>
          </div>
        </div>
      )}
      <WordExportHubModal
        isOpen={wordHubOpen}
        onClose={() => setWordHubOpen(false)}
      />
    </div>
  );
};
