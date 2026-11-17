import React, { useState, useMemo, useEffect } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { ModuleDetail } from "../types";
import { getOrGenerateToetsdossier } from "../utils/toetsdossierGenerator";
import {
  exportToetsdossierAsDocx,
  exportAllToetsdossiersAsDocx,
  getToetsdossierFileName,
  getAllToetsdossiersFileName,
} from "../utils/toetsdossierExport";
import {
  downloadReadableDossierWord,
  downloadOpleidingsprogrammaWord,
  downloadCursusBoksaWord,
  downloadAllCursusBoksaWord,
  downloadLeerboogWord,
  downloadAllLeerbogenWord,
  downloadLesactiviteitenWord,
  downloadAllLesactiviteitenWord,
  getCurriculumdossierWordFileName,
  getOpleidingsprogrammaWordFileName,
  getCursusBoksaWordFileName,
  getAllCursusBoksaWordFileName,
  getLeerboogWordFileName,
  getAllLeerbogenWordFileName,
  getLesactiviteitenWordFileName,
  getAllLesactiviteitenWordFileName,
} from "../utils/dossierReadableExport";
import {
  X,
  Download,
  FileText,
  BookOpen,
  Layers,
  Award,
  Calendar,
  Zap,
  CheckCircle2,
} from "lucide-react";

