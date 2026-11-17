import React, { useState } from "react";
import { CurriculumProvider, useCurriculum } from "./context/CurriculumContext";
import { Header } from "./components/Header";
import { StepProgressBar } from "./components/StepProgressBar";
import { StepCoverageModal } from "./components/steps/StepCoverageModal";
import { StepImportExportModal } from "./components/steps/StepImportExportModal";
import { StepPromptOptionsModal } from "./components/steps/StepPromptOptionsModal";

// Document Views & Sidebar
import { InhoudsopgaveSidebar } from "./components/document/InhoudsopgaveSidebar";
import { FullDocumentDossierView } from "./components/document/FullDocumentDossierView";

// Stapsgewijze Planning Components (Stap 0 t/m 11)
import { Step0CurriculaStart } from "./components/steps/Step0CurriculaStart";
import { Step0Opleidingsprofiel } from "./components/steps/Step0Opleidingsprofiel";
import { Step0bStrategischeThemas } from "./components/steps/Step0bStrategischeThemas";
import { Step1Kerntaken } from "./components/steps/Step1Kerntaken";
import { Step2Deeltaken } from "./components/steps/Step2Deeltaken";
import { Step3Prestaties } from "./components/steps/Step3Prestaties";
import { Step4Opleidingsprogramma } from "./components/steps/Step4Opleidingsprogramma";
import { Step5CursusBOKSA } from "./components/steps/Step5CursusBOKSA";
import { StepToetsdossier } from "./components/steps/StepToetsdossier";
import { Step6Cursusprogramma } from "./components/steps/Step6Cursusprogramma";
import { Step7Leeractiviteiten } from "./components/steps/Step7Leeractiviteiten";
import { StepAccreditatie } from "./components/steps/StepAccreditatie";

import { AIDesignerDrawer } from "./components/AIDesignerDrawer";
import { ModuleDetailModal } from "./components/ModuleDetailModal";
import { GoogleDriveDocsModal } from "./components/GoogleDriveDocsModal";
import { ResetCurriculumModal } from "./components/ResetCurriculumModal";
import { BrondocumentenManagerModal } from "./components/BrondocumentenManagerModal";
import { DriveStepJsonSaveModal } from "./components/DriveStepJsonSaveModal";
import { CheckCircle2, Info, AlertTriangle, X } from "lucide-react";
import { CurriculumStep } from "./types";

const ALL_SECTION_IDS = [
  "h1", "p1-1", "p1-2", "p1-3",
  "h2", "p2-1", "p2-2", "p2-3",
  "h3", "p3-1", "p3-2",
  "h4", "p4-1", "p4-2",
  "h5", "p5-1", "p5-2",
  "h6", "p6-1", "p6-2",
  "h7", "p7-1", "p7-2",
  "h8", "p8-1", "p8-2", "p8-3", "p8-4",
  "h9", "p9-1", "p9-2",
  "h10", "p10-1", "p10-2",
  "h11", "p11-1", "p11-2", "p11-3", "p11-4", "p11-5", "p11-6",
];

