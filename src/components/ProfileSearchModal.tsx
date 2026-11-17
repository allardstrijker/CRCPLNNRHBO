import React, { useState, useMemo } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { OFFICIAL_HBO_PROFILES, HBO_SECTOREN } from "../data/officialHBOProfiles";
import { Beroepsprofiel } from "../types";
import { analyzeProfileWithAI } from "../services/geminiService";
import {
  Search,
  BookOpen,
  Filter,
  Check,
  Sparkles,
  ChevronRight,
  X,
  Compass,
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  FileText,
  ExternalLink,
} from "lucide-react";

interface ProfileSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileSearchModal: React.FC<ProfileSearchModalProps> = ({ isOpen, onClose }) => {
  const { dossier, selectBeroepsprofiel, setTotalEC } = useCurriculum();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSector, setSelectedSector] = useState("alle");
  const [activeTab, setActiveTab] = useState<"catalog" | "ai-search">("catalog");

  // AI live search state
  const [aiSearchInput, setAiSearchInput] = useState("");
  const [aiSearchEC, setAiSearchEC] = useState<number>(240);
  const [aiIsSearching, setAiIsSearching] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiResult, setAiResult] = useState<Beroepsprofiel | null>(null);

  // Filter catalog profiles
  const filteredProfiles = useMemo(() => {
    return OFFICIAL_HBO_PROFILES.filter((profile) => {
      const matchesSector =
        selectedSector === "alle" || profile.sectorId === selectedSector;
      const queryLower = searchQuery.toLowerCase().trim();
      if (!queryLower) return matchesSector;

      const matchesQuery =
        profile.titel.toLowerCase().includes(queryLower) ||
        profile.opleiding.toLowerCase().includes(queryLower) ||
        profile.domein.toLowerCase().includes(queryLower) ||
        profile.beschrijving.toLowerCase().includes(queryLower) ||
        (profile.crohoCode && profile.crohoCode.toLowerCase().includes(queryLower)) ||
        (profile.bronDocumentTitel && profile.bronDocumentTitel.toLowerCase().includes(queryLower)) ||
        (profile.landelijkOverleg && profile.landelijkOverleg.toLowerCase().includes(queryLower)) ||
        profile.tags?.some((t) => t.toLowerCase().includes(queryLower)) ||
        profile.kerntaken.some(
          (k) =>
            k.titel.toLowerCase().includes(queryLower) ||
            k.code.toLowerCase().includes(queryLower)
        );

      return matchesSector && matchesQuery;
    });
  }, [searchQuery, selectedSector]);

  if (!isOpen) return null;

  const handleSelectProfile = (profile: Beroepsprofiel, customEC?: number) => {
    const targetEC = customEC || profile.totaalEC || 240;
    selectBeroepsprofiel(profile, targetEC);
    onClose();
  };

  const handleAISearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiSearchInput.trim()) return;

    setAiIsSearching(true);
    setAiError("");
    setAiResult(null);

    try {
      const res = await analyzeProfileWithAI(
        aiSearchInput.trim(),
        `Landelijk opleidingsprofiel vanuit de Vereniging Hogescholen Profielenbank voor ${aiSearchInput.trim()}. NLQF niveau 6, HBO Bachelor kwalificatie met totale omvang ${aiSearchEC} EC.`,
        "HBO Bachelor studenten en examinatoren",
        "Landelijke domeincompetenties en beroepsstandaarden HBO"
      );

      const generatedProfile: Beroepsprofiel = {
        id: `custom-vh-${Date.now()}`,
        titel: res.profileTitle || aiSearchInput.trim(),
        opleiding: `${aiSearchInput.trim()} (Bachelor)`,
        domein: "Hoger Beroepsonderwijs (Vereniging Hogescholen)",
        bron: "Vereniging Hogescholen Profielenbank / AI Onderwijskundig Extract",
        beschrijving: res.profileSummary || "Gevalideerd HBO landelijk opleidingsprofiel met 1-4 kerntaken en BOKSA.",
        nlqfNiveau: 6,
        totaalEC: aiSearchEC,
        kerntaken: res.kerntaken || [],
        onderwijskundigeKaders: {
          plompFase: "ontwerp",
          millerFocus: "Van theoretisch fundament (Knows) naar zelfstandige beroepsbekwaamheid (Does).",
          keuzeverantwoording: res.onderwijskundigeVerantwoording || "Gestructureerd volgens het Landelijk Opleidingsprofiel en het Miller-raamwerk.",
        },
      };

      setAiResult(generatedProfile);
    } catch (err: any) {
      console.error("AI profile search failed:", err);
      setAiError(err.message || "Kon het opleidingsprofiel niet genereren. Probeer een andere zoekterm.");
    } finally {
      setAiIsSearching(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl bg-white border border-[#E9B6AE] rounded-2xl shadow-xl flex flex-col max-h-[90vh] overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-5 border-b border-[#E9B6AE] bg-[#FAF4F0] flex items-start justify-between">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#D91E0F]/10 text-[#D91E0F] border border-[#D91E0F]/30">
                Vereniging Hogescholen Profielenbank
              </span>
              <span className="px-2 py-0.5 rounded text-xs font-mono bg-[#F3E7E2] text-[#8A2A1C] border border-[#E9B6AE]">
                NLQF 6 • HBO Bachelor
              </span>
            </div>
            <h2 className="text-xl font-bold text-[#1C1917] flex items-center space-x-2">
              <BookOpen className="w-5 h-5 text-[#D91E0F]" />
              <span>Bestaande Opleidingsprofielen Zoeken</span>
            </h2>
            <p className="text-xs text-[#57534E]">
              Kies een gevalideerd landelijk opleidingsprofiel. Dit profiel dient als formeel <strong>uitgangspunt</strong> voor de stapsgewijze HBO curriculumplanning (Stap 0 t/m 7).
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-[#57534E] hover:text-[#1C1917] rounded-lg hover:bg-[#F3E7E2] transition"
            aria-label="Sluit venster"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#E9B6AE] bg-white px-6 pt-2">
          <button
            onClick={() => setActiveTab("catalog")}
            className={`pb-3 px-4 text-sm font-semibold border-b-2 transition flex items-center space-x-2 ${
              activeTab === "catalog"
                ? "border-[#D91E0F] text-[#D91E0F]"
                : "border-transparent text-[#57534E] hover:text-[#1C1917]"
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>Officiële HBO Catalogus ({OFFICIAL_HBO_PROFILES.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("ai-search")}
            className={`pb-3 px-4 text-sm font-semibold border-b-2 transition flex items-center space-x-2 ${
              activeTab === "ai-search"
                ? "border-[#D91E0F] text-[#D91E0F]"
                : "border-transparent text-[#57534E] hover:text-[#1C1917]"
            }`}
          >
            <Sparkles className="w-4 h-4 text-[#E97839]" />
            <span>Zoek in Landelijk HBO-Register met AI</span>
          </button>
        </div>

        {/* Tab 1: Catalog Search */}
        {activeTab === "catalog" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-white">
            {/* Search Input & Clear */}
            <div className="relative">
              <Search className="w-5 h-5 absolute left-3.5 top-3.5 text-[#57534E]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Zoek op opleidingsnaam, discipline, kerntaak of trefwoord (bijv. psychologie, verpleegkunde, bouw, commercieel, pabo, rechten)..."
                className="w-full pl-11 pr-10 py-3 bg-[#FAF4F0] border border-[#E9B6AE] rounded-xl text-sm text-[#1C1917] placeholder-[#57534E]/70 focus:outline-none focus:ring-2 focus:ring-[#D91E0F] focus:bg-white"
                autoFocus
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3.5 top-3.5 text-[#57534E] hover:text-[#1C1917]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Sector Filter Chips */}
            <div className="space-y-2">
              <div className="flex items-center space-x-2 text-xs text-[#57534E] font-semibold">
                <Filter className="w-3.5 h-3.5" />
                <span>Filter op Sector / Domein:</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {HBO_SECTOREN.map((sec) => (
                  <button
                    key={sec.id}
                    onClick={() => setSelectedSector(sec.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      selectedSector === sec.id
                        ? "bg-[#D91E0F] text-white shadow-xs font-semibold"
                        : "bg-[#FAF4F0] text-[#8A2A1C] hover:bg-[#F3D1CC] border border-[#E9B6AE]"
                    }`}
                  >
                    {sec.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Results Count & Current Active Banner */}
            <div className="flex items-center justify-between text-xs text-[#57534E] pb-1 border-b border-[#E9B6AE]">
              <span>
                {filteredProfiles.length} van {OFFICIAL_HBO_PROFILES.length} opleidingsprofielen getoond
              </span>
              <span>
                Huidig uitgangspunt: <strong className="text-[#D91E0F]">{dossier.beroepsprofiel.opleiding}</strong>
              </span>
            </div>

            {/* Profile Cards Grid */}
            {filteredProfiles.length === 0 ? (
              <div className="text-center py-12 bg-[#FAF4F0] border border-dashed border-[#E9B6AE] rounded-xl space-y-3">
                <AlertCircle className="w-8 h-8 text-[#57534E] mx-auto" />
                <p className="text-sm font-medium text-[#1C1917]">
                  Geen opleidingsprofiel gevonden voor "{searchQuery}"
                </p>
                <p className="text-xs text-[#57534E] max-w-md mx-auto">
                  Zoekt u een specifieke HBO-opleiding die niet in de standaardlijst staat? Gebruik de AI-zoekfunctie om direct het landelijke profiel te genereren.
                </p>
                <button
                  onClick={() => {
                    setActiveTab("ai-search");
                    setAiSearchInput(searchQuery);
                  }}
                  className="inline-flex items-center space-x-2 px-4 py-2 bg-[#D91E0F] hover:bg-[#B91A10] text-white text-xs font-semibold rounded-lg transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Zoek "{searchQuery}" in landelijk register met AI</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredProfiles.map((profile) => {
                  const isCurrentActive = dossier.beroepsprofiel.id === profile.id;
                  return (
                    <div
                      key={profile.id}
                      className={`p-5 rounded-xl border transition flex flex-col justify-between space-y-4 ${
                        isCurrentActive
                          ? "bg-[#FAF4F0] border-[#D91E0F] ring-1 ring-[#D91E0F]"
                          : "bg-white border-[#E9B6AE] hover:border-[#E97839] hover:bg-[#FAF4F0]/40"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-[#F3E7E2] text-[#8A2A1C] border border-[#E9B6AE]">
                            {profile.domein.split("(")[0].trim()}
                          </span>
                          {isCurrentActive && (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-emerald-50 text-emerald-800 border border-emerald-300 flex items-center space-x-1">
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Actief Uitgangspunt</span>
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="text-base font-bold text-[#1C1917]">
                            {profile.titel}
                          </h3>
                          <p className="text-xs text-[#D91E0F] font-semibold">
                            {profile.opleiding}
                          </p>
                        </div>

                        <p className="text-xs text-[#57534E] line-clamp-2 leading-relaxed">
                          {profile.beschrijving}
                        </p>

                        {/* Kerntaken summary */}
                        <div className="pt-2 border-t border-[#E9B6AE]">
                          <div className="text-[11px] font-medium text-[#57534E] mb-1.5 flex items-center justify-between">
                            <span>{(profile.kerntaken || []).length} Kerntaken (BOKSA & Miller):</span>
                            <span className="text-[10px] text-[#8A2A1C] font-mono font-semibold">NLQF 6</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(profile.kerntaken || []).map((kt) => (
                              <span
                                key={kt.id}
                                className="px-2 py-0.5 rounded text-[10px] bg-[#F3E7E2] border border-[#E9B6AE] text-[#1C1917] flex items-center space-x-1"
                                title={`${kt.code}: ${kt.titel} (${kt.millerNiveau})`}
                              >
                                <span className="font-mono text-[#D91E0F] font-bold">{kt.code}</span>
                                <span className="truncate max-w-[130px]">{kt.titel.split(" ")[0]}...</span>
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Bron & PDF link */}
                        <div className="pt-2 border-t border-[#E9B6AE] space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-1 text-[10px] text-[#57534E]">
                            {profile.crohoCode && (
                              <span className="font-mono bg-[#FAF4F0] border border-[#E9B6AE] px-1.5 py-0.5 rounded text-[#8A2A1C] font-semibold">
                                CROHO: {profile.crohoCode}
                              </span>
                            )}
                            {profile.vaststellingsjaar && (
                              <span className="text-[#57534E]">Geldig: {profile.vaststellingsjaar}</span>
                            )}
                          </div>

                          {profile.pdfUrl ? (
                            <a
                              href={profile.pdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#F3E7E2] hover:bg-[#F3D1CC] border border-[#E9B6AE] text-[#8A2A1C] text-xs font-semibold transition group w-full justify-between"
                              title={profile.bronDocumentTitel || "Open Landelijk Opleidingsprofiel (PDF)"}
                            >
                              <span className="inline-flex items-center gap-1.5 truncate">
                                <FileText className="w-3.5 h-3.5 text-[#D91E0F] shrink-0" />
                                <span className="truncate">{profile.bronDocumentTitel || "Officiële Bron-PDF"}</span>
                              </span>
                              <ExternalLink className="w-3 h-3 text-[#57534E] group-hover:text-[#D91E0F] shrink-0" />
                            </a>
                          ) : (
                            <div className="text-[10px] text-[#57534E] truncate" title={profile.bron}>
                              Bron: {profile.bron}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Action Button */}
                      <button
                        onClick={() => handleSelectProfile(profile)}
                        className={`w-full py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center space-x-2 transition ${
                          isCurrentActive
                            ? "bg-[#F3E7E2] text-[#8A2A1C] hover:bg-[#F3D1CC] border border-[#E9B6AE]"
                            : "bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-xs"
                        }`}
                      >
                        {isCurrentActive ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Al Gekozen als Uitgangspunt (Herladen)</span>
                          </>
                        ) : (
                          <>
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>Selecteer als Uitgangspunt voor Curriculum</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: AI Live Search in Landelijk Register */}
        {activeTab === "ai-search" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-white">
            <div className="bg-[#FAF4F0] border border-[#E9B6AE] rounded-xl p-5 space-y-4">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-[#E97839]" />
                <h3 className="text-sm font-bold text-[#1C1917]">
                  Zoek in het Complete Landelijke HBO Opleidingsregister
                </h3>
              </div>
              <p className="text-xs text-[#57534E] leading-relaxed">
                Staat uw gewenste HBO-bacheloropleiding niet in de catalogus? De AI-onderwijskundig ontwerper raadpleegt de kwalificatiestandaarden van de Vereniging Hogescholen en genereert een compleet opleidingsprofiel met 1 tot 4 kerntaken, 2 tot 8 deeltaken per kerntaak en BOKSA voor de door u gewenste omvang in EC.
              </p>

              <form onSubmit={handleAISearchSubmit} className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiSearchInput}
                    onChange={(e) => setAiSearchInput(e.target.value)}
                    placeholder="Typ de naam van de HBO Opleiding (bijv. HBO Ergotherapie, HBO Civiele Techniek, HBO-ICT)..."
                    className="flex-1 px-4 py-2.5 bg-white border border-[#E9B6AE] rounded-lg text-sm text-[#1C1917] placeholder-[#57534E]/70 focus:outline-none focus:ring-2 focus:ring-[#D91E0F]"
                  />
                  <button
                    type="submit"
                    disabled={aiIsSearching || !aiSearchInput.trim()}
                    className="px-5 py-2.5 bg-[#D91E0F] hover:bg-[#B91A10] disabled:bg-[#E9B6AE] text-white text-xs font-semibold rounded-lg transition flex items-center space-x-2 shadow-xs"
                  >
                    {aiIsSearching ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Zoeken & Structureren...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-3.5 h-3.5" />
                        <span>Zoek Profiel</span>
                      </>
                    )}
                  </button>
                </div>

                {/* EC Selector */}
                <div className="flex items-center space-x-3 text-xs">
                  <span className="font-semibold text-[#1C1917]">Gewenste omvang:</span>
                  <div className="flex items-center space-x-1.5">
                    {[
                      { ec: 240, label: "240 EC (4 jaar)" },
                      { ec: 180, label: "180 EC (3 jaar)" },
                      { ec: 120, label: "120 EC (Associate Degree)" },
                      { ec: 60, label: "60 EC (1 jaar)" },
                    ].map((item) => (
                      <button
                        key={item.ec}
                        type="button"
                        onClick={() => setAiSearchEC(item.ec)}
                        className={`px-2.5 py-1 rounded text-xs transition border ${
                          aiSearchEC === item.ec
                            ? "bg-[#D91E0F] text-white border-[#D91E0F] font-bold"
                            : "bg-white text-[#8A2A1C] border-[#E9B6AE] hover:bg-[#F3E7E2]"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </form>

              {aiError && (
                <div className="p-3 bg-[#F3D1CC] border border-[#D91E0F] rounded-lg text-xs text-[#8A2A1C] flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#D91E0F]" />
                  <span>{aiError}</span>
                </div>
              )}
            </div>

            {/* AI Result Card Preview */}
            {aiResult && (
              <div className="bg-white border border-[#E9B6AE] rounded-xl p-5 space-y-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 flex items-center space-x-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>Opleidingsprofiel Geanalyseerd ({aiResult.totaalEC || 240} EC)</span>
                  </span>
                  <span className="text-xs text-[#8A2A1C] font-mono">NLQF 6</span>
                </div>

                <div>
                  <h4 className="text-base font-bold text-[#1C1917]">{aiResult.titel}</h4>
                  <p className="text-xs text-[#D91E0F] font-semibold">{aiResult.opleiding}</p>
                </div>

                <p className="text-xs text-[#1C1917] leading-relaxed">{aiResult.beschrijving}</p>

                {/* Kerntaken breakdown */}
                <div className="space-y-2 pt-2 border-t border-[#E9B6AE]">
                  <div className="text-xs font-bold text-[#1C1917]">
                    Geanalyseerde Kerntaken ({(aiResult.kerntaken || []).length}):
                  </div>
                  <div className="space-y-2">
                    {(aiResult.kerntaken || []).map((kt) => (
                      <div
                        key={kt.id}
                        className="p-3 bg-[#FAF4F0] border border-[#E9B6AE] rounded-lg text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#1C1917]">
                            <span className="text-[#D91E0F] font-mono mr-1.5">{kt.code}</span>
                            {kt.titel}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F3E7E2] text-[#8A2A1C] border border-[#E9B6AE]">
                            Miller: {kt.millerNiveau}
                          </span>
                        </div>
                        <p className="text-[#57534E] text-[11px]">{kt.beschrijving}</p>
                        <div className="text-[10px] text-[#8A2A1C]">
                          {kt.deeltaken?.length || 0} deeltaken • BOKSA gekoppeld
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3">
                  <button
                    onClick={() => handleSelectProfile(aiResult, aiResult.totaalEC)}
                    className="w-full py-3 px-4 bg-[#D91E0F] hover:bg-[#B91A10] text-white font-bold text-sm rounded-xl shadow-md flex items-center justify-center space-x-2 transition"
                  >
                    <FileCheck2 className="w-4 h-4" />
                    <span>Instellen als Actief Uitgangspunt ({aiResult.totaalEC || 240} EC)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Modal Footer */}
        <div className="p-4 border-t border-[#E9B6AE] bg-[#FAF4F0] flex items-center justify-between text-xs text-[#57534E]">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Kwaliteitskader: Landelijk Opleidingsprofiel & Miller-raamwerk</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white hover:bg-[#F3E7E2] text-[#1C1917] border border-[#E9B6AE] transition font-medium"
          >
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
};
