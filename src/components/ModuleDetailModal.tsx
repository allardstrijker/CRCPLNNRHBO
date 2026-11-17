import React, { useState } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { ModuleDetail, Leerprestatie, MillerLevel, CurriculumLevel, ZelcomLevel, getZelcomLevel, ZELCOM_DEFINITIONS } from "../types";
import { ZelcomBadge } from "./ZelcomBadge";
import {
  X,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Layers,
  Award,
  Calendar,
} from "lucide-react";

interface ModuleDetailModalContentProps {
  currentModule: ModuleDetail;
  onClose: () => void;
}

const ModuleDetailModalContent: React.FC<ModuleDetailModalContentProps> = ({
  currentModule,
  onClose,
}) => {
  const {
    dossier,
    updateModuleDetail,
    saveGeneratedArtifact,
    setActivePhase,
  } = useCurriculum();

  const [titel, setTitel] = useState(currentModule.titel);
  const [ec, setEc] = useState(currentModule.ec);
  const [niveau, setNiveau] = useState<CurriculumLevel>(currentModule.niveau);
  const [zelcomNiveau, setZelcomNiveau] = useState<ZelcomLevel>(currentModule.zelcomNiveau || getZelcomLevel(currentModule));
  const [millerNiveau, setMillerNiveau] = useState<MillerLevel>(currentModule.millerNiveau);
  const [korteBeschrijving, setKorteBeschrijving] = useState(currentModule.korteBeschrijving);
  const [toetsvorm, setToetsvorm] = useState(currentModule.toetsing?.toetsvorm || "Beroepsproduct");
  const [saveToast, setSaveToast] = useState(false);

  const kerntaken = dossier.beroepsprofiel.kerntaken;
  // All deeltaken available for selection
  const allDeeltaken = kerntaken.flatMap((kt) =>
    (kt.deeltaken || []).map((dt) => ({
      code: dt.code,
      titel: dt.titel,
      kerntaakCode: kt.code,
      zelcomNiveau: dt.zelcomNiveau || getZelcomLevel(dt),
    }))
  );

  const handleSave = () => {
    updateModuleDetail(currentModule!.id, {
      titel,
      ec,
      studiebelastingUur: ec * 28,
      niveau,
      zelcomNiveau,
      millerNiveau,
      korteBeschrijving,
      toetsing: {
        ...currentModule!.toetsing,
        toetsvorm,
        millerNiveau,
      },
    });
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const handleUpdateLP = (lpId: string, field: keyof Leerprestatie, val: any) => {
    const updated = (currentModule!.leerprestaties || []).map((lp) => {
      if (lp.id !== lpId) return lp;
      const upd = { ...lp, [field]: val };
      if (field === "formulering") {
        upd.beschrijving = val;
      } else if (field === "beschrijving") {
        upd.formulering = val;
      }
      return upd;
    });
    updateModuleDetail(currentModule!.id, { leerprestaties: updated });
  };

  const handleAddLeerprestatie = () => {
    const nextIdx = (currentModule!.leerprestaties?.length || 0) + 1;
    const defaultDT = allDeeltaken[0]?.code || "DT1.1";
    const newLP: Leerprestatie = {
      id: `lp-${Date.now()}`,
      code: `${currentModule!.code || "LP"}.PI${nextIdx}`,
      gekoppeldeDeeltaak: defaultDT,
      gekoppeldeDeeltaakCode: defaultDT,
      formulering: "De student formuleert een onderbouwde oplossing en toont integratie van BOKSA.",
      beschrijving: "De student formuleert een onderbouwde oplossing en toont integratie van BOKSA.",
      millerNiveau: currentModule!.millerNiveau || "Shows How",
      bloomWerkwoord: "Formuleren",
      boksaAansluiting: {
        kennis: "Vakinhoudelijke theorie",
        vaardigheid: "Methodisch analyseren",
        houding: "Professionele integriteit",
      },
      toetscriterium: "Oplossing voldoet aan de HBO-standaard.",
    };

    updateModuleDetail(currentModule!.id, {
      leerprestaties: [...(currentModule!.leerprestaties || []), newLP],
    });
  };

  const handleDeleteLeerprestatie = (lpId: string) => {
    updateModuleDetail(currentModule!.id, {
      leerprestaties: currentModule!.leerprestaties?.filter((lp) => lp.id !== lpId) || [],
    });
  };

  const handleToggleKerntaak = (ktCode: string) => {
    const currentList = currentModule!.gekoppeldeKerntaken || [];
    const updated = currentList.includes(ktCode)
      ? currentList.filter((c) => c !== ktCode)
      : [...currentList, ktCode];

    updateModuleDetail(currentModule!.id, { gekoppeldeKerntaken: updated });
  };

  const handleArchiveModule = () => {
    saveGeneratedArtifact({
      moduleId: currentModule!.id,
      moduleTitel: currentModule!.titel,
      type: "toets",
      titel: `Toetsmatrijs & Specificatie: ${currentModule!.code}`,
      inhoud: {
        module: currentModule,
        toetsvorm,
        millerNiveau,
        leerprestaties: currentModule!.leerprestaties,
      },
    });
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-[#E9B6AE] rounded-2xl p-6 max-w-3xl w-full text-[#1C1917] shadow-2xl space-y-5 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-[#E9B6AE]">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2 py-0.5 rounded bg-[#F3E7E2] text-[#8A2A1C] font-mono font-bold text-xs border border-[#E9B6AE]">
                {currentModule.code}
              </span>
              <ZelcomBadge level={zelcomNiveau} />
              <span className="text-xs text-[#57534E]">
                Leerjaar {currentModule.leerjaar} • {currentModule.periode}
              </span>
            </div>
            <h3 className="text-lg font-bold text-[#1C1917] mt-1">{currentModule.titel}</h3>
          </div>

          <button
            onClick={onClose}
            className="text-[#57534E] hover:text-[#1C1917] p-1 rounded-lg hover:bg-[#FAF4F0] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Content */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* Basic Properties */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[#1C1917] mb-1 font-semibold">Cursustitel:</label>
              <input
                type="text"
                value={titel}
                onChange={(e) => setTitel(e.target.value)}
                className="w-full bg-[#FAF4F0] border border-[#E9B6AE] rounded-lg px-3 py-1.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#D91E0F] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-[#1C1917] mb-1 font-semibold">Studiepunten (EC):</label>
              <input
                type="number"
                value={ec}
                onChange={(e) => setEc(Number(e.target.value))}
                min={5}
                max={30}
                className="w-full bg-[#FAF4F0] border border-[#E9B6AE] rounded-lg px-3 py-1.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#D91E0F] focus:bg-white"
              />
              <span className="text-[10px] text-[#57534E]">{ec * 28} uur studiebelasting</span>
            </div>

            <div>
              <label className="block text-[#1C1917] mb-1 font-semibold">Curriculum (Zelcom):</label>
              <select
                value={zelcomNiveau}
                onChange={(e: any) => setZelcomNiveau(e.target.value as ZelcomLevel)}
                className="w-full bg-[#FAF4F0] border border-[#E9B6AE] rounded-lg px-3 py-1.5 text-xs text-[#1C1917] font-semibold focus:outline-none focus:border-[#D91E0F] focus:bg-white"
              >
                <option value="Laag">Laag (Uitvoeren)</option>
                <option value="Midden">Midden (Ontwerpen)</option>
                <option value="Hoog">Hoog (Sturen)</option>
              </select>
            </div>

            <div>
              <label className="block text-[#1C1917] mb-1 font-semibold">Cursustoetsing (Miller):</label>
              <select
                value={millerNiveau}
                onChange={(e: any) => setMillerNiveau(e.target.value)}
                className="w-full bg-[#FAF4F0] border border-[#E9B6AE] rounded-lg px-3 py-1.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#D91E0F] focus:bg-white"
              >
                <option value="Knows">1. Knows (Weten)</option>
                <option value="Knows How">2. Knows How (Toepassen)</option>
                <option value="Shows How">3. Shows How (Demonstreren)</option>
                <option value="Does">4. Does (Authentiek Handelen)</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[#1C1917] mb-1 font-semibold">Korte Beschrijving:</label>
              <textarea
                value={korteBeschrijving}
                onChange={(e) => setKorteBeschrijving(e.target.value)}
                className="w-full h-16 bg-[#FAF4F0] border border-[#E9B6AE] rounded-lg p-2 text-xs text-[#1C1917] focus:outline-none focus:border-[#D91E0F] focus:bg-white"
              />
            </div>
          </div>

          {/* Gekoppelde Kerntaken Selection */}
          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
              Gekoppelde Kerntaken (BOKSA):
            </label>
            <div className="flex flex-wrap gap-1.5">
              {kerntaken.map((kt) => {
                const isSelected = currentModule!.gekoppeldeKerntaken?.includes(kt.code);
                return (
                  <button
                    key={kt.id}
                    onClick={() => handleToggleKerntaak(kt.code)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                      isSelected
                        ? "bg-[#D91E0F] text-white border-[#D91E0F] font-semibold"
                        : "bg-[#FAF4F0] text-[#57534E] border-[#E9B6AE] hover:bg-[#F3E7E2]"
                    }`}
                  >
                    {kt.code}: {kt.titel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Expliciete Leerprestaties */}
          <div className="space-y-2 pt-2 border-t border-[#E9B6AE]">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#8A2A1C] flex items-center space-x-1.5">
                  <Layers className="w-4 h-4 text-[#D91E0F]" />
                  <span>Prestatie-indicatoren op Miller-niveau ({currentModule.leerprestaties?.length || 0})</span>
                </span>
                <p className="text-[11px] text-[#57534E] mt-0.5">
                  Deeltaken uit de kerntaken worden hier per cursus meetbaar getoetst conform Miller's niveaus.
                </p>
              </div>
              <button
                onClick={handleAddLeerprestatie}
                className="text-xs px-2.5 py-1 rounded bg-[#FAF4F0] hover:bg-[#F3D1CC] text-[#8A2A1C] border border-[#E9B6AE] flex items-center space-x-1 font-semibold"
              >
                <Plus className="w-3 h-3 text-[#D91E0F]" />
                <span>Prestatie Toevoegen</span>
              </button>
            </div>

            <div className="space-y-3">
              {currentModule.leerprestaties?.map((lp) => (
                <div
                  key={lp.id}
                  className="p-3.5 rounded-lg bg-[#FAF4F0] border border-[#E9B6AE] text-xs space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#8A2A1C] bg-[#F3E7E2] px-2 py-0.5 rounded border border-[#E9B6AE] text-[11px]">
                        {lp.code}
                      </span>

                      {/* Deeltaak selector */}
                      <div className="flex items-center space-x-1">
                        <span className="text-[10px] text-[#57534E] font-medium">Deeltaak:</span>
                        <select
                          value={lp.gekoppeldeDeeltaak || ""}
                          onChange={(e) => handleUpdateLP(lp.id, "gekoppeldeDeeltaak", e.target.value)}
                          className="bg-white text-[11px] text-[#1C1917] font-semibold border border-[#E9B6AE] rounded px-2 py-0.5 focus:outline-none focus:border-[#D91E0F]"
                        >
                          {allDeeltaken.map((dt) => (
                            <option key={dt.code} value={dt.code}>
                              {dt.code} ({dt.zelcomNiveau}) - {dt.titel.substring(0, 35)}...
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Miller selector */}
                      <div className="flex items-center space-x-1">
                        <span className="text-[10px] text-[#57534E] font-medium">Miller:</span>
                        <select
                          value={lp.millerNiveau || currentModule.millerNiveau}
                          onChange={(e) => handleUpdateLP(lp.id, "millerNiveau", e.target.value as MillerLevel)}
                          className="bg-white text-[11px] text-[#8A2A1C] font-semibold border border-[#E9B6AE] rounded px-2 py-0.5 focus:outline-none focus:border-[#D91E0F]"
                        >
                          <option value="Knows">1. Knows</option>
                          <option value="Knows How">2. Knows How</option>
                          <option value="Shows How">3. Shows How</option>
                          <option value="Does">4. Does</option>
                        </select>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteLeerprestatie(lp.id)}
                      className="text-[#57534E] hover:text-[#D91E0F] p-1 rounded hover:bg-white transition"
                      title="Prestatie verwijderen"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#1C1917] mb-0.5">
                      Geformuleerde leerprestatie (gedrag & context):
                    </label>
                    <textarea
                      value={lp.formulering || lp.beschrijving || ""}
                      onChange={(e) => handleUpdateLP(lp.id, "formulering", e.target.value)}
                      rows={2}
                      className="w-full bg-white border border-[#E9B6AE] rounded-lg p-2 text-xs text-[#1C1917] focus:outline-none focus:border-[#D91E0F] leading-relaxed resize-y"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#8A2A1C] mb-0.5">
                      Toetscriterium (operationalisatie voor beoordeling):
                    </label>
                    <input
                      type="text"
                      value={lp.toetscriterium}
                      onChange={(e) => handleUpdateLP(lp.id, "toetscriterium", e.target.value)}
                      className="w-full bg-white border border-[#E9B6AE] rounded-lg px-2.5 py-1 text-xs text-[#1C1917] focus:outline-none focus:border-[#D91E0F]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Toetsing & Beoordeling */}
          <div className="pt-2 border-t border-[#E9B6AE] space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#8A2A1C] flex items-center space-x-1.5">
              <Award className="w-4 h-4 text-[#E97839]" />
              <span>Toetsvorm & Beoordelingssystematiek</span>
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#1C1917] mb-1 font-semibold">Toetsvorm:</label>
                <input
                  type="text"
                  value={toetsvorm}
                  onChange={(e) => setToetsvorm(e.target.value)}
                  className="w-full bg-[#FAF4F0] border border-[#E9B6AE] rounded-lg px-3 py-1.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#D91E0F]"
                />
              </div>

              <div>
                <label className="block text-[#1C1917] mb-1 font-semibold">Beoordelingsschaal:</label>
                <input
                  type="text"
                  defaultValue={currentModule.toetsing?.beoordelingsschaal || "Cijfer 1.0 - 10.0"}
                  className="w-full bg-[#FAF4F0] border border-[#E9B6AE] rounded-lg px-3 py-1.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#D91E0F]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-[#E9B6AE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                onClose();
                setActivePhase("implementatie");
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF4F0] hover:bg-[#F3D1CC] text-[#8A2A1C] border border-[#E9B6AE] transition"
            >
              <Calendar className="w-3.5 h-3.5 text-[#D91E0F]" />
              <span>Werk 10 Weken uit in Fase 3</span>
            </button>

            <button
              onClick={handleArchiveModule}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF4F0] hover:bg-[#F3D1CC] text-emerald-800 border border-[#E9B6AE] transition"
            >
              <Save className="w-3.5 h-3.5 text-emerald-600" />
              <span>Opslaan in Archief</span>
            </button>
          </div>

          <div className="flex items-center space-x-2">
            {saveToast && (
              <span className="text-xs text-emerald-700 flex items-center space-x-1 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Opgeslagen!</span>
              </span>
            )}
            <button
              onClick={handleSave}
              className="px-4 py-2 text-xs font-semibold bg-[#D91E0F] hover:bg-[#B91A10] text-white rounded-lg transition shadow-xs"
            >
              Wijzigingen Opslaan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ModuleDetailModal: React.FC = () => {
  const { selectedModuleId, setSelectedModuleId, dossier } = useCurriculum();

  if (!selectedModuleId) return null;

  // Find module across years
  let currentModule: ModuleDetail | null = null;
  for (const year of dossier.leerjaren) {
    const found = year.modules.find((m) => m.id === selectedModuleId);
    if (found) {
      currentModule = found;
      break;
    }
  }

  if (!currentModule) return null;

  return (
    <ModuleDetailModalContent
      key={currentModule.id}
      currentModule={currentModule}
      onClose={() => setSelectedModuleId(null)}
    />
  );
};