interface WordExportHubModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WordExportHubModal: React.FC<WordExportHubModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { dossier, showNotification } = useCurriculum();

  const allModules: (ModuleDetail & { leerjaar: number })[] = useMemo(
    () =>
      (dossier?.leerjaren || []).flatMap((lj) =>
        (lj.modules || []).map((m) => ({
          ...m,
          leerjaar: m.leerjaar || lj.jaar,
        }))
      ),
    [dossier?.leerjaren]
  );

  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    () => allModules[0]?.id || ""
  );
  const [recentExport, setRecentExport] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && allModules.length > 0) {
      if (!allModules.some((m) => m.id === selectedModuleId)) {
        setSelectedModuleId(allModules[0].id);
      }
      setRecentExport(null);
    }
  }, [isOpen, allModules, selectedModuleId]);

  if (!isOpen) return null;

  const activeModule =
    allModules.find((m) => m.id === selectedModuleId) || allModules[0];
  const opleidingNaam =
    dossier.beroepsprofiel?.opleiding ||
    dossier.beroepsprofiel?.titel ||
    "HBO Opleiding";

  const notifyDownloaded = (fileName: string) => {
    setRecentExport(fileName);
    showNotification(`Word-document gedownload: ${fileName}`, "success");
  };

  const handleToetsdossierCourse = () => {
    if (!activeModule) return;
    const td = getOrGenerateToetsdossier(activeModule, dossier);
    exportToetsdossierAsDocx(td, activeModule, opleidingNaam);
    notifyDownloaded(getToetsdossierFileName(activeModule, "doc"));
  };

  const handleToetsdossierAll = () => {
    exportAllToetsdossiersAsDocx(allModules, dossier);
    notifyDownloaded(getAllToetsdossiersFileName(dossier, "doc"));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4 bg-stone-50/70">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Integrale Word-export (.doc) • Zonder samenvattingen
            </div>
            <h2 className="text-lg font-extrabold text-stone-900 flex items-center gap-2 mt-0.5">
              <FileText className="w-5 h-5 text-emerald-700" />
              <span>Curriculum &amp; Cursusdocumenten Exporteren</span>
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Alle documenten bevatten alle gegevens integraal en krijgen automatisch een duidelijke CRPLNNR-naam met exportdatum.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/70 transition cursor-pointer"
            title="Sluiten"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {recentExport && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Gedownload: <strong>{recentExport}</strong>
              </span>
            </div>
          )}

          {/* Opleidingsbrede documenten */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Opleidingsbrede Word-documenten
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Volledig Curriculumdossier */}
              <div className="p-4 rounded-xl border border-stone-200 bg-stone-50/60 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-bold text-sm text-stone-900">
                    <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Volledig Curriculumdossier</span>
                  </div>
                  <p className="text-xs text-stone-600">
                    Alle onderdelen van het gehele curriculum integraal in één leesbaar Word-document.
                  </p>
                  <div className="text-[11px] font-mono text-stone-500 break-all pt-1">
                    {getCurriculumdossierWordFileName(dossier)}
                  </div>
                </div>
                <button
                  id="btn-hub-export-curriculumdossier"
                  type="button"
                  onClick={() => notifyDownloaded(downloadReadableDossierWord(dossier))}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exporteer Curriculumdossier (.doc)</span>
                </button>
              </div>

              {/* Opleidingsprogramma */}
              <div className="p-4 rounded-xl border border-stone-200 bg-stone-50/60 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-bold text-sm text-stone-900">
                    <Layers className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Opleidingsprogramma</span>
                  </div>
                  <p className="text-xs text-stone-600">
                    Alle leerjaren, EC-verdeling en volledige cursusspecificaties met gekoppelde deeltaken, prestaties en thema&apos;s.
                  </p>
                  <div className="text-[11px] font-mono text-stone-500 break-all pt-1">
                    {getOpleidingsprogrammaWordFileName(dossier)}
                  </div>
                </div>
                <button
                  id="btn-hub-export-opleidingsprogramma"
                  type="button"
                  onClick={() => notifyDownloaded(downloadOpleidingsprogrammaWord(dossier))}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-stone-900 hover:bg-stone-800 text-white transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exporteer Opleidingsprogramma (.doc)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Per cursus documenten */}
          <div className="space-y-3 pt-2 border-t border-stone-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Documenten per Cursus ({allModules.length} cursussen)
              </h3>
              {allModules.length > 0 && (
                <select
                  id="select-hub-export-module"
                  value={activeModule?.id || ""}
                  onChange={(e) => setSelectedModuleId(e.target.value)}
                  className="text-xs font-bold text-stone-900 bg-white border border-stone-300 rounded-lg px-3 py-1.5 max-w-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {allModules.map((m) => (
                    <option key={m.id} value={m.id}>
                      Jaar {m.leerjaar} • {m.code} – {m.titel} ({m.ec} EC)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!activeModule ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Er zijn nog geen cursussen ingericht in het opleidingsprogramma.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Cursus & BOKSA */}
                <div className="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 font-bold text-sm text-stone-900">
                      <Award className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Cursus &amp; BOKSA ({activeModule.code})</span>
                    </div>
                    <p className="text-xs text-stone-600">
                      Volledige BOKSA (Kennis, Vaardigheden, Houding), alle prestatie-indicatoren, criteria en materiaal.
                    </p>
                    <div className="text-[11px] font-mono text-stone-500 break-all pt-1">
                      {getCursusBoksaWordFileName(activeModule)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      id="btn-hub-export-boksa-single"
                      type="button"
                      onClick={() =>
                        notifyDownloaded(downloadCursusBoksaWord(activeModule, dossier))
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Deze Cursus (.doc)</span>
                    </button>
                    <button
                      id="btn-hub-export-boksa-all"
                      type="button"
                      onClick={() =>
                        notifyDownloaded(downloadAllCursusBoksaWord(dossier))
                      }
                      title={getAllCursusBoksaWordFileName(dossier)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 transition cursor-pointer"
                    >
                      <span>Alle ({allModules.length})</span>
                    </button>
                  </div>
                </div>

                {/* Toetsdossier */}
                <div className="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 font-bold text-sm text-stone-900">
                      <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Toetsdossier ({activeModule.code})</span>
                    </div>
                    <p className="text-xs text-stone-600">
                      Compleet HBS Toetsplan/Toetsdossier inclusief studentinstructie, toetsmatrijs, rubrics, cesuur en PDCA.
                    </p>
                    <div className="text-[11px] font-mono text-stone-500 break-all pt-1">
                      {getToetsdossierFileName(activeModule, "doc")}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      id="btn-hub-export-toetsdossier-single"
                      type="button"
                      onClick={handleToetsdossierCourse}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Deze Cursus (.doc)</span>
                    </button>
                    <button
                      id="btn-hub-export-toetsdossier-all"
                      type="button"
                      onClick={handleToetsdossierAll}
                      title={getAllToetsdossiersFileName(dossier, "doc")}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 transition cursor-pointer"
                    >
                      <span>Alle ({allModules.length})</span>
                    </button>
                  </div>
                </div>

                {/* Leerbogen */}
                <div className="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 font-bold text-sm text-stone-900">
                      <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Leerbogen ({activeModule.code})</span>
                    </div>
                    <p className="text-xs text-stone-600">
                      Volledige weekplanning per leerboog met leerdoelen, werkvormen, uren, toetsing, PI&apos;s en BOKSA.
                    </p>
                    <div className="text-[11px] font-mono text-stone-500 break-all pt-1">
                      {getLeerboogWordFileName(activeModule)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      id="btn-hub-export-leerboog-single"
                      type="button"
                      onClick={() =>
                        notifyDownloaded(downloadLeerboogWord(activeModule, dossier))
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Deze Cursus (.doc)</span>
                    </button>
                    <button
                      id="btn-hub-export-leerboog-all"
                      type="button"
                      onClick={() =>
                        notifyDownloaded(downloadAllLeerbogenWord(dossier))
                      }
                      title={getAllLeerbogenWordFileName(dossier)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 transition cursor-pointer"
                    >
                      <span>Alle ({allModules.length})</span>
                    </button>
                  </div>
                </div>

                {/* Lesactiviteiten */}
                <div className="p-4 rounded-xl border border-stone-200 bg-white flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 font-bold text-sm text-stone-900">
                      <Zap className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Lesactiviteiten ({activeModule.code})</span>
                    </div>
                    <p className="text-xs text-stone-600">
                      Alle weken uitgewerkt met het 5-fasen model, docent-/studentrollen, materialen en alle lesactiviteiten.
                    </p>
                    <div className="text-[11px] font-mono text-stone-500 break-all pt-1">
                      {getLesactiviteitenWordFileName(activeModule)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      id="btn-hub-export-lesactiviteiten-single"
                      type="button"
                      onClick={() =>
                        notifyDownloaded(downloadLesactiviteitenWord(activeModule, dossier))
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Deze Cursus (.doc)</span>
                    </button>
                    <button
                      id="btn-hub-export-lesactiviteiten-all"
                      type="button"
                      onClick={() =>
                        notifyDownloaded(downloadAllLesactiviteitenWord(dossier))
                      }
                      title={getAllLesactiviteitenWordFileName(dossier)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 transition cursor-pointer"
                    >
                      <span>Alle ({allModules.length})</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-stone-200 bg-stone-50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 transition cursor-pointer"
          >
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
};
