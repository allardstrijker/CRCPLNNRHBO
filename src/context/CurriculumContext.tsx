import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import {
  CurriculumDossier,
  OKTPhase,
  Beroepsprofiel,
  Kerntaak,
  Deeltaak,
  Eindprestatie,
  ModuleDetail,
  WeekPlanningItem,
  LeerjaarCurriculum,
  MillerLevel,
  ZelcomLevel,
  CurriculumLevel,
  CurriculumStep,
  ORDERED_STEPS,
  StepValidationStatus,
  UploadedDocumentItem,
  StrategischThema,
  getZelcomLevel,
  STEP_DEFINITIONS,
  CurriculumProjectSummary,
  ProgrammaType,
  PROGRAMMA_TYPE_OPTIES,
  NVAOAccreditatieDossier,
  LinkedDriveFolder,
  createDefaultVisieMissieStrategie,
} from "../types";
import { PRESET_PROFIELEN, getDefaultCurriculum } from "../data/presetProfiles";
import { OFFICIAL_HBO_PROFILES } from "../data/officialHBOProfiles";
import { generatePrestatiesForDeeltaak } from "../services/prestatieGenerator";
import { generateSmartWeekSchedule, generateSmartLessonPlan } from "../utils/curriculumStep6and7";
import { generateHbsToetsdossierForModule } from "../utils/toetsdossierGenerator";
import { generateNvaoAccreditatieDossier } from "../utils/accreditatieGenerator";
import { analyzeKadersAndVisieWithAI } from "../services/geminiService";
import {
  getStepJsonFileName,
  getDossierJsonFileName,
  extractDriveFolderId,
  buildDriveFolderUrl,
  getConnectedUser,
  type RawSourceFileData,
} from "../services/googleDriveDocsService";
import {
  normalizeCurriculumCodes,
  parseKerntaakNumber,
  formatDeeltaakCode,
  parseDeeltaakNumbers,
  formatPrestatieCode,
  formatCursusCode,
} from "../utils/codeNumbering";
import {
  analyzeAndLinkStrategischeThemas,
  autoLinkDeeltakenToThemes,
  getDeeltaakLinkedThemas,
  DEELTAAK_MIN_THEMES,
  DEELTAAK_MAX_THEMES,
  ThemeLinkAnalysisResult,
  normalizeTaskCode,
} from "../utils/strategischeThemasUtil";
import { generateStep6CurriculumModules } from "../utils/step6Generator";

const STORAGE_KEY = "crcplnnrhbo_dossier_v5_clean_documents";
const ACTIVE_PROJECT_KEY = "crcplnnrhbo_active_project_id";

function getUrlProjectId(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  return params.get("project") || params.get("share") || null;
}

function getUrlDriveFolderParam(): { folderId: string; folderUrl: string } | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("driveFolder") || params.get("drive");
  if (!raw) return null;
  const id = extractDriveFolderId(raw);
  if (!id) return null;
  return {
    folderId: id,
    folderUrl: buildDriveFolderUrl(id),
  };
}

function updateUrlProjectId(projectId: string) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set("project", projectId);
  window.history.replaceState({}, "", url.toString());
}

function isPlaceholderTitle(t?: string): boolean {
  const norm = (t || "").trim().toLowerCase();
  if (!norm) return true;
  return (
    norm === "nieuw hbo curriculum" ||
    norm === "nieuw hbo curriculum (wacht op document)" ||
    norm === "hbo opleidingsprofiel" ||
    norm === "hbo opleiding" ||
    norm === "nieuwe hbo opleiding" ||
    norm === "nog geen opleidingsdocument geüpload" ||
    norm === "upload opleidingsdocument om te starten"
  );
}

function resolveProjectTitle(d: CurriculumDossier, explicitTitle?: string): string {
  const candidates = [
    explicitTitle,
    d.titel,
    d.beroepsprofiel?.opleiding,
    d.beroepsprofiel?.titel,
  ];
  for (const c of candidates) {
    if (c && !isPlaceholderTitle(c)) {
      return String(c).trim();
    }
  }
  return explicitTitle || d.titel || d.beroepsprofiel?.opleiding || d.beroepsprofiel?.titel || "Nieuw HBO Curriculum";
}

function mergeDriveFoldersList(
  existing: LinkedDriveFolder[] | undefined,
  incoming: {
    folderId?: string;
    folderName?: string;
    folderUrl?: string;
    rootFolderId?: string;
    rootFolderUrl?: string;
    ownerEmail?: string;
    sharedViaLink?: boolean;
    shareRole?: "reader" | "writer";
  }
): LinkedDriveFolder[] {
  const list = Array.isArray(existing) ? [...existing] : [];
  const resolvedId =
    incoming.folderId ||
    (incoming.folderUrl ? extractDriveFolderId(incoming.folderUrl) || undefined : undefined);
  if (!resolvedId) return list;

  const resolvedUrl = incoming.folderUrl || buildDriveFolderUrl(resolvedId);
  const existingIdx = list.findIndex((item) => item.folderId === resolvedId);
  const prevItem = existingIdx >= 0 ? list[existingIdx] : undefined;

  const entry: LinkedDriveFolder = {
    folderId: resolvedId,
    folderName: incoming.folderName || prevItem?.folderName || "Google Drive Projectmap",
    folderUrl: resolvedUrl,
    rootFolderId: incoming.rootFolderId || prevItem?.rootFolderId,
    rootFolderUrl: incoming.rootFolderUrl || prevItem?.rootFolderUrl,
    ownerEmail: incoming.ownerEmail || prevItem?.ownerEmail,
    sharedViaLink: incoming.sharedViaLink ?? prevItem?.sharedViaLink,
    shareRole: incoming.shareRole || prevItem?.shareRole,
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) {
    list[existingIdx] = entry;
  } else {
    list.unshift(entry);
  }
  return list;
}

function buildProjectSummary(
  id: string,
  d: CurriculumDossier,
  explicitTitle?: string
): CurriculumProjectSummary {
  const profiel = d.beroepsprofiel || ({} as Beroepsprofiel);
  const kerntaken = profiel.kerntaken || [];
  const deeltakenCount = kerntaken.reduce((acc, k) => acc + (k.deeltaken?.length || 0), 0);
  const modulesCount = (d.leerjaren || []).reduce((acc, j) => acc + (j.modules?.length || 0), 0);
  const totalEC = (d.leerjaren || []).reduce(
    (acc, j) => acc + (j.modules || []).reduce((mAcc, m) => mAcc + (m.ec || 0), 0),
    0
  );
  const rawStep = d.stappenStatus?.huidigeStap;
  const lastWork = d.stappenStatus?.laatsteWerkStap;
  const displayStep: CurriculumStep =
    typeof rawStep === "number" && rawStep >= 1 && rawStep <= 11
      ? rawStep
      : typeof lastWork === "number" && lastWork >= 1 && lastWork <= 11
      ? lastWork
      : rawStep ?? 0;

  const driveFolders = Array.isArray(d.driveFolders) ? d.driveFolders : [];
  const primaryFolderId = d.brondocumentenDriveFolderId || driveFolders[0]?.folderId;
  const primaryFolderUrl =
    d.brondocumentenDriveFolderUrl ||
    driveFolders[0]?.folderUrl ||
    (primaryFolderId ? buildDriveFolderUrl(primaryFolderId) : undefined);
  const driveFolderShared =
    typeof d.driveFolderSharedViaLink === "boolean"
      ? d.driveFolderSharedViaLink
      : driveFolders.some((f) => Boolean(f.sharedViaLink));

  return {
    id,
    title: resolveProjectTitle(d, explicitTitle),
    opleiding: profiel.opleiding || profiel.titel || "HBO Opleiding",
    institution: profiel.bron || "HBO Instelling",
    domain: profiel.domein || "Hoger Beroepsonderwijs",
    createdAt: d.createdAt || new Date().toISOString(),
    updatedAt: d.updatedAt || new Date().toISOString(),
    huidigeStap: displayStep,
    kerntakenCount: kerntaken.length,
    deeltakenCount,
    modulesCount,
    totalEC: totalEC || profiel.totaalEC || d.kwaliteitskader?.totaalEC || 240,
    isShared: true,
    driveFolderId: primaryFolderId,
    driveFolderUrl: primaryFolderUrl,
    driveFolderShared,
    driveFolders,
  };
}