const MainContent: React.FC = () => {
  const {
    currentStep,
    setCurrentStep,
    viewMode,
    setViewMode,
    notificationMessage,
    clearNotification,
    isPromptModalOpen,
    setIsPromptModalOpen,
    activePromptStep,
    isBrondocumentenModalOpen,
    setIsBrondocumentenModalOpen,
  } = useCurriculum();

  const [isCoverageModalOpen, setIsCoverageModalOpen] = useState(false);
  const [isImportExportModalOpen, setIsImportExportModalOpen] = useState(false);
  const [isDriveModalOpen, setIsDriveModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  // Document navigation & Collapsible state
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    ALL_SECTION_IDS.forEach((id) => {
      init[id] = true;
    });
    return init;
  });

  const handleToggleSectionExpand = (sectionId: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionId]: prev[sectionId] === false ? true : false,
    }));
  };

  const handleExpandAll = () => {
    const all: Record<string, boolean> = {};
    ALL_SECTION_IDS.forEach((id) => {
      all[id] = true;
    });
    setExpandedSections(all);
  };

  const handleCollapseAll = () => {
    const all: Record<string, boolean> = {};
    ALL_SECTION_IDS.forEach((id) => {
      all[id] = false;
    });
    setExpandedSections(all);
  };

  const handleSelectChapter = (step: CurriculumStep, targetSectionId?: string) => {
    setCurrentStep(step);
    if (step === 0) {
      setViewMode("chapter");
      return;
    }

    if (viewMode === "document") {
      const targetId = targetSectionId || `h${step}`;
      // Expand target if collapsed
      setExpandedSections((prev) => ({
        ...prev,
        [targetId]: true,
        [`h${step}`]: true,
      }));

      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 50);
    }
  };

  return (
    <div id="main-curriculum-container" className="flex-1 flex flex-col">
      {/* Global Notification Banner */}
      {notificationMessage && (
        <div
          id="global-notification-banner"
          className={`px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-3 border-b shadow-2xs ${
            notificationMessage.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : notificationMessage.type === "warning"
              ? "bg-amber-50 text-amber-900 border-amber-200"
              : "bg-blue-50 text-blue-900 border-blue-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {notificationMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : notificationMessage.type === "warning" ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-blue-600 shrink-0" />
            )}
            <span>{notificationMessage.text}</span>
          </div>
          <button
            id="btn-dismiss-notification"
            type="button"
            onClick={clearNotification}
            className="p-1 rounded hover:bg-black/5 text-stone-500 hover:text-stone-800 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Document Navigation Bar */}
      <StepProgressBar
        onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
        onOpenImportExportModal={() => setIsImportExportModalOpen(true)}
        onOpenDriveModal={() => setIsDriveModalOpen(true)}
        onOpenResetModal={() => setIsResetModalOpen(true)}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        viewMode={viewMode}
        onChangeViewMode={(mode) => setViewMode(mode)}
        onExpandAll={handleExpandAll}
        onCollapseAll={handleCollapseAll}
      />

      {/* Main Workspace Layout with Document Table of Contents & Content */}
      <div className="flex-1 flex items-start w-full relative">
        {/* Inhoudsopgave Sidebar */}
        <InhoudsopgaveSidebar
          isOpen={isSidebarOpen}
          onToggle={() => setIsSidebarOpen((prev) => !prev)}
          viewMode={viewMode}
          onChangeViewMode={(mode) => setViewMode(mode)}
          onSelectChapter={handleSelectChapter}
          expandedSections={expandedSections}
          onToggleSectionExpand={handleToggleSectionExpand}
          onExpandAll={handleExpandAll}
          onCollapseAll={handleCollapseAll}
        />

        {/* Content Area */}
        <main className="flex-1 min-w-0 p-4 lg:p-8 overflow-y-auto">
          {viewMode === "document" ? (
            <FullDocumentDossierView
              expandedSections={expandedSections}
              onToggleSectionExpand={handleToggleSectionExpand}
              onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
              onOpenDriveModal={() => setIsDriveModalOpen(true)}
            />
          ) : (
            <div className="max-w-5xl mx-auto space-y-6 pb-24">
              {currentStep === 0 && (
                <Step0CurriculaStart
                  onOpenDriveModal={() => setIsDriveModalOpen(true)}
                />
              )}
              {currentStep === 1 && (
                <Step0Opleidingsprofiel
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                  onOpenDriveModal={() => setIsDriveModalOpen(true)}
                />
              )}
              {currentStep === 2 && (
                <Step0bStrategischeThemas
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                />
              )}
              {currentStep === 3 && (
                <Step1Kerntaken
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                />
              )}
              {currentStep === 4 && (
                <Step2Deeltaken
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                />
              )}
              {currentStep === 5 && (
                <Step3Prestaties
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                />
              )}
              {currentStep === 6 && (
                <Step4Opleidingsprogramma
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                />
              )}
              {currentStep === 7 && (
                <Step5CursusBOKSA
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                />
              )}
              {currentStep === 8 && (
                <StepToetsdossier
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                />
              )}
              {currentStep === 9 && (
                <Step6Cursusprogramma
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                />
              )}
              {currentStep === 10 && (
                <Step7Leeractiviteiten
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                />
              )}
              {currentStep === 11 && (
                <StepAccreditatie
                  onOpenCoverageModal={() => setIsCoverageModalOpen(true)}
                  onOpenDriveModal={() => setIsDriveModalOpen(true)}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Modals & AI Drawer */}
      <StepCoverageModal
        isOpen={isCoverageModalOpen}
        onClose={() => setIsCoverageModalOpen(false)}
      />

      <StepImportExportModal
        isOpen={isImportExportModalOpen}
        onClose={() => setIsImportExportModalOpen(false)}
      />

      <GoogleDriveDocsModal
        isOpen={isDriveModalOpen}
        onClose={() => setIsDriveModalOpen(false)}
      />

      <ResetCurriculumModal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
      />

      <StepPromptOptionsModal
        isOpen={isPromptModalOpen}
        onClose={() => setIsPromptModalOpen(false)}
        initialStep={activePromptStep}
      />

      <BrondocumentenManagerModal
        isOpen={isBrondocumentenModalOpen}
        onClose={() => setIsBrondocumentenModalOpen(false)}
      />

      <DriveStepJsonSaveModal />

      <ModuleDetailModal />
      <AIDesignerDrawer />
    </div>
  );
};

export function App() {
  return (
    <CurriculumProvider>
      <div className="min-h-screen bg-stone-100 text-stone-900 flex flex-col font-sans antialiased">
        <Header />
        <MainContent />
      </div>
    </CurriculumProvider>
  );
}

export default App;
