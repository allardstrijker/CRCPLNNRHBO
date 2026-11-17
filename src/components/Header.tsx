import React, { useState, useEffect, useRef } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import {
  Sparkles,
  BookOpen,
  Layers,
  Download,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Folder,
  FolderOpen,
  Check,
  Share2,
  FolderKanban,
  ChevronDown,
  PlusCircle,
  HelpCircle,
  FileText,
  ExternalLink,
  LogOut,
  Users,
} from "lucide-react";
import { GoogleDriveDocsModal } from "./GoogleDriveDocsModal";
import { WordExportHubModal } from "./WordExportHubModal";
import { ResetCurriculumModal } from "./ResetCurriculumModal";
import { BegrippenlijstModal } from "./BegrippenlijstModal";
import { ShareCurriculumModal } from "./ShareCurriculumModal";
import { CurriculaOverviewModal } from "./CurriculaOverviewModal";
import { ImportCurriculumModal } from "./ImportCurriculumModal";
import {
  isGoogleConnected,
  getConnectedUser,
  GoogleConnectedUser,
  googleSignIn,
  googleSignInViaGis,
  switchGoogleAccount,
  logout,
  buildDriveFolderUrl,
  subscribeGoogleConnection,
} from "../services/googleDriveDocsService";
import {
  downloadReadableAndJsonDossier,
  downloadReadableDossierWord,
  downloadJsonFile,
  sanitizeExportBaseName,
} from "../utils/dossierReadableExport";

type HeaderMenuKey = "curricula" | "docs" | "tools" | null;