function safeSaveToLocalStorage(projectId: string, d: CurriculumDossier) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ACTIVE_PROJECT_KEY, projectId);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
  } catch (err) {
    // Fallback if large extracted PDFs overflow the ~5MB localStorage quota
    try {
      const compact: CurriculumDossier = {
        ...d,
        aanvullendeDocumenten: (d.aanvullendeDocumenten || []).map((doc) => ({
          ...doc,
          content: doc.content && doc.content.length > 20000 ? doc.content.slice(0, 20000) : doc.content,
        })),
        beroepsprofiel: {
          ...d.beroepsprofiel,
          uploadedProfileDoc: d.beroepsprofiel?.uploadedProfileDoc
            ? {
                ...d.beroepsprofiel.uploadedProfileDoc,
                content:
                  d.beroepsprofiel.uploadedProfileDoc.content &&
                  d.beroepsprofiel.uploadedProfileDoc.content.length > 20000
                    ? d.beroepsprofiel.uploadedProfileDoc.content.slice(0, 20000)
                    : d.beroepsprofiel.uploadedProfileDoc.content,
              }
            : undefined,
          aanvullendeDocumenten: (d.beroepsprofiel?.aanvullendeDocumenten || []).map((doc) => ({
            ...doc,
            content: doc.content && doc.content.length > 20000 ? doc.content.slice(0, 20000) : doc.content,
          })),
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch (innerErr) {
      console.warn("Could not persist dossier to localStorage", innerErr || err);
    }
  }
}

export interface PendingDriveJsonSave {
  step: CurriculumStep;
  stepTitle: string;
  stepFileName: string;
  dossierFileName: string;
  approvedAt: string;
}

interface CurriculumContextType {
  dossier: CurriculumDossier;
  activePhase: OKTPhase;
  setActivePhase: (phase: OKTPhase) => void;
  selectedModuleId: string | null;
  setSelectedModuleId: (id: string | null) => void;
  isAIDrawerOpen: boolean;
  setIsAIDrawerOpen: (open: boolean) => void;
  loadPresetProfile: (id: string) => void;
  selectBeroepsprofiel: (profile: Beroepsprofiel, customTotalEC?: number) => void;
  setTotalEC: (totalEC: number) => void;
  setProgrammaType: (type: ProgrammaType, customJaren?: number, customEC?: number) => void;
  addCurriculumYear: () => void;
  removeCurriculumYear: (jaar: number) => void;
  updateBeroepsprofiel: (profiel: Partial<Beroepsprofiel>) => void;
  updateKerntaken: (kerntaken: Kerntaak[]) => void;
  updateCurriculumYears: (leerjaren: LeerjaarCurriculum[]) => void;
  updateModuleDetail: (moduleId: string, update: Partial<ModuleDetail>) => void;
  saveGeneratedArtifact: (artifact: {
    moduleId: string;
    moduleTitel: string;
    type: "leeractiviteit" | "toets" | "lesmateriaal" | "rubric" | "weekplanning";
    titel: string;
    inhoud: any;
  }) => void;
  deleteSavedArtifact: (id: string) => void;
  exportJSON: () => string;
  importJSON: (jsonStr: string) => boolean;
  importCumulativeCurriculumJSON: (
    jsonStr: string,
    currentStepHint?: CurriculumStep
  ) => { success: boolean; message: string; importedSteps: number[] };
  importCurriculumDossier: (
    dossier: CurriculumDossier,
    asNewProject?: boolean
  ) => { success: boolean; message: string };
  resetCurriculum: (fullFactoryReset?: boolean) => void;
  restartCurrentProfile: () => void;

  // Versie- en samenwerkingsbeheer (Projecten & Link Delen)
  currentProjectId: string;
  savedProjects: CurriculumProjectSummary[];
  isLoadingProject: boolean;
  isShareModalOpen: boolean;
  setIsShareModalOpen: (open: boolean) => void;
  isCurriculaModalOpen: boolean;
  setIsCurriculaModalOpen: (open: boolean) => void;
  isImportCurriculumModalOpen: boolean;
  setIsImportCurriculumModalOpen: (open: boolean) => void;
  isBrondocumentenModalOpen: boolean;
  setIsBrondocumentenModalOpen: (open: boolean) => void;
  autoOpenDriveSourcePicker: boolean;
  setAutoOpenDriveSourcePicker: (open: boolean) => void;
  openBrondocumentenWithDrive: () => void;
  pendingDriveJsonSave: PendingDriveJsonSave | null;
  dismissPendingDriveJsonSave: () => void;
  triggerStepDriveJsonPrompt: (step: CurriculumStep) => void;
  saveCurrentProject: (customTitle?: string) => Promise<string | null>;
  createNewProject: (title?: string) => Promise<string>;
  loadProject: (id: string, switchViewMode?: boolean) => Promise<boolean>;
  loadOfficialProfile: (profileIdOrOpleiding: string) => Promise<boolean>;
  deleteProject: (id: string) => Promise<boolean>;
  duplicateProject: (id: string) => Promise<string | null>;
  getShareableLink: (projectId?: string, includeDriveFolder?: boolean) => string;
  refreshProjectsList: () => Promise<void>;

  // Weergavemodus & Navigatie
  viewMode: "document" | "chapter";
  setViewMode: (mode: "document" | "chapter") => void;
  switchToStepEdit: (step: CurriculumStep) => void;

  // Stapsgewijze planning (Stap 1 t/m 9)
  currentStep: CurriculumStep;
  setCurrentStep: (step: CurriculumStep) => void;
  stepStatuses: Record<CurriculumStep, StepValidationStatus>;
  setStepValidation: (step: CurriculumStep, validation: Partial<StepValidationStatus>) => void;
  approveStep: (step: CurriculumStep) => void;
  isStepUnlocked: (step: CurriculumStep) => boolean;

  // Stap 1: Kerntaken CRUD
  addKerntaak: (kt: { code: string; titel: string; beschrijving: string; zelcomNiveau?: ZelcomLevel }) => void;
  updateKerntaak: (id: string, update: Partial<Kerntaak>) => void;
  deleteKerntaak: (id: string) => void;

  // Stap 2: Deeltaken CRUD
  addDeeltaak: (
    kerntaakId: string,
    dt: { code: string; titel: string; beschrijving: string; zelcomNiveau?: ZelcomLevel; strategischeThemas?: string[] }
  ) => void;
  updateDeeltaak: (kerntaakId: string, deeltaakId: string, update: Partial<Deeltaak>) => void;
  deleteDeeltaak: (kerntaakId: string, deeltaakId: string) => void;

  // Stap 3: Prestaties op eindniveau CRUD (maximaal 3 per deeltaak)
  addEindprestatie: (
    arg1: string,
    arg2: any,
    arg3?: any
  ) => { success: boolean; message?: string };
  updateEindprestatie: (
    arg1: string,
    arg2: any,
    arg3?: any,
    arg4?: any
  ) => void;
  deleteEindprestatie: (arg1: string, arg2: string, arg3?: string) => void;
  generateAllPrestaties: () => { success: boolean; count: number; message: string };
  generateDeeltaakPrestaties: (deeltaakId: string) => { success: boolean; message: string };

  // Documentenbeheer (Stap 1: Kaders & Brondocumenten)
  addAanvullendDocument: (doc: {
    name: string;
    category: UploadedDocumentItem["category"];
    size?: number;
    content?: string;
    duiding?: string;
    instellingOfBron?: string;
    pageCount?: number;
    status?: UploadedDocumentItem["status"];
    mimeType?: string;
    driveFileId?: string;
    driveWebViewLink?: string;
    driveSyncedAt?: string;
    rawData?: RawSourceFileData;
  }) => string;
  updateAanvullendDocument: (id: string, updates: Partial<UploadedDocumentItem>) => void;
  removeAanvullendDocument: (id: string) => void;
  setUploadedProfileDoc: (
    doc:
      | {
          name: string;
          size?: number;
          content?: string;
          mimeType?: string;
          driveFileId?: string;
          driveWebViewLink?: string;
          driveSyncedAt?: string;
          rawData?: RawSourceFileData;
        }
      | undefined
  ) => void;
  registerRawSourceFile: (docKey: string, data: RawSourceFileData) => void;
  getRawSourceFilesMap: () => Record<string, RawSourceFileData>;
  syncDriveMetadata: (updates: {
    folderId?: string;
    folderName?: string;
    folderUrl?: string;
    rootFolderId?: string;
    rootFolderUrl?: string;
    ownerEmail?: string;
    sharedViaLink?: boolean;
    shareRole?: "reader" | "writer";
    updatedProfileDoc?: Beroepsprofiel["uploadedProfileDoc"];
    updatedAanvullendeDocs?: UploadedDocumentItem[];
  }) => void;
  importDriveSourceDocs: (payload: {
    folderId?: string;
    folderName?: string;
    folderUrl?: string;
    rootFolderId?: string;
    rootFolderUrl?: string;
    ownerEmail?: string;
    sharedViaLink?: boolean;
    shareRole?: "reader" | "writer";
    uploadedProfileDoc?: Beroepsprofiel["uploadedProfileDoc"];
    aanvullendeDocumenten: UploadedDocumentItem[];
  }) => { addedCount: number; updatedCount: number; changed: boolean };
  isRegeneratingVms: boolean;
  regenerateVisieMissieFromSources: () => Promise<{ success: boolean; message: string }>;

  // Tussenstap (Stap 2): Strategische Thema's
  strategischeThemas: StrategischThema[];
  setStrategischeThemas: (themas: StrategischThema[]) => void;
  addStrategischThema: (thema: Partial<StrategischThema>) => void;
  updateStrategischThema: (id: string, update: Partial<StrategischThema>) => void;
  deleteStrategischThema: (id: string) => void;
  toggleKerntaakInThema: (themaId: string, kerntaakCode: string) => void;
  toggleDeeltaakInThema: (themaId: string, deeltaakCode: string) => void;
  toggleEindprestatieInThema: (themaId: string, prestatieCode: string) => void;
  togglePrestatieInThema: (themaId: string, prestatieCode: string) => void;
  toggleModuleInThema: (themaId: string, moduleCode: string) => void;
  autoLinkThemasToTasks: () => { success: boolean; message: string; report?: ThemeLinkAnalysisResult[] };
  autoLinkDeeltakenThemes: () => { success: boolean; message: string; adjustedCount?: number };
  analyzeAndLinkAllThemas: (themasOverride?: StrategischThema[]) => { success: boolean; message: string; report: ThemeLinkAnalysisResult[] };
  lastThemeAnalysisReport: ThemeLinkAnalysisResult[] | null;

  // AI Prompt Bibliotheek per stap (Stap 1 t/m 9)
  isPromptModalOpen: boolean;
  setIsPromptModalOpen: (open: boolean) => void;
  activePromptStep: CurriculumStep;
  setActivePromptStep: (step: CurriculumStep) => void;
  openPromptModalForStep: (step?: CurriculumStep) => void;

  // Stap 4 & 5: Cursussen & koppelregels (maximaal 1 deeltaak per 5 EC)
  addModule: (jaar: number, moduleData: Partial<ModuleDetail>) => void;
  deleteModule: (moduleId: string) => void;
  canLinkDeeltaakToModule: (moduleId: string, deeltaakCode: string) => { allowed: boolean; reason?: string };
  toggleDeeltaakInModule: (moduleId: string, deeltaakCode: string) => { success: boolean; message?: string };

  // Component import & export per stap
  exportComponentJSON: (step: CurriculumStep) => string;
  importComponentJSON: (step: CurriculumStep, jsonStr: string) => { success: boolean; message: string };
  applyImprovedStepProposal: (step: CurriculumStep, improvedData: any) => { success: boolean; message: string };

  // Reset & Regeneratie functies
  resetStep: (step: CurriculumStep) => { success: boolean; message: string };
  regenerateStep6Opleidingsprogramma: (
    scope?: "all" | "year" | "sync",
    targetYear?: number
  ) => { success: boolean; count: number; message: string };
  bulkUpdateModulesWeekplanning: (updater: (mod: ModuleDetail) => WeekPlanningItem[]) => number;

  // Stap 11: NVAO Accreditatie & Kwaliteitsborging
  updateAccreditatieDossier: (dossierUpdate: Partial<NVAOAccreditatieDossier>) => void;
  resetOrRegenerateAccreditatie: () => void;

  // Notificaties & feedback
  notificationMessage: { text: string; type: "success" | "info" | "warning" } | null;
  clearNotification: () => void;
  showNotification: (text: string, type?: "success" | "info" | "warning") => void;

  stats: {
    totalEC: number;
    year1EC: number;
    year2EC: number;
    year3EC: number;
    year4EC: number;
    has30ECInterdisciplinaryInYear3: boolean;
    allKerntakenCovered: boolean;
    millerDistribution: Record<MillerLevel, number>;
    zelcomDistribution: Record<ZelcomLevel, number>;
    totalModulesCount: number;
  };
}

const CurriculumContext = createContext<CurriculumContextType | undefined>(undefined);

function cleanDossierString(str: any): string {
  if (!str || typeof str !== "string") return "";
  return str
    .replace(/[\x00\x01-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function deduplicateUploadedDocuments(
  docs: UploadedDocumentItem[]
): UploadedDocumentItem[] {
  const result: UploadedDocumentItem[] = [];
  const indexById = new Map<string, number>();

  for (let i = 0; i < (docs || []).length; i++) {
    const raw = docs[i];
    if (!raw || typeof raw !== "object") continue;

    let id =
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id.trim()
        : `doc-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;

    const existingIdxById = indexById.get(id);
    if (existingIdxById !== undefined) {
      const existing = result[existingIdxById];
      const sameIdentity =
        existing.name === raw.name ||
        Boolean(raw.driveFileId && existing.driveFileId === raw.driveFileId);
      if (sameIdentity) {
        result[existingIdxById] = {
          ...existing,
          ...raw,
          id,
          content: raw.content || existing.content,
          duiding: raw.duiding || existing.duiding,
        };
        continue;
      }
      // Different document somehow collided on id -> assign a strictly unique id
      id = `doc-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`;
      while (indexById.has(id)) {
        id = `doc-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`;
      }
    }

    indexById.set(id, result.length);
    result.push({ ...raw, id });
  }

  return result;
}

function normalizeDossierZelcom(d: CurriculumDossier): CurriculumDossier {
  if (!d) return d;

  if (d.beroepsprofiel) {
    d.beroepsprofiel.titel = cleanDossierString(d.beroepsprofiel.titel) || "HBO Opleiding";
    d.beroepsprofiel.opleiding = cleanDossierString(d.beroepsprofiel.opleiding) || "HBO Opleiding";
    d.beroepsprofiel.beschrijving = cleanDossierString(d.beroepsprofiel.beschrijving);

    // Keep curriculum-specific aanvullendeDocumenten synchronized and deduplicated
    const topDocs = Array.isArray(d.aanvullendeDocumenten) ? d.aanvullendeDocumenten : [];
    const profileDocs = Array.isArray(d.beroepsprofiel.aanvullendeDocumenten)
      ? d.beroepsprofiel.aanvullendeDocumenten
      : [];
    const syncedDocs = deduplicateUploadedDocuments(topDocs.length > 0 ? topDocs : profileDocs);
    d.aanvullendeDocumenten = syncedDocs;
    d.beroepsprofiel.aanvullendeDocumenten = syncedDocs;

    if (!d.beroepsprofiel.visieMissieStrategie) {
      d.beroepsprofiel.visieMissieStrategie = createDefaultVisieMissieStrategie(
        d.beroepsprofiel.opleiding,
        d.beroepsprofiel.domein || "Hoger Beroepsonderwijs",
        d.beroepsprofiel.beschrijving || ""
      );
    }

    if (d.beroepsprofiel.kerntaken) {
      // Filter out any entries that are raw PDF artifacts
      d.beroepsprofiel.kerntaken = d.beroepsprofiel.kerntaken
        .filter((kt) => {
          if (!kt || !kt.titel) return false;
          if (/(?:%PDF|FlateDecode|stream|endstream|\d+\s+\d+\s+obj|\/Filter)/i.test(kt.titel)) return false;
          const clean = cleanDossierString(kt.titel);
          return clean.length >= 3;
        })
        .map((kt, ktIdx) => {
          kt.titel = cleanDossierString(kt.titel);
          kt.code = cleanDossierString(kt.code) || `KT${ktIdx + 1}`;
          const ktNum = parseKerntaakNumber(kt.code, ktIdx + 1);
          kt.beschrijving = cleanDossierString(kt.beschrijving) || `Beroepstaak: ${kt.titel}`;
          if (!kt.zelcomNiveau) kt.zelcomNiveau = getZelcomLevel(kt);

          if (kt.deeltaken) {
            kt.deeltaken = kt.deeltaken
              .filter((dt) => {
                if (!dt || !dt.titel) return false;
                if (/(?:%PDF|FlateDecode|stream|endstream|\/Filter)/i.test(dt.titel)) return false;
                return cleanDossierString(dt.titel).length >= 3;
              })
              .map((dt, dtIdx) => {
                dt.titel = cleanDossierString(dt.titel);
                const rawDtCode = cleanDossierString(dt.code);
                const dtNumMatch = rawDtCode.match(/^(?:KT|DT)\s*\d+\.(\d+)/i);
                const dtNum = dtNumMatch ? parseInt(dtNumMatch[1], 10) || dtIdx + 1 : dtIdx + 1;
                dt.code = formatDeeltaakCode(ktNum, dtNum);
                dt.beschrijving = cleanDossierString(dt.beschrijving) || `Uitvoering van deeltaak binnen ${kt.titel}`;
                if (!dt.zelcomNiveau) dt.zelcomNiveau = getZelcomLevel(dt);
                if (!dt.prestaties || dt.prestaties.length === 0) {
                  dt.prestaties = generatePrestatiesForDeeltaak(dt, kt.titel, d.beroepsprofiel?.domein);
                } else {
                  dt.prestaties.forEach((p) => {
                    p.titel = cleanDossierString(p.titel) || dt.titel;
                    if (!p.beoordelingscriteria || p.beoordelingscriteria.length === 0) {
                      p.beoordelingscriteria = [
                        `Methodische verantwoording conform HBO standaarden voor ${dt.titel}.`,
                        `Kwaliteit en praktische bruikbaarheid van het opgeleverde beroepsproduct in het werkveld.`,
                        `Stakeholderbetrokkenheid, professionele communicatie en afstemming.`,
                        `Kritische reflectie op beroepsethiek, wetgeving en continuïteit.`,
                      ];
                      if (!p.toetscriterium) p.toetscriterium = p.beoordelingscriteria[0];
                      if (!p.toetscriteria) p.toetscriteria = p.beoordelingscriteria.join(" | ");
                    }
                  });
                }
                return dt;
              });
          }
          return kt;
        });
    }
  }

  if (d.leerjaren) {
    // Gather all candidate prestaties from the dossier profile
    const allProfilePrestaties: Array<{
      id: string;
      code: string;
      titel: string;
      dtCode: string;
      dtTitel: string;
    }> = [];

    (d.beroepsprofiel?.kerntaken || []).forEach((kt) => {
      (kt.deeltaken || []).forEach((dt) => {
        (dt.prestaties || []).forEach((p) => {
          allProfilePrestaties.push({
            id: p.id || `pres-${p.code}`,
            code: p.code,
            titel: p.titel || p.omschrijving || dt.titel,
            dtCode: dt.code,
            dtTitel: dt.titel,
          });
        });
      });
    });

    d.leerjaren.forEach((lj) => {
      lj.modules?.forEach((m) => {
        m.titel = cleanDossierString(m.titel);
        if (!m.zelcomNiveau) m.zelcomNiveau = getZelcomLevel(m);

        if (m.leerprestaties && Array.isArray(m.leerprestaties) && allProfilePrestaties.length > 0) {
          const coupledDTs = m.gekoppeldeDeeltaken || [];
          const modulePres = allProfilePrestaties.filter((p) => coupledDTs.includes(p.dtCode));
          const pool = modulePres.length > 0 ? modulePres : allProfilePrestaties;

          m.leerprestaties.forEach((pi: any, idx: number) => {
            let targetP: any = null;

            // Check if current gekoppeldePrestatieCode is already valid
            if (
              pi.gekoppeldePrestatieCode &&
              pi.gekoppeldePrestatieCode !== "Algemeen" &&
              !pi.gekoppeldePrestatieCode.toLowerCase().includes("algemeen")
            ) {
              const matched = pool.find((p) => p.code === pi.gekoppeldePrestatieCode);
              if (matched) targetP = matched;
            }

            // 1. Check toetscriterium
            if (!targetP && pi.toetscriterium) {
              targetP = pool.find((p) => {
                const c = p.code.toLowerCase();
                const ch = c.replace(/\./g, "-");
                return (
                  pi.toetscriterium.toLowerCase().includes(c) ||
                  pi.toetscriterium.toLowerCase().includes(ch)
                );
              });
            }

            // 2. Check id
            if (!targetP && pi.id) {
              targetP = pool.find((p) => {
                const c = p.code.toLowerCase();
                const ch = c.replace(/\./g, "-");
                return (
                  pi.id.toLowerCase().includes(c) ||
                  pi.id.toLowerCase().includes(ch)
                );
              });
            }

            // 3. Check beschrijving or formulering
            if (!targetP) {
              const text = `${pi.beschrijving || ""} ${pi.formulering || ""}`.toLowerCase();
              targetP = pool.find((p) => {
                const c = p.code.toLowerCase();
                const ch = c.replace(/\./g, "-");
                if (text.includes(c) || text.includes(ch)) return true;
                if (p.titel && p.titel.length > 5 && text.includes(p.titel.toLowerCase())) return true;
                return false;
              });
            }

            // 4. Fallback round-robin across pool
            if (!targetP && pool.length > 0) {
              targetP = pool[idx % pool.length];
            }

            if (targetP) {
              pi.gekoppeldePrestatieCode = targetP.code;
              pi.gekoppeldePrestatieId = targetP.id;
              pi.prestatieReferentie = targetP.titel;
              if (!pi.gekoppeldeDeeltaakCode && targetP.dtCode) {
                pi.gekoppeldeDeeltaakCode = targetP.dtCode;
              }
            }
          });
        }

        // Zorg dat elke cursus geldige gekoppeldeDeeltaken heeft
        if (!m.gekoppeldeDeeltaken || m.gekoppeldeDeeltaken.length === 0) {
          const fromPis = (m.leerprestaties || [])
            .map((lp: any) => lp.gekoppeldeDeeltaak || lp.gekoppeldeDeeltaakCode)
            .filter(Boolean);
          if (fromPis.length > 0) {
            m.gekoppeldeDeeltaken = Array.from(new Set(fromPis));
          }
        }

        // Zorg dat elke cursus geldige gekoppeldeKerntaken heeft
        if (!m.gekoppeldeKerntaken || m.gekoppeldeKerntaken.length === 0) {
          if (m.gekoppeldeDeeltaken && m.gekoppeldeDeeltaken.length > 0) {
            m.gekoppeldeKerntaken = Array.from(
              new Set(
                m.gekoppeldeDeeltaken
                  .map((dt) => {
                    const match = dt.match(/^(?:KT|DT)(\d+)/i);
                    return match ? `KT${match[1]}` : "";
                  })
                  .filter(Boolean)
              )
            );
          }
        }

        // Zorg dat strategische thema's gekoppeld zijn
        const allThemas = d.beroepsprofiel?.strategischeThemas || d.strategischeThemas || [];
        if ((!m.gekoppeldeStrategischeThemas || m.gekoppeldeStrategischeThemas.length === 0) && allThemas.length > 0) {
          const linkedSt = allThemas
            .filter((st) => {
              if ((st.koppelingen?.cursussen || []).some((c) => normalizeTaskCode(c) === normalizeTaskCode(m.code))) {
                return true;
              }
              if (
                (m.gekoppeldeDeeltaken || []).some((dt) =>
                  (st.koppelingen?.deeltaken || []).some((sdt) => normalizeTaskCode(sdt) === normalizeTaskCode(dt))
                )
              ) {
                return true;
              }
              if (
                (m.gekoppeldeKerntaken || []).some((kt) =>
                  (st.koppelingen?.kerntaken || []).some((skt) => normalizeTaskCode(skt) === normalizeTaskCode(kt))
                )
              ) {
                return true;
              }
              return false;
            })
            .map((st) => st.code);

          if (linkedSt.length > 0) {
            m.gekoppeldeStrategischeThemas = linkedSt;
            m.strategischeThemas = linkedSt;
          }
        }
      });
    });
  }

  if (!d.accreditatieDossier && d.beroepsprofiel?.kerntaken && d.beroepsprofiel.kerntaken.length > 0) {
    try {
      d.accreditatieDossier = generateNvaoAccreditatieDossier(d);
    } catch (e) {
      console.warn("Could not generate initial accreditatiedossier in normalize:", e);
    }
  }

  return normalizeCurriculumCodes(d);
}

function createInitialDossier(
  presetProfile?: Beroepsprofiel,
  customTotalEC?: number,
  customOpleidingName?: string
): CurriculumDossier {
  const targetEC = customTotalEC || presetProfile?.totaalEC || 240;

  // Clean, document-driven state: if no profile provided or empty kerntaken, start fully clean & curriculum-specific
  if (!presetProfile || !presetProfile.kerntaken || presetProfile.kerntaken.length === 0) {
    const cleanName = customOpleidingName?.trim();
    const hasCustomName = Boolean(
      cleanName && cleanName !== "Upload opleidingsdocument om te starten"
    );
    const displayOpleiding = hasCustomName
      ? cleanName!
      : "Upload opleidingsdocument om te starten";
    const visieOpleiding = hasCustomName ? cleanName! : "Nieuwe HBO Opleiding";

    return {
      id: `dossier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      titel: hasCustomName
        ? cleanName!
        : "Nieuw HBO Curriculum (Wacht op document)",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      beroepsprofiel: {
        id: hasCustomName ? `prof-${Date.now()}` : "dossier-profiel-start",
        titel: hasCustomName ? cleanName! : "Nog geen opleidingsdocument geüpload",
        opleiding: displayOpleiding,
        domein: "Nader te bepalen op basis van documenten",
        bron: "Geüploade documenten",
        beschrijving:
          "Upload in Stap 1 het officiële opleidingsprofiel of beleidsdocumenten. Het curriculum wordt opgebouwd conform de landelijke en instellingskaders.",
        nlqfNiveau: 6,
        totaalEC: targetEC,
        kerntaken: [],
        uploadedProfileDoc: undefined,
        aanvullendeDocumenten: [],
        visieMissieStrategie: createDefaultVisieMissieStrategie(
          visieOpleiding,
          "Hoger Beroepsonderwijs",
          "Standaard HBO Bachelor kwalificatieniveau 6"
        ),
        onderwijskundigeKaders: {
          plompFase: "ontwerp",
          zelcomFocus: "Wordt afgeleid uit het geüploade opleidingsdocument.",
          millerFocus: "Wordt afgeleid uit de geüploade opleidingsdoelen.",
          keuzeverantwoording: "Gebaseerd op de geüploade brondocumenten.",
        },
      },
      leerjaren: [],
      kwaliteitskader: {
        totaalEC: targetEC,
        jaar3InterdisciplinairEC: targetEC >= 240 ? 30 : 0,
        millerBalans: {
          Knows: 0,
          "Knows How": 0,
          "Shows How": 0,
          Does: 0,
        },
        plompStatus: {
          ontwerp: false,
          ontwikkeling: false,
          implementatie: false,
          evaluatie: false,
        },
        constructiveAlignmentOpmerkingen: [
          "Curriculum wacht op het uploaden en analyseren van de opleidingskaders en visie in Stap 1.",
        ],
      },
      opgeslagenMaterialenArchief: [],
      aanvullendeDocumenten: [],
      brondocumentenDriveFolderId: undefined,
      brondocumentenDriveFolderUrl: undefined,
      brondocumentenGewijzigdNaVms: false,
      vmsLastGeneratedAt: undefined,
    };
  }

  const initialDocs = presetProfile.aanvullendeDocumenten
    ? [...presetProfile.aanvullendeDocumenten]
    : [];

  const initial: CurriculumDossier = {
    id: `dossier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    titel: `Curriculum ${presetProfile.titel}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    beroepsprofiel: {
      ...presetProfile,
      totaalEC: targetEC,
      uploadedProfileDoc: presetProfile.uploadedProfileDoc,
      aanvullendeDocumenten: initialDocs,
      visieMissieStrategie:
        presetProfile.visieMissieStrategie ||
        createDefaultVisieMissieStrategie(
          presetProfile.opleiding,
          presetProfile.domein,
          presetProfile.beschrijving
        ),
    },
    leerjaren: getDefaultCurriculum(presetProfile, targetEC),
    kwaliteitskader: {
      totaalEC: targetEC,
      jaar3InterdisciplinairEC: targetEC >= 240 ? 30 : 0,
      millerBalans: {
        Knows: 4,
        "Knows How": 12,
        "Shows How": 18,
        Does: 6,
      },
      plompStatus: {
        ontwerp: true,
        ontwikkeling: true,
        implementatie: false,
        evaluatie: false,
      },
      constructiveAlignmentOpmerkingen: [
        "Gebaseerd op het geüploade opleidingsdocument.",
      ],
    },
    opgeslagenMaterialenArchief: [],
    aanvullendeDocumenten: initialDocs,
    brondocumentenDriveFolderId: undefined,
    brondocumentenDriveFolderUrl: undefined,
    brondocumentenGewijzigdNaVms: false,
    vmsLastGeneratedAt: undefined,
  };

  // Ensure all modules have the 10-weeks-per-5-EC week planning with assessment, BOKSA, and lesson structure
  initial.leerjaren = initial.leerjaren.map((lj) => ({
    ...lj,
    modules: lj.modules.map((m) => {
      if (!m.weekplanning10Weken || m.weekplanning10Weken.length === 0) {
        return {
          ...m,
          weekplanning10Weken: generateSmartWeekSchedule(m, presetProfile.beschrijving),
        };
      }
      return m;
    }),
  }));

  return normalizeDossierZelcom(initial);
}

export const CurriculumProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dossier, setDossier] = useState<CurriculumDossier>(() => {
    try {
      // Clear legacy storage versions to ensure clean slate without outdated sample data
      localStorage.removeItem("crcplnnrhbo_dossier_v3");
      localStorage.removeItem("crcplnnrhbo_dossier_v2");
      localStorage.removeItem("crcplnnrhbo_dossier_v1");

      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const normalized = normalizeDossierZelcom(parsed);
        const hasOpleiding = Boolean(
          normalized.beroepsprofiel?.opleiding &&
            normalized.beroepsprofiel.opleiding !== "Upload opleidingsdocument om te starten"
        );
        const hasSourceDocs = Boolean(
          normalized.beroepsprofiel?.uploadedProfileDoc ||
            (normalized.aanvullendeDocumenten && normalized.aanvullendeDocumenten.length > 0)
        );
        // Keep valid in-progress curricula (even in Step 1/2 before kerntaken exist in Step 3)
        if (!normalized.beroepsprofiel?.kerntaken?.length && !hasOpleiding && !hasSourceDocs) {
          return createInitialDossier();
        }
        return normalized;
      }
    } catch (e) {
      console.warn("Could not load saved curriculum from localStorage", e);
    }
    return createInitialDossier();
  });

  const [activePhase, setActivePhase] = useState<OKTPhase>("ontwerp");
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [isAIDrawerOpen, setIsAIDrawerOpen] = useState<boolean>(false);
  const [isRegeneratingVms, setIsRegeneratingVms] = useState<boolean>(false);
  const rawSourceFilesRef = useRef<Record<string, RawSourceFileData>>({});

function createNormalizedStepStatuses(existing: any, targetDossier: CurriculumDossier): Record<CurriculumStep, StepValidationStatus> {
  const profiel = targetDossier.beroepsprofiel;
  const kerntaken = profiel?.kerntaken || [];
  const hasProfile = Boolean(profiel && ((profiel.opleiding && profiel.opleiding !== "Upload opleidingsdocument om te starten") || kerntaken.length > 0));
  const hasThemas = (targetDossier.strategischeThemas || profiel?.strategischeThemas || []).length > 0;
  const hasKerntaken = kerntaken.length > 0;
  const hasDeeltaken = kerntaken.some((k) => (k.deeltaken || []).length > 0);
  const hasPrestaties = kerntaken.some((k) => (k.deeltaken || []).some((d) => (d.prestaties || []).length > 0));
  const hasModules = (targetDossier.leerjaren || []).some((y) => (y.modules || []).length > 0);
  const hasBoksa = (targetDossier.leerjaren || []).some((y) => (y.modules || []).some((m) => m.cursusBoksa || m.boksa || (m.leerprestaties || []).length > 0));
  const hasToetsdossier = (targetDossier.leerjaren || []).some((y) => (y.modules || []).some((m) => m.toetsdossier || (m.leerprestaties || []).length > 0));
  const hasWeeks = (targetDossier.leerjaren || []).some((y) => (y.modules || []).some((m) => (m.weekplanning10Weken || []).length > 0));
  const hasLessons = (targetDossier.leerjaren || []).some((y) => (y.modules || []).some((m) => (m.weekplanning10Weken || []).some((w) => (w.lesopbouw?.activiteiten || []).length > 0)));

  const result: Record<CurriculumStep, StepValidationStatus> = {
    0: {
      isControlled: true,
      isApproved: true,
      dekkingScore: 100,
      bevindingen: ["Startscherm voor nieuw of bestaand curriculum."],
      waarschuwingen: [],
      sterkePunten: ["Direct kiezen tussen nieuw curriculum, opgeslagen versie of landelijk referentieprofiel."],
    },
    1: {
      isControlled: hasProfile,
      isApproved: hasProfile,
      dekkingScore: hasProfile ? 100 : 0,
      bevindingen: hasProfile ? ["Landelijk opleidingsdocument geanalyseerd."] : ["Wacht op upload van het opleidingsdocument."],
      waarschuwingen: hasProfile ? [] : ["Upload een brondocument of kies een referentieprofiel."],
      sterkePunten: hasProfile ? ["Geaccrediteerd opleidingsprofiel (NLQF 6)"] : [],
    },
    2: {
      isControlled: hasThemas,
      isApproved: hasThemas,
      dekkingScore: hasThemas ? 100 : 0,
      bevindingen: hasThemas ? ["Strategische thema's verankerd."] : [],
      waarschuwingen: [],
      sterkePunten: [],
    },
    3: {
      isControlled: hasKerntaken,
      isApproved: hasKerntaken,
      dekkingScore: hasKerntaken ? 100 : 0,
      bevindingen: hasKerntaken ? [`${kerntaken.length} kerntaken geformuleerd.`] : [],
      waarschuwingen: [],
      sterkePunten: [],
    },
    4: {
      isControlled: hasDeeltaken,
      isApproved: hasDeeltaken,
      dekkingScore: hasDeeltaken ? 100 : 0,
      bevindingen: [],
      waarschuwingen: [],
      sterkePunten: [],
    },
    5: {
      isControlled: hasPrestaties,
      isApproved: hasPrestaties,
      dekkingScore: hasPrestaties ? 100 : 0,
      bevindingen: [],
      waarschuwingen: [],
      sterkePunten: [],
    },
    6: {
      isControlled: hasModules,
      isApproved: hasModules,
      dekkingScore: hasModules ? 100 : 0,
      bevindingen: [],
      waarschuwingen: [],
      sterkePunten: [],
    },
    7: {
      isControlled: hasBoksa,
      isApproved: hasBoksa,
      dekkingScore: hasBoksa ? 100 : 0,
      bevindingen: [],
      waarschuwingen: [],
      sterkePunten: [],
    },
    8: {
      isControlled: hasToetsdossier,
      isApproved: hasToetsdossier,
      dekkingScore: hasToetsdossier ? 100 : 0,
      bevindingen: hasToetsdossier ? ["Toetsplan & Toetsdossier voor cursussen opgesteld conform de kaders."] : [],
      waarschuwingen: [],
      sterkePunten: ["Conform landelijk format Toetsplan/Toetsdossier en accreditatie-eisen Vereniging Hogescholen"],
    },
    9: {
      isControlled: hasWeeks,
      isApproved: hasWeeks,
      dekkingScore: hasWeeks ? 100 : 0,
      bevindingen: [],
      waarschuwingen: [],
      sterkePunten: [],
    },
    10: {
      isControlled: hasLessons,
      isApproved: hasLessons,
      dekkingScore: hasLessons ? 100 : 0,
      bevindingen: [],
      waarschuwingen: [],
      sterkePunten: [],
    },
    11: {
      isControlled: Boolean(targetDossier.accreditatieDossier) || hasToetsdossier,
      isApproved: Boolean(targetDossier.accreditatieDossier) || hasToetsdossier,
      dekkingScore: targetDossier.accreditatieDossier ? 100 : hasToetsdossier ? 90 : 0,
      bevindingen: targetDossier.accreditatieDossier
        ? ["NVAO Zelfevaluatie en onderbouwing van Standaard 1 t/m 4 compleet."]
        : [],
      waarschuwingen: [],
      sterkePunten: [
        "Conform NVAO Beoordelingskader HBO Opleidingen met audittrail naar alle eerdere stappen",
      ],
    },
  };

  if (existing) {
    if (existing[0] && !existing[1]) result[1] = { ...result[1], ...existing[0] };
    if (existing["0b"] && !existing[2]) result[2] = { ...result[2], ...existing["0b"] };
    if (existing[1] && !existing[3] && existing[0]) result[3] = { ...result[3], ...existing[1] };
    for (let s = 1; s <= 11; s++) {
      if (existing[s]) {
        result[s as CurriculumStep] = {
          ...result[s as CurriculumStep],
          ...existing[s],
          isApproved: result[s as CurriculumStep]?.isApproved || existing[s].isApproved,
        };
      }
    }
  }

  if (hasProfile) {
    result[1] = {
      ...result[1],
      isApproved: true,
      isControlled: true,
      dekkingScore: result[1]?.dekkingScore || 100,
    };
  }

  return result;
}

  // Stapsgewijze planning (0 t/m 11)
  const [currentStep, setCurrentStepState] = useState<CurriculumStep>(() => {
    const saved = dossier.stappenStatus?.huidigeStap;
    const savedWork = dossier.stappenStatus?.laatsteWerkStap;
    if (getUrlProjectId()) {
      if (typeof saved === "number" && saved >= 1 && saved <= 11) return saved as CurriculumStep;
      if (typeof savedWork === "number" && savedWork >= 1 && savedWork <= 11) return savedWork as CurriculumStep;
      if (saved === 0) return 0;
      return 1;
    }
    if (typeof saved === "number" && saved >= 0 && saved <= 11) {
      return saved as CurriculumStep;
    }
    return 0;
  });

  const lastWorkStepRef = useRef<CurriculumStep>(
    (() => {
      const work = dossier.stappenStatus?.laatsteWerkStap;
      if (typeof work === "number" && work >= 1 && work <= 11) return work as CurriculumStep;
      const cur = dossier.stappenStatus?.huidigeStap;
      if (typeof cur === "number" && cur >= 1 && cur <= 11) return cur as CurriculumStep;
      return 1;
    })()
  );

  // Weergavemodus: "document" (Volledig Dossier) of "chapter" (Per Stap)
  const [viewMode, setViewMode] = useState<"document" | "chapter">(() => {
    if (getUrlProjectId()) return "document";
    const saved = dossier.stappenStatus?.huidigeStap;
    if (saved === 0 || saved === undefined || dossier.beroepsprofiel?.opleiding === "Upload opleidingsdocument om te starten") {
      return "chapter";
    }
    return "document";
  });

  const [stepStatuses, setStepStatuses] = useState<Record<CurriculumStep, StepValidationStatus>>(() => {
    return createNormalizedStepStatuses(dossier.stappenStatus?.stappen, dossier);
  });

  const [currentProjectId, setCurrentProjectId] = useState<string>(() => {
    const fromUrl = getUrlProjectId();
    if (fromUrl) return fromUrl;
    try {
      const savedId = localStorage.getItem(ACTIVE_PROJECT_KEY);
      if (savedId) return savedId;
    } catch {}
    const newId = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      localStorage.setItem(ACTIVE_PROJECT_KEY, newId);
    } catch {}
    return newId;
  });

  const [savedProjects, setSavedProjects] = useState<CurriculumProjectSummary[]>([]);
  const [isLoadingProject, setIsLoadingProject] = useState<boolean>(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isCurriculaModalOpen, setIsCurriculaModalOpen] = useState<boolean>(false);
  const [isImportCurriculumModalOpen, setIsImportCurriculumModalOpen] = useState<boolean>(false);
  const [isBrondocumentenModalOpen, setIsBrondocumentenModalOpen] = useState<boolean>(false);
  const [autoOpenDriveSourcePicker, setAutoOpenDriveSourcePicker] = useState<boolean>(false);
  const [pendingDriveJsonSave, setPendingDriveJsonSave] = useState<PendingDriveJsonSave | null>(null);

  const debounceSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestStateRef = useRef({
    projectId: currentProjectId,
    dossier,
    currentStep,
    stepStatuses,
  });
  latestStateRef.current = {
    projectId: currentProjectId,
    dossier,
    currentStep,
    stepStatuses,
  };

  const upsertSavedProjectSummary = (summary: CurriculumProjectSummary) => {
    setSavedProjects((prev) => {
      const filtered = (prev || []).filter((p) => p.id !== summary.id);
      const next = [summary, ...filtered];
      next.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      return next;
    });
  };

  const persistProjectToServer = async (
    targetId: string,
    targetDossier: CurriculumDossier,
    opts?: {
      title?: string;
      keepalive?: boolean;
      stepOverride?: CurriculumStep;
      statusesOverride?: Record<CurriculumStep, StepValidationStatus>;
      skipRefresh?: boolean;
    }
  ): Promise<boolean> => {
    if (debounceSaveTimerRef.current) {
      clearTimeout(debounceSaveTimerRef.current);
      debounceSaveTimerRef.current = null;
    }
    const activeStep = opts?.stepOverride ?? latestStateRef.current.currentStep;
    const activeStatuses = opts?.statusesOverride ?? latestStateRef.current.stepStatuses;
    const activeWorkStep: CurriculumStep =
      activeStep >= 1
        ? activeStep
        : targetDossier.stappenStatus?.laatsteWerkStap && targetDossier.stappenStatus.laatsteWerkStap >= 1
        ? targetDossier.stappenStatus.laatsteWerkStap
        : lastWorkStepRef.current;

    const resolvedTitle = resolveProjectTitle(targetDossier, opts?.title);
    const enrichedDossier: CurriculumDossier = {
      ...targetDossier,
      titel: isPlaceholderTitle(targetDossier.titel) ? resolvedTitle : targetDossier.titel,
      stappenStatus: {
        huidigeStap: activeStep,
        laatsteWerkStap: activeWorkStep,
        stappen: activeStatuses,
      },
    };

    safeSaveToLocalStorage(targetId, enrichedDossier);
    upsertSavedProjectSummary(buildProjectSummary(targetId, enrichedDossier, resolvedTitle));

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: Boolean(opts?.keepalive),
        body: JSON.stringify({
          id: targetId,
          title: resolvedTitle,
          dossier: enrichedDossier,
        }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.project) {
          upsertSavedProjectSummary(data.project);
        } else if (!opts?.skipRefresh) {
          await refreshProjectsList();
        }
        return true;
      }
    } catch (err) {
      console.warn("Background project save error:", err);
    }
    return false;
  };

  const setCurrentStep = (step: CurriculumStep) => {
    if (step >= 1 && step <= 11) {
      lastWorkStepRef.current = step;
    }
    setCurrentStepState(step);
    const cur = latestStateRef.current;
    const nextDossier: CurriculumDossier = {
      ...cur.dossier,
      stappenStatus: {
        huidigeStap: step,
        laatsteWerkStap:
          step >= 1
            ? step
            : cur.dossier.stappenStatus?.laatsteWerkStap || lastWorkStepRef.current,
        stappen: cur.stepStatuses,
      },
    };
    latestStateRef.current = { ...cur, currentStep: step, dossier: nextDossier };
    safeSaveToLocalStorage(cur.projectId, nextDossier);
    // Persist active step transitions immediately so reloading preserves exact progress
    if (cur.projectId && (step >= 1 || !isPlaceholderTitle(cur.dossier.beroepsprofiel?.opleiding))) {
      persistProjectToServer(cur.projectId, nextDossier, {
        stepOverride: step,
        statusesOverride: cur.stepStatuses,
        skipRefresh: true,
      });
    }
  };

  const switchToStepEdit = (step: CurriculumStep) => {
    setCurrentStep(step);
    setViewMode("chapter");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openBrondocumentenWithDrive = () => {
    setAutoOpenDriveSourcePicker(true);
    setIsBrondocumentenModalOpen(true);
  };

  const dismissPendingDriveJsonSave = () => {
    setPendingDriveJsonSave(null);
  };

  const triggerStepDriveJsonPrompt = (step: CurriculumStep) => {
    if (step < 1) return;
    const def = STEP_DEFINITIONS.find((d) => d.step === step);
    const opleidingName = dossier.beroepsprofiel?.opleiding;
    setPendingDriveJsonSave({
      step,
      stepTitle: def?.titel || `Stap ${step}`,
      stepFileName: getStepJsonFileName(step, opleidingName),
      dossierFileName: getDossierJsonFileName(opleidingName),
      approvedAt: new Date().toISOString(),
    });
  };

  const [notificationMessage, setNotificationMessage] = useState<{
    text: string;
    type: "success" | "info" | "warning";
  } | null>(null);

  const showNotification = (
    text: string,
    type: "success" | "info" | "warning" = "success"
  ) => {
    setNotificationMessage({ text, type });
  };

  const clearNotification = () => {
    setNotificationMessage(null);
  };

  const [lastThemeAnalysisReport, setLastThemeAnalysisReport] = useState<ThemeLinkAnalysisResult[] | null>(null);
  const [isPromptModalOpen, setIsPromptModalOpen] = useState<boolean>(false);
  const [activePromptStep, setActivePromptStep] = useState<CurriculumStep>(1);

  const openPromptModalForStep = (step?: CurriculumStep) => {
    if (step) setActivePromptStep(step);
    else setActivePromptStep(currentStep);
    setIsPromptModalOpen(true);
  };

  const refreshProjectsList = async () => {
    try {
      const res = await fetch("/api/projects");
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.projects)) {
          setSavedProjects(data.projects);
        }
      }
    } catch (err) {
      console.warn("Could not fetch projects list", err);
    }
  };

  // Initial load: check URL parameter or synchronize active project with server
  useEffect(() => {
    let isMounted = true;
    const resolveTargetStepFromDossier = (norm: CurriculumDossier): CurriculumStep => {
      const rawStep = norm.stappenStatus?.huidigeStap;
      const lastWork = norm.stappenStatus?.laatsteWerkStap;
      if (typeof rawStep === "number" && rawStep >= 1 && rawStep <= 11) {
        return rawStep as CurriculumStep;
      }
      if (typeof lastWork === "number" && lastWork >= 1 && lastWork <= 11) {
        return lastWork as CurriculumStep;
      }
      if (rawStep === 0) return 0;
      if ((norm.beroepsprofiel?.kerntaken?.length || 0) > 0) return 3;
      return 1;
    };

    const applyUrlDriveFolder = (base: CurriculumDossier): CurriculumDossier => {
      const urlDrive = getUrlDriveFolderParam();
      if (!urlDrive) return base;
      const mergedFolders = mergeDriveFoldersList(base.driveFolders, {
        folderId: urlDrive.folderId,
        folderName: resolveProjectTitle(base),
        folderUrl: urlDrive.folderUrl,
        sharedViaLink: true,
      });
      return {
        ...base,
        brondocumentenDriveFolderId: base.brondocumentenDriveFolderId || urlDrive.folderId,
        brondocumentenDriveFolderUrl: base.brondocumentenDriveFolderUrl || urlDrive.folderUrl,
        driveFolderSharedViaLink: base.driveFolderSharedViaLink ?? true,
        driveFolders: mergedFolders,
      };
    };

    const initProject = async () => {
      const urlId = getUrlProjectId();
      if (urlId) {
        try {
          setIsLoadingProject(true);
          const res = await fetch(`/api/projects/${urlId}`);
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.project?.dossier && isMounted) {
              const normalized = applyUrlDriveFolder(normalizeDossierZelcom(data.project.dossier));
              const targetStep = resolveTargetStepFromDossier(normalized);
              if (targetStep >= 1) lastWorkStepRef.current = targetStep;
              setDossier(normalized);
              setCurrentProjectId(urlId);
              safeSaveToLocalStorage(urlId, normalized);
              setCurrentStepState(targetStep);
              setStepStatuses(createNormalizedStepStatuses(normalized.stappenStatus?.stappen, normalized));
              showNotification(
                `Uitwerking '${data.summary?.title || resolveProjectTitle(normalized)}' succesvol geladen!`,
                "info"
              );
            }
          }
        } catch (e) {
          console.warn("Error loading project from URL:", e);
        } finally {
          if (isMounted) setIsLoadingProject(false);
        }
      } else {
        updateUrlProjectId(currentProjectId);
        // Check if server holds a newer or existing copy for currentProjectId
        try {
          const res = await fetch(`/api/projects/${currentProjectId}`);
          if (res.ok && isMounted) {
            const data = await res.json();
            if (data.success && data.project?.dossier) {
              const serverDossier = applyUrlDriveFolder(normalizeDossierZelcom(data.project.dossier));
              const serverTime = new Date(data.project.updatedAt || serverDossier.updatedAt || 0).getTime();
              const localCur = latestStateRef.current.dossier;
              const localTime = new Date(localCur.updatedAt || 0).getTime();
              const localIsBlank =
                isPlaceholderTitle(localCur.beroepsprofiel?.opleiding) &&
                !(localCur.beroepsprofiel?.kerntaken?.length) &&
                !(localCur.aanvullendeDocumenten?.length);

              if (localIsBlank || serverTime > localTime) {
                const targetStep = resolveTargetStepFromDossier(serverDossier);
                if (targetStep >= 1) lastWorkStepRef.current = targetStep;
                setDossier(serverDossier);
                setCurrentStepState(targetStep);
                setStepStatuses(createNormalizedStepStatuses(serverDossier.stappenStatus?.stappen, serverDossier));
                safeSaveToLocalStorage(currentProjectId, serverDossier);
              } else if (getUrlDriveFolderParam()) {
                const updatedLocal = applyUrlDriveFolder(localCur);
                setDossier(updatedLocal);
                safeSaveToLocalStorage(currentProjectId, updatedLocal);
              }
            }
          } else if (isMounted && getUrlDriveFolderParam()) {
            const updatedLocal = applyUrlDriveFolder(latestStateRef.current.dossier);
            setDossier(updatedLocal);
            safeSaveToLocalStorage(currentProjectId, updatedLocal);
          }
        } catch {
          if (isMounted && getUrlDriveFolderParam()) {
            const updatedLocal = applyUrlDriveFolder(latestStateRef.current.dossier);
            setDossier(updatedLocal);
            safeSaveToLocalStorage(currentProjectId, updatedLocal);
          }
        }
      }
      await refreshProjectsList();
    };

    initProject();
    return () => {
      isMounted = false;
    };
  }, []);

  // Sync step status back into dossier without wiping laatsteWerkStap when visiting Step 0
  useEffect(() => {
    if (currentStep >= 1 && currentStep <= 11) {
      lastWorkStepRef.current = currentStep;
    }
    setDossier((prev) => {
      const prevWork = prev.stappenStatus?.laatsteWerkStap;
      const nextWork =
        currentStep >= 1
          ? currentStep
          : prevWork && prevWork >= 1
          ? prevWork
          : lastWorkStepRef.current;
      return {
        ...prev,
        stappenStatus: {
          huidigeStap: currentStep,
          laatsteWerkStap: nextWork,
          stappen: stepStatuses,
        },
      };
    });
  }, [currentStep, stepStatuses]);

  // Flush unsaved changes on tab hide or page unload
  useEffect(() => {
    const flushNow = () => {
      const cur = latestStateRef.current;
      const resolvedTitle = resolveProjectTitle(cur.dossier);
      if (isPlaceholderTitle(resolvedTitle) && !(cur.dossier.aanvullendeDocumenten?.length) && !(cur.dossier.beroepsprofiel?.kerntaken?.length)) {
        safeSaveToLocalStorage(cur.projectId, cur.dossier);
        return;
      }
      const activeWork: CurriculumStep =
        cur.currentStep >= 1
          ? cur.currentStep
          : cur.dossier.stappenStatus?.laatsteWerkStap || lastWorkStepRef.current;
      const payloadDossier: CurriculumDossier = {
        ...cur.dossier,
        titel: isPlaceholderTitle(cur.dossier.titel) ? resolvedTitle : cur.dossier.titel,
        stappenStatus: {
          huidigeStap: cur.currentStep,
          laatsteWerkStap: activeWork,
          stappen: cur.stepStatuses,
        },
      };
      safeSaveToLocalStorage(cur.projectId, payloadDossier);
      try {
        fetch("/api/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            id: cur.projectId,
            title: resolvedTitle,
            dossier: payloadDossier,
          }),
        }).catch(() => {});
      } catch {}
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    window.addEventListener("beforeunload", flushNow);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("beforeunload", flushNow);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  // Auto-save to localStorage AND server whenever dossier or currentProjectId changes
  useEffect(() => {
    safeSaveToLocalStorage(currentProjectId, dossier);
    updateUrlProjectId(currentProjectId);

    const hasRealContent =
      !isPlaceholderTitle(resolveProjectTitle(dossier)) ||
      (dossier.aanvullendeDocumenten?.length || 0) > 0 ||
      (dossier.beroepsprofiel?.kerntaken?.length || 0) > 0 ||
      Boolean(dossier.beroepsprofiel?.uploadedProfileDoc) ||
      Boolean(dossier.brondocumentenDriveFolderId) ||
      (dossier.driveFolders?.length || 0) > 0;

    if (hasRealContent) {
      upsertSavedProjectSummary(buildProjectSummary(currentProjectId, dossier));
    }

    if (debounceSaveTimerRef.current) {
      clearTimeout(debounceSaveTimerRef.current);
    }

    debounceSaveTimerRef.current = setTimeout(async () => {
      try {
        const resolvedTitle = resolveProjectTitle(dossier);
        const res = await fetch("/api/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: currentProjectId,
            title: resolvedTitle,
            dossier: {
              ...dossier,
              titel: isPlaceholderTitle(dossier.titel) ? resolvedTitle : dossier.titel,
            },
          }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.project) {
            upsertSavedProjectSummary(data.project);
          } else {
            refreshProjectsList();
          }
        }
      } catch (err) {
        console.warn("Background project save error:", err);
      }
    }, 600);

    return () => {
      if (debounceSaveTimerRef.current) {
        clearTimeout(debounceSaveTimerRef.current);
      }
    };
  }, [dossier, currentProjectId]);

  const isStepUnlocked = (step: CurriculumStep): boolean => {
    if (step === 0 || step === 1) return true;
    const idx = ORDERED_STEPS.indexOf(step);
    if (idx <= 0) return true;
    const prev = ORDERED_STEPS[idx - 1];
    if (stepStatuses[prev]?.isApproved) return true;

    // Auto-unlock if the dossier already contains data for this step or prior steps
    const profiel = dossier?.beroepsprofiel;
    const kerntaken = profiel?.kerntaken || [];
    const hasThemas = (dossier?.strategischeThemas || profiel?.strategischeThemas || []).length > 0;
    const hasKerntaken = kerntaken.length > 0;
    const hasDeeltaken = kerntaken.some((k) => (k.deeltaken || []).length > 0);
    const hasPrestaties = kerntaken.some((k) =>
      (k.deeltaken || []).some((d) => (d.prestaties || []).length > 0)
    );
    const hasModules = (dossier?.leerjaren || []).some((y) => (y.modules || []).length > 0);
    const hasActiveProfile = Boolean(
      profiel &&
      profiel.opleiding &&
      profiel.opleiding !== "Upload opleidingsdocument om te starten"
    );

    if (step === 2 && (hasThemas || hasKerntaken || hasActiveProfile)) return true;
    if (step === 3 && (hasKerntaken || hasThemas || hasActiveProfile)) return true;
    if (step === 4 && (hasDeeltaken || hasKerntaken)) return true;
    if (step === 5 && (hasPrestaties || hasDeeltaken)) return true;
    if (step === 6 && (hasModules || hasPrestaties)) return true;
    if (step === 7 && hasModules) return true;
    if (step === 8 && hasModules) return true;
    if (step === 9 && hasModules) return true;
    if (step === 10 && hasModules) return true;
    if (step === 11 && (hasModules || Boolean(dossier?.accreditatieDossier))) return true;

    return false;
  };

  const approveStep = (step: CurriculumStep) => {
    const cur = latestStateRef.current;
    const nextStatuses: Record<CurriculumStep, StepValidationStatus> = {
      ...cur.stepStatuses,
      [step]: {
        ...cur.stepStatuses[step],
        isApproved: true,
        isControlled: true,
        controlledAt: new Date().toISOString(),
      },
    };
    const idx = ORDERED_STEPS.indexOf(step);
    const nextStep: CurriculumStep =
      idx >= 0 && idx < ORDERED_STEPS.length - 1 ? ORDERED_STEPS[idx + 1] : step;

    if (nextStep >= 1) {
      lastWorkStepRef.current = nextStep;
    }

    const updatedDossier: CurriculumDossier = {
      ...cur.dossier,
      updatedAt: new Date().toISOString(),
      stappenStatus: {
        huidigeStap: nextStep,
        laatsteWerkStap: nextStep >= 1 ? nextStep : cur.dossier.stappenStatus?.laatsteWerkStap || lastWorkStepRef.current,
        stappen: nextStatuses,
      },
    };

    latestStateRef.current = {
      ...cur,
      currentStep: nextStep,
      stepStatuses: nextStatuses,
      dossier: updatedDossier,
    };

    setStepStatuses(nextStatuses);
    setCurrentStepState(nextStep);
    setDossier(updatedDossier);
    persistProjectToServer(cur.projectId, updatedDossier, {
      stepOverride: nextStep,
      statusesOverride: nextStatuses,
    });

    if (step >= 1) {
      triggerStepDriveJsonPrompt(step);
    }
  };

  const setStepValidation = (step: CurriculumStep, validation: Partial<StepValidationStatus>) => {
    const cur = latestStateRef.current;
    const nextStatuses: Record<CurriculumStep, StepValidationStatus> = {
      ...cur.stepStatuses,
      [step]: {
        ...cur.stepStatuses[step],
        ...validation,
        isControlled: true,
        controlledAt: new Date().toISOString(),
      },
    };
    const updatedDossier: CurriculumDossier = {
      ...cur.dossier,
      updatedAt: new Date().toISOString(),
      stappenStatus: {
        huidigeStap: cur.currentStep,
        laatsteWerkStap: cur.currentStep >= 1 ? cur.currentStep : cur.dossier.stappenStatus?.laatsteWerkStap || lastWorkStepRef.current,
        stappen: nextStatuses,
      },
    };

    latestStateRef.current = {
      ...cur,
      stepStatuses: nextStatuses,
      dossier: updatedDossier,
    };

    setStepStatuses(nextStatuses);
    setDossier(updatedDossier);
    persistProjectToServer(cur.projectId, updatedDossier, {
      stepOverride: cur.currentStep,
      statusesOverride: nextStatuses,
      skipRefresh: true,
    });
  };

  // Stap 1: Kerntaken CRUD
  const addKerntaak = (kt: { code: string; titel: string; beschrijving: string; zelcomNiveau?: ZelcomLevel }) => {
    setDossier((prev) => {
      const newKt: Kerntaak = {
        id: `kt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: kt.code || `KT${prev.beroepsprofiel.kerntaken.length + 1}`,
        titel: kt.titel,
        beschrijving: kt.beschrijving,
        zelcomNiveau: kt.zelcomNiveau || "Midden",
        deeltaken: [],
      };
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: [...prev.beroepsprofiel.kerntaken, newKt],
        },
      };
    });
  };

  const updateKerntaak = (id: string, update: Partial<Kerntaak>) => {
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      beroepsprofiel: {
        ...prev.beroepsprofiel,
        kerntaken: prev.beroepsprofiel.kerntaken.map((k) =>
          k.id === id ? { ...k, ...update } : k
        ),
      },
    }));
  };

  const deleteKerntaak = (id: string) => {
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      beroepsprofiel: {
        ...prev.beroepsprofiel,
        kerntaken: prev.beroepsprofiel.kerntaken.filter((k) => k.id !== id),
      },
    }));

    // Reset approval and require re-analysis/re-evaluation
    setStepStatuses((prev) => ({
      ...prev,
      1: {
        ...prev[1],
        isApproved: false,
        isControlled: false,
        waarschuwingen: [
          ...(prev[1]?.waarschuwingen || []).filter((w) => !w.includes("verwijderd")),
          "Er is een kerntaak verwijderd. Controleer en heranalyseer de dekking van het opleidingsdocument.",
        ],
      },
      2: {
        ...prev[2],
        isApproved: false,
      },
      3: {
        ...prev[3],
        isApproved: false,
      },
    }));
  };

  // Stap 2: Deeltaken CRUD
  const addDeeltaak = (
    kerntaakId: string,
    dt: { code: string; titel: string; beschrijving: string; zelcomNiveau?: ZelcomLevel; strategischeThemas?: string[] }
  ) => {
    setDossier((prev) => {
      const existingThemas = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      let assignedCode = dt.code;
      const clampedThemes = Array.from(new Set(dt.strategischeThemas || [])).slice(0, DEELTAAK_MAX_THEMES);

      const updatedKerntaken = prev.beroepsprofiel.kerntaken.map((kt) => {
        if (kt.id !== kerntaakId) return kt;
        const kNum = parseKerntaakNumber(kt.code, 1);
        const nextDtNum = (kt.deeltaken?.length || 0) + 1;
        const defaultDtCode = formatDeeltaakCode(kNum, nextDtNum);
        const rawCode = (dt.code || "").trim();
        const dtSubMatch = rawCode.match(/^(?:KT|DT)?\s*(?:\d+\.)?(\d+)/i);
        const formattedInputCode = /^DT\s*\d+\.\d+/i.test(rawCode)
          ? rawCode.replace(/\s+/g, "").toUpperCase()
          : /^KT\s*\d+\.\d+/i.test(rawCode)
          ? rawCode.replace(/^KT\s*/i, "DT").replace(/\s+/g, "").toUpperCase()
          : dtSubMatch
          ? formatDeeltaakCode(kNum, parseInt(dtSubMatch[1], 10) || nextDtNum)
          : defaultDtCode;
        assignedCode = formattedInputCode || defaultDtCode;
        const newDt: Deeltaak = {
          id: `dt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          code: assignedCode,
          titel: dt.titel,
          beschrijving: dt.beschrijving,
          zelcomNiveau: dt.zelcomNiveau || kt.zelcomNiveau || "Midden",
          prestaties: [],
          strategischeThemas: clampedThemes,
        };
        return {
          ...kt,
          deeltaken: [...(kt.deeltaken || []), newDt],
        };
      });

      const normAssigned = normalizeTaskCode(assignedCode);
      const updatedThemas = existingThemas.map((st) => {
        const shouldLink = clampedThemes.some(
          (c) => normalizeTaskCode(c) === normalizeTaskCode(st.code) || c === st.id
        );
        const currentDtLinks = st.koppelingen?.deeltaken || [];
        const hasLink = currentDtLinks.some((c) => normalizeTaskCode(c) === normAssigned);
        if (shouldLink && !hasLink) {
          return {
            ...st,
            koppelingen: {
              ...st.koppelingen,
              deeltaken: [...currentDtLinks, assignedCode],
            },
          };
        }
        return st;
      });

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: updatedThemas,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
          strategischeThemas: updatedThemas,
        },
      };
    });
  };

  const updateDeeltaak = (kerntaakId: string, deeltaakId: string, update: Partial<Deeltaak>) => {
    setDossier((prev) => {
      const existingThemas = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      let oldCode = "";
      let nextCode = "";
      const clampedThemes = update.strategischeThemas
        ? Array.from(new Set(update.strategischeThemas)).slice(0, DEELTAAK_MAX_THEMES)
        : undefined;

      const updatedKerntaken = prev.beroepsprofiel.kerntaken.map((kt) => {
        if (kt.id !== kerntaakId) return kt;
        const normalizedCode = update.code
          ? /^KT\s*\d+\.\d+/i.test(update.code.trim())
            ? update.code.trim().replace(/^KT\s*/i, "DT").replace(/\s+/g, "").toUpperCase()
            : update.code.trim()
          : undefined;
        return {
          ...kt,
          deeltaken: (kt.deeltaken || []).map((dt) => {
            if (dt.id !== deeltaakId) return dt;
            oldCode = dt.code;
            nextCode = normalizedCode || dt.code;
            return {
              ...dt,
              ...update,
              ...(normalizedCode ? { code: normalizedCode } : {}),
              ...(clampedThemes ? { strategischeThemas: clampedThemes } : {}),
            };
          }),
        };
      });

      let updatedThemas = existingThemas;
      if (oldCode && (clampedThemes !== undefined || oldCode !== nextCode)) {
        const normOld = normalizeTaskCode(oldCode);
        const normNext = normalizeTaskCode(nextCode || oldCode);
        updatedThemas = existingThemas.map((st) => {
          const filteredLinks = (st.koppelingen?.deeltaken || []).filter(
            (c) => normalizeTaskCode(c) !== normOld && normalizeTaskCode(c) !== normNext
          );
          const shouldLink =
            clampedThemes !== undefined
              ? clampedThemes.some(
                  (c) => normalizeTaskCode(c) === normalizeTaskCode(st.code) || c === st.id
                )
              : (st.koppelingen?.deeltaken || []).some((c) => normalizeTaskCode(c) === normOld);
          return {
            ...st,
            koppelingen: {
              ...st.koppelingen,
              deeltaken: shouldLink ? [...filteredLinks, nextCode || oldCode] : filteredLinks,
            },
          };
        });
      }

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: updatedThemas,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
          strategischeThemas: updatedThemas,
        },
      };
    });
  };

  const deleteDeeltaak = (kerntaakId: string, deeltaakId: string) => {
    setDossier((prev) => {
      let deletedCode = "";
      const updatedKerntaken = prev.beroepsprofiel.kerntaken.map((kt) => {
        if (kt.id !== kerntaakId) return kt;
        const target = (kt.deeltaken || []).find((dt) => dt.id === deeltaakId);
        if (target) deletedCode = target.code;
        return {
          ...kt,
          deeltaken: (kt.deeltaken || []).filter((dt) => dt.id !== deeltaakId),
        };
      });
      const existingThemas = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      const updatedThemas = deletedCode
        ? existingThemas.map((st) => ({
            ...st,
            koppelingen: {
              ...st.koppelingen,
              deeltaken: (st.koppelingen?.deeltaken || []).filter(
                (c) => normalizeTaskCode(c) !== normalizeTaskCode(deletedCode)
              ),
            },
          }))
        : existingThemas;

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: updatedThemas,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
          strategischeThemas: updatedThemas,
        },
      };
    });
  };

  // Stap 3: Prestaties op eindniveau CRUD (maximaal 3 per deeltaak)
  const addEindprestatie = (
    arg1: string,
    arg2: any,
    arg3?: any
  ): { success: boolean; message?: string } => {
    // Supports both (deeltaakId, ep) and (kerntaakId, deeltaakId, ep)
    const targetDtId = arg3 ? arg2 : arg1;
    const epData = arg3 ? arg3 : arg2;

    let targetDt: Deeltaak | undefined;
    for (const k of dossier.beroepsprofiel.kerntaken) {
      const match = k.deeltaken?.find((d) => d.id === targetDtId || d.code === targetDtId);
      if (match) {
        targetDt = match;
        break;
      }
    }

    if (!targetDt) {
      return { success: false, message: "Deeltaak niet gevonden." };
    }

    if ((targetDt.prestaties?.length || 0) >= 3) {
      return {
        success: false,
        message: "Een deeltaak mag maximaal 3 prestaties op eindniveau bevatten.",
      };
    }

    setDossier((prev) => {
      const updatedKerntaken = prev.beroepsprofiel.kerntaken.map((k) => ({
        ...k,
        deeltaken: (k.deeltaken || []).map((d) => {
          if (d.id !== targetDtId && d.code !== targetDtId) return d;
          const currentList = d.prestaties || [];
          const { k: kNum, d: dNum } = parseDeeltaakNumbers(d.code, 1, 1);
          const nextPNum = currentList.length + 1;
          const defaultPCode = formatPrestatieCode(kNum, dNum, nextPNum);
          const criteria = epData.beoordelingscriteria || [
            `Methodische verantwoording conform HBO standaarden voor ${d.titel}.`,
            `Kwaliteit en praktische toepasbaarheid van het beroepsproduct.`,
            `Stakeholderbetrokkenheid en professionele afstemming.`,
          ];
          const newEp: Eindprestatie = {
            id: `ep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            code: epData.code ? (epData.code.startsWith("P") ? epData.code : defaultPCode) : defaultPCode,
            titel: epData.titel || epData.omschrijving || `Prestatie ${nextPNum}`,
            omschrijving: epData.omschrijving || epData.beschrijving || epData.titel || "",
            beschrijving: epData.beschrijving || epData.omschrijving || "",
            zelcomNiveau: epData.zelcomNiveau || d.zelcomNiveau || "Hoog",
            toetscriterium: epData.toetscriterium || criteria[0] || "",
            toetscriteria: epData.toetscriteria || criteria.join(" | "),
            beoordelingscriteria: criteria,
          };
          return {
            ...d,
            prestaties: [...currentList, newEp],
          };
        }),
      }));

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
        },
      };
    });

    return { success: true };
  };

  const updateEindprestatie = (
    arg1: string,
    arg2: any,
    arg3?: any,
    arg4?: any
  ) => {
    // Supports (deeltaakId, prestatieId, update) and (kerntaakId, deeltaakId, prestatieId, update)
    const targetDtId = arg4 ? arg2 : arg1;
    const targetPresId = arg4 ? arg3 : arg2;
    const update = arg4 ? arg4 : arg3;

    setDossier((prev) => {
      const updatedKerntaken = prev.beroepsprofiel.kerntaken.map((k) => ({
        ...k,
        deeltaken: (k.deeltaken || []).map((d) => {
          if (d.id !== targetDtId && d.code !== targetDtId) return d;
          return {
            ...d,
            prestaties: (d.prestaties || []).map((p) =>
              p.id === targetPresId || p.code === targetPresId ? { ...p, ...update } : p
            ),
          };
        }),
      }));
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
        },
      };
    });
  };

  const deleteEindprestatie = (arg1: string, arg2: string, arg3?: string) => {
    // Supports (deeltaakId, prestatieId) and (kerntaakId, deeltaakId, prestatieId)
    const targetDtId = arg3 ? arg2 : arg1;
    const targetPresId = arg3 ? arg3 : arg2;

    setDossier((prev) => {
      const updatedKerntaken = prev.beroepsprofiel.kerntaken.map((k) => ({
        ...k,
        deeltaken: (k.deeltaken || []).map((d) => {
          if (d.id !== targetDtId && d.code !== targetDtId) return d;
          return {
            ...d,
            prestaties: (d.prestaties || []).filter(
              (p) => p.id !== targetPresId && p.code !== targetPresId
            ),
          };
        }),
      }));
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
        },
      };
    });
  };

  const generateAllPrestaties = () => {
    let generatedCount = 0;
    setDossier((prev) => {
      const updatedKerntaken = prev.beroepsprofiel.kerntaken.map((kt) => ({
        ...kt,
        deeltaken: (kt.deeltaken || []).map((dt) => {
          const newPrestaties = generatePrestatiesForDeeltaak(dt, kt.titel, prev.beroepsprofiel.domein);
          generatedCount += newPrestaties.length;
          return {
            ...dt,
            prestaties: newPrestaties,
          };
        }),
      }));
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
        },
      };
    });
    return {
      success: true,
      count: generatedCount,
      message: `Prestaties op eindniveau inclusief beoordelingscriteria succesvol gegenereerd voor alle deeltaken (${generatedCount} prestaties).`,
    };
  };

  const generateDeeltaakPrestaties = (deeltaakId: string) => {
    let found = false;
    setDossier((prev) => {
      const updatedKerntaken = prev.beroepsprofiel.kerntaken.map((kt) => ({
        ...kt,
        deeltaken: (kt.deeltaken || []).map((dt) => {
          if (dt.id === deeltaakId || dt.code === deeltaakId) {
            found = true;
            return {
              ...dt,
              prestaties: generatePrestatiesForDeeltaak(dt, kt.titel, prev.beroepsprofiel.domein),
            };
          }
          return dt;
        }),
      }));
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
        },
      };
    });
    return {
      success: found,
      message: found
        ? "Prestaties inclusief beoordelingscriteria gegenereerd voor de deeltaak."
        : "Deeltaak niet gevonden.",
    };
  };

  // Documentenbeheer (Stap 1: Kaders & Brondocumenten)
  const registerRawSourceFile = (docKey: string, data: RawSourceFileData) => {
    rawSourceFilesRef.current[docKey] = data;
  };

  const getRawSourceFilesMap = () => rawSourceFilesRef.current;

  const addAanvullendDocument = (doc: {
    name: string;
    category: UploadedDocumentItem["category"];
    size?: number;
    content?: string;
    duiding?: string;
    instellingOfBron?: string;
    pageCount?: number;
    status?: UploadedDocumentItem["status"];
    mimeType?: string;
    driveFileId?: string;
    driveWebViewLink?: string;
    driveSyncedAt?: string;
    rawData?: RawSourceFileData;
  }): string => {
    const uniqueSuffix =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().slice(0, 8)
        : `${Math.random().toString(36).slice(2, 8)}-${Math.floor(Math.random() * 10000)}`;
    const newId = `doc-${Date.now()}-${uniqueSuffix}`;
    if (doc.rawData) {
      rawSourceFilesRef.current[newId] = doc.rawData;
      rawSourceFilesRef.current[doc.name] = doc.rawData;
    }
    const newDoc: UploadedDocumentItem = {
      id: newId,
      name: doc.name,
      category: doc.category,
      size: doc.size,
      uploadedAt: new Date().toISOString(),
      content: doc.content,
      duiding: doc.duiding,
      instellingOfBron: doc.instellingOfBron,
      pageCount: doc.pageCount,
      status: doc.status || "richtinggevend",
      mimeType: doc.mimeType,
      driveFileId: doc.driveFileId,
      driveWebViewLink: doc.driveWebViewLink,
      driveSyncedAt: doc.driveSyncedAt,
    };
    setDossier((prev) => {
      const currentList = prev.aanvullendeDocumenten || [];
      const updated = deduplicateUploadedDocuments([...currentList, newDoc]);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        brondocumentenGewijzigdNaVms: true,
        aanvullendeDocumenten: updated,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          aanvullendeDocumenten: updated,
        },
      };
    });
    return newId;
  };

  const updateAanvullendDocument = (id: string, updates: Partial<UploadedDocumentItem>) => {
    setDossier((prev) => {
      const currentList = prev.aanvullendeDocumenten || [];
      const prevDoc = currentList.find((d) => d.id === id);
      const updated = currentList.map((d) => (d.id === id ? { ...d, ...updates } : d));
      const contentMeaningfullyChanged = Boolean(
        prevDoc &&
          ((updates.duiding !== undefined && (updates.duiding || "") !== (prevDoc.duiding || "")) ||
            (updates.content !== undefined && (updates.content || "") !== (prevDoc.content || "")) ||
            (updates.category !== undefined && updates.category !== prevDoc.category) ||
            (updates.name !== undefined && updates.name !== prevDoc.name))
      );
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        brondocumentenGewijzigdNaVms: contentMeaningfullyChanged ? true : prev.brondocumentenGewijzigdNaVms,
        aanvullendeDocumenten: updated,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          aanvullendeDocumenten: updated,
        },
      };
    });
  };

  const removeAanvullendDocument = (id: string) => {
    delete rawSourceFilesRef.current[id];
    setDossier((prev) => {
      const updated = (prev.aanvullendeDocumenten || []).filter((d) => d.id !== id);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        brondocumentenGewijzigdNaVms: true,
        aanvullendeDocumenten: updated,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          aanvullendeDocumenten: updated,
        },
      };
    });
  };

  // Tussenstap (Stap 0b): Strategische Thema's
  const strategischeThemas: StrategischThema[] =
    dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];

  const setStrategischeThemas = (themas: StrategischThema[]) => {
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      strategischeThemas: themas,
      beroepsprofiel: {
        ...prev.beroepsprofiel,
        strategischeThemas: themas,
      },
    }));
  };

  const addStrategischThema = (themaData: Partial<StrategischThema>) => {
    setDossier((prev) => {
      const existing = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      const nummer = existing.length + 1;
      const code = `ST ${nummer}`;
      const newThema: StrategischThema = {
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code,
        nummer,
        titel: themaData.titel || `Strategisch Thema ${nummer}`,
        beschrijving: themaData.beschrijving || "Beschrijving van het strategische thema op basis van aanvullende documenten.",
        bronDocumenten: themaData.bronDocumenten || ["Aanvullende beleidsdocumenten"],
        kernbegrippen: themaData.kernbegrippen || [],
        relevantieHBO: themaData.relevantieHBO || "Relevantie voor de startbekwame bachelor (NLQF 6).",
        koppelingen: {
          kerntaken: themaData.koppelingen?.kerntaken || [],
          deeltaken: themaData.koppelingen?.deeltaken || [],
          eindprestaties: themaData.koppelingen?.eindprestaties || [],
        },
        suggesties: {
          kerntaken: themaData.suggesties?.kerntaken || "Veranker dit thema in de beroepsverantwoordelijkheden van de kerntaken.",
          deeltaken: themaData.suggesties?.deeltaken || "Werk concrete handelingsprotocollen en deeltaken uit.",
          eindprestaties: themaData.suggesties?.eindprestaties || "Formuleer authentieke beroepsproducten en beoordelingscriteria.",
          cursussen: themaData.suggesties?.cursussen || "Bouw een thematische leerlijn op over de leerjaren.",
          boksa: {
            kennis: themaData.suggesties?.boksa?.kennis || "Relevante theorieën, concepten en modellen.",
            vaardigheden: themaData.suggesties?.boksa?.vaardigheden || "Praktische en methodische vaardigheden.",
            houding: themaData.suggesties?.boksa?.houding || "Professionele attitude en ethisch bewustzijn.",
          },
        },
      };
      const updated = [...existing, newThema];
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: updated,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          strategischeThemas: updated,
        },
      };
    });
  };

  const updateStrategischThema = (id: string, update: Partial<StrategischThema>) => {
    setDossier((prev) => {
      const existing = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      const updated = existing.map((t) => (t.id === id ? { ...t, ...update } : t));
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: updated,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          strategischeThemas: updated,
        },
      };
    });
  };

  const deleteStrategischThema = (id: string) => {
    setDossier((prev) => {
      const existing = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      const filtered = existing.filter((t) => t.id !== id);
      const renumbered = filtered.map((t, idx) => ({
        ...t,
        nummer: idx + 1,
        code: `ST ${idx + 1}`,
      }));
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: renumbered,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          strategischeThemas: renumbered,
        },
      };
    });
  };

  const toggleKerntaakInThema = (themaId: string, kerntaakCode: string) => {
    setDossier((prev) => {
      const existing = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      const normInput = normalizeTaskCode(kerntaakCode);
      const targetThema = existing.find((t) => t.id === themaId);
      const themaCode = targetThema?.code || "";

      let isNowLinked = false;
      const updatedThemas = existing.map((t) => {
        if (t.id !== themaId) return t;
        const currentKT = t.koppelingen.kerntaken || [];
        const exists = currentKT.some((c) => normalizeTaskCode(c) === normInput);
        isNowLinked = !exists;
        const nextKT = exists
          ? currentKT.filter((c) => normalizeTaskCode(c) !== normInput)
          : [...currentKT, kerntaakCode];
        return {
          ...t,
          koppelingen: {
            ...t.koppelingen,
            kerntaken: nextKT,
          },
        };
      });

      // Synchroniseer ook het strategischeThemas array op de Kerntaak zelf
      const updatedKerntaken = (prev.beroepsprofiel?.kerntaken || []).map((kt) => {
        if (normalizeTaskCode(kt.code) !== normInput) return kt;
        const currentST = kt.strategischeThemas || [];
        const nextST = isNowLinked
          ? (themaCode && !currentST.includes(themaCode) ? [...currentST, themaCode] : currentST)
          : currentST.filter((c) => c !== themaCode && c !== themaId);
        return {
          ...kt,
          strategischeThemas: nextST,
        };
      });

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: updatedThemas,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
          strategischeThemas: updatedThemas,
        },
      };
    });
  };

  const toggleDeeltaakInThema = (themaId: string, deeltaakCode: string) => {
    const currentThemes = dossier.beroepsprofiel.strategischeThemas || dossier.strategischeThemas || [];
    const normInput = normalizeTaskCode(deeltaakCode);
    const targetThema = currentThemes.find((t) => t.id === themaId);
    if (!targetThema) return;

    let matchingDt: Deeltaak | undefined;
    for (const kt of dossier.beroepsprofiel?.kerntaken || []) {
      const found = (kt.deeltaken || []).find((d) => normalizeTaskCode(d.code) === normInput);
      if (found) {
        matchingDt = found;
        break;
      }
    }

    const linkedNow = matchingDt
      ? getDeeltaakLinkedThemas(matchingDt, currentThemes)
      : currentThemes.filter((t) =>
          (t.koppelingen?.deeltaken || []).some((c) => normalizeTaskCode(c) === normInput)
        );
    const isAlreadyLinked = linkedNow.some((t) => t.id === themaId);

    if (!isAlreadyLinked && linkedNow.length >= DEELTAAK_MAX_THEMES) {
      showNotification(
        `Deeltaak ${deeltaakCode} heeft al het maximum van ${DEELTAAK_MAX_THEMES} strategische thema's. Ontkoppel eerst een ander thema.`,
        "warning"
      );
      return;
    }

    if (isAlreadyLinked && linkedNow.length <= DEELTAAK_MIN_THEMES) {
      showNotification(
        `Let op: koppel aan ${deeltaakCode} minimaal ${DEELTAAK_MIN_THEMES} en maximaal ${DEELTAAK_MAX_THEMES} strategische thema's.`,
        "warning"
      );
    }

    setDossier((prev) => {
      const existing = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      const prevTarget = existing.find((t) => t.id === themaId);
      const themaCode = prevTarget?.code || "";

      const updatedThemas = existing.map((t) => {
        if (t.id !== themaId) return t;
        const currentDT = t.koppelingen.deeltaken || [];
        const exists = currentDT.some((c) => normalizeTaskCode(c) === normInput);
        const nextDT = isAlreadyLinked || exists
          ? currentDT.filter((c) => normalizeTaskCode(c) !== normInput)
          : [...currentDT, deeltaakCode];
        return {
          ...t,
          koppelingen: {
            ...t.koppelingen,
            deeltaken: nextDT,
          },
        };
      });

      // Synchroniseer strategischeThemas op de Deeltaak
      const updatedKerntaken = (prev.beroepsprofiel?.kerntaken || []).map((kt) => ({
        ...kt,
        deeltaken: (kt.deeltaken || []).map((dt) => {
          if (normalizeTaskCode(dt.code) !== normInput) return dt;
          const mergedCodes = updatedThemas
            .filter(
              (st) =>
                (st.koppelingen?.deeltaken || []).some((c) => normalizeTaskCode(c) === normInput) ||
                (!isAlreadyLinked && st.id === themaId)
            )
            .map((st) => st.code)
            .slice(0, DEELTAAK_MAX_THEMES);
          return {
            ...dt,
            strategischeThemas: mergedCodes,
          };
        }),
      }));

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: updatedThemas,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
          strategischeThemas: updatedThemas,
        },
      };
    });
  };

  const toggleEindprestatieInThema = (themaId: string, prestatieCode: string) => {
    setDossier((prev) => {
      const existing = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      const normInput = normalizeTaskCode(prestatieCode);
      const targetThema = existing.find((t) => t.id === themaId);
      const themaCode = targetThema?.code || "";

      let isNowLinked = false;
      const updatedThemas = existing.map((t) => {
        if (t.id !== themaId) return t;
        const currentEP = t.koppelingen.eindprestaties || t.koppelingen.prestaties || [];
        const exists = currentEP.some((c) => normalizeTaskCode(c) === normInput);
        isNowLinked = !exists;
        const nextEP = exists
          ? currentEP.filter((c) => normalizeTaskCode(c) !== normInput)
          : [...currentEP, prestatieCode];
        return {
          ...t,
          koppelingen: {
            ...t.koppelingen,
            eindprestaties: nextEP,
            prestaties: nextEP,
          },
        };
      });

      // Synchroniseer strategischeThemas op de Eindprestatie
      const updatedKerntaken = (prev.beroepsprofiel?.kerntaken || []).map((kt) => ({
        ...kt,
        deeltaken: (kt.deeltaken || []).map((dt) => ({
          ...dt,
          prestaties: (dt.prestaties || []).map((p) => {
            if (normalizeTaskCode(p.code) !== normInput) return p;
            const currentST = p.strategischeThemas || [];
            const nextST = isNowLinked
              ? (themaCode && !currentST.includes(themaCode) ? [...currentST, themaCode] : currentST)
              : currentST.filter((c) => c !== themaCode && c !== themaId);
            return {
              ...p,
              strategischeThemas: nextST,
            };
          }),
        })),
      }));

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: updatedThemas,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: updatedKerntaken,
          strategischeThemas: updatedThemas,
        },
      };
    });
  };

  const togglePrestatieInThema = (themaId: string, prestatieCode: string) => {
    toggleEindprestatieInThema(themaId, prestatieCode);
  };

  const toggleModuleInThema = (themaId: string, moduleCode: string) => {
    setDossier((prev) => {
      const existing = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
      const normInput = normalizeTaskCode(moduleCode);
      const targetThema = existing.find((t) => t.id === themaId);
      const themaCode = targetThema?.code || "";

      let isNowLinked = false;
      const updatedThemas = existing.map((t) => {
        if (t.id !== themaId) return t;
        const currentCursussen = t.koppelingen.cursussen || [];
        const exists = currentCursussen.some((c) => normalizeTaskCode(c) === normInput);
        isNowLinked = !exists;
        const nextCursussen = exists
          ? currentCursussen.filter((c) => normalizeTaskCode(c) !== normInput)
          : [...currentCursussen, moduleCode];
        return {
          ...t,
          koppelingen: {
            ...t.koppelingen,
            cursussen: nextCursussen,
          },
        };
      });

      // Synchroniseer op de module in leerjaren
      const updatedLeerjaren = (prev.leerjaren || []).map((y) => ({
        ...y,
        modules: (y.modules || []).map((m) => {
          if (normalizeTaskCode(m.code) !== normInput) return m;
          const currentST = m.gekoppeldeStrategischeThemas || m.strategischeThemas || [];
          const nextST = isNowLinked
            ? (themaCode && !currentST.includes(themaCode) ? [...currentST, themaCode] : currentST)
            : currentST.filter((c) => c !== themaCode && c !== themaId);
          return {
            ...m,
            gekoppeldeStrategischeThemas: nextST,
            strategischeThemas: nextST,
          };
        }),
      }));

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        strategischeThemas: updatedThemas,
        leerjaren: updatedLeerjaren,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          strategischeThemas: updatedThemas,
        },
      };
    });
  };

  const analyzeAndLinkAllThemas = (
    themasOverride?: StrategischThema[]
  ): { success: boolean; message: string; report: ThemeLinkAnalysisResult[] } => {
    const kerntaken = dossier.beroepsprofiel?.kerntaken || [];
    const themas = themasOverride || dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];
    if (themas.length === 0) {
      return {
        success: false,
        message: "Geen strategische thema's aanwezig om te analyseren.",
        report: [],
      };
    }
    const { updatedThemas, report } = analyzeAndLinkStrategischeThemas(themas, kerntaken);
    const { updatedKerntaken: syncedKts, updatedThemas: syncedThemas } = autoLinkDeeltakenToThemes(
      kerntaken,
      updatedThemas,
      { preserveExistingValid: false }
    );
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      strategischeThemas: syncedThemas,
      beroepsprofiel: {
        ...prev.beroepsprofiel,
        kerntaken: syncedKts,
        strategischeThemas: syncedThemas,
      },
    }));
    setLastThemeAnalysisReport(report);
    return {
      success: true,
      message: `Strategische thema's succesvol diepgaand geanalyseerd en gekoppeld aan kerntaken, deeltaken (1–3 per deeltaak) en prestaties.`,
      report,
    };
  };

  const autoLinkDeeltakenThemes = (): { success: boolean; message: string; adjustedCount?: number } => {
    const kerntaken = dossier.beroepsprofiel?.kerntaken || [];
    const themas = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];
    if (themas.length === 0) {
      const msg = "Definieer eerst minimaal 1 strategisch thema in Stap 2 om te kunnen koppelen.";
      showNotification(msg, "warning");
      return { success: false, message: msg };
    }
    if (kerntaken.length === 0) {
      const msg = "Geen kerntaken en deeltaken aanwezig om thema's aan te koppelen.";
      showNotification(msg, "warning");
      return { success: false, message: msg };
    }
    const { updatedKerntaken, updatedThemas, adjustedCount } = autoLinkDeeltakenToThemes(
      kerntaken,
      themas,
      { preserveExistingValid: true }
    );
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      strategischeThemas: updatedThemas,
      beroepsprofiel: {
        ...prev.beroepsprofiel,
        kerntaken: updatedKerntaken,
        strategischeThemas: updatedThemas,
      },
    }));
    const msg =
      adjustedCount > 0
        ? `${adjustedCount} deeltaak/deeltaken automatisch gekoppeld aan 1–3 passende strategische thema's.`
        : "Alle deeltaken voldeden al aan de richtlijn van 1–3 strategische thema's.";
    showNotification(msg, "success");
    return { success: true, message: msg, adjustedCount };
  };

  const autoLinkThemasToTasks = (): { success: boolean; message: string; report?: ThemeLinkAnalysisResult[] } => {
    return analyzeAndLinkAllThemas();
  };

  const setUploadedProfileDoc = (
    doc:
      | {
          name: string;
          size?: number;
          content?: string;
          mimeType?: string;
          driveFileId?: string;
          driveWebViewLink?: string;
          driveSyncedAt?: string;
          rawData?: RawSourceFileData;
        }
      | undefined
  ) => {
    if (doc?.rawData) {
      rawSourceFilesRef.current["primary"] = doc.rawData;
      rawSourceFilesRef.current[doc.name] = doc.rawData;
    } else if (!doc) {
      delete rawSourceFilesRef.current["primary"];
    }
    const cleanDoc = doc
      ? {
          name: doc.name,
          size: doc.size,
          content: doc.content,
          mimeType: doc.mimeType,
          driveFileId: doc.driveFileId,
          driveWebViewLink: doc.driveWebViewLink,
          driveSyncedAt: doc.driveSyncedAt,
          uploadedAt: new Date().toISOString(),
        }
      : undefined;
    setDossier((prev) => {
      const prevDoc = prev.beroepsprofiel?.uploadedProfileDoc;
      const isSamePrimary = Boolean(
        cleanDoc &&
          prevDoc &&
          cleanDoc.name === prevDoc.name &&
          (cleanDoc.content || "") === (prevDoc.content || "")
      );
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        brondocumentenGewijzigdNaVms: isSamePrimary ? prev.brondocumentenGewijzigdNaVms : true,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          uploadedProfileDoc: cleanDoc,
          bronDocumentTitel: cleanDoc ? cleanDoc.name : prev.beroepsprofiel.bronDocumentTitel,
        },
      };
    });
  };

  const syncDriveMetadata = (updates: {
    folderId?: string;
    folderName?: string;
    folderUrl?: string;
    rootFolderId?: string;
    rootFolderUrl?: string;
    ownerEmail?: string;
    sharedViaLink?: boolean;
    shareRole?: "reader" | "writer";
    updatedProfileDoc?: Beroepsprofiel["uploadedProfileDoc"];
    updatedAanvullendeDocs?: UploadedDocumentItem[];
  }) => {
    setDossier((prev) => {
      const dedupedDocs = updates.updatedAanvullendeDocs
        ? deduplicateUploadedDocuments(updates.updatedAanvullendeDocs)
        : prev.aanvullendeDocumenten;
      const connectedEmail = updates.ownerEmail || getConnectedUser()?.email || undefined;
      const resolvedFolderId =
        updates.folderId ||
        (updates.folderUrl ? extractDriveFolderId(updates.folderUrl) || undefined : undefined);
      const resolvedFolderUrl =
        updates.folderUrl || (resolvedFolderId ? buildDriveFolderUrl(resolvedFolderId) : undefined);
      const mergedFolders = resolvedFolderId
        ? mergeDriveFoldersList(prev.driveFolders, {
            folderId: resolvedFolderId,
            folderName: updates.folderName || resolveProjectTitle(prev),
            folderUrl: resolvedFolderUrl,
            rootFolderId: updates.rootFolderId,
            rootFolderUrl: updates.rootFolderUrl,
            ownerEmail: connectedEmail,
            sharedViaLink: updates.sharedViaLink,
            shareRole: updates.shareRole,
          })
        : prev.driveFolders;

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        brondocumentenDriveFolderId: resolvedFolderId || prev.brondocumentenDriveFolderId,
        brondocumentenDriveFolderUrl: resolvedFolderUrl || prev.brondocumentenDriveFolderUrl,
        driveRootFolderUrl: updates.rootFolderUrl || prev.driveRootFolderUrl,
        driveFolderSharedViaLink:
          updates.sharedViaLink !== undefined
            ? updates.sharedViaLink
            : prev.driveFolderSharedViaLink,
        driveFolders: mergedFolders,
        aanvullendeDocumenten: dedupedDocs,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          uploadedProfileDoc:
            updates.updatedProfileDoc !== undefined
              ? updates.updatedProfileDoc
              : prev.beroepsprofiel.uploadedProfileDoc,
          aanvullendeDocumenten:
            updates.updatedAanvullendeDocs !== undefined
              ? dedupedDocs
              : prev.beroepsprofiel.aanvullendeDocumenten,
        },
      };
    });
  };

  const importDriveSourceDocs = (payload: {
    folderId?: string;
    folderName?: string;
    folderUrl?: string;
    rootFolderId?: string;
    rootFolderUrl?: string;
    ownerEmail?: string;
    sharedViaLink?: boolean;
    shareRole?: "reader" | "writer";
    uploadedProfileDoc?: Beroepsprofiel["uploadedProfileDoc"];
    aanvullendeDocumenten: UploadedDocumentItem[];
  }): { addedCount: number; updatedCount: number; changed: boolean } => {
    // Compare against current dossier state to detect real additions or content changes
    const snapshot = latestStateRef.current.dossier;
    const currentExisting = deduplicateUploadedDocuments(snapshot.aanvullendeDocumenten || []);
    let addedCount = 0;
    let updatedCount = 0;

    for (const incoming of payload.aanvullendeDocumenten || []) {
      const match = currentExisting.find(
        (e) =>
          (incoming.id && e.id === incoming.id) ||
          (incoming.driveFileId && e.driveFileId === incoming.driveFileId) ||
          e.name === incoming.name
      );
      if (!match) {
        addedCount++;
      } else {
        const incomingContent = (incoming.content || "").trim();
        const existingContent = (match.content || "").trim();
        const incomingDuiding = (incoming.duiding || "").trim();
        const existingDuiding = (match.duiding || "").trim();
        const contentChanged = Boolean(incomingContent && incomingContent !== existingContent);
        const duidingChanged = Boolean(incomingDuiding && incomingDuiding !== existingDuiding);
        const categoryChanged = Boolean(incoming.category && incoming.category !== match.category);
        if (contentChanged || duidingChanged || categoryChanged) {
          updatedCount++;
        }
      }
    }

    const prevPrimary = snapshot.beroepsprofiel?.uploadedProfileDoc;
    const nextPrimary = payload.uploadedProfileDoc;
    const primaryChanged = Boolean(
      nextPrimary &&
        (!prevPrimary ||
          nextPrimary.name !== prevPrimary.name ||
          ((nextPrimary.content || "").trim() !== "" &&
            (nextPrimary.content || "").trim() !== (prevPrimary.content || "").trim()))
    );
    if (primaryChanged && !prevPrimary) {
      addedCount++;
    } else if (primaryChanged && prevPrimary) {
      updatedCount++;
    }

    const hasRealContentChanges = addedCount > 0 || updatedCount > 0;
    const resolvedFolderId =
      payload.folderId ||
      (payload.folderUrl ? extractDriveFolderId(payload.folderUrl) || undefined : undefined);
    const resolvedFolderUrl =
      payload.folderUrl || (resolvedFolderId ? buildDriveFolderUrl(resolvedFolderId) : undefined);

    const folderChanged = Boolean(
      (resolvedFolderId && resolvedFolderId !== snapshot.brondocumentenDriveFolderId) ||
        (resolvedFolderUrl && resolvedFolderUrl !== snapshot.brondocumentenDriveFolderUrl)
    );

    if (!hasRealContentChanges && !folderChanged && !(payload.aanvullendeDocumenten?.length)) {
      return { addedCount: 0, updatedCount: 0, changed: false };
    }

    setDossier((prev) => {
      const existing = deduplicateUploadedDocuments(prev.aanvullendeDocumenten || []);
      const merged = [...existing];
      for (const incoming of payload.aanvullendeDocumenten || []) {
        const idx = merged.findIndex(
          (e) =>
            (incoming.id && e.id === incoming.id) ||
            (incoming.driveFileId && e.driveFileId === incoming.driveFileId) ||
            e.name === incoming.name
        );
        if (idx >= 0) {
          // Preserve existing richer local content/duiding if Drive returned empty fields
          merged[idx] = {
            ...merged[idx],
            ...incoming,
            content: incoming.content || merged[idx].content,
            duiding: incoming.duiding || merged[idx].duiding,
          };
        } else {
          merged.push(incoming);
        }
      }
      const uniqueMerged = deduplicateUploadedDocuments(merged);
      const nextProfDoc = payload.uploadedProfileDoc
        ? {
            ...prev.beroepsprofiel.uploadedProfileDoc,
            ...payload.uploadedProfileDoc,
            content: payload.uploadedProfileDoc.content || prev.beroepsprofiel.uploadedProfileDoc?.content,
          }
        : prev.beroepsprofiel.uploadedProfileDoc;

      const shouldMarkVmsDirty =
        hasRealContentChanges && Boolean(prev.vmsLastGeneratedAt || existing.length > 0 || prevPrimary)
          ? true
          : prev.brondocumentenGewijzigdNaVms;

      const connectedEmail = payload.ownerEmail || getConnectedUser()?.email || undefined;
      const mergedFolders = resolvedFolderId
        ? mergeDriveFoldersList(prev.driveFolders, {
            folderId: resolvedFolderId,
            folderName: payload.folderName || resolveProjectTitle(prev),
            folderUrl: resolvedFolderUrl,
            rootFolderId: payload.rootFolderId,
            rootFolderUrl: payload.rootFolderUrl,
            ownerEmail: connectedEmail,
            sharedViaLink: payload.sharedViaLink,
            shareRole: payload.shareRole,
          })
        : prev.driveFolders;

      return {
        ...prev,
        updatedAt: hasRealContentChanges || folderChanged ? new Date().toISOString() : prev.updatedAt,
        brondocumentenDriveFolderId: resolvedFolderId || prev.brondocumentenDriveFolderId,
        brondocumentenDriveFolderUrl: resolvedFolderUrl || prev.brondocumentenDriveFolderUrl,
        driveRootFolderUrl: payload.rootFolderUrl || prev.driveRootFolderUrl,
        driveFolderSharedViaLink:
          payload.sharedViaLink !== undefined
            ? payload.sharedViaLink
            : prev.driveFolderSharedViaLink,
        driveFolders: mergedFolders,
        brondocumentenGewijzigdNaVms: shouldMarkVmsDirty,
        aanvullendeDocumenten: uniqueMerged,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          uploadedProfileDoc: nextProfDoc,
          aanvullendeDocumenten: uniqueMerged,
        },
      };
    });

    return { addedCount, updatedCount, changed: hasRealContentChanges };
  };

  const regenerateVisieMissieFromSources = async (): Promise<{ success: boolean; message: string }> => {
    setIsRegeneratingVms(true);
    try {
      const profiel = dossier.beroepsprofiel;
      const docs = dossier.aanvullendeDocumenten || [];
      const primaryText = profiel?.uploadedProfileDoc?.content || "";
      const primaryName = profiel?.uploadedProfileDoc?.name || "";
      const primaryRaw = primaryName
        ? rawSourceFilesRef.current["primary"] || rawSourceFilesRef.current[primaryName]
        : undefined;

      const aanvullendeText = docs
        .map(
          (d) =>
            `[${d.category}${(d.instellingOfBron || (d as any)["org" + "anisatieOfBron"]) ? ` • ${d.instellingOfBron || (d as any)["org" + "anisatieOfBron"]}` : ""}] ${d.name}\n` +
            `Duiding: ${d.duiding || "Geen"}\n` +
            `Inhoud:\n${d.content || ""}`
        )
        .join("\n\n---\n\n");

      const analyzedVms = await analyzeKadersAndVisieWithAI({
        profileTitle: profiel?.opleiding || profiel?.titel || "HBO Opleiding",
        profileDescription: profiel?.beschrijving,
        domein: profiel?.domein || "Hoger Beroepsonderwijs",
        fileBase64: primaryRaw?.base64,
        mimeType: primaryRaw?.mimeType || profiel?.uploadedProfileDoc?.mimeType,
        fileName: primaryName || undefined,
        sourceDocumentText: primaryText || profiel?.beschrijving || "",
        sourceDocumentTitle: primaryName || profiel?.bronDocumentTitel,
        aanvullendeDocsText: aanvullendeText,
      });

      const nowIso = new Date().toISOString();
      setDossier((prev) => ({
        ...prev,
        updatedAt: nowIso,
        brondocumentenGewijzigdNaVms: false,
        vmsLastGeneratedAt: nowIso,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          visieMissieStrategie: analyzedVms,
          beschrijving: analyzedVms.beroepsopdracht || prev.beroepsprofiel.beschrijving,
        },
      }));

      const msg =
        "Visie (4-luik), Missie, Strategie en Kadersamenhang zijn opnieuw gegenereerd op basis van alle actuele brondocumenten!";
      showNotification(msg, "success");
      return { success: true, message: msg };
    } catch (err: any) {
      const msg = `Fout bij opnieuw genereren van Visie & Missie: ${err?.message || err}`;
      showNotification(msg, "warning");
      return { success: false, message: msg };
    } finally {
      setIsRegeneratingVms(false);
    }
  };


  // Cursus / Module CRUD & koppelingsregel (ontwerprichtlijn: ~1 deeltaak per 5 EC)
  const canLinkDeeltaakToModule = (moduleId: string, deeltaakCode: string) => {
    let mod: ModuleDetail | undefined;
    for (const y of dossier.leerjaren) {
      const found = y.modules.find((m) => m.id === moduleId);
      if (found) {
        mod = found;
        break;
      }
    }
    if (!mod) return { allowed: false, reason: "Module niet gevonden" };
    // 1 deeltaak per 5 EC is een ontwerprichtlijn, geen harde blokkerende verplichting
    return { allowed: true };
  };

  const toggleDeeltaakInModule = (
    moduleId: string,
    deeltaakCode: string
  ): { success: boolean; message?: string } => {
    let mod: ModuleDetail | undefined;
    for (const y of dossier.leerjaren) {
      const found = y.modules.find((m) => m.id === moduleId);
      if (found) {
        mod = found;
        break;
      }
    }

    if (!mod) {
      return { success: false, message: "Cursus niet gevonden." };
    }

    const currentLinked = mod.gekoppeldeDeeltaken || [];
    const isAlreadyLinked = currentLinked.includes(deeltaakCode);
    const ec = mod.ec || 5;
    const suggestedDeeltaken = Math.max(1, Math.round(ec / 5));

    if (isAlreadyLinked) {
      const updatedDeeltaken = currentLinked.filter((c) => c !== deeltaakCode);
      const updatedKerntaken = Array.from(
        new Set(
          updatedDeeltaken
            .map((dt) => {
              const match = dt.match(/^(?:KT|DT)(\d+)/i);
              return match ? `KT${match[1]}` : "";
            })
            .filter(Boolean)
        )
      );

      updateModuleDetail(moduleId, {
        gekoppeldeDeeltaken: updatedDeeltaken,
        gekoppeldeKerntaken: updatedKerntaken,
      });

      return {
        success: true,
        message: `Deeltaak ${deeltaakCode} ontkoppeld (${updatedDeeltaken.length} deeltaken gekoppeld • ontwerprichtlijn: ~${suggestedDeeltaken} bij ${ec} EC).`,
      };
    } else {
      const updatedDeeltaken = [...currentLinked, deeltaakCode];
      const match = deeltaakCode.match(/^(?:KT|DT)(\d+)/i);
      const derivedKt = match ? `KT${match[1]}` : "";
      const currentKerntaken = mod.gekoppeldeKerntaken || [];
      const updatedKerntaken =
        derivedKt && !currentKerntaken.includes(derivedKt)
          ? [...currentKerntaken, derivedKt]
          : currentKerntaken;

      updateModuleDetail(moduleId, {
        gekoppeldeDeeltaken: updatedDeeltaken,
        gekoppeldeKerntaken: updatedKerntaken,
      });

      return {
        success: true,
        message: `Deeltaak ${deeltaakCode} gekoppeld (${updatedDeeltaken.length} deeltaken gekoppeld • ontwerprichtlijn: ~${suggestedDeeltaken} bij ${ec} EC).`,
      };
    }
  };

  const addModule = (jaar: number, moduleData: Partial<ModuleDetail>) => {
    const ec = moduleData.ec || 5;
    const totalExistingMods = dossier.leerjaren.reduce((acc, y) => acc + (y.modules?.length || 0), 0);
    const newMod: ModuleDetail = {
      id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: moduleData.code || formatCursusCode(totalExistingMods + 1),
      titel: moduleData.titel || "Nieuwe Cursus",
      ec,
      studiebelastingUur: ec * 28,
      leerjaar: jaar,
      periode: moduleData.periode || "Blok 1",
      aantalWeken: moduleData.aantalWeken,
      niveau: moduleData.niveau || (jaar === 1 ? "Laag" : jaar === 4 ? "Hoog" : "Gemiddeld"),
      zelcomNiveau: moduleData.zelcomNiveau || (jaar === 1 ? "Laag" : jaar === 4 ? "Hoog" : "Midden"),
      millerNiveau: moduleData.millerNiveau || (jaar === 1 ? "Knows How" : jaar === 4 ? "Does" : "Shows How"),
      korteBeschrijving: moduleData.korteBeschrijving || "",
      gekoppeldeKerntaken: moduleData.gekoppeldeKerntaken || [],
      gekoppeldeDeeltaken: moduleData.gekoppeldeDeeltaken || [],
      leerprestaties: moduleData.leerprestaties || [],
      toetsing: moduleData.toetsing || {
        toetsvorm: "Beroepsproduct & Criteriumgericht interview",
        millerNiveau: moduleData.millerNiveau || "Shows How",
        toetsmatrijs: [],
        beoordelingsschaal: "Voldoende / Goed",
      },
      weekplanning10Weken: moduleData.weekplanning10Weken || [],
      onderwijsmateriaal: moduleData.onderwijsmateriaal || {
        literatuurEnBronnen: [],
        praktijkopdrachten: [],
        rubrics: [],
      },
      oktModelFasering: moduleData.oktModelFasering || {
        ontwerp: "Moduleontwerp",
        ontwikkeling: "Onderwijsmaterialen",
        implementatie: "Docentenhandleiding",
        evaluatie: "Studentenevaluatie",
      },
      boksa: moduleData.boksa || { knowledge: [], skills: [], attitudes: [] },
    };

    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      leerjaren: prev.leerjaren.map((y) =>
        y.jaar === jaar ? { ...y, modules: [...y.modules, newMod] } : y
      ),
    }));
  };

  const deleteModule = (moduleId: string) => {
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      leerjaren: prev.leerjaren.map((y) => ({
        ...y,
        modules: y.modules.filter((m) => m.id !== moduleId),
      })),
    }));
  };

  // Cumulatieve Component Export per stap (inclusief alle voorgaande stappen)
  const exportComponentJSON = (step: CurriculumStep) => {
    // 1. Build explicit stepData for all steps from 1 up to the current step
    const stepData: Record<string, any> = {};

    // Stap 1: Landelijk Opleidingsprofiel / Opleidingsdocument
    const profielData = {
      id: dossier.beroepsprofiel.id,
      titel: dossier.beroepsprofiel.titel,
      opleiding: dossier.beroepsprofiel.opleiding,
      domein: dossier.beroepsprofiel.domein,
      beschrijving: dossier.beroepsprofiel.beschrijving,
      nlqfNiveau: dossier.beroepsprofiel.nlqfNiveau,
      totaalEC: dossier.beroepsprofiel.totaalEC || dossier.kwaliteitskader?.totaalEC || 240,
      bron: dossier.beroepsprofiel.bron,
      bronDocumentTitel: dossier.beroepsprofiel.bronDocumentTitel,
      pdfUrl: dossier.beroepsprofiel.pdfUrl,
      crohoCode: dossier.beroepsprofiel.crohoCode,
      vaststellingsjaar: dossier.beroepsprofiel.vaststellingsjaar,
      landelijkOverleg: dossier.beroepsprofiel.landelijkOverleg,
      sectorId: dossier.beroepsprofiel.sectorId,
      aanvullendeDocumenten: dossier.beroepsprofiel.aanvullendeDocumenten || [],
      uploadedProfileDoc: dossier.beroepsprofiel.uploadedProfileDoc,
      onderwijskundigeKaders: dossier.beroepsprofiel.onderwijskundigeKaders,
    };
    stepData.stap1_beroepsprofiel = profielData;
    stepData.stap0_beroepsprofiel = profielData; // Backwards-compatible alias

    const stepIdx = ORDERED_STEPS.indexOf(step);

    // Stap 2: Strategische Thema's & Visiekaders (vanaf stap 2)
    if (stepIdx >= ORDERED_STEPS.indexOf(2)) {
      const themasData =
        dossier.beroepsprofiel.strategischeThemas || dossier.strategischeThemas || [];
      stepData.stap2_strategische_themas = themasData;
      stepData.stap0b_strategische_themas = themasData; // Backwards-compatible alias
    }

    // Stap 3: Kerntaken (vanaf stap 3)
    if (stepIdx >= ORDERED_STEPS.indexOf(3)) {
      const kerntakenData = (dossier.beroepsprofiel?.kerntaken || []).map((k) => ({
        id: k.id,
        code: k.code,
        titel: k.titel,
        beschrijving: k.beschrijving,
        zelcomNiveau: k.zelcomNiveau,
        millerNiveau: k.millerNiveau,
      }));
      stepData.stap3_kerntaken = kerntakenData;
      stepData.stap1_kerntaken = kerntakenData; // Backwards-compatible alias
    }

    // Stap 4: Deeltaken per Kerntaak (vanaf stap 4)
    if (stepIdx >= ORDERED_STEPS.indexOf(4)) {
      const deeltakenData = (dossier.beroepsprofiel?.kerntaken || []).map((k) => ({
        kerntaakCode: k.code,
        kerntaakTitel: k.titel,
        deeltaken: (k.deeltaken || []).map((d) => ({
          id: d.id,
          code: d.code,
          titel: d.titel,
          beschrijving: d.beschrijving,
          zelcomNiveau: d.zelcomNiveau,
          millerNiveau: d.millerNiveau,
        })),
      }));
      stepData.stap4_deeltaken = deeltakenData;
      stepData.stap2_deeltaken = deeltakenData; // Backwards-compatible alias
    }

    // Stap 5: Eindprestaties per Deeltaak (vanaf stap 5)
    if (stepIdx >= ORDERED_STEPS.indexOf(5)) {
      const eindprestatiesData = (dossier.beroepsprofiel?.kerntaken || []).map((k) => ({
        kerntaakCode: k.code,
        kerntaakTitel: k.titel,
        deeltaken: (k.deeltaken || []).map((d) => ({
          deeltaakCode: d.code,
          deeltaakTitel: d.titel,
          prestaties: d.prestaties || [],
        })),
      }));
      stepData.stap5_eindprestaties = eindprestatiesData;
      stepData.stap3_eindprestaties = eindprestatiesData; // Backwards-compatible alias
    }

    // Stap 6: Opleidingsprogramma, leerjaren & modules (vanaf stap 6)
    if (stepIdx >= ORDERED_STEPS.indexOf(6)) {
      const progData = (dossier.leerjaren || []).map((lj) => ({
        jaar: lj.jaar,
        titel: lj.titel,
        niveau: lj.niveau,
        millerFocus: lj.millerFocus,
        totaalEC: lj.totaalEC,
        modules: (lj.modules || []).map((m) => ({
          id: m.id,
          code: m.code,
          titel: m.titel,
          ec: m.ec,
          studiebelastingUur: m.studiebelastingUur,
          leerjaar: m.leerjaar,
          periode: m.periode,
          niveau: m.niveau,
          millerNiveau: m.millerNiveau,
          korteBeschrijving: m.korteBeschrijving,
          gekoppeldeKerntaken: m.gekoppeldeKerntaken,
          gekoppeldeDeeltaken: m.gekoppeldeDeeltaken,
        })),
      }));
      stepData.stap6_opleidingsprogramma = progData;
      stepData.stap4_opleidingsprogramma = progData; // Backwards-compatible alias
    }

    // Stap 7: Cursus BOKSA & Prestatie-indicatoren (vanaf stap 7)
    if (stepIdx >= ORDERED_STEPS.indexOf(7)) {
      const boksaData = (dossier.leerjaren || []).flatMap((y) =>
        (y.modules || []).map((m) => ({
          moduleCode: m.code,
          moduleTitel: m.titel,
          ec: m.ec,
          cursusBoksa: m.cursusBoksa || {
            knowledge: m.boksa?.knowledge || [],
            skills: m.boksa?.skills || [],
            attitude: m.boksa?.attitudes || [],
          },
          leerprestaties: (m.leerprestaties || []).map((lp: any) => ({
            ...lp,
            beschrijving: lp.beschrijving || lp.formulering || "",
            formulering: lp.formulering || lp.beschrijving || "",
          })),
        }))
      );
      stepData.stap7_cursus_boksa_indicatoren = boksaData;
      stepData.stap5_cursus_boksa_indicatoren = boksaData; // Backwards-compatible alias
    }

    // Stap 8: Toetsdossier & Toetsplan HBS Format (vanaf stap 8)
    if (stepIdx >= ORDERED_STEPS.indexOf(8)) {
      const toetsdossierData = (dossier.leerjaren || []).flatMap((y) =>
        (y.modules || []).map((m) => ({
          moduleCode: m.code,
          moduleTitel: m.titel,
          ec: m.ec,
          toetsdossier: m.toetsdossier || null,
        }))
      );
      stepData.stap8_toetsdossier_hbs = toetsdossierData;
    }

    // Stap 9: Cursusprogramma 10-weekse leerbogen & Toetsing (vanaf stap 9)
    if (stepIdx >= ORDERED_STEPS.indexOf(9)) {
      const weekData = (dossier.leerjaren || []).flatMap((y) =>
        (y.modules || []).map((m) => ({
          moduleCode: m.code,
          moduleTitel: m.titel,
          ec: m.ec,
          weekplanning10Weken: m.weekplanning10Weken || [],
        }))
      );
      stepData.stap9_cursusprogramma_10weken = weekData;
      stepData.stap8_cursusprogramma_10weken = weekData; // Backwards-compatible alias
      stepData.stap6_cursusprogramma_10weken = weekData;
    }

    // Stap 10: Lesactiviteiten, didactiek & materialen (vanaf stap 10)
    if (stepIdx >= ORDERED_STEPS.indexOf(10)) {
      const lesData = {
        modulesMetLesopbouw: (dossier.leerjaren || []).flatMap((y) =>
          (y.modules || []).map((m) => ({
            moduleCode: m.code,
            moduleTitel: m.titel,
            weken: (m.weekplanning10Weken || []).map((w) => ({
              week: w.week,
              thema: w.thema,
              lesopbouw: w.lesopbouw,
            })),
          }))
        ),
        materialenArchief: dossier.opgeslagenMaterialenArchief || [],
      };
      stepData.stap10_lesactiviteiten = lesData;
      stepData.stap9_lesactiviteiten = lesData; // Backwards-compatible alias
      stepData.stap7_lesactiviteiten = lesData;
    }

    // 2. Build cumulative dossier snapshot up to current step
    const cumulativeKerntaken = dossier.beroepsprofiel.kerntaken.map((kt) => {
      if (stepIdx < ORDERED_STEPS.indexOf(4)) return { ...kt, deeltaken: [] };
      return {
        ...kt,
        deeltaken: kt.deeltaken.map((dt) => {
          if (stepIdx < ORDERED_STEPS.indexOf(5)) return { ...dt, prestaties: [] };
          return dt;
        }),
      };
    });

    const cumulativeLeerjaren =
      stepIdx < ORDERED_STEPS.indexOf(6)
        ? []
        : dossier.leerjaren.map((lj) => ({
            ...lj,
            modules: lj.modules.map((m) => ({
              ...m,
              cursusBoksa: stepIdx < ORDERED_STEPS.indexOf(7) ? undefined : m.cursusBoksa || m.boksa,
              leerprestaties: stepIdx < ORDERED_STEPS.indexOf(7) ? [] : m.leerprestaties || [],
              toetsdossier: stepIdx < ORDERED_STEPS.indexOf(8) ? undefined : m.toetsdossier,
              weekplanning10Weken:
                stepIdx < ORDERED_STEPS.indexOf(9)
                  ? []
                  : (m.weekplanning10Weken || []).map((w) => {
                      if (stepIdx < ORDERED_STEPS.indexOf(10)) {
                        const { lesopbouw, ...restWeek } = w;
                        return restWeek;
                      }
                      return w;
                    }),
            })),
          }));

    const cumulativeDossier: CurriculumDossier = {
      ...dossier,
      beroepsprofiel: {
        ...dossier.beroepsprofiel,
        kerntaken: cumulativeKerntaken,
      },
      leerjaren: cumulativeLeerjaren,
      opgeslagenMaterialenArchief: stepIdx < ORDERED_STEPS.indexOf(10) ? [] : dossier.opgeslagenMaterialenArchief,
      stappenStatus: {
        huidigeStap: step,
        stappen: stepStatuses,
      },
    };

    const includedSteps = ORDERED_STEPS.slice(0, stepIdx + 1);
    const includedStepsSummary = includedSteps.map((s) => {
      const def = STEP_DEFINITIONS.find((d) => d.step === s);
      return `${def ? def.korteNaam : `Stap ${s}`}`;
    });

    const exportPayload = {
      app: "CRCPLNNRHBO",
      exportFormat: "cumulatief_stappen_dossier",
      version: 2,
      exportDate: new Date().toISOString(),
      currentStep: step,
      stepTitle: STEP_DEFINITIONS.find((d) => d.step === step)?.titel || `Stap ${step}`,
      includedSteps,
      includedStepsSummary,
      opleiding: dossier.beroepsprofiel.opleiding,
      profielTitel: dossier.beroepsprofiel.titel,

      // Explicit breakdown per step (all steps from 0 to current step)
      stepData,

      // Cumulative full dossier representation
      dossier: cumulativeDossier,

      // Top-level properties for seamless compatibility with full dossier parsers
      beroepsprofiel: cumulativeDossier.beroepsprofiel,
      leerjaren: cumulativeDossier.leerjaren,
      kwaliteitskader: dossier.kwaliteitskader,
      opgeslagenMaterialenArchief: cumulativeDossier.opgeslagenMaterialenArchief,
      stappenStatus: {
        huidigeStap: step,
        stappen: stepStatuses,
      },
    };

    return JSON.stringify(exportPayload, null, 2);
  };

  // Algemene cumulatieve importeur die alle stappen uit het bestand importeert en herstelt
  const importCumulativeCurriculumJSON = (
    jsonStr: string,
    currentStepHint?: CurriculumStep
  ): { success: boolean; message: string; importedSteps: number[] } => {
    try {
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== "object") {
        return { success: false, message: "Ongeldige JSON: verwacht een object.", importedSteps: [] };
      }

      const stepData = parsed.stepData || {};
      const sourceDossier =
        parsed.dossier ||
        parsed.cumulativeDossier ||
        (parsed.beroepsprofiel && parsed.leerjaren ? parsed : null);

      const detectedSteps: number[] = [];

      // Step 1: Profile
      const rawProfile =
        stepData.stap1_beroepsprofiel ||
        stepData.stap0_beroepsprofiel ||
        sourceDossier?.beroepsprofiel ||
        parsed.beroepsprofiel ||
        (parsed.component === "landelijk_opleidingsprofiel" ? (parsed.data?.beroepsprofiel || parsed.data) : null) ||
        (parsed.opleiding && parsed.titel ? parsed : null);

      const hasStep1 = !!(rawProfile && (rawProfile.titel || rawProfile.opleiding));
      if (hasStep1) detectedSteps.push(1);

      // Step 2: Strategische Thema's & Visiekaders
      const rawThemas =
        stepData.stap2_strategische_themas ||
        stepData.stap0b_strategische_themas ||
        parsed.strategischeThemas ||
        parsed.themas ||
        sourceDossier?.strategischeThemas ||
        sourceDossier?.beroepsprofiel?.strategischeThemas ||
        (parsed.component === "strategische_themas" ? parsed.data : null);

      const hasStep2 = Array.isArray(rawThemas) && rawThemas.length > 0;
      if (hasStep2) detectedSteps.push(2);

      // Step 3: Kerntaken
      const rawKerntaken =
        stepData.stap3_kerntaken ||
        stepData.stap1_kerntaken ||
        sourceDossier?.beroepsprofiel?.kerntaken ||
        parsed.kerntaken ||
        parsed.beroepsprofiel?.kerntaken ||
        (parsed.component === "kerntaken" ? parsed.data : null) ||
        (Array.isArray(parsed) && parsed[0]?.code?.startsWith("KT") ? parsed : null) ||
        (Array.isArray(parsed.data) && parsed.data[0]?.code?.startsWith("KT") ? parsed.data : null);

      const hasStep3 = Array.isArray(rawKerntaken) && rawKerntaken.length > 0;
      if (hasStep3) detectedSteps.push(3);

      // Step 4: Deeltaken
      const rawDeeltaken =
        stepData.stap4_deeltaken ||
        stepData.stap2_deeltaken ||
        parsed.deeltaken ||
        (parsed.component === "deeltaken" ? parsed.data : null);

      const hasStep4 =
        (Array.isArray(rawDeeltaken) && rawDeeltaken.length > 0) ||
        (hasStep3 && rawKerntaken.some((k: any) => Array.isArray(k.deeltaken) && k.deeltaken.length > 0));
      if (hasStep4) detectedSteps.push(4);

      // Step 5: Eindprestaties
      const rawEindprestaties =
        stepData.stap5_eindprestaties ||
        stepData.stap3_eindprestaties ||
        parsed.eindprestaties ||
        (parsed.component === "eindprestaties" ? parsed.data : null);

      const hasPrestatiesInDeeltaken =
        hasStep3 &&
        rawKerntaken.some((k: any) =>
          Array.isArray(k.deeltaken) &&
          k.deeltaken.some((d: any) => Array.isArray(d.prestaties) && d.prestaties.length > 0)
        );

      const hasStep5 =
        (Array.isArray(rawEindprestaties) && rawEindprestaties.length > 0) || hasPrestatiesInDeeltaken;
      if (hasStep5) detectedSteps.push(5);

      // Step 6: Opleidingsprogramma (leerjaren)
      const rawLeerjaren =
        stepData.stap6_opleidingsprogramma ||
        stepData.stap4_opleidingsprogramma ||
        sourceDossier?.leerjaren ||
        parsed.leerjaren ||
        (parsed.component === "opleidingsprogramma" ? parsed.data : null) ||
        (Array.isArray(parsed) && parsed[0]?.modules ? parsed : null) ||
        (Array.isArray(parsed.data) && parsed.data[0]?.modules ? parsed.data : null);

      const hasStep6 = Array.isArray(rawLeerjaren) && rawLeerjaren.length > 0;
      if (hasStep6) detectedSteps.push(6);

      // Step 7: Cursus BOKSA & Prestatie-indicatoren
      const rawBoksaIndicatoren =
        stepData.stap7_cursus_boksa_indicatoren ||
        stepData.stap5_cursus_boksa_indicatoren ||
        (parsed.component === "cursus_boksa_indicatoren" ? parsed.data : null);

      const hasStep7 =
        (Array.isArray(rawBoksaIndicatoren) && rawBoksaIndicatoren.length > 0) ||
        (hasStep6 &&
          rawLeerjaren.some((y: any) =>
            y.modules?.some(
              (m: any) =>
                (m.cursusBoksa && (m.cursusBoksa.knowledge?.length > 0 || m.cursusBoksa.skills?.length > 0)) ||
                (m.leerprestaties && m.leerprestaties.length > 0)
            )
          ));
      if (hasStep7) detectedSteps.push(7);

      // Step 8: 10-weekse leerbogen & Toetsing
      const rawWeekplanning10Weken =
        stepData.stap8_cursusprogramma_10weken ||
        stepData.stap6_cursusprogramma_10weken ||
        (parsed.component === "cursusprogramma_leerbogen" ? parsed.data : null);

      const hasStep8 =
        (Array.isArray(rawWeekplanning10Weken) && rawWeekplanning10Weken.length > 0) ||
        (hasStep6 &&
          rawLeerjaren.some((y: any) =>
            y.modules?.some((m: any) => m.weekplanning10Weken && m.weekplanning10Weken.length > 0)
          ));
      if (hasStep8) detectedSteps.push(8);

      // Step 9: Lesactiviteiten & Materialen
      const rawLesactiviteiten =
        stepData.stap9_lesactiviteiten ||
        stepData.stap7_lesactiviteiten ||
        (parsed.component === "lesactiviteiten" ? parsed.data : null);
      const rawArchief =
        stepData.stap9_lesactiviteiten?.materialenArchief ||
        stepData.stap7_lesactiviteiten?.materialenArchief ||
        parsed.opgeslagenMaterialenArchief ||
        sourceDossier?.opgeslagenMaterialenArchief;

      const hasStep9 =
        !!rawLesactiviteiten ||
        (Array.isArray(rawArchief) && rawArchief.length > 0) ||
        (hasStep6 &&
          rawLeerjaren.some((y: any) =>
            y.modules?.some((m: any) =>
              m.weekplanning10Weken?.some((w: any) => !!w.lesopbouw)
            )
          ));
      if (hasStep9) detectedSteps.push(9);

      if (detectedSteps.length === 0) {
        return {
          success: false,
          message: "Kon geen geldige curriculumgegevens vinden in het ingevoerde bestand.",
          importedSteps: [],
        };
      }

      // Merge into dossier
      setDossier((prev) => {
        let nextBeroepsprofiel: Beroepsprofiel = { ...prev.beroepsprofiel };
        let nextLeerjaren: LeerjaarCurriculum[] = [...prev.leerjaren];
        let nextArchief = [...prev.opgeslagenMaterialenArchief];
        let nextStrategischeThemas = prev.strategischeThemas || prev.beroepsprofiel?.strategischeThemas;

        // Step 1: Profile merge
        if (hasStep1 && rawProfile) {
          nextBeroepsprofiel = {
            ...nextBeroepsprofiel,
            id: rawProfile.id || nextBeroepsprofiel.id,
            titel: rawProfile.titel || nextBeroepsprofiel.titel,
            opleiding: rawProfile.opleiding || nextBeroepsprofiel.opleiding,
            domein: rawProfile.domein || nextBeroepsprofiel.domein,
            beschrijving: rawProfile.beschrijving || nextBeroepsprofiel.beschrijving,
            nlqfNiveau: rawProfile.nlqfNiveau || nextBeroepsprofiel.nlqfNiveau,
            totaalEC: rawProfile.totaalEC || nextBeroepsprofiel.totaalEC,
            bron: rawProfile.bron || nextBeroepsprofiel.bron,
            bronDocumentTitel: rawProfile.bronDocumentTitel || nextBeroepsprofiel.bronDocumentTitel,
            pdfUrl: rawProfile.pdfUrl || nextBeroepsprofiel.pdfUrl,
            crohoCode: rawProfile.crohoCode || nextBeroepsprofiel.crohoCode,
            vaststellingsjaar: rawProfile.vaststellingsjaar || nextBeroepsprofiel.vaststellingsjaar,
            landelijkOverleg: rawProfile.landelijkOverleg || nextBeroepsprofiel.landelijkOverleg,
            aanvullendeDocumenten: rawProfile.aanvullendeDocumenten || nextBeroepsprofiel.aanvullendeDocumenten,
            uploadedProfileDoc: rawProfile.uploadedProfileDoc || nextBeroepsprofiel.uploadedProfileDoc,
            onderwijskundigeKaders: rawProfile.onderwijskundigeKaders || nextBeroepsprofiel.onderwijskundigeKaders,
          };
        }

        // Step 2: Strategische Thema's merge (kept pure inside updater)
        if (hasStep2 && Array.isArray(rawThemas)) {
          nextStrategischeThemas = rawThemas;
          nextBeroepsprofiel.strategischeThemas = rawThemas;
        }

        // Step 3: Kerntaken merge
        if (hasStep3 && Array.isArray(rawKerntaken)) {
          nextBeroepsprofiel.kerntaken = rawKerntaken.map((inKt: any) => {
            const existingKt = nextBeroepsprofiel.kerntaken.find(
              (k) => k.code === inKt.code || k.id === inKt.id
            );
            return {
              id: inKt.id || existingKt?.id || `kt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              code: inKt.code || existingKt?.code || "KT1",
              titel: inKt.titel || existingKt?.titel || "Kerntaak",
              beschrijving: inKt.beschrijving || existingKt?.beschrijving || "",
              zelcomNiveau: inKt.zelcomNiveau || existingKt?.zelcomNiveau || "Midden",
              millerNiveau: inKt.millerNiveau || existingKt?.millerNiveau || "Shows How",
              deeltaken:
                Array.isArray(inKt.deeltaken) && inKt.deeltaken.length > 0
                  ? inKt.deeltaken
                  : existingKt?.deeltaken || [],
            };
          });
        }

        // Step 4: Deeltaken merge
        if (hasStep4) {
          if (Array.isArray(rawDeeltaken)) {
            nextBeroepsprofiel.kerntaken = (nextBeroepsprofiel.kerntaken || []).map((kt) => {
              const match = rawDeeltaken.find(
                (d: any) => d.kerntaakCode === kt.code || d.id === kt.id || d.kerntaakId === kt.id
              );
              if (match && Array.isArray(match.deeltaken)) {
                return {
                  ...kt,
                  deeltaken: match.deeltaken.map((inDt: any) => {
                    const existingDt = (kt.deeltaken || []).find(
                      (d) => d.code === inDt.code || d.id === inDt.id
                    );
                    return {
                      id: inDt.id || existingDt?.id || `dt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      code: inDt.code || existingDt?.code || "DT1.1",
                      titel: inDt.titel || existingDt?.titel || "Deeltaak",
                      beschrijving: inDt.beschrijving || existingDt?.beschrijving || "",
                      zelcomNiveau: inDt.zelcomNiveau || existingDt?.zelcomNiveau || kt.zelcomNiveau || "Midden",
                      millerNiveau: inDt.millerNiveau || existingDt?.millerNiveau || kt.millerNiveau,
                      prestaties:
                        Array.isArray(inDt.prestaties) && inDt.prestaties.length > 0
                          ? inDt.prestaties
                          : existingDt?.prestaties || [],
                    };
                  }),
                };
              }
              return kt;
            });
          }
        }

        // Step 5: Eindprestaties merge
        if (hasStep5) {
          if (Array.isArray(rawEindprestaties)) {
            nextBeroepsprofiel.kerntaken = (nextBeroepsprofiel.kerntaken || []).map((kt) => {
              const matchKt = rawEindprestaties.find(
                (d: any) => d.kerntaakCode === kt.code || d.id === kt.id
              );
              if (!matchKt || !Array.isArray(matchKt.deeltaken)) return kt;

              return {
                ...kt,
                deeltaken: (kt.deeltaken || []).map((dt) => {
                  const matchDt = matchKt.deeltaken.find(
                    (m: any) => m.deeltaakCode === dt.code || m.id === dt.id
                  );
                  if (matchDt && Array.isArray(matchDt.prestaties)) {
                    return {
                      ...dt,
                      prestaties: matchDt.prestaties.slice(0, 3).map((inP: any, idx: number) => ({
                        id: inP.id || `ep-${dt.code}-${idx + 1}`,
                        code: inP.code || `EP${dt.code.replace(/[^\d.]/g, "")}.${idx + 1}`,
                        omschrijving: inP.omschrijving || inP.beschrijving || inP.titel || "Prestatie op eindniveau",
                        beschrijving: inP.beschrijving || inP.omschrijving || "",
                        zelcomNiveau: inP.zelcomNiveau || dt.zelcomNiveau || "Midden",
                        toetscriterium: inP.toetscriterium || inP.toetscriteria || "",
                        toetscriteria: inP.toetscriteria || inP.toetscriterium || "",
                        beoordelingscriteria: inP.beoordelingscriteria || [],
                      })),
                    };
                  }
                  return dt;
                }),
              };
            });
          }
        }

        // Step 6: Opleidingsprogramma (leerjaren & modules) merge
        if (hasStep6 && Array.isArray(rawLeerjaren)) {
          nextLeerjaren = rawLeerjaren.map((inY: any) => {
            const existingY = (nextLeerjaren || []).find((y) => y.jaar === inY.jaar);
            return {
              jaar: inY.jaar || existingY?.jaar || 1,
              titel: inY.titel || existingY?.titel || `Leerjaar ${inY.jaar}`,
              niveau: inY.niveau || existingY?.niveau || "Propedeuse",
              millerFocus: inY.millerFocus || existingY?.millerFocus || "Knows How",
              totaalEC: inY.totaalEC || existingY?.totaalEC || 60,
              modules: (inY.modules || []).map((inM: any) => {
                const existingM = existingY?.modules?.find(
                  (m) => m.code === inM.code || m.id === inM.id || m.titel === inM.titel
                );
                return {
                  id: inM.id || existingM?.id || `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  code: inM.code || existingM?.code || "MOD.1.01",
                  titel: inM.titel || existingM?.titel || "Cursus",
                  ec: inM.ec || existingM?.ec || 5,
                  studiebelastingUur: inM.studiebelastingUur || existingM?.studiebelastingUur || (inM.ec || 5) * 28,
                  leerjaar: inM.leerjaar || inY.jaar || existingM?.leerjaar || 1,
                  periode: inM.periode || existingM?.periode || "Blok 1",
                  niveau: inM.niveau || existingM?.niveau || "Laag",
                  zelcomNiveau: inM.zelcomNiveau || existingM?.zelcomNiveau,
                  millerNiveau: inM.millerNiveau || existingM?.millerNiveau || "Knows How",
                  isInterdisciplinair: inM.isInterdisciplinair ?? existingM?.isInterdisciplinair,
                  korteBeschrijving: inM.korteBeschrijving || existingM?.korteBeschrijving || "",
                  gekoppeldeKerntaken: inM.gekoppeldeKerntaken || existingM?.gekoppeldeKerntaken || [],
                  gekoppeldeDeeltaken: inM.gekoppeldeDeeltaken || existingM?.gekoppeldeDeeltaken || [],
                  cursusBoksa: inM.cursusBoksa || existingM?.cursusBoksa || existingM?.boksa,
                  boksa: inM.boksa || existingM?.boksa,
                  leerprestaties: inM.leerprestaties || existingM?.leerprestaties || [],
                  toetsing: inM.toetsing || existingM?.toetsing || {
                    toetsvorm: "Beroepsproduct & Criteriumgericht interview",
                    millerNiveau: inM.millerNiveau || "Shows How",
                    toetsmatrijs: [],
                    beoordelingsschaal: "Voldoende / Goed",
                  },
                  weekplanning10Weken: inM.weekplanning10Weken || existingM?.weekplanning10Weken || [],
                  onderwijsmateriaal: inM.onderwijsmateriaal || existingM?.onderwijsmateriaal || {
                    literatuurEnBronnen: [],
                    praktijkopdrachten: [],
                    rubrics: [],
                  },
                  oktModelFasering: inM.oktModelFasering || existingM?.oktModelFasering || {
                    ontwerp: "Moduleontwerp",
                    ontwikkeling: "Onderwijsmaterialen",
                    implementatie: "Docentenhandleiding",
                    evaluatie: "Studentenevaluatie",
                  },
                };
              }),
            };
          });
        }

        // Step 7: Cursus BOKSA & Prestatie-indicatoren merge
        if (hasStep7 && Array.isArray(rawBoksaIndicatoren)) {
          nextLeerjaren = (nextLeerjaren || []).map((y) => ({
            ...y,
            modules: (y.modules || []).map((m) => {
              const inMatch = rawBoksaIndicatoren.find(
                (b: any) => b.moduleCode === m.code || b.id === m.id || b.moduleTitel === m.titel
              );
              if (!inMatch) return m;
              return {
                ...m,
                cursusBoksa: inMatch.cursusBoksa || inMatch.boksa || m.cursusBoksa,
                boksa: inMatch.cursusBoksa || inMatch.boksa || m.boksa,
                leerprestaties: Array.isArray(inMatch.leerprestaties)
                  ? inMatch.leerprestaties
                  : m.leerprestaties,
              };
            }),
          }));
        }

        // Step 8: 10-weekse leerbogen & Toetsing merge
        if (hasStep8 && Array.isArray(rawWeekplanning10Weken)) {
          nextLeerjaren = (nextLeerjaren || []).map((y) => ({
            ...y,
            modules: (y.modules || []).map((m) => {
              const inMatch = rawWeekplanning10Weken.find(
                (w: any) => w.moduleCode === m.code || w.id === m.id || w.moduleTitel === m.titel
              );
              if (!inMatch || !Array.isArray(inMatch.weekplanning10Weken)) return m;
              return {
                ...m,
                weekplanning10Weken: inMatch.weekplanning10Weken,
              };
            }),
          }));
        }

        // Step 9: Lesactiviteiten, didactiek & materialen merge
        if (hasStep9) {
          const moduleLesplannen =
            rawLesactiviteiten?.modulesMetLesopbouw ||
            (Array.isArray(rawLesactiviteiten) ? rawLesactiviteiten : null);

          if (Array.isArray(moduleLesplannen)) {
            nextLeerjaren = (nextLeerjaren || []).map((y) => ({
              ...y,
              modules: (y.modules || []).map((m) => {
                const inMatch = moduleLesplannen.find(
                  (l: any) => l.moduleCode === m.code || l.id === m.id || l.moduleTitel === m.titel
                );
                if (!inMatch) return m;
                const weeklyLessons: any[] = inMatch.weken || inMatch.weekplannen || [];
                return {
                  ...m,
                  weekplanning10Weken: (m.weekplanning10Weken || []).map((w) => {
                    const matchW = weeklyLessons.find((wl: any) => wl.week === w.week);
                    if (matchW && matchW.lesopbouw) {
                      return { ...w, lesopbouw: matchW.lesopbouw };
                    }
                    return w;
                  }),
                };
              }),
            }));
          }

          if (Array.isArray(rawArchief)) {
            const existingIds = new Set(nextArchief.map((a) => a.id));
            for (const item of rawArchief) {
              if (!existingIds.has(item.id)) {
                nextArchief.push(item);
                existingIds.add(item.id);
              }
            }
          }
        }

        // Zorg dat elke module een 10-weken structuur heeft per 5 EC
        nextLeerjaren = nextLeerjaren.map((y) => ({
          ...y,
          modules: y.modules.map((m) => {
            if (!m.weekplanning10Weken || m.weekplanning10Weken.length === 0) {
              return {
                ...m,
                weekplanning10Weken: generateSmartWeekSchedule(m, nextBeroepsprofiel.beschrijving),
              };
            }
            return m;
          }),
        }));

        const nextTitle =
          isPlaceholderTitle(prev.titel) && !isPlaceholderTitle(nextBeroepsprofiel.opleiding)
            ? nextBeroepsprofiel.opleiding
            : prev.titel;

        return normalizeDossierZelcom({
          ...prev,
          titel: nextTitle,
          updatedAt: new Date().toISOString(),
          strategischeThemas: nextStrategischeThemas,
          beroepsprofiel: nextBeroepsprofiel,
          leerjaren: nextLeerjaren,
          opgeslagenMaterialenArchief: nextArchief,
        });
      });

      // Werk stepStatuses bij voor alle gedetecteerde stappen
      setStepStatuses((prev) => {
        const updated = { ...prev };
        detectedSteps.forEach((s) => {
          const stepKey = s as CurriculumStep;
          const def = STEP_DEFINITIONS.find((d) => d.step === stepKey);
          updated[stepKey] = {
            isControlled: true,
            isApproved: true,
            dekkingScore: 100,
            bevindingen: [
              `Gegevens voor ${def?.korteNaam || `Stap ${s}`} succesvol meegenomen en hersteld uit het cumulatieve importbestand.`,
            ],
            waarschuwingen: [],
            sterkePunten: [
              `Curriculumconsistentie gewaarborgd; voorgaande stap ${s} is volledig gesynchroniseerd.`,
            ],
          };
        });

        if (parsed.stappenStatus?.stappen) {
          const legacyStepMap: Record<string, CurriculumStep> = {
            "0": 1,
            "0b": 2,
            "1": 3,
            "2": 4,
            "3": 5,
            "4": 6,
            "5": 7,
            "6": 8,
            "7": 9,
          };
          Object.entries(parsed.stappenStatus.stappen).forEach(([k, v]: [string, any]) => {
            const mappedStep = (Number(k) >= 1 && Number(k) <= 10 ? Number(k) : legacyStepMap[k]) as CurriculumStep;
            if (mappedStep && updated[mappedStep] && v) {
              updated[mappedStep] = {
                ...updated[mappedStep],
                ...v,
                isApproved: true,
              };
            }
          });
        }

        return updated;
      });

      const stepLabels: Record<number, string> = {
        1: "Stap 1: Opleidingsprofiel (NLQF 6)",
        2: "Stap 2: Strategische Thema's & Visiekaders",
        3: "Stap 3: Kerntaken",
        4: "Stap 4: Deeltaken",
        5: "Stap 5: Prestaties op Eindniveau",
        6: "Stap 6: Opleidingsprogramma",
        7: "Stap 7: Cursus BOKSA & Indicatoren",
        8: "Stap 8: Toetsdossier & Toetsplan",
        9: "Stap 9: 10-weekse Leerbogen",
        10: "Stap 10: Lesactiviteiten & Toetsing",
      };

      const importedNames = detectedSteps.map((s) => stepLabels[s] || `Stap ${s}`).join(", ");
      const message = `Succesvol geïmporteerd: ${importedNames}. Alle voorgaande en gekoppelde stappen zijn direct meegenomen en hersteld!`;

      return {
        success: true,
        message,
        importedSteps: detectedSteps,
      };
    } catch (e: any) {
      return {
        success: false,
        message: `Fout bij verwerken JSON: ${e.message}`,
        importedSteps: [],
      };
    }
  };

  const importComponentJSON = (
    step: CurriculumStep,
    jsonStr: string
  ): { success: boolean; message: string; importedSteps?: number[] } => {
    return importCumulativeCurriculumJSON(jsonStr, step);
  };

  const applyImprovedStepProposal = (
    step: CurriculumStep,
    improvedData: any
  ): { success: boolean; message: string } => {
    try {
      if (!improvedData) {
        return { success: false, message: "Geen verbeterde gegevens ontvangen om toe te passen." };
      }

      if (step === 1) {
        const profiel = improvedData.data || improvedData.beroepsprofiel || improvedData;
        if (!profiel || !profiel.titel) {
          return { success: false, message: "Ongeldig formaat voor verbeterd opleidingsprofiel." };
        }
        updateBeroepsprofiel(profiel);
      } else if (step === 2) {
        const themas = Array.isArray(improvedData)
          ? improvedData
          : improvedData.themas || improvedData.strategischeThemas || [];
        if (Array.isArray(themas) && themas.length > 0) {
          setStrategischeThemas(themas);
        }
      } else if (step === 3) {
        const kerntaken = Array.isArray(improvedData)
          ? improvedData
          : improvedData.kerntaken || [];
        if (!Array.isArray(kerntaken) || kerntaken.length === 0) {
          return { success: false, message: "Ongeldig formaat voor verbeterde kerntaken." };
        }
        updateKerntaken(kerntaken);
      } else if (step === 4) {
        const ktList = Array.isArray(improvedData)
          ? improvedData
          : improvedData.kerntaken || [];
        if (Array.isArray(ktList) && ktList.length > 0) {
          setDossier((prev) => {
            const existingThemas = prev.beroepsprofiel.strategischeThemas || prev.strategischeThemas || [];
            const mappedKts = prev.beroepsprofiel.kerntaken.map((kt) => {
              const match = ktList.find((item: any) => item.code === kt.code || item.id === kt.id || item.kerntaak === kt.code);
              if (match && Array.isArray(match.deeltaken)) {
                return { ...kt, deeltaken: match.deeltaken };
              }
              return kt;
            });
            const { updatedKerntaken, updatedThemas } =
              existingThemas.length > 0
                ? autoLinkDeeltakenToThemes(mappedKts, existingThemas, { preserveExistingValid: true })
                : { updatedKerntaken: mappedKts, updatedThemas: existingThemas };

            return {
              ...prev,
              updatedAt: new Date().toISOString(),
              strategischeThemas: updatedThemas,
              beroepsprofiel: {
                ...prev.beroepsprofiel,
                kerntaken: updatedKerntaken,
                strategischeThemas: updatedThemas,
              },
            };
          });
        }
      } else if (step === 5) {
        const ktList = Array.isArray(improvedData)
          ? improvedData
          : improvedData.kerntaken || [];
        if (Array.isArray(ktList) && ktList.length > 0) {
          setDossier((prev) => {
            const updated = prev.beroepsprofiel.kerntaken.map((kt) => {
              const matchKt = ktList.find((item: any) => item.code === kt.code || item.id === kt.id);
              if (!matchKt || !Array.isArray(matchKt.deeltaken)) return kt;
              return {
                ...kt,
                deeltaken: kt.deeltaken.map((dt) => {
                  const matchDt = matchKt.deeltaken.find((m: any) => m.code === dt.code || m.deeltaakCode === dt.code || m.id === dt.id);
                  if (matchDt && Array.isArray(matchDt.prestaties)) {
                    return { ...dt, prestaties: matchDt.prestaties.slice(0, 3) };
                  }
                  return dt;
                }),
              };
            });
            return {
              ...prev,
              updatedAt: new Date().toISOString(),
              beroepsprofiel: { ...prev.beroepsprofiel, kerntaken: updated },
            };
          });
        }
      } else if (step === 6) {
        const leerjaren = Array.isArray(improvedData)
          ? improvedData
          : improvedData.leerjaren || [];
        if (!Array.isArray(leerjaren) || leerjaren.length === 0) {
          return { success: false, message: "Ongeldig formaat voor verbeterd opleidingsprogramma." };
        }
        updateCurriculumYears(leerjaren);
      } else if (step === 7) {
        const modules = Array.isArray(improvedData)
          ? improvedData
          : improvedData.modules || [];
        if (Array.isArray(modules) && modules.length > 0) {
          setDossier((prev) => {
            const updatedYears = prev.leerjaren.map((lj) => ({
              ...lj,
              modules: lj.modules.map((m) => {
                const match = modules.find((mod: any) => mod.code === m.code || mod.id === m.id);
                if (match) {
                  return {
                    ...m,
                    millerNiveau: match.millerNiveau || m.millerNiveau,
                    cursusBoksa: match.cursusBoksa || m.cursusBoksa,
                    boksa: match.boksa || m.boksa,
                    leerprestaties: match.leerprestaties || m.leerprestaties,
                  };
                }
                return m;
              }),
            }));
            return {
              ...prev,
              updatedAt: new Date().toISOString(),
              leerjaren: updatedYears,
            };
          });
        }
      } else if (step === 8) {
        const modules = Array.isArray(improvedData)
          ? improvedData
          : improvedData.modules || [];
        if (Array.isArray(modules) && modules.length > 0) {
          setDossier((prev) => {
            const updatedYears = prev.leerjaren.map((lj) => ({
              ...lj,
              modules: lj.modules.map((m) => {
                const match = modules.find((mod: any) => mod.code === m.code || mod.id === m.id);
                if (match && match.toetsdossier) {
                  return {
                    ...m,
                    toetsdossier: match.toetsdossier,
                  };
                }
                return m;
              }),
            }));
            return {
              ...prev,
              updatedAt: new Date().toISOString(),
              leerjaren: updatedYears,
            };
          });
        }
      } else if (step === 9) {
        const modules = Array.isArray(improvedData)
          ? improvedData
          : improvedData.modules || [];
        if (Array.isArray(modules) && modules.length > 0) {
          setDossier((prev) => {
            const updatedYears = prev.leerjaren.map((lj) => ({
              ...lj,
              modules: lj.modules.map((m) => {
                const match = modules.find((mod: any) => mod.code === m.code || mod.id === m.id);
                if (match && match.weekplanning10Weken) {
                  return {
                    ...m,
                    weekplanning10Weken: match.weekplanning10Weken,
                  };
                }
                return m;
              }),
            }));
            return {
              ...prev,
              updatedAt: new Date().toISOString(),
              leerjaren: updatedYears,
            };
          });
        }
      } else if (step === 10) {
        if (Array.isArray(improvedData)) {
          setDossier((prev) => ({
            ...prev,
            updatedAt: new Date().toISOString(),
            opgeslagenMaterialenArchief: improvedData,
          }));
        }
      }

      // Update validation status to reflect improved quality and approval
      setStepValidation(step, {
        isControlled: true,
        isApproved: true,
        dekkingScore: 95,
        waarschuwingen: [],
        bevindingen: [
          "Verbeterde versie succesvol toegepast op basis van de dekkingsanalyse.",
          "Geconstateerde knelpunten zijn gecorrigeerd conform de HBO-kwaliteitsnormen.",
        ],
        sterkePunten: [
          "Volledige aansluiting op het landelijke opleidingsdocument.",
          "Constructive alignment en onderwijskundige kaders gewaarborgd.",
        ],
        advies: "De verbeterde versie voldoet aan de landelijke HBO-kwaliteitseisen. Je kunt deze stap direct goedkeuren of doorgaan.",
      });

      return { success: true, message: `Verbeterde versie voor stap ${step} succesvol toegepast!` };
    } catch (e: any) {
      console.error("applyImprovedStepProposal error:", e);
      return { success: false, message: `Fout bij toepassen van voorstel: ${e.message}` };
    }
  };

  const selectBeroepsprofiel = (profile: Beroepsprofiel, customTotalEC?: number) => {
    const cur = latestStateRef.current;
    const prevOpleiding = cur.dossier.beroepsprofiel?.opleiding;
    const isSwitchingFromNamedCurriculum =
      !isPlaceholderTitle(prevOpleiding) &&
      profile.id !== cur.dossier.beroepsprofiel?.id &&
      profile.opleiding !== prevOpleiding;

    if (isSwitchingFromNamedCurriculum) {
      persistProjectToServer(cur.projectId, cur.dossier, { skipRefresh: true });
    }

    rawSourceFilesRef.current = {};
    const targetEC = customTotalEC || profile.totaalEC || 240;
    const targetProjectId = isSwitchingFromNamedCurriculum
      ? `p-${(profile.id || "hbo").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-${Date.now().toString(36)}`
      : cur.projectId;
    const newDossier = createInitialDossier(profile, targetEC);
    newDossier.titel = profile.opleiding || profile.titel || newDossier.titel;
    const initialSteps: Record<CurriculumStep, StepValidationStatus> = {
      0: {
        isControlled: true,
        isApproved: true,
        dekkingScore: 100,
        bevindingen: ["Startscherm afgerond; referentieprofiel gekozen."],
        waarschuwingen: [],
        sterkePunten: [],
      },
      1: {
        isControlled: true,
        isApproved: true,
        dekkingScore: 100,
        bevindingen: [`Landelijk opleidingsprofiel '${profile.opleiding}' gekozen als formeel uitgangspunt.`],
        waarschuwingen: [],
        sterkePunten: [`Geaccrediteerd landelijk profiel met ${profile.kerntaken.length} geanalyseerde kerntaken.`],
      },
      2: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      3: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      4: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      5: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      6: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      7: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      8: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      9: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      10: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      11: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
    };
    newDossier.stappenStatus = {
      huidigeStap: 1,
      laatsteWerkStap: 1,
      stappen: initialSteps,
    };
    newDossier.opgeslagenMaterialenArchief = [
      {
        id: `arch-prof-${Date.now()}`,
        moduleId: "profiel-uitgangspunt",
        moduleTitel: profile.titel,
        type: "lesmateriaal",
        timestamp: new Date().toISOString(),
        titel: `Opleidingsprofiel vastgesteld als uitgangspunt: ${profile.opleiding}`,
        inhoud: `Beroepsprofiel '${profile.titel}' (Bron: ${profile.bron}) is ingesteld als formeel uitgangspunt voor het ${targetEC} EC curriculum conform het Landelijk Opleidingsprofiel en het Miller-raamwerk. Bevat ${profile.kerntaken.length} geanalyseerde kerntaken.`,
      },
      ...(newDossier.opgeslagenMaterialenArchief || []),
    ];
    lastWorkStepRef.current = 1;
    setCurrentProjectId(targetProjectId);
    updateUrlProjectId(targetProjectId);
    setDossier(newDossier);
    setStepStatuses(initialSteps);
    setCurrentStepState(1);
    setActivePhase("ontwerp");
    persistProjectToServer(targetProjectId, newDossier, {
      title: newDossier.titel,
      stepOverride: 1,
      statusesOverride: initialSteps,
    });
  };

  const setTotalEC = (totalEC: number) => {
    setDossier((prev) => {
      const updatedYears = getDefaultCurriculum(prev.beroepsprofiel, totalEC);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          totaalEC: totalEC,
        },
        leerjaren: updatedYears,
        kwaliteitskader: {
          ...prev.kwaliteitskader,
          totaalEC: totalEC,
          jaar3InterdisciplinairEC: totalEC >= 240 ? 30 : 0,
        },
      };
    });
  };

  const setProgrammaType = (type: ProgrammaType, customJaren?: number, customEC?: number) => {
    const optie = PROGRAMMA_TYPE_OPTIES.find((o) => o.id === type) || PROGRAMMA_TYPE_OPTIES[0];
    const targetJaren = customJaren || optie.jaren;
    const targetEC = customEC || optie.standaardEC;

    setDossier((prev) => {
      let nextYears = [...prev.leerjaren];
      // If expanding or shrinking
      if (nextYears.length < targetJaren) {
        for (let j = nextYears.length + 1; j <= targetJaren; j++) {
          const niveau: CurriculumLevel = j === 1 ? "Laag" : j >= 4 ? "Hoog" : "Gemiddeld";
          const millerFocus = j === 1 ? "Knows & Knows How" : j === 2 ? "Knows How & Shows How" : j === 3 ? "Shows How & Does" : "Does";
          const titel = j === 1 ? "Propedeuse / Basis & Oriëntatie" : j === 2 ? "Hoofdfase 1 / Ontwerpen" : j === 3 ? "Verdieping & Stage" : "Afstuderen & Beroepsuitoefening";
          nextYears.push({
            jaar: j,
            titel,
            niveau,
            millerFocus,
            totaalEC: 60,
            modules: [],
          });
        }
      } else if (nextYears.length > targetJaren) {
        nextYears = nextYears.slice(0, targetJaren);
      }

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          programmaType: type,
          aantalJaren: targetJaren,
          totaalEC: targetEC,
          nlqfNiveau: optie.nlqfNiveau,
        },
        leerjaren: nextYears,
        kwaliteitskader: {
          ...prev.kwaliteitskader,
          programmaType: type,
          aantalJaren: targetJaren,
          totaalEC: targetEC,
          jaar3InterdisciplinairEC: targetEC >= 240 ? 30 : 0,
        },
      };
    });

    showNotification(
      `Opleidingsvorm ingesteld: ${optie.titel} (${targetJaren} jaar • ${targetEC} EC)`,
      "success"
    );
  };

  const addCurriculumYear = () => {
    setDossier((prev) => {
      const nextYearNum = prev.leerjaren.length + 1;
      const niveau: CurriculumLevel = nextYearNum >= 4 ? "Hoog" : nextYearNum === 1 ? "Laag" : "Gemiddeld";
      const newYear: LeerjaarCurriculum = {
        jaar: nextYearNum,
        titel: `Leerjaar ${nextYearNum}`,
        niveau,
        millerFocus: nextYearNum >= 3 ? "Shows How & Does" : "Knows How",
        totaalEC: 60,
        modules: [],
      };
      const updatedYears = [...prev.leerjaren, newYear];
      const newTotalEC = updatedYears.length * 60;
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        leerjaren: updatedYears,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          aantalJaren: updatedYears.length,
          totaalEC: newTotalEC,
        },
        kwaliteitskader: {
          ...prev.kwaliteitskader,
          aantalJaren: updatedYears.length,
          totaalEC: newTotalEC,
        },
      };
    });
    showNotification("Extra leerjaar toegevoegd aan het opleidingsprogramma!", "success");
  };

  const removeCurriculumYear = (jaar: number) => {
    setDossier((prev) => {
      if (prev.leerjaren.length <= 1) {
        showNotification("Een curriculum moet minimaal 1 leerjaar bevatten.", "warning");
        return prev;
      }
      const updatedYears = prev.leerjaren
        .filter((y) => y.jaar !== jaar)
        .map((y, idx) => ({ ...y, jaar: idx + 1 }));
      const newTotalEC = updatedYears.length * 60;
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        leerjaren: updatedYears,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          aantalJaren: updatedYears.length,
          totaalEC: newTotalEC,
        },
        kwaliteitskader: {
          ...prev.kwaliteitskader,
          aantalJaren: updatedYears.length,
          totaalEC: newTotalEC,
        },
      };
    });
    showNotification(`Leerjaar ${jaar} verwijderd.`, "info");
  };

  const loadPresetProfile = (presetId: string) => {
    const found = PRESET_PROFIELEN.find((p) => p.id === presetId);
    if (!found) return;
    selectBeroepsprofiel(found);
  };

  const updateBeroepsprofiel = (profielUpdates: Partial<Beroepsprofiel>) => {
    setDossier((prev) => {
      const nextOpleiding = profielUpdates.opleiding ?? prev.beroepsprofiel.opleiding;
      const nextProfTitel = profielUpdates.titel ?? prev.beroepsprofiel.titel;
      const nextDossierTitel =
        isPlaceholderTitle(prev.titel) && !isPlaceholderTitle(nextOpleiding)
          ? nextOpleiding
          : isPlaceholderTitle(prev.titel) && !isPlaceholderTitle(nextProfTitel)
          ? nextProfTitel
          : prev.titel;
      return {
        ...prev,
        titel: nextDossierTitel,
        updatedAt: new Date().toISOString(),
        ...(profielUpdates.visieMissieStrategie ? { brondocumentenGewijzigdNaVms: false } : {}),
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          ...profielUpdates,
        },
      };
    });
  };

  const updateKerntaken = (kerntaken: Kerntaak[]) => {
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      beroepsprofiel: {
        ...prev.beroepsprofiel,
        kerntaken,
      },
    }));
  };

  const updateCurriculumYears = (leerjaren: LeerjaarCurriculum[]) => {
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      leerjaren,
    }));
  };

  const updateModuleDetail = (moduleId: string, update: Partial<ModuleDetail>) => {
    setDossier((prev) => {
      const newYears = prev.leerjaren.map((year) => ({
        ...year,
        modules: year.modules.map((m) => {
          if (m.id !== moduleId) return m;

          let normalizedUpdate = { ...update };

          if (normalizedUpdate.leerprestaties) {
            // Find candidate prestaties from the dossier
            const candidatePrestaties: Array<{ id: string; code: string; titel: string; dtCode: string }> = [];
            (prev.beroepsprofiel?.kerntaken || []).forEach((kt) => {
              (kt.deeltaken || []).forEach((dt) => {
                (dt.prestaties || []).forEach((p) => {
                  candidatePrestaties.push({
                    id: p.id || `pres-${p.code}`,
                    code: p.code,
                    titel: p.titel || p.omschrijving || dt.titel,
                    dtCode: dt.code,
                  });
                });
              });
            });
            const coupledDTs = m.gekoppeldeDeeltaken || [];
            const moduleCandidates = candidatePrestaties.filter((p) => coupledDTs.includes(p.dtCode));
            const pool = moduleCandidates.length > 0 ? moduleCandidates : candidatePrestaties;

            normalizedUpdate.leerprestaties = normalizedUpdate.leerprestaties.map((lp: any, idx: number) => {
              const text = lp.beschrijving || lp.formulering || "";
              const bloom =
                lp.bloomWerkwoord ||
                (text.match(/^De student\s+([a-zA-Zëïáéíóú]+)/i)?.[1]
                  ? text.match(/^De student\s+([a-zA-Zëïáéíóú]+)/i)![1].charAt(0).toUpperCase() +
                    text.match(/^De student\s+([a-zA-Zëïáéíóú]+)/i)![1].slice(1).toLowerCase()
                  : "Toepassen");

              let pCode = lp.gekoppeldePrestatieCode;
              let pId = lp.gekoppeldePrestatieId;
              let pRef = lp.prestatieReferentie;

              if (!pCode || pCode === "Algemeen" || pCode.toLowerCase().includes("algemeen") || (pool.length > 0 && !pool.some((p) => p.code === pCode))) {
                // Try to match from toetscriterium, id, or text
                const matched = pool.find((p) => {
                  const c = p.code.toLowerCase();
                  const ch = c.replace(/\./g, "-");
                  if (lp.toetscriterium && (lp.toetscriterium.toLowerCase().includes(c) || lp.toetscriterium.toLowerCase().includes(ch))) return true;
                  if (lp.id && (lp.id.toLowerCase().includes(c) || lp.id.toLowerCase().includes(ch))) return true;
                  if (text.includes(c) || text.includes(ch)) return true;
                  if (p.titel && p.titel.length > 5 && text.includes(p.titel.toLowerCase())) return true;
                  return false;
                }) || (pool.length > 0 ? pool[idx % pool.length] : null);

                if (matched) {
                  pCode = matched.code;
                  pId = matched.id;
                  pRef = matched.titel;
                }
              }

              return {
                ...lp,
                id: lp.id || `pi-${Date.now()}-${idx + 1}`,
                code: lp.code || `${m.code}.PI${idx + 1}`,
                beschrijving: text,
                formulering: text,
                millerNiveau: lp.millerNiveau || m.millerNiveau || "Shows How",
                bloomWerkwoord: bloom,
                toetsing: lp.toetsing || "Beroepsproduct & Casusanalyse",
                toetscriterium: lp.toetscriterium || lp.toetsing || "Conform HBO standaarden",
                beoordelingscriteria: lp.beoordelingscriteria || ["Inhoudelijke kwaliteit", "Methodische verantwoording"],
                gekoppeldeDeeltaak: lp.gekoppeldeDeeltaak || lp.gekoppeldeDeeltaakCode || m.gekoppeldeDeeltaken?.[0] || "",
                gekoppeldeDeeltaakCode: lp.gekoppeldeDeeltaakCode || lp.gekoppeldeDeeltaak || m.gekoppeldeDeeltaken?.[0] || "",
                gekoppeldePrestatieCode: pCode || "",
                gekoppeldePrestatieId: pId || "",
                prestatieReferentie: pRef || "",
                boksaAansluiting: lp.boksaAansluiting || {
                  kennis: m.cursusBoksa?.knowledge?.[idx] || m.boksa?.knowledge?.[idx] || "Vakkennis",
                  vaardigheid: m.cursusBoksa?.skills?.[idx] || m.boksa?.skills?.[idx] || "Vaardigheid",
                  houding: m.cursusBoksa?.attitude?.[0] || m.boksa?.attitudes?.[0] || "Professionele houding",
                },
              };
            });
          }

          if (normalizedUpdate.cursusBoksa && !normalizedUpdate.boksa) {
            normalizedUpdate.boksa = {
              knowledge: normalizedUpdate.cursusBoksa.knowledge || [],
              skills: normalizedUpdate.cursusBoksa.skills || [],
              attitudes: normalizedUpdate.cursusBoksa.attitude || [],
            };
          } else if (normalizedUpdate.boksa && !normalizedUpdate.cursusBoksa) {
            normalizedUpdate.cursusBoksa = {
              knowledge: normalizedUpdate.boksa.knowledge || [],
              skills: normalizedUpdate.boksa.skills || [],
              attitude: normalizedUpdate.boksa.attitudes || [],
            };
          }

          return { ...m, ...normalizedUpdate };
        }),
      }));
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        leerjaren: newYears,
      };
    });
  };

  const saveGeneratedArtifact = (artifact: {
    moduleId: string;
    moduleTitel: string;
    type: "leeractiviteit" | "toets" | "lesmateriaal" | "rubric" | "weekplanning";
    titel: string;
    inhoud: any;
  }) => {
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      opgeslagenMaterialenArchief: [
        {
          id: `art-${Date.now()}`,
          timestamp: new Date().toISOString(),
          ...artifact,
        },
        ...prev.opgeslagenMaterialenArchief,
      ],
    }));
  };

  const deleteSavedArtifact = (id: string) => {
    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      opgeslagenMaterialenArchief: prev.opgeslagenMaterialenArchief.filter((a) => a.id !== id),
    }));
  };

  const exportJSON = () => {
    const payload = {
      app: "CRCPLNNRHBO",
      exportFormat: "volledig_dossier",
      version: 2,
      exportDate: new Date().toISOString(),
      currentStep,
      stappenStatus: {
        huidigeStap: currentStep,
        stappen: stepStatuses,
      },
      ...dossier,
    };
    return JSON.stringify(payload, null, 2);
  };

  const importJSON = (jsonStr: string): boolean => {
    const res = importCumulativeCurriculumJSON(jsonStr);
    return res.success;
  };

  const importCurriculumDossier = (
    importedDossier: CurriculumDossier,
    asNewProject: boolean = false
  ): { success: boolean; message: string } => {
    try {
      if (!importedDossier || typeof importedDossier !== "object") {
        return { success: false, message: "Ongeldig dossier formaat ontvangen." };
      }

      const normalized = normalizeDossierZelcom(importedDossier);
      const title = resolveProjectTitle(normalized);
      const nextStatuses = createNormalizedStepStatuses(importedDossier.stappenStatus?.stappen, normalized);
      const savedStep = importedDossier.stappenStatus?.huidigeStap;
      const savedWorkStep = importedDossier.stappenStatus?.laatsteWerkStap;
      const targetStep: CurriculumStep =
        typeof savedStep === "number" && savedStep >= 1 && savedStep <= 11
          ? (savedStep as CurriculumStep)
          : typeof savedWorkStep === "number" && savedWorkStep >= 1 && savedWorkStep <= 11
          ? (savedWorkStep as CurriculumStep)
          : (normalized.leerjaren || []).some((y) => (y.modules || []).length > 0)
          ? 6
          : (normalized.beroepsprofiel?.kerntaken?.length || 0) > 0
          ? 3
          : 1;

      if (asNewProject) {
        const prevState = latestStateRef.current;
        if (!isPlaceholderTitle(resolveProjectTitle(prevState.dossier))) {
          persistProjectToServer(prevState.projectId, prevState.dossier, { skipRefresh: true });
        }

        rawSourceFilesRef.current = {};
        const newProjId = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const dossierWithId: CurriculumDossier = {
          ...normalized,
          id: `dossier-${newProjId}`,
          titel: isPlaceholderTitle(normalized.titel) ? title : normalized.titel,
          updatedAt: new Date().toISOString(),
          stappenStatus: {
            huidigeStap: targetStep,
            laatsteWerkStap: targetStep,
            stappen: nextStatuses,
          },
        };
        lastWorkStepRef.current = targetStep;
        setCurrentProjectId(newProjId);
        updateUrlProjectId(newProjId);
        setDossier(dossierWithId);
        setStepStatuses(nextStatuses);
        setCurrentStepState(targetStep);
        setViewMode("chapter");

        persistProjectToServer(newProjId, dossierWithId, {
          title,
          stepOverride: targetStep,
          statusesOverride: nextStatuses,
        });

        showNotification(`Curriculum "${title}" succesvol geïmporteerd als nieuw project!`, "success");
        return { success: true, message: `Nieuw curriculum "${title}" succesvol geopend!` };
      } else {
        const cur = latestStateRef.current;
        const updatedNormalized: CurriculumDossier = {
          ...normalized,
          titel: isPlaceholderTitle(normalized.titel) ? title : normalized.titel,
          updatedAt: new Date().toISOString(),
          stappenStatus: {
            huidigeStap: targetStep,
            laatsteWerkStap: targetStep,
            stappen: nextStatuses,
          },
        };
        lastWorkStepRef.current = targetStep;
        setDossier(updatedNormalized);
        setStepStatuses(nextStatuses);
        setCurrentStepState(targetStep);
        setViewMode("chapter");
        persistProjectToServer(cur.projectId, updatedNormalized, {
          title,
          stepOverride: targetStep,
          statusesOverride: nextStatuses,
        });
        showNotification(`Curriculum "${title}" succesvol geïmporteerd!`, "success");
        return { success: true, message: `Curriculum "${title}" succesvol geïmporteerd!` };
      }
    } catch (err: any) {
      return { success: false, message: `Fout bij importeren: ${err?.message || err}` };
    }
  };

  const resetCurriculum = (fullFactoryReset: boolean = true) => {
    rawSourceFilesRef.current = {};
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem("crcplnnrhbo_dossier_v3");
      localStorage.removeItem("crcplnnrhbo_dossier_v2");
    } catch {
      // ignore
    }
    const fresh = createInitialDossier();
    lastWorkStepRef.current = 1;
    setDossier(fresh);
    setCurrentStepState(0);
    setViewMode("chapter");
    setStepStatuses({
      0: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: ["Startscherm voor nieuw of bestaand curriculum."], waarschuwingen: [], sterkePunten: [] },
      1: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: ["Wacht op het uploaden van een opleidingsdocument."], waarschuwingen: ["Upload een brondocument om het profiel te laden."], sterkePunten: [] },
      2: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      3: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      4: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      5: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      6: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      7: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      8: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      9: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      10: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      11: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
    });
    setSelectedModuleId(null);
    showNotification("Volledige schone reset uitgevoerd. Kies in Stap 0 voor een nieuw of bestaand curriculum.", "success");
  };

  const restartCurrentProfile = () => {
    const currentProfile = dossier.beroepsprofiel;
    const targetEC = currentProfile.totaalEC || 240;
    const fresh = createInitialDossier(currentProfile, targetEC);
    lastWorkStepRef.current = 1;
    setDossier(fresh);
    setCurrentStepState(1);
    setStepStatuses({
      0: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: ["Startscherm afgerond."], waarschuwingen: [], sterkePunten: [] },
      1: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: ["Huidig opleidingsdocument behouden als uitgangspunt."], waarschuwingen: [], sterkePunten: ["Beroepsprofiel en kerntaken behouden."] },
      2: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      3: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      4: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      5: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      6: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      7: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      8: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      9: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      10: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      11: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
    });
    setSelectedModuleId(null);
    showNotification("Curriculum herstart met behoud van uw huidige profiel en documenten.", "success");
  };

  const getShareableLink = (projectId?: string, includeDriveFolder: boolean = true): string => {
    const id = projectId || currentProjectId;
    const driveFolderId =
      dossier.brondocumentenDriveFolderId || dossier.driveFolders?.[0]?.folderId;
    const driveParam =
      includeDriveFolder && driveFolderId
        ? `&driveFolder=${encodeURIComponent(driveFolderId)}`
        : "";
    if (typeof window === "undefined") return `?project=${id}${driveParam}`;
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?project=${id}${driveParam}`;
  };

  const saveCurrentProject = async (customTitle?: string): Promise<string | null> => {
    try {
      const cur = latestStateRef.current;
      const title = resolveProjectTitle(cur.dossier, customTitle);
      const updatedDossier: CurriculumDossier = {
        ...cur.dossier,
        titel: title,
        updatedAt: new Date().toISOString(),
        stappenStatus: {
          huidigeStap: cur.currentStep,
          laatsteWerkStap:
            cur.currentStep >= 1
              ? cur.currentStep
              : cur.dossier.stappenStatus?.laatsteWerkStap || lastWorkStepRef.current,
          stappen: cur.stepStatuses,
        },
      };

      setDossier(updatedDossier);
      const savedOk = await persistProjectToServer(cur.projectId, updatedDossier, {
        title,
        stepOverride: cur.currentStep,
        statusesOverride: cur.stepStatuses,
      });

      if (savedOk) {
        showNotification(`Uitwerking '${title}' succesvol bewaard!`, "success");
        return cur.projectId;
      }
    } catch (e) {
      console.error("Failed to save project", e);
      showNotification("Kon project niet opslaan op server.", "warning");
    }
    return null;
  };

  const createNewProject = async (title?: string): Promise<string> => {
    // 1. First flush current project if it has meaningful data
    const cur = latestStateRef.current;
    if (
      !isPlaceholderTitle(resolveProjectTitle(cur.dossier)) ||
      (cur.dossier.aanvullendeDocumenten?.length || 0) > 0 ||
      (cur.dossier.beroepsprofiel?.kerntaken?.length || 0) > 0
    ) {
      await persistProjectToServer(cur.projectId, cur.dossier, { skipRefresh: true });
    }

    // 2. Clear previous curriculum's in-memory files and generate a fresh project ID and initial dossier
    rawSourceFilesRef.current = {};
    const newId = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const fresh = createInitialDossier(undefined, undefined, title);
    fresh.id = `dossier-${newId}`;
    const initialSteps: Record<CurriculumStep, StepValidationStatus> = {
      0: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: ["Nieuw curriculum gestart vanuit Stap 0."], waarschuwingen: [], sterkePunten: [] },
      1: {
        isControlled: false,
        isApproved: false,
        dekkingScore: 0,
        bevindingen: ["Wacht op het uploaden van een opleidingsdocument."],
        waarschuwingen: ["Upload een brondocument om het profiel te laden."],
        sterkePunten: [],
      },
      2: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      3: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      4: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      5: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      6: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      7: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      8: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      9: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      10: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
      11: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
    };
    fresh.stappenStatus = {
      huidigeStap: 1,
      laatsteWerkStap: 1,
      stappen: initialSteps,
    };

    lastWorkStepRef.current = 1;
    latestStateRef.current = {
      projectId: newId,
      dossier: fresh,
      currentStep: 1,
      stepStatuses: initialSteps,
    };

    setCurrentProjectId(newId);
    setDossier(fresh);
    setCurrentStepState(1);
    setViewMode("chapter");
    setStepStatuses(initialSteps);
    setSelectedModuleId(null);
    updateUrlProjectId(newId);

    // 3. Immediately persist & add to savedProjects list
    await persistProjectToServer(newId, fresh, {
      title: fresh.titel,
      stepOverride: 1,
      statusesOverride: initialSteps,
    });
    await refreshProjectsList();

    showNotification(
      "Nieuwe uitwerking gestart! Je eerdere uitwerking is veilig bewaard.",
      "success"
    );
    return newId;
  };

  const loadProject = async (id: string, switchViewMode: boolean = false): Promise<boolean> => {
    setIsLoadingProject(true);
    try {
      // Flush any unsaved changes on the current project before switching away
      const cur = latestStateRef.current;
      if (
        cur.projectId &&
        cur.projectId !== id &&
        (!isPlaceholderTitle(resolveProjectTitle(cur.dossier)) ||
          (cur.dossier.aanvullendeDocumenten?.length || 0) > 0 ||
          (cur.dossier.beroepsprofiel?.kerntaken?.length || 0) > 0)
      ) {
        await persistProjectToServer(cur.projectId, cur.dossier, { skipRefresh: true });
      }

      const res = await fetch(`/api/projects/${id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.project?.dossier) {
          rawSourceFilesRef.current = {};
          const normalized = normalizeDossierZelcom(data.project.dossier);
          const profiel = normalized.beroepsprofiel;
          const kerntaken = profiel?.kerntaken || [];
          const hasThemas = (normalized.strategischeThemas || profiel?.strategischeThemas || []).length > 0;
          const hasDeeltaken = kerntaken.some((k) => (k.deeltaken || []).length > 0);
          const hasPrestaties = kerntaken.some((k) => (k.deeltaken || []).some((d) => (d.prestaties || []).length > 0));
          const hasModules = (normalized.leerjaren || []).some((y) => (y.modules || []).length > 0);
          const hasBoksa = (normalized.leerjaren || []).some((y) => (y.modules || []).some((m) => m.cursusBoksa || m.boksa || (m.leerprestaties || []).length > 0));
          const hasWeeks = (normalized.leerjaren || []).some((y) => (y.modules || []).some((m) => (m.weekplanning10Weken || []).length > 0));
          const hasLessons = (normalized.leerjaren || []).some((y) => (y.modules || []).some((m) => (m.weekplanning10Weken || []).some((w) => (w.lesopbouw?.activiteiten || []).length > 0)));

          let targetStep: CurriculumStep = 1;
          const rawStep = normalized.stappenStatus?.huidigeStap;
          const lastWork = normalized.stappenStatus?.laatsteWerkStap;
          if (typeof rawStep === "number" && rawStep >= 1 && rawStep <= 11) {
            targetStep = rawStep as CurriculumStep;
          } else if (typeof lastWork === "number" && lastWork >= 1 && lastWork <= 11) {
            targetStep = lastWork as CurriculumStep;
          } else if (hasLessons) {
            targetStep = 10;
          } else if (hasWeeks) {
            targetStep = 9;
          } else if (hasBoksa) {
            targetStep = 7;
          } else if (hasModules) {
            targetStep = 6;
          } else if (hasPrestaties) {
            targetStep = 5;
          } else if (hasDeeltaken) {
            targetStep = 4;
          } else if (kerntaken.length > 0) {
            targetStep = 3;
          } else if (hasThemas) {
            targetStep = 2;
          }

          const nextStatuses = createNormalizedStepStatuses(normalized.stappenStatus?.stappen, normalized);
          lastWorkStepRef.current = targetStep;
          latestStateRef.current = {
            projectId: id,
            dossier: normalized,
            currentStep: targetStep,
            stepStatuses: nextStatuses,
          };

          setDossier(normalized);
          setCurrentProjectId(id);
          updateUrlProjectId(id);
          safeSaveToLocalStorage(id, normalized);

          setCurrentStepState(targetStep);
          setStepStatuses(nextStatuses);
          setSelectedModuleId(null);
          if (switchViewMode) {
            setViewMode("chapter");
          }
          showNotification(
            `Uitwerking '${data.summary?.title || resolveProjectTitle(normalized)}' succesvol geladen (Stap ${targetStep}).`,
            "success"
          );
          return true;
        }
      }

      // Fallback: indien niet als projectbestand gevonden op server, controleer of het een officieel profiel ID betreft
      const isOfficialLoaded = await loadOfficialProfile(id);
      if (isOfficialLoaded) {
        return true;
      }

      showNotification("Kon de uitwerking niet laden van de server.", "warning");
      return false;
    } catch (e) {
      console.error("Error loading project", e);
      showNotification("Fout bij laden van het project.", "warning");
      return false;
    } finally {
      setIsLoadingProject(false);
    }
  };

  const loadOfficialProfile = async (profileIdOrOpleiding: string): Promise<boolean> => {
    const raw = (profileIdOrOpleiding || "").trim().toLowerCase();

    const ALIAS_MAP: Record<string, string> = {
      "hbo-facility-management": "hbo-fm-lofm",
      "facility-management": "hbo-fm-lofm",
      "facility": "hbo-fm-lofm",
      "lofm": "hbo-fm-lofm",
      "hbo-verpleegkunde": "hbo-v-bn2020",
      "verpleegkunde": "hbo-v-bn2020",
      "bn2020": "hbo-v-bn2020",
      "bn2030": "hbo-v-bn2020",
      "hbo-bouwkunde": "hbo-bouw-vh",
      "bouwkunde": "hbo-bouw-vh",
      "bouw": "hbo-bouw-vh",
      "hbo-bedrijfskunde": "hbo-bk-loob",
      "bedrijfskunde": "hbo-bk-loob",
      "loob": "hbo-bk-loob",
      "hbo-ict": "hbo-ict-se",
      "hbo-ict-se": "hbo-ict-se",
      "software-engineering": "hbo-ict-se",
      "tourism-management": "hbo-tm-lotm",
      "toerisme": "hbo-tm-lotm",
      "hbo-tourism": "hbo-tm-lotm",
      "lotm": "hbo-tm-lotm",
      "toegepaste-psychologie": "hbo-tp-nip",
      "psychologie": "hbo-tp-nip",
      "social-work": "hbo-sw-landelijk",
      "sociaal-werk": "hbo-sw-landelijk",
      "pabo": "hbo-pabo-landelijk",
      "leraar-basisonderwijs": "hbo-pabo-landelijk",
      "commerciele-economie": "hbo-ce-loco",
      "rechten": "hbo-rechten-vh",
      "hbo-rechten": "hbo-rechten-vh",
    };

    const targetId = ALIAS_MAP[raw] || raw;

    let found = OFFICIAL_HBO_PROFILES.find((p) => p.id.toLowerCase() === targetId);

    if (!found) {
      found = OFFICIAL_HBO_PROFILES.find(
        (p) =>
          p.id.toLowerCase() === raw ||
          p.opleiding.toLowerCase().includes(raw) ||
          p.titel.toLowerCase().includes(raw) ||
          (p.tags && p.tags.some((t) => t.toLowerCase() === raw || raw.includes(t.toLowerCase())))
      );
    }

    if (!found) {
      const words = raw.replace(/^hbo-?/, "").split(/[-_\s]+/);
      found = OFFICIAL_HBO_PROFILES.find((p) =>
        words.some(
          (w) =>
            w.length >= 3 &&
            (p.id.toLowerCase().includes(w) ||
              p.opleiding.toLowerCase().includes(w) ||
              p.titel.toLowerCase().includes(w))
        )
      );
    }

    if (!found) {
      showNotification("Officieel referentieprofiel niet gevonden.", "warning");
      return false;
    }

    // Flush active project before opening the new reference curriculum
    const cur = latestStateRef.current;
    if (
      !isPlaceholderTitle(resolveProjectTitle(cur.dossier)) ||
      (cur.dossier.aanvullendeDocumenten?.length || 0) > 0 ||
      (cur.dossier.beroepsprofiel?.kerntaken?.length || 0) > 0
    ) {
      await persistProjectToServer(cur.projectId, cur.dossier, { skipRefresh: true });
    }

    rawSourceFilesRef.current = {};
    const newId = `p-${found.id || "hbo"}-${Date.now().toString(36)}`;
    const newDossier = createInitialDossier(found, found.totaalEC || 240);
    newDossier.titel = `${found.opleiding} (Referentiecurriculum)`;
    const normalizedStatuses = createNormalizedStepStatuses(undefined, newDossier);
    newDossier.stappenStatus = {
      huidigeStap: 1,
      laatsteWerkStap: 1,
      stappen: normalizedStatuses,
    };

    lastWorkStepRef.current = 1;
    latestStateRef.current = {
      projectId: newId,
      dossier: newDossier,
      currentStep: 1,
      stepStatuses: normalizedStatuses,
    };

    setDossier(newDossier);
    setCurrentProjectId(newId);
    updateUrlProjectId(newId);
    setStepStatuses(normalizedStatuses);
    setCurrentStepState(1);
    setViewMode("chapter");

    await persistProjectToServer(newId, newDossier, {
      title: newDossier.titel,
      stepOverride: 1,
      statusesOverride: normalizedStatuses,
    });
    await refreshProjectsList();

    showNotification(
      `Officieel profiel '${found.opleiding}' succesvol ingeladen. Je kunt nu direct verder bewerken!`,
      "success"
    );
    return true;
  };

  const deleteProject = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSavedProjects((prev) => prev.filter((p) => p.id !== id));
        if (id === currentProjectId) {
          // If we deleted the active project, load the first remaining or start fresh
          const remaining = savedProjects.filter((p) => p.id !== id);
          if (remaining.length > 0) {
            await loadProject(remaining[0].id);
          } else {
            await createNewProject();
          }
        }
        showNotification("Uitwerking succesvol verwijderd.", "info");
        return true;
      }
    } catch (e) {
      console.error("Failed to delete project", e);
      showNotification("Kon uitwerking niet verwijderen.", "warning");
    }
    return false;
  };

  const duplicateProject = async (id: string): Promise<string | null> => {
    try {
      const res = await fetch(`/api/projects/${id}/duplicate`, {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.id) {
          await refreshProjectsList();
          showNotification(`Kopie aangemaakt: '${data.project.title}'!`, "success");
          return data.id;
        }
      }
    } catch (e) {
      console.error("Failed to duplicate project", e);
      showNotification("Kon uitwerking niet dupliceren.", "warning");
    }
    return null;
  };

  const bulkUpdateModulesWeekplanning = (
    updater: (mod: ModuleDetail) => WeekPlanningItem[]
  ): number => {
    let count = 0;
    setDossier((prev) => {
      const updatedLeerjaren = prev.leerjaren.map((lj) => ({
        ...lj,
        modules: lj.modules.map((m) => {
          const newWeeks = updater(m);
          count++;
          return {
            ...m,
            weekplanning10Weken: newWeeks,
          };
        }),
      }));
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        leerjaren: updatedLeerjaren,
      };
    });
    showNotification(`Planning voor alle ${count} cursussen succesvol bijgewerkt!`, "success");
    return count;
  };

  const resetStep = (step: CurriculumStep): { success: boolean; message: string } => {
    if (step === 1) {
      restartCurrentProfile();
      return { success: true, message: "Stap 1 herstart met behoud van profiel." };
    }

    if (step === 2) {
      setStrategischeThemas([]);
      setStepStatuses((prev) => ({
        ...prev,
        2: {
          isControlled: false,
          isApproved: false,
          dekkingScore: 0,
          bevindingen: [],
          waarschuwingen: [],
          sterkePunten: [],
        },
      }));
      const msg = "Stap 2 herstart: Strategische thema's succesvol gereset.";
      showNotification(msg, "info");
      return { success: true, message: msg };
    }

    if (step === 3) {
      const defaultProf = PRESET_PROFIELEN.find((p) => p.id === dossier.beroepsprofiel.id) || PRESET_PROFIELEN[0];
      setDossier((prev) => ({
        ...prev,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: defaultProf.kerntaken,
        },
      }));
      setStepStatuses((prev) => ({
        ...prev,
        3: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: ["Stap 3 herstart: Kerntaken hersteld conform landelijk profiel."], waarschuwingen: [], sterkePunten: [] },
      }));
      const msg = "Stap 3 succesvol herstart: Kerntaken hersteld conform landelijk profiel.";
      showNotification(msg, "success");
      return { success: true, message: msg };
    }

    if (step === 4) {
      const defaultProf = PRESET_PROFIELEN.find((p) => p.id === dossier.beroepsprofiel.id) || PRESET_PROFIELEN[0];
      setDossier((prev) => ({
        ...prev,
        beroepsprofiel: {
          ...prev.beroepsprofiel,
          kerntaken: prev.beroepsprofiel.kerntaken.map((kt) => {
            const defaultKt = defaultProf.kerntaken.find((k) => k.code === kt.code);
            return {
              ...kt,
              deeltaken: defaultKt ? defaultKt.deeltaken : kt.deeltaken,
            };
          }),
        },
      }));
      setStepStatuses((prev) => ({
        ...prev,
        4: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: ["Stap 4 herstart: Deeltaken hersteld conform standaardprofiel."], waarschuwingen: [], sterkePunten: [] },
      }));
      const msg = "Stap 4 succesvol herstart: Deeltaken hersteld conform standaardprofiel.";
      showNotification(msg, "success");
      return { success: true, message: msg };
    }

    if (step === 5) {
      const res = generateAllPrestaties();
      setStepStatuses((prev) => ({
        ...prev,
        5: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: ["Stap 5 herstart: Prestaties op eindniveau opnieuw gegenereerd."], waarschuwingen: [], sterkePunten: [] },
      }));
      showNotification(res.message, "success");
      return res;
    }

    if (step === 6) {
      const res = regenerateStep6Opleidingsprogramma("all");
      return { success: true, message: res.message };
    }

    if (step === 7) {
      setStepStatuses((prev) => ({
        ...prev,
        7: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: ["Stap 7 herstart: Cursus BOKSA & PI's gereset."], waarschuwingen: [], sterkePunten: [] },
      }));
      const msg = "Stap 7 succesvol herstart: BOKSA en prestatie-indicatoren hersteld.";
      showNotification(msg, "success");
      return { success: true, message: msg };
    }

    if (step === 8) {
      let count = 0;
      setDossier((prev) => {
        const updatedLeerjaren = prev.leerjaren.map((lj) => ({
          ...lj,
          modules: lj.modules.map((m) => {
            count++;
            return {
              ...m,
              toetsdossier: generateHbsToetsdossierForModule(m, prev),
            };
          }),
        }));
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          leerjaren: updatedLeerjaren,
        };
      });
      setStepStatuses((prev) => ({
        ...prev,
        8: {
          isControlled: true,
          isApproved: true,
          dekkingScore: 100,
          bevindingen: ["Stap 8 herstart: Toetsplan & Toetsdossier voor alle cursussen opnieuw gegenereerd."],
          waarschuwingen: [],
          sterkePunten: ["Conform landelijk format Toetsplan/toetsdossier en accreditatie-eisen Vereniging Hogescholen"],
        },
      }));
      const msg = `Stap 8 succesvol herstart: Voor alle ${count} cursussen is het Toetsplan/Toetsdossier opnieuw gegenereerd!`;
      showNotification(msg, "success");
      return { success: true, message: msg };
    }

    if (step === 9) {
      let count = 0;
      setDossier((prev) => {
        const updatedLeerjaren = prev.leerjaren.map((lj) => ({
          ...lj,
          modules: lj.modules.map((m) => {
            count++;
            return {
              ...m,
              weekplanning10Weken: generateSmartWeekSchedule(m, prev.beroepsprofiel?.beschrijving),
            };
          }),
        }));
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          leerjaren: updatedLeerjaren,
        };
      });
      setStepStatuses((prev) => ({
        ...prev,
        9: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: ["Stap 9 herstart: 10 weken per 5 EC cyclus opnieuw gegenereerd."], waarschuwingen: [], sterkePunten: [] },
      }));
      const msg = `Stap 9 succesvol herstart: Voor alle ${count} cursussen is de 10-weekse cyclus (per 5 EC) opnieuw gegenereerd!`;
      showNotification(msg, "success");
      return { success: true, message: msg };
    }

    if (step === 10) {
      let count = 0;
      setDossier((prev) => {
        const updatedLeerjaren = prev.leerjaren.map((lj) => ({
          ...lj,
          modules: lj.modules.map((m) => {
            const weeks = (m.weekplanning10Weken && m.weekplanning10Weken.length > 0)
              ? m.weekplanning10Weken
              : generateSmartWeekSchedule(m, prev.beroepsprofiel?.beschrijving);
            const freshWeeks = weeks.map((w) => {
              count++;
              return {
                ...w,
                lesopbouw: generateSmartLessonPlan(w, m),
              };
            });
            return {
              ...m,
              weekplanning10Weken: freshWeeks,
            };
          }),
        }));
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          leerjaren: updatedLeerjaren,
        };
      });
      setStepStatuses((prev) => ({
        ...prev,
        10: { isControlled: false, isApproved: false, dekkingScore: 0, bevindingen: ["Stap 10 herstart: Activerende didactische lesfasering opnieuw gegenereerd."], waarschuwingen: [], sterkePunten: [] },
      }));
      const msg = `Stap 10 succesvol herstart: Voor alle ${count} lessen is de didactische lesfasering opnieuw opgebouwd!`;
      showNotification(msg, "success");
      return { success: true, message: msg };
    }

    const msg = `Stap ${step} opnieuw geïnitialiseerd.`;
    showNotification(msg, "info");
    return { success: true, message: msg };
  };

  const regenerateStep6Opleidingsprogramma = (
    scope: "all" | "year" | "sync" = "all",
    targetYear?: number
  ): { success: boolean; count: number; message: string } => {
    const yr = targetYear || 1;
    const { updatedLeerjaren, count, message } = generateStep6CurriculumModules(dossier, scope, yr);

    setDossier((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      leerjaren: updatedLeerjaren,
    }));

    // Synchroniseer thema koppelingen voor alle cursussen
    const allThemas = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];
    updatedLeerjaren.forEach((lj) => {
      lj.modules?.forEach((m) => {
        (m.gekoppeldeStrategischeThemas || []).forEach((stCode) => {
          const matchThema = allThemas.find((t) => t.code === stCode);
          if (
            matchThema &&
            !(matchThema.koppelingen?.cursussen || []).some(
              (c) => normalizeTaskCode(c) === normalizeTaskCode(m.code)
            )
          ) {
            toggleModuleInThema(matchThema.id, m.code);
          }
        });
      });
    });

    setStepStatuses((prev) => ({
      ...prev,
      6: {
        isControlled: true,
        isApproved: true,
        dekkingScore: 100,
        bevindingen: [
          message,
          "Alle cursussen zijn voorzien van gekoppelde deeltaken, prestaties op eindniveau en strategische thema's.",
        ],
        waarschuwingen: [],
        sterkePunten: [
          "Volledige constructive alignment conform Landelijk Opleidingsprofiel.",
          "Evenwichtige toetsprogrammering verdeeld over de leerjaren.",
        ],
        advies: "Het opleidingsprogramma is goedgekeurd. U kunt doorgaan naar Stap 7.",
      },
    }));

    showNotification(message, "success");
    return { success: true, count, message };
  };

  // Compute curriculum stats for constructive alignment & balance
  const leerjarenList = dossier.leerjaren || [];
  const year1 = leerjarenList.find((y) => y.jaar === 1);
  const year2 = leerjarenList.find((y) => y.jaar === 2);
  const year3 = leerjarenList.find((y) => y.jaar === 3);
  const year4 = leerjarenList.find((y) => y.jaar === 4);

  const year1EC = year1?.modules?.reduce((sum, m) => sum + (m.ec || 0), 0) || 0;
  const year2EC = year2?.modules?.reduce((sum, m) => sum + (m.ec || 0), 0) || 0;
  const year3EC = year3?.modules?.reduce((sum, m) => sum + (m.ec || 0), 0) || 0;
  const year4EC = year4?.modules?.reduce((sum, m) => sum + (m.ec || 0), 0) || 0;
  const totalEC = leerjarenList.reduce(
    (sum, y) => sum + (y.modules || []).reduce((mSum, m) => mSum + (m.ec || 0), 0),
    0
  );

  const has30ECInterdisciplinaryInYear3 = Boolean(
    year3?.modules?.some((m) => m.isInterdisciplinair && m.ec === 30)
  );

  const allKerntakenCodes = new Set<string>(
    (dossier.beroepsprofiel?.kerntaken || []).map((k) => k.code)
  );
  const coveredKerntakenCodes = new Set<string>();
  let totalModulesCount = 0;
  const millerDistribution: Record<MillerLevel, number> = {
    Knows: 0,
    "Knows How": 0,
    "Shows How": 0,
    Does: 0,
  };
  const zelcomDistribution: Record<ZelcomLevel, number> = {
    Laag: 0,
    Midden: 0,
    Hoog: 0,
  };

  leerjarenList.forEach((y) => {
    (y.modules || []).forEach((m) => {
      totalModulesCount++;
      m.gekoppeldeKerntaken?.forEach((code) => coveredKerntakenCodes.add(code));
      if (m.millerNiveau && millerDistribution[m.millerNiveau] !== undefined) {
        millerDistribution[m.millerNiveau] += m.ec || 1;
      }
      const zLevel = getZelcomLevel(m);
      if (zelcomDistribution[zLevel] !== undefined) {
        zelcomDistribution[zLevel] += m.ec || 1;
      }
    });
  });

  const allKerntakenCovered =
    allKerntakenCodes.size > 0 &&
    Array.from(allKerntakenCodes).every((code) => coveredKerntakenCodes.has(code));

  const updateAccreditatieDossier = (dossierUpdate: Partial<NVAOAccreditatieDossier>) => {
    setDossier((prev) => {
      const currentAcc = prev.accreditatieDossier || generateNvaoAccreditatieDossier(prev);
      const updatedAcc: NVAOAccreditatieDossier = {
        ...currentAcc,
        ...dossierUpdate,
        standaarden: {
          ...currentAcc.standaarden,
          ...(dossierUpdate.standaarden || {}),
        },
        examencommissieBorging: {
          ...currentAcc.examencommissieBorging,
          ...(dossierUpdate.examencommissieBorging || {}),
        },
        werkveldBetrokkenheid: {
          ...currentAcc.werkveldBetrokkenheid,
          ...(dossierUpdate.werkveldBetrokkenheid || {}),
        },
      };
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        accreditatieDossier: updatedAcc,
      };
    });
  };

  const resetOrRegenerateAccreditatie = () => {
    setDossier((prev) => {
      const fresh = generateNvaoAccreditatieDossier(prev);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        accreditatieDossier: fresh,
      };
    });
  };

  return (
    <CurriculumContext.Provider
      value={{
        dossier,
        activePhase,
        setActivePhase,
        selectedModuleId,
        setSelectedModuleId,
        isAIDrawerOpen,
        setIsAIDrawerOpen,
        loadPresetProfile,
        selectBeroepsprofiel,
        setTotalEC,
        setProgrammaType,
        addCurriculumYear,
        removeCurriculumYear,
        updateBeroepsprofiel,
        updateKerntaken,
        updateCurriculumYears,
        updateModuleDetail,
        saveGeneratedArtifact,
        deleteSavedArtifact,
        exportJSON,
        importJSON,
        importCumulativeCurriculumJSON,
        importCurriculumDossier,
        resetCurriculum,
        restartCurrentProfile,

        // Versie- en samenwerkingsbeheer (Projecten & Link Delen)
        currentProjectId,
        savedProjects,
        isLoadingProject,
        isShareModalOpen,
        setIsShareModalOpen,
        isCurriculaModalOpen,
        setIsCurriculaModalOpen,
        isImportCurriculumModalOpen,
        setIsImportCurriculumModalOpen,
        isBrondocumentenModalOpen,
        setIsBrondocumentenModalOpen,
        autoOpenDriveSourcePicker,
        setAutoOpenDriveSourcePicker,
        openBrondocumentenWithDrive,
        pendingDriveJsonSave,
        dismissPendingDriveJsonSave,
        triggerStepDriveJsonPrompt,
        saveCurrentProject,
        createNewProject,
        loadProject,
        loadOfficialProfile,
        deleteProject,
        duplicateProject,
        getShareableLink,
        refreshProjectsList,

        // Weergavemodus & Navigatie
        viewMode,
        setViewMode,
        switchToStepEdit,

        // Stapsgewijze planning
        currentStep,
        setCurrentStep,
        stepStatuses,
        setStepValidation,
        approveStep,
        isStepUnlocked,

        // Stap 1: Kerntaken CRUD
        addKerntaak,
        updateKerntaak,
        deleteKerntaak,

        // Stap 2: Deeltaken CRUD
        addDeeltaak,
        updateDeeltaak,
        deleteDeeltaak,

        // Stap 3: Eindprestaties CRUD
        addEindprestatie,
        updateEindprestatie,
        deleteEindprestatie,
        generateAllPrestaties,
        generateDeeltaakPrestaties,

        // Documentenbeheer (Stap 1: Kaders & Brondocumenten)
        addAanvullendDocument,
        updateAanvullendDocument,
        removeAanvullendDocument,
        setUploadedProfileDoc,
        registerRawSourceFile,
        getRawSourceFilesMap,
        syncDriveMetadata,
        importDriveSourceDocs,
        isRegeneratingVms,
        regenerateVisieMissieFromSources,

        // Tussenstap (Stap 0b): Strategische Thema's
        strategischeThemas,
        setStrategischeThemas,
        addStrategischThema,
        updateStrategischThema,
        deleteStrategischThema,
        toggleKerntaakInThema,
        toggleDeeltaakInThema,
        toggleEindprestatieInThema,
        togglePrestatieInThema,
        toggleModuleInThema,
        autoLinkThemasToTasks,
        autoLinkDeeltakenThemes,
        analyzeAndLinkAllThemas,
        lastThemeAnalysisReport,

        // AI Prompt Bibliotheek
        isPromptModalOpen,
        setIsPromptModalOpen,
        activePromptStep,
        setActivePromptStep,
        openPromptModalForStep,

        // Stap 4 & 5: Cursussen & koppelregels
        addModule,
        deleteModule,
        canLinkDeeltaakToModule,
        toggleDeeltaakInModule,

        // Component import & export
        exportComponentJSON,
        importComponentJSON,
        applyImprovedStepProposal,

        // Reset & Regeneratie functies
        resetStep,
        regenerateStep6Opleidingsprogramma,
        bulkUpdateModulesWeekplanning,

        // Stap 11: NVAO Accreditatiedossier
        updateAccreditatieDossier,
        resetOrRegenerateAccreditatie,

        // Notificaties & feedback
        notificationMessage,
        clearNotification,
        showNotification,

        stats: {
          totalEC,
          year1EC,
          year2EC,
          year3EC,
          year4EC,
          has30ECInterdisciplinaryInYear3,
          allKerntakenCovered,
          millerDistribution,
          zelcomDistribution,
          totalModulesCount,
        },
      }}
    >
      {children}
    </CurriculumContext.Provider>
  );
};

export const useCurriculum = () => {
  const context = useContext(CurriculumContext);
  if (!context) {
    throw new Error("useCurriculum must be used within a CurriculumProvider");
  }
  return context;
};
