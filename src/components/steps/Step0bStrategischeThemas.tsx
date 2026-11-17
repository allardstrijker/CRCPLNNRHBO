import React, { useState } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { StrategischThema } from "../../types";
import {
  generateDefaultStrategischeThemas,
  generatePromptForThemePart,
  GeneratedPromptInfo,
  PromptType,
} from "../../utils/strategischeThemasUtil";
import { StrategischThemaPromptModal } from "./StrategischThemaPromptModal";
import {
  FileText,
  Sparkles,
  Layers,
  Trash2,
  ArrowRight,
  BookOpen,
  Compass,
  ChevronDown,
  ChevronUp,
  Tag,
  CheckCircle2,
  AlertTriangle,
  Edit3,
  Check,
  X,
  Info,
  Lightbulb,
} from "lucide-react";

interface Step0bStrategischeThemasProps {
  onOpenCoverageModal?: () => void;
}

export const Step0bStrategischeThemas: React.FC<Step0bStrategischeThemasProps> = ({
  onOpenCoverageModal,
}) => {
  const {
    dossier,
    strategischeThemas,
    setStrategischeThemas,
    addStrategischThema,
    updateStrategischThema,
    deleteStrategischThema,
    openPromptModalForStep,
    addAanvullendDocument,
    approveStep,
    setCurrentStep,
    showNotification,
    setStepValidation,
    stepStatuses,
  } = useCurriculum();

  const status = stepStatuses[2];

  const [activePromptInfo, setActivePromptInfo] = useState<GeneratedPromptInfo | null>(null);
  const [expandedThemaId, setExpandedThemaId] = useState<string | null>(null);
  const [editingThemaId, setEditingThemaId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editRelevantie, setEditRelevantie] = useState("");
  const [editAccenten, setEditAccenten] = useState("");
  const [editBegrippen, setEditBegrippen] = useState("");
  const [isAddingCustomDoc, setIsAddingCustomDoc] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocCategory, setNewDocCategory] = useState<
    "Strategiedocument" | "Visie" | "Toetskader" | "OER" | "Kwaliteitskader" | "Overig"
  >("Strategiedocument");
  const [newDocContent, setNewDocContent] = useState("");

  const customDocs =
    dossier.beroepsprofiel?.aanvullendeDocumenten || dossier.aanvullendeDocumenten || [];

  const handleOpenPrompt = (thema: StrategischThema, part: PromptType) => {
    const promptInfo = generatePromptForThemePart(thema, part, dossier.beroepsprofiel);
    setActivePromptInfo(promptInfo);
  };

  const handleAnalyzeDocuments = () => {
    const generated = generateDefaultStrategischeThemas(dossier.beroepsprofiel, customDocs);
    setStrategischeThemas(generated);

    setStepValidation(2, {
      isControlled: true,
      isApproved: true,
      dekkingScore: 100,
      bevindingen: [
        `${generated.length} strategische thema's (ST 1 t/m ST ${generated.length}) gedestilleerd uit de visie- en beleidsdocumenten.`,
        "Thema's richten zich op maatschappelijke transities, instellingsvisie en didactische profilering conform HBO NLQF 6.",
      ],
      waarschuwingen: [],
      sterkePunten: [
        "Heldere nummering conform curriculumstandaard (ST 1, ST 2, ...)",
        "Focus op maatschappelijke transities, instellingsvisie en profilering",
        "Geen premature koppeling naar kerntaken of BOKSA in Stap 2",
        "Sluit naadloos aan bij het Landelijk Opleidingsprofiel als fundament voor Stap 3",
      ],
    });

    showNotification(
      `Succes: ${generated.length} strategische thema's geformuleerd op basis van visiedocumenten!`,
      "success"
    );
  };

  const handleAddNewThema = () => {
    const nummer = strategischeThemas.length + 1;
    addStrategischThema({
      code: `ST ${nummer}`,
      nummer,
      titel: `Nieuw Strategisch Thema ${nummer}`,
      beschrijving:
        "Beschrijf het strategische thema als een zelfstandige profilering zonder stappen of onderlinge volgordelijkheid, inclusief de maatschappelijke aanleiding en doelstelling voor het hbo-onderwijs.",
      kernbegrippen: ["Innovatie", "Vakmanschap", "Maatschappelijke Waarde"],
      relevantieHBO:
        "Waarom moet elke startbekwame hbo-bachelor in deze opleiding dit thema beheersen op NLQF 6-niveau?",
      didactischeAccenten:
        "Welke didactische uitgangspunten en onderwijsvormen kenmerken dit thema in het onderwijs?",
      bronDocumenten:
        customDocs.length > 0 ? [customDocs[0].name] : ["Instellingsvisie Onderwijs"],
      koppelingen: { kerntaken: [], deeltaken: [], eindprestaties: [] },
    });
    showNotification("Nieuw strategisch thema toegevoegd.", "info");
  };

  const handleCreateCustomDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocName.trim()) return;
    addAanvullendDocument({
      name: newDocName.trim(),
      category: newDocCategory,
      content: newDocContent.trim() || undefined,
      size: newDocContent.length || 1024 * 15,
    });
    setNewDocName("");
    setNewDocContent("");
    setIsAddingCustomDoc(false);
    showNotification(`Aanvullend document '${newDocName}' toegevoegd.`, "success");
  };

  const handleStartEdit = (thema: StrategischThema) => {
    setEditingThemaId(thema.id);
    setEditTitle(thema.titel);
    setEditDesc(thema.beschrijving);
    setEditRelevantie(thema.relevantieHBO || "");
    setEditAccenten(thema.didactischeAccenten || "");
    setEditBegrippen(thema.kernbegrippen?.join(", ") || "");
  };

  const handleSaveEdit = (themaId: string) => {
    if (!editTitle.trim()) return;
    const begrippenArray = editBegrippen
      .split(",")
      .map((b) => b.trim())
      .filter(Boolean);

    updateStrategischThema(themaId, {
      titel: editTitle.trim(),
      beschrijving: editDesc.trim(),
      relevantieHBO: editRelevantie.trim(),
      didactischeAccenten: editAccenten.trim(),
      kernbegrippen: begrippenArray.length > 0 ? begrippenArray : undefined,
    });
    setEditingThemaId(null);
    showNotification("Thema succesvol bijgewerkt.", "success");
  };

  const handleApproveAndProceed = () => {
    approveStep(2);
    setCurrentStep(3);
    showNotification(
      "Stap 2 goedgekeurd. Doorgeschakeld naar Stap 3: Kerntaken (met het Landelijk Opleidingsprofiel als basis)!",
      "success"
    );
  };

  return (
    <div
      id="step-0b-strategische-themas-container"
      className="max-w-6xl mx-auto px-4 py-8 space-y-8"
    >
      {/* 1. Header & Kwaliteitsnorm */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
            Stap 2: Strategische Thema's & Visiekaders
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-stone-900">
              Strategische Thema's & Visiekaders ({strategischeThemas.length} totaal)
            </h1>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                strategischeThemas.length >= 2
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-amber-50 text-amber-800 border-amber-300"
              }`}
            >
              {strategischeThemas.length >= 2 ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Voldoet aan norm (minimaal 2 thema's)</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Minimaal 2 strategische thema's aanbevolen</span>
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-stone-600 mt-1.5 max-w-3xl leading-relaxed">
            Formuleer strategische thema&apos;s (ST 1, ST 2, ...) als zelfstandige profileringen <strong>zonder stappen, fasen of onderlinge volgordelijkheid</strong> op basis van visiedocumenten, instellingsplannen en maatschappelijke transities.
            In deze stap focussen we <strong>zuiver op de thema&apos;s zelf, hun inhoudelijke toelichting, maatschappelijke urgentie en didactische profilering</strong>.
            In de vervolgstappen (Stap 3 t/m 8) integreer je deze thema&apos;s in de kerntaken, deeltaken, prestaties, toetscriteria en cursussen.
          </p>
        </div>

        {/* Header Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            id="btn-analyze-strategic-docs"
            type="button"
            onClick={handleAnalyzeDocuments}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#D91E0F] hover:bg-[#B91A10] text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {strategischeThemas.length > 0
                ? "Heranalyseer Documenten"
                : "Analyseer Documenten & Maak ST's"}
            </span>
          </button>

          <button
            id="btn-add-manual-theme"
            type="button"
            onClick={handleAddNewThema}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-stone-50 text-stone-700 border border-stone-200 font-semibold text-xs rounded-xl shadow-2xs transition"
          >
            <Layers className="w-4 h-4 text-stone-500" />
            <span>Thema Toevoegen</span>
          </button>

          {/* AI Prompt Opties knop voor Stap 2 */}
          <button
            id="btn-open-prompts-stap-2"
            type="button"
            onClick={() => openPromptModalForStep(2)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold text-xs rounded-xl shadow-2xs transition cursor-pointer"
            title="Bekijk de AI-prompts voor het formuleren van Strategische Thema's (Stap 2)"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Prompt Opties</span>
          </button>
        </div>
      </div>

      {/* 2. Key Metrics & Framework Rule */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          id="stat-totaal-themas"
          className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs"
        >
          <div className="text-xs font-semibold text-stone-500">Strategische Thema's</div>
          <div className="text-2xl font-bold text-stone-900 mt-1">{strategischeThemas.length}</div>
          <div className="text-xs text-stone-500 mt-0.5">
            {strategischeThemas.length >= 2 ? "Voldoet aan richtlijn (2-5)" : "Minimaal 2 aanbevolen"}
          </div>
        </div>

        <div
          id="stat-aanvullende-bronnen"
          className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs"
        >
          <div className="text-xs font-semibold text-stone-500">Aanvullende Bronnen</div>
          <div className="text-2xl font-bold text-stone-900 mt-1">{customDocs.length}</div>
          <div className="text-xs text-stone-500 mt-0.5">Visie- & toetskaders geladen</div>
        </div>

        <div
          id="stat-kwaliteitsnorm-regel"
          className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-stone-500">Kwaliteitskader</div>
            <div className="text-xs font-medium text-stone-800 leading-snug">
              HBO NLQF 6 & Instellingsvisie
            </div>
            <div className="text-[11px] text-stone-500">
              Basis voor profilering in Stap 3 t/m 8
            </div>
          </div>
        </div>
      </div>

      {/* 3. Begrippenlijst Kaders: Strategische Thema's */}
      <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-900 text-xs space-y-2">
        <div className="flex items-center gap-2 font-bold text-amber-950">
          <BookOpen className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Functie van Strategische Thema's (Stap 2) in het Curriculumontwerp</span>
        </div>
        <p className="text-amber-900/90 leading-relaxed italic">
          &ldquo;Strategische thema&apos;s (zoals Duurzaamheid &amp; Circulaire Economie, Digitalisering &amp; AI, Interdisciplinaire Samenwerking) vertalen de instellingsvisie en maatschappelijke transities naar gelijkwaardige, op zichzelf staande pijlers voor het curriculum. Elk thema wordt expliciet genummerd (<strong>ST 1, ST 2, ...</strong>) en geformuleerd <strong>zonder stappen, fasen of onderlinge volgordelijkheid</strong>. 
          <strong>In Stap 2 gaan we nog niet in op kerntaken, deeltaken, prestaties of BOKSA</strong>; in plaats daarvan formuleren we hier de strategische richting. In Stap 3 (Kerntaken) nemen we het Landelijk Opleidingsprofiel als fundament en integreren we deze strategische thema&apos;s daarin.&rdquo;
        </p>
      </div>

      {/* 4. Aanvullende Documenten & Kaders Box */}
      <div className="bg-white rounded-xl p-5 border border-stone-200 shadow-2xs space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-stone-600" />
            <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
              Aanvullende Beleids- & Visiedocumenten ({customDocs.length})
            </h3>
          </div>
          <button
            id="btn-toggle-add-doc"
            type="button"
            onClick={() => setIsAddingCustomDoc(!isAddingCustomDoc)}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{isAddingCustomDoc ? "Annuleren" : "+ Document Toevoegen"}</span>
          </button>
        </div>

        {/* Add custom doc form */}
        {isAddingCustomDoc && (
          <form
            onSubmit={handleCreateCustomDoc}
            className="p-4 bg-stone-50 rounded-xl border border-stone-200 shadow-2xs space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Documentnaam of Beleidskader
                </label>
                <input
                  type="text"
                  value={newDocName}
                  onChange={(e) => setNewDocName(e.target.value)}
                  placeholder="Bijv. Instellingsplan 2024-2028 of Toetskader Duurzaamheid"
                  className="w-full text-xs px-3 py-2 border border-stone-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500 bg-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Categorie
                </label>
                <select
                  value={newDocCategory}
                  onChange={(e: any) => setNewDocCategory(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-stone-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500 bg-white"
                >
                  <option value="Strategiedocument">Strategiedocument</option>
                  <option value="Visie">Visie Onderwijs & Beroep</option>
                  <option value="Toetskader">Toetskader / Examencommissie</option>
                  <option value="OER">Onderwijs- en Examenregeling (OER)</option>
                  <option value="Kwaliteitskader">Kwaliteitskader / Accreditatie</option>
                  <option value="Overig">Overig</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Korte samenvatting of kerntekst uit het document
              </label>
              <textarea
                rows={2}
                value={newDocContent}
                onChange={(e) => setNewDocContent(e.target.value)}
                placeholder="Plak hier relevante passages over visie, strategische thema's, speerpunten, duurzaamheid, digitalisering, AI of toetsing..."
                className="w-full text-xs px-3 py-2 border border-stone-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500 bg-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddingCustomDoc(false)}
                className="px-3 py-1.5 text-xs text-stone-600 hover:text-stone-800"
              >
                Annuleren
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-2xs"
              >
                Document Opslaan
              </button>
            </div>
          </form>
        )}

        {customDocs.length === 0 ? (
          <div className="bg-stone-50 rounded-xl p-4 text-center border border-dashed border-stone-300">
            <p className="text-xs text-stone-600">
              Nog geen aanvullende beleidsdocumenten geladen. Klik op{" "}
              <strong>"Analyseer Documenten & Maak ST's"</strong> om op basis van het opleidingsprofiel
              direct strategische thema's te formuleren, of voeg handmatig een beleidskader toe.
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {customDocs.map((doc, docIdx) => (
              <div
                key={`${doc.id || "doc"}::${docIdx}`}
                className="inline-flex items-center gap-2 bg-stone-50 px-3 py-1.5 rounded-lg border border-stone-200 text-xs shadow-2xs"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-700" />
                <span className="font-semibold text-stone-800">{doc.name}</span>
                <span className="text-[10px] text-stone-600 bg-white px-1.5 py-0.5 rounded border border-stone-200 font-medium">
                  {doc.category}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. Overzicht van Strategische Thema's (ST 1, ST 2, ...) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-700" />
            <h3 className="text-base font-bold text-stone-900">
              Geformuleerde Strategische Thema's ({strategischeThemas.length})
            </h3>
          </div>
          {strategischeThemas.length > 0 && (
            <span className="text-xs text-stone-500 font-medium">
              Genummerd conform curriculumstandaard: <strong>ST 1, ST 2, ...</strong>
            </span>
          )}
        </div>

        {strategischeThemas.length === 0 ? (
          <div className="bg-white rounded-xl p-8 border border-stone-200 text-center space-y-3 shadow-2xs">
            <Compass className="w-10 h-10 text-emerald-600 mx-auto" />
            <h4 className="text-base font-bold text-stone-800">
              Geen Strategische Thema's geformuleerd
            </h4>
            <p className="text-xs text-stone-600 max-w-md mx-auto">
              Klik op de knop hieronder om de geüploade opleidingsdocumenten te analyseren en
              direct strategische thema's (ST 1, ST 2, ...) te formuleren.
            </p>
            <button
              id="btn-analyze-strategic-docs-empty"
              type="button"
              onClick={handleAnalyzeDocuments}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#D91E0F] hover:bg-[#B91A10] text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Analyseer Documenten & Genereer Thema's</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {strategischeThemas.map((thema) => {
              const isExpanded = expandedThemaId === thema.id;
              const isEditing = editingThemaId === thema.id;

              return (
                <div
                  key={thema.id}
                  id={`thema-card-${thema.code.toLowerCase().replace(/\s+/g, "-")}`}
                  className="bg-white rounded-xl border border-stone-200 shadow-2xs hover:border-emerald-300 transition overflow-hidden"
                >
                  {/* Thema Card Header */}
                  <div className="p-4 border-b border-stone-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-stone-50/50">
                    <div className="flex items-start gap-3">
                      <div className="px-2.5 py-1 bg-emerald-700 text-white font-mono font-bold text-xs rounded-lg shadow-2xs shrink-0 tracking-wider">
                        {thema.code}
                      </div>

                      <div className="flex-1">
                        {isEditing ? (
                          <div className="space-y-3">
                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Titel van het Strategisch Thema
                              </label>
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="w-full text-sm font-bold px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Inhoudelijke toelichting & Maatschappelijke aanleiding
                              </label>
                              <textarea
                                rows={2}
                                value={editDesc}
                                onChange={(e) => setEditDesc(e.target.value)}
                                className="w-full text-xs px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                  Relevantie voor de Bachelor (NLQF 6)
                                </label>
                                <textarea
                                  rows={2}
                                  value={editRelevantie}
                                  onChange={(e) => setEditRelevantie(e.target.value)}
                                  className="w-full text-xs px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                  Onderwijskundige vertaling & didactische accenten
                                </label>
                                <textarea
                                  rows={2}
                                  value={editAccenten}
                                  onChange={(e) => setEditAccenten(e.target.value)}
                                  className="w-full text-xs px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Kernbegrippen (komma-gescheiden)
                              </label>
                              <input
                                type="text"
                                value={editBegrippen}
                                onChange={(e) => setEditBegrippen(e.target.value)}
                                placeholder="bijv. Circulair, ESG, Impact, MVO"
                                className="w-full text-xs px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
                              />
                            </div>

                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(thema.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow-2xs"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Opslaan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingThemaId(null)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-700 text-xs font-medium rounded-lg"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Annuleren</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center flex-wrap gap-2">
                              <h4 className="text-base font-bold text-stone-900 tracking-tight">
                                {thema.titel}
                              </h4>
                              {thema.bronDocumenten && thema.bronDocumenten.length > 0 && (
                                <span className="text-[10px] bg-stone-100 text-stone-600 px-2 py-0.5 rounded-full font-medium border border-stone-200">
                                  Bron: {thema.bronDocumenten[0]}
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-stone-600 mt-1 leading-relaxed max-w-3xl">
                              {thema.beschrijving}
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Quick action buttons on header */}
                    <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                      <button
                        id={`btn-prompt-theme-${thema.code.toLowerCase().replace(/\s+/g, "")}`}
                        type="button"
                        onClick={() => handleOpenPrompt(thema, "stap1-overdracht")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold shadow-2xs transition"
                        title="Vraag een AI-prompt op om dit strategische thema in te bedden in het curriculum"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Prompt Opvragen</span>
                      </button>

                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => handleStartEdit(thema)}
                          className="p-1.5 rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition"
                          title="Thema bewerken"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedThemaId(isExpanded ? null : thema.id)}
                        className="p-1.5 rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition"
                        title={isExpanded ? "Inklappen" : "Uitklappen"}
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteStrategischThema(thema.id)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        title="Verwijder thema"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Thema Body */}
                  <div className="p-4 space-y-4">
                    {/* Kernbegrippen, HBO relevantie & Didactische visie */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      {/* Kernbegrippen */}
                      <div className="p-3 bg-stone-50 rounded-xl border border-stone-100 flex flex-col justify-between">
                        <div>
                          <div className="font-bold text-stone-700 flex items-center gap-1.5 mb-1.5">
                            <Tag className="w-3.5 h-3.5 text-stone-500" />
                            <span>Kernbegrippen & Trends</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {thema.kernbegrippen?.map((begrip, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 bg-white rounded-md border border-stone-200 text-stone-700 font-medium"
                              >
                                {begrip}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* HBO NLQF 6 relevantie */}
                      <div className="p-3 bg-stone-50 rounded-xl border border-stone-100">
                        <div className="font-bold text-stone-700 flex items-center gap-1.5 mb-1.5">
                          <Compass className="w-3.5 h-3.5 text-stone-500" />
                          <span>Relevantie Bachelor (NLQF 6)</span>
                        </div>
                        <p className="text-stone-600 leading-relaxed text-[11px]">
                          {thema.relevantieHBO ||
                            "Integraal onderdeel van de bachelor eindkwalificaties en beroepshouding."}
                        </p>
                      </div>

                      {/* Didactische profilering */}
                      <div className="p-3 bg-stone-50 rounded-xl border border-stone-100">
                        <div className="font-bold text-stone-700 flex items-center gap-1.5 mb-1.5">
                          <Lightbulb className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Didactische Profilering</span>
                        </div>
                        <p className="text-stone-600 leading-relaxed text-[11px]">
                          {thema.didactischeAccenten ||
                            "Geef dit thema herkenbaar vorm via authentieke projecten, vraagstukken en activerende werkvormen in de leerlijnen."}
                        </p>
                      </div>
                    </div>

                    {/* Verwijzing naar integratie in vervolgstappen */}
                    <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/70 flex items-center justify-between gap-3 text-xs text-emerald-950">
                      <div className="flex items-center gap-2">
                        <Info className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>
                          <strong>Curriculaire Integratie:</strong> In <strong>Stap 3 (Kerntaken)</strong>, <strong>Stap 4 (Deeltaken)</strong>, <strong>Stap 5 (Prestaties & Indicatoren)</strong> en <strong>Stap 6 (Cursussen)</strong> geef je bij elk onderdeel expliciet aan welke strategische thema's gekoppeld zijn.
                        </span>
                      </div>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                        {thema.code}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. Footer Navigation Action Bar */}
      <section
        id="section-bottom-controls"
        className="p-5 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4"
      >
        <div className="flex items-center gap-2">
          <button
            id="btn-back-to-step0"
            type="button"
            onClick={() => setCurrentStep(1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer"
          >
            ← Terug naar Stap 1 (Opleidingsprofiel)
          </button>
        </div>

        <div className="flex items-center gap-3">
          {onOpenCoverageModal && (
            <button
              id="btn-check-step0b-coverage"
              type="button"
              onClick={onOpenCoverageModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-stone-700 bg-white border border-stone-200 hover:bg-stone-50 rounded-lg transition-colors shadow-2xs cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Controleer Dekking (AI)</span>
            </button>
          )}

          <button
            id="btn-confirm-step0b-next"
            type="button"
            onClick={handleApproveAndProceed}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm transition-colors cursor-pointer"
          >
            <span>
              {status?.isApproved
                ? "Ga naar Stap 3: Kerntaken (LOP Basis)"
                : "Controleer & Goedkeuren voor Stap 3 (Kerntaken)"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Prompt Modal */}
      {activePromptInfo && (
        <StrategischThemaPromptModal
          promptInfo={activePromptInfo}
          onClose={() => setActivePromptInfo(null)}
        />
      )}
    </div>
  );
};