export const Header: React.FC = () => {
  const {
    dossier,
    stats,
    isAIDrawerOpen,
    setIsAIDrawerOpen,
    exportJSON,
    isShareModalOpen,
    setIsShareModalOpen,
    isCurriculaModalOpen,
    setIsCurriculaModalOpen,
    isImportCurriculumModalOpen,
    setIsImportCurriculumModalOpen,
    setIsBrondocumentenModalOpen,
    savedProjects,
    setCurrentStep,
    setViewMode,
    openPromptModalForStep,
    currentStep,
  } = useCurriculum();

  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [wordExportHubOpen, setWordExportHubOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [begrippenModalOpen, setBegrippenModalOpen] = useState(false);
  const [hasGoogleDriveConnected, setHasGoogleDriveConnected] = useState(isGoogleConnected());
  const [connectedGoogleUser, setConnectedGoogleUser] = useState<GoogleConnectedUser | null>(
    getConnectedUser()
  );
  const [isGoogleAuthBusy, setIsGoogleAuthBusy] = useState(false);
  const [copiedDriveLink, setCopiedDriveLink] = useState(false);
  const [openMenu, setOpenMenu] = useState<HeaderMenuKey>(null);

  const navContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubscribe = subscribeGoogleConnection((connected, user) => {
      setHasGoogleDriveConnected(connected);
      setConnectedGoogleUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Close dropdown menus on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (navContainerRef.current && !navContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  const handleExportBoth = () => {
    setOpenMenu(null);
    downloadReadableAndJsonDossier(dossier, exportJSON());
  };

  const handleExportReadableWord = () => {
    setOpenMenu(null);
    downloadReadableDossierWord(dossier);
  };

  const handleExportJsonOnly = () => {
    setOpenMenu(null);
    const baseName = sanitizeExportBaseName(
      dossier?.beroepsprofiel?.opleiding || dossier?.beroepsprofiel?.titel || "curriculum"
    );
    downloadJsonFile(exportJSON(), `${baseName}_Curriculumdossier.json`);
  };

  const handleGoToStep0 = () => {
    setOpenMenu(null);
    setCurrentStep(0);
    setViewMode("chapter");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const targetEC = dossier?.kwaliteitskader?.totaalEC || 240;
  const kerntakenList = dossier?.beroepsprofiel?.kerntaken || [];
  const kerntakenCount = kerntakenList.length;
  const totalDeeltaken = kerntakenList.reduce(
    (acc, k) => acc + (k.deeltaken?.length || 0),
    0
  );
  const isKerntakenNormMet = kerntakenCount >= 1 && kerntakenCount <= 4;
  const isDeeltakenNormMet =
    kerntakenCount > 0 &&
    kerntakenList.every((k) => {
      const dtLen = k.deeltaken?.length || 0;
      return dtLen >= 2 && dtLen <= 8;
    });
  const totalBrondocumenten =
    (dossier?.aanvullendeDocumenten || []).length +
    (dossier?.beroepsprofiel?.uploadedProfileDoc ? 1 : 0);

  return (
    <header className="bg-white text-stone-900 border-b border-stone-200 sticky top-0 z-30 shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Regel 1: Brand, actieve opleiding en gegroepeerde uitklapmenu's */}
        <div className="flex items-center justify-between gap-4 min-h-14 py-1.5 border-b border-stone-200/80">
          {/* Logo & App Name & Opleiding Switcher */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleGoToStep0}
              className="flex items-center gap-2.5 group cursor-pointer shrink-0"
              title="Naar 0. Start & Curricula Overzicht"
            >
              <div className="w-8 h-8 rounded-lg bg-[#D91E0F] flex items-center justify-center font-bold text-white shadow-2xs shrink-0 group-hover:bg-[#B91A10] transition">
                <BookOpen className="w-4 h-4" />
              </div>
              <span className="font-extrabold tracking-tight text-base text-stone-900 font-mono whitespace-nowrap">
                CRCPLNNRHBO
              </span>
            </button>

            <span className="hidden lg:inline-block text-[11px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200 font-medium whitespace-nowrap shrink-0">
              HBO Onderwijskundig Ontwerper
            </span>

            {dossier?.beroepsprofiel?.opleiding && (
              <button
                id="btn-header-opleiding-switcher"
                type="button"
                onClick={handleGoToStep0}
                className="hidden md:inline-flex items-center gap-1.5 text-xs text-stone-600 hover:text-stone-900 font-semibold min-w-0 max-w-[260px] border-l border-stone-200 pl-3 group transition cursor-pointer"
                title="Open 0. Start & Curricula Overzicht om te wisselen van opleiding"
              >
                <span className="text-stone-400 font-normal shrink-0">Opleiding:</span>
                <span className="text-stone-900 truncate group-hover:underline">
                  {dossier.beroepsprofiel.opleiding}
                </span>
              </button>
            )}
          </div>

          {/* Gegroepeerde Uitklapmenu's + Primaire CTA */}
          <div ref={navContainerRef} className="flex items-center gap-2 shrink-0">
            {/* Menu 1: Curriculum (Project, Delen & Reset — geen bestandsfuncties) */}
            <div className="relative">
              <button
                id="btn-menu-curricula"
                type="button"
                aria-expanded={openMenu === "curricula"}
                onClick={() => setOpenMenu((prev) => (prev === "curricula" ? null : "curricula"))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition border whitespace-nowrap shrink-0 cursor-pointer ${
                  openMenu === "curricula"
                    ? "bg-emerald-100 border-emerald-400 text-emerald-950"
                    : "bg-emerald-50/80 hover:bg-emerald-100 border-emerald-300 text-emerald-950"
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>{currentStep === 0 ? "Curricula" : "Curriculum"}</span>
                {currentStep === 0 && (
                  <span className="text-[10px] font-bold bg-emerald-200 text-emerald-950 px-1.5 rounded-full">
                    {(savedProjects || []).length}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-emerald-700 transition-transform ${
                    openMenu === "curricula" ? "rotate-180" : ""
                  }`}
                />
              </button>

              {openMenu === "curricula" && (
                <div
                  id="dropdown-menu-curricula"
                  className="absolute right-0 mt-1.5 w-68 rounded-xl bg-white border border-stone-200 shadow-xl py-1.5 z-50 text-xs"
                >
                  <button
                    id="btn-header-curricula-start"
                    type="button"
                    onClick={handleGoToStep0}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50 flex items-center gap-2.5 text-stone-900 font-semibold transition cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <div>0. Start &amp; Curricula Overzicht</div>
                      <div className="text-[10px] font-normal text-stone-500">
                        Nieuw of bestaand curriculum openen
                      </div>
                    </div>
                  </button>

                  {currentStep === 0 && (
                    <button
                      id="btn-header-curricula-overview"
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        setIsCurriculaModalOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-stone-50 flex items-center justify-between gap-2 text-stone-800 font-medium transition cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <FolderKanban className="w-4 h-4 text-stone-600 shrink-0" />
                        <span>Alle Curricula &amp; Catalogus</span>
                      </span>
                      <span className="text-[10px] font-bold bg-stone-100 text-stone-700 px-1.5 py-0.5 rounded-full">
                        {(savedProjects || []).length}
                      </span>
                    </button>
                  )}

                  <button
                    id="btn-header-share-curriculum"
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setIsShareModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50 flex items-center gap-2.5 text-stone-900 font-semibold transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <div>Delen &amp; Samenwerken (Link)</div>
                      <div className="text-[10px] font-normal text-stone-500">
                        Teamgenoten toegang geven tot dit curriculum
                      </div>
                    </div>
                  </button>

                  <div className="my-1 border-t border-stone-100" />

                  <button
                    id="btn-header-reset-curriculum"
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setIsResetModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-center gap-2.5 text-rose-800 font-medium transition cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Opnieuw Beginnen / Reset</span>
                  </button>
                </div>
              )}
            </div>

            {/* Menu 2: Bestanden & Export (Import, Word/JSON Export, Brondocumenten & Google Drive) */}
            <div className="relative">
              <button
                id="btn-menu-docs-drive"
                type="button"
                aria-expanded={openMenu === "docs"}
                onClick={() => setOpenMenu((prev) => (prev === "docs" ? null : "docs"))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition border whitespace-nowrap shrink-0 cursor-pointer ${
                  openMenu === "docs"
                    ? "bg-indigo-100 border-indigo-400 text-indigo-950"
                    : "bg-indigo-50/80 hover:bg-indigo-100 border-indigo-300 text-indigo-950"
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                <span>Bestanden &amp; Export</span>
                <span className="text-[10px] font-bold bg-indigo-200 text-indigo-950 px-1.5 rounded-full">
                  {totalBrondocumenten}
                </span>
                {hasGoogleDriveConnected && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"
                    title="Google Drive verbonden"
                  />
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-indigo-700 transition-transform ${
                    openMenu === "docs" ? "rotate-180" : ""
                  }`}
                />
              </button>

              {openMenu === "docs" && (
                <div
                  id="dropdown-menu-docs-drive"
                  className="absolute right-0 mt-1.5 w-76 rounded-xl bg-white border border-stone-200 shadow-xl py-1.5 z-50 text-xs"
                >
                  <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                    Importeren &amp; Exporteren
                  </div>

                  <button
                    id="btn-header-import-curriculum"
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setIsImportCurriculumModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-stone-50 flex items-center gap-2.5 text-stone-800 font-medium transition cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Importeer (JSON / PDF / Word)</span>
                  </button>

                  <button
                    id="btn-header-export-curriculum"
                    type="button"
                    onClick={handleExportBoth}
                    className="w-full px-3.5 py-2 text-left hover:bg-emerald-50 flex items-center gap-2.5 text-stone-900 font-semibold transition cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div>
                      <div>Exporteer Dossier (Leesbaar + JSON)</div>
                      <div className="text-[10px] font-normal text-stone-500">
                        Word-document (.doc) én JSON-bestand
                      </div>
                    </div>
                  </button>

                  <div className="px-3.5 py-1 flex items-center gap-2 text-[11px]">
                    <button
                      id="btn-header-export-word"
                      type="button"
                      onClick={handleExportReadableWord}
                      className="flex-1 py-1 px-2 rounded border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 font-medium text-center cursor-pointer"
                    >
                      Alleen .doc
                    </button>
                    <button
                      id="btn-header-export-json"
                      type="button"
                      onClick={handleExportJsonOnly}
                      className="flex-1 py-1 px-2 rounded border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 font-medium text-center cursor-pointer"
                    >
                      Alleen .json
                    </button>
                  </div>

                  <button
                    id="btn-header-export-parts-hub"
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setWordExportHubOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-emerald-50 flex items-center gap-2.5 text-emerald-900 font-semibold transition cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div>
                      <div>Individuele Word-documenten (.doc)</div>
                      <div className="text-[10px] font-normal text-stone-500">
                        Programma, BOKSA, Toetsdossier, Leerbogen, Lessen
                      </div>
                    </div>
                  </button>

                  <div className="my-1.5 border-t border-stone-100" />
                  <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                    Brondocumenten &amp; Cloud
                  </div>

                  <button
                    id="btn-header-brondocumenten"
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setIsBrondocumentenModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-indigo-50 flex items-center justify-between gap-2 text-stone-900 font-semibold transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <FolderOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                      <div>
                        <div>Brondocumenten &amp; Duiden</div>
                        <div className="text-[10px] font-normal text-stone-500">
                          Uploaden, duiden &amp; opslaan in Drive
                        </div>
                      </div>
                    </span>
                    <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded-full">
                      {totalBrondocumenten}
                    </span>
                  </button>

                  <button
                    id="btn-header-google-drive"
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setDriveModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-stone-50 flex items-center justify-between gap-2 text-stone-800 font-medium transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Folder
                        className={`w-4 h-4 shrink-0 ${
                          hasGoogleDriveConnected ? "text-emerald-600" : "text-stone-600"
                        }`}
                      />
                      <div>
                        <div>Google Drive &amp; Docs Hub</div>
                        <div className="text-[10px] font-normal text-stone-500">
                          {hasGoogleDriveConnected
                            ? connectedGoogleUser?.email || "Verbonden met Google Drive"
                            : "Koppelen met eigen Google-account"}
                        </div>
                      </div>
                    </span>
                    {hasGoogleDriveConnected && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Live
                      </span>
                    )}
                  </button>

                  {/* Google Account & Gekoppelde Drive Map in dropdown */}
                  <div className="mx-3 my-1.5 p-2.5 rounded-lg bg-stone-50 border border-stone-200 space-y-2">
                    {hasGoogleDriveConnected ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold text-stone-700 truncate">
                            Account: <strong>{connectedGoogleUser?.email || connectedGoogleUser?.displayName || "Google"}</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            id="btn-header-switch-google"
                            type="button"
                            disabled={isGoogleAuthBusy}
                            onClick={async () => {
                              setIsGoogleAuthBusy(true);
                              try {
                                await switchGoogleAccount();
                              } catch {
                                // handled by modal on retry
                              } finally {
                                setIsGoogleAuthBusy(false);
                              }
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-white border border-stone-300 hover:bg-stone-100 text-[10px] font-semibold text-stone-800 cursor-pointer disabled:opacity-50"
                          >
                            <Users className="w-3 h-3 text-indigo-600" />
                            <span>Ander account</span>
                          </button>
                          <button
                            id="btn-header-logout-google"
                            type="button"
                            onClick={() => logout()}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-stone-300 hover:bg-rose-50 hover:text-rose-700 text-[10px] font-semibold text-stone-700 cursor-pointer"
                          >
                            <LogOut className="w-3 h-3" />
                            <span>Afmelden</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          id="btn-header-login-google"
                          type="button"
                          disabled={isGoogleAuthBusy}
                          onClick={async () => {
                            setIsGoogleAuthBusy(true);
                            try {
                              await googleSignIn();
                            } catch {
                              setOpenMenu(null);
                              setDriveModalOpen(true);
                            } finally {
                              setIsGoogleAuthBusy(false);
                            }
                          }}
                          className="flex-1 px-2 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] text-center cursor-pointer disabled:opacity-50"
                        >
                          Google-account koppelen
                        </button>
                        <button
                          id="btn-header-login-google-gis"
                          type="button"
                          disabled={isGoogleAuthBusy}
                          onClick={async () => {
                            setIsGoogleAuthBusy(true);
                            try {
                              await googleSignInViaGis();
                            } catch {
                              setOpenMenu(null);
                              setDriveModalOpen(true);
                            } finally {
                              setIsGoogleAuthBusy(false);
                            }
                          }}
                          className="px-2 py-1.5 rounded bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 font-semibold text-[10px] cursor-pointer disabled:opacity-50"
                          title="Directe Google-login gebruiken"
                        >
                          Direct
                        </button>
                      </div>
                    )}

                    {(() => {
                      const linkedDriveUrl =
                        dossier.brondocumentenDriveFolderUrl ||
                        dossier.driveFolders?.[0]?.folderUrl ||
                        (dossier.brondocumentenDriveFolderId
                          ? buildDriveFolderUrl(dossier.brondocumentenDriveFolderId)
                          : undefined);
                      if (!linkedDriveUrl) return null;
                      return (
                        <div className="pt-1.5 border-t border-stone-200 flex items-center justify-between gap-1.5">
                          <a
                            href={linkedDriveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setOpenMenu(null)}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 hover:underline truncate"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span>Open Google Drive Map</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(linkedDriveUrl).catch(() => {});
                              setCopiedDriveLink(true);
                              setTimeout(() => setCopiedDriveLink(false), 1800);
                            }}
                            className="px-1.5 py-0.5 rounded bg-white border border-stone-300 text-[10px] font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer shrink-0"
                          >
                            {copiedDriveLink ? "Gekopieerd" : "Kopieer link"}
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Menu 3: Kaders & Hulp */}
            <div className="relative">
              <button
                id="btn-menu-kaders-hulp"
                type="button"
                aria-expanded={openMenu === "tools"}
                onClick={() => setOpenMenu((prev) => (prev === "tools" ? null : "tools"))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition border whitespace-nowrap shrink-0 cursor-pointer ${
                  openMenu === "tools"
                    ? "bg-stone-200 border-stone-400 text-stone-900"
                    : "bg-stone-50 hover:bg-stone-100 border-stone-200 text-stone-700"
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                <span className="hidden sm:inline">Kaders &amp; Hulp</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-stone-500 transition-transform ${
                    openMenu === "tools" ? "rotate-180" : ""
                  }`}
                />
              </button>

              {openMenu === "tools" && (
                <div
                  id="dropdown-menu-kaders-hulp"
                  className="absolute right-0 mt-1.5 w-64 rounded-xl bg-white border border-stone-200 shadow-xl py-1.5 z-50 text-xs"
                >
                  <button
                    id="btn-header-begrippenlijst"
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setBegrippenModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-stone-50 flex items-center gap-2.5 text-stone-800 font-medium transition cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div>
                      <div>HBO Begrippenlijst</div>
                      <div className="text-[10px] font-normal text-stone-500">
                        Visie 4-luik, Zelcom, Miller &amp; NVAO
                      </div>
                    </div>
                  </button>

                  <button
                    id="btn-header-prompt-bibliotheek"
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      openPromptModalForStep(currentStep);
                    }}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-stone-50 flex items-center gap-2.5 text-stone-800 font-medium transition cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <div>AI Prompts per Onderdeel</div>
                      <div className="text-[10px] font-normal text-stone-500">
                        Rol, Opdracht, Context &amp; Kaders
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Primaire CTA: AI Ontwerper */}
            <button
              id="btn-header-ai-designer"
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setIsAIDrawerOpen(!isAIDrawerOpen);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition shadow-xs whitespace-nowrap shrink-0 cursor-pointer ${
                isAIDrawerOpen
                  ? "bg-[#B91A10] text-white"
                  : "bg-[#D91E0F] hover:bg-[#B91A10] text-white"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>AI Ontwerper</span>
            </button>
          </div>
        </div>

        {/* Regel 2: Kwaliteitsnormen & Curriculum-metrics */}
        <div className="flex flex-wrap items-center justify-between min-h-10 text-xs py-1.5 gap-2">
          {/* Linkerzijde: HBO Kwaliteitsnormen */}
          <div className="flex flex-wrap items-center gap-2 py-0.5 min-w-0">
            {/* EC Badge */}
            <div
              className={`flex items-center space-x-1.5 px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0 whitespace-nowrap ${
                stats.totalEC === targetEC
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-stone-50 text-stone-700 border-stone-200"
              }`}
              title={`Curriculum omvang: ${targetEC} EC norm`}
            >
              {stats.totalEC === targetEC ? (
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              ) : (
                <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
              )}
              <span>
                {stats.totalEC} / {targetEC} EC
              </span>
            </div>

            {/* Kerntaken norm badge */}
            <div
              className={`flex items-center space-x-1.5 px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0 whitespace-nowrap ${
                isKerntakenNormMet
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-amber-50 text-amber-800 border-amber-300"
              }`}
              title="Richtlijn: 1 tot 4 kerntaken"
            >
              {isKerntakenNormMet ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-3 h-3 text-amber-600" />
              )}
              <span>
                {kerntakenCount} {kerntakenCount === 1 ? "Kerntaak" : "Kerntaken"} (richtlijn: 1–4)
              </span>
            </div>

            {/* Deeltaken norm badge */}
            <div
              className={`flex items-center space-x-1.5 px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0 whitespace-nowrap ${
                isDeeltakenNormMet
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-amber-50 text-amber-800 border-amber-300"
              }`}
              title="Richtlijn: minimaal 2 en maximaal 8 deeltaken per kerntaak"
            >
              {isDeeltakenNormMet ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-3 h-3 text-amber-600" />
              )}
              <span>{totalDeeltaken} Deeltaken (2–8 per KT)</span>
            </div>

            {/* Brondocumenten badge */}
            <button
              id="btn-header-badge-brondocs"
              type="button"
              onClick={() => setIsBrondocumentenModalOpen(true)}
              className={`flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0 whitespace-nowrap transition hover:bg-indigo-100 cursor-pointer ${
                totalBrondocumenten > 0
                  ? "bg-indigo-50 text-indigo-900 border-indigo-300"
                  : "bg-stone-50 text-stone-600 border-stone-200"
              }`}
              title="Klik om brondocumenten te beheren en duiden"
            >
              <FolderOpen className="w-3 h-3 text-indigo-600" />
              <span>
                {totalBrondocumenten} Document{totalBrondocumenten === 1 ? "" : "en"}
              </span>
            </button>

            {targetEC >= 240 && (
              <div
                className={`flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-medium border shrink-0 whitespace-nowrap ${
                  stats.has30ECInterdisciplinaryInYear3
                    ? "bg-stone-100 text-stone-800 border-stone-200"
                    : "bg-stone-50 text-stone-500 border-stone-200"
                }`}
                title="Jaar 3 vereiste: 30 EC interdisciplinaire cursus"
              >
                <Layers className="w-3 h-3 text-stone-500" />
                <span>Jaar 3: 30 EC</span>
              </div>
            )}
          </div>

          {/* Rechterzijde: Curriculum context & cursussen overzicht */}
          <div className="hidden lg:flex items-center space-x-2.5 text-[11px] text-stone-500 shrink-0 font-medium pl-2 whitespace-nowrap">
            <span>
              Traject:{" "}
              <strong className="text-stone-800">
                {dossier.beroepsprofiel?.programmaType === "associate_degree"
                  ? "Associate degree (2 jr)"
                  : dossier.beroepsprofiel?.programmaType === "master"
                  ? "Hbo-master (1-2 jr)"
                  : dossier.beroepsprofiel?.programmaType === "versneld"
                  ? "Versneld (3 jr)"
                  : dossier.beroepsprofiel?.programmaType === "deeltijd_duaal"
                  ? "Deeltijd/Duaal"
                  : dossier.beroepsprofiel?.programmaType === "leergang"
                  ? "Leergang (1 jr)"
                  : "Hbo-bachelor (4 jr)"}
              </strong>
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <span>Domein:</span>
              <strong className="text-stone-800 truncate max-w-[180px]">
                {dossier.beroepsprofiel.domein || "HBO Domein"}
              </strong>
            </span>
            <span>•</span>
            <span>
              Cursussen:{" "}
              <strong className="text-stone-800">{stats.totalModulesCount || 0}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Geavanceerd Curriculum Import & Document Conversie Modal */}
      <ImportCurriculumModal
        isOpen={isImportCurriculumModalOpen}
        onClose={() => setIsImportCurriculumModalOpen(false)}
      />
      {/* Google Drive & Docs Manager Modal */}
      <GoogleDriveDocsModal
        isOpen={driveModalOpen}
        onClose={() => setDriveModalOpen(false)}
      />

      {/* Individuele Word Export Hub Modal */}
      <WordExportHubModal
        isOpen={wordExportHubOpen}
        onClose={() => setWordExportHubOpen(false)}
      />

      {/* Opnieuw Beginnen Modal */}
      <ResetCurriculumModal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
      />

      {/* Begrippenlijst Modal */}
      <BegrippenlijstModal
        isOpen={begrippenModalOpen}
        onClose={() => setBegrippenModalOpen(false)}
      />

      {/* Delen & Samenwerken Modal */}
      <ShareCurriculumModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
      />

      {/* Curricula Overzicht & Beheer Modal (uitsluitend in Stap 0) */}
      <CurriculaOverviewModal
        isOpen={isCurriculaModalOpen && currentStep === 0}
        onClose={() => setIsCurriculaModalOpen(false)}
      />
    </header>
  );
};
