import React, { useState, useMemo, useCallback, useEffect } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { ModuleDetail, Leerprestatie, MillerLevel, ZelcomLevel, getZelcomLevel } from "../../types";
import {
  formatPrestatieIndicatorCode,
  parsePrestatieNumbers,
  formatPrestatieCode,
  parseDeeltaakNumbers,
} from "../../utils/codeNumbering";
import { normalizeTaskCode } from "../../utils/strategischeThemasUtil";
import { ZelcomBadge } from "../ZelcomBadge";
import { MillerBadge } from "../MillerBadge";
import {
  generateCourseIndicatorsWithAI,
  generateBulkCourseIndicatorsWithAI,
  GenerateCourseIndicatorsParams,
} from "../../services/geminiService";
import {
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  RefreshCw,
  Layers,
  BookOpen,
  Award,
  Check,
  X,
  Zap,
  Target,
  FileText,
  Download,
} from "lucide-react";
import {
  downloadCursusBoksaWord,
  downloadAllCursusBoksaWord,
} from "../../utils/dossierReadableExport";

interface Step5CursusBOKSAProps {
  onOpenCoverageModal: () => void;
}

export const Step5CursusBOKSA: React.FC<Step5CursusBOKSAProps> = ({
  onOpenCoverageModal,
}) => {
  const {
    dossier,
    updateModuleDetail,
    stepStatuses,
    approveStep,
    generateDeeltaakPrestaties,
    openPromptModalForStep,
  } = useCurriculum();

  const allModules = (dossier.leerjaren || []).flatMap((y) => y.modules || []);
  const profile = dossier.beroepsprofiel || ({} as any);
  const status = stepStatuses[7];
  const availableThemes = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];

  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    allModules[0]?.id || ""
  );

  const activeModule = allModules.find((m) => m.id === selectedModuleId) || allModules[0];

  // All available deeltaken from profile
  const allDeeltaken = (profile?.kerntaken || []).flatMap((kt) =>
    (kt.deeltaken || []).map((dt) => ({
      ...dt,
      kerntaakCode: kt.code,
      kerntaakTitel: kt.titel,
    }))
  );

  // Look up primary coupled deeltaak
  const coupledDeeltaakCode = activeModule?.gekoppeldeDeeltaken?.[0];
  let coupledDeeltaak = null;
  if (coupledDeeltaakCode) {
    for (const kt of profile?.kerntaken || []) {
      const found = (kt.deeltaken || []).find((d) => d.code === coupledDeeltaakCode);
      if (found) {
        coupledDeeltaak = found;
        break;
      }
    }
  }

  // Resolve ALL coupled deeltaken for activeModule
  const coupledDeeltakenList = useMemo(() => {
    if (!activeModule?.gekoppeldeDeeltaken || activeModule.gekoppeldeDeeltaken.length === 0) {
      return coupledDeeltaak ? [coupledDeeltaak] : [];
    }
    const list: typeof allDeeltaken = [];
    for (const dtCode of activeModule.gekoppeldeDeeltaken) {
      for (const kt of profile.kerntaken || []) {
        const found = kt.deeltaken?.find((d) => d.code === dtCode || d.id === dtCode);
        if (found && !list.some((x) => x.code === found.code)) {
          list.push({
            ...found,
            kerntaakCode: kt.code,
            kerntaakTitel: kt.titel,
          });
        }
      }
    }
    return list;
  }, [activeModule?.gekoppeldeDeeltaken, profile.kerntaken, coupledDeeltaak]);

  // Resolve all coupled performances (prestaties op eindniveau)
  const allCoupledPrestaties = useMemo(() => {
    const list: Array<{
      id: string;
      code: string;
      titel?: string;
      omschrijving: string;
      deeltaakCode: string;
      toetscriterium?: string;
      beoordelingscriteria?: string[];
      strategischeThemas?: string[];
    }> = [];

    for (const dt of coupledDeeltakenList) {
      for (const p of dt.prestaties || []) {
        list.push({
          id: p.id,
          code: p.code,
          titel: p.titel || p.omschrijving,
          omschrijving: p.omschrijving || (p as any).beschrijving || p.titel,
          deeltaakCode: dt.code,
          toetscriterium: p.toetscriterium,
          beoordelingscriteria: p.beoordelingscriteria,
          strategischeThemas: p.strategischeThemas || (p as any).strategischeThemaCodes || dt.strategischeThemas || [],
        });
      }
    }

    // Indien de gekoppelde deeltaak nog geen prestaties in het dossier had opgeslagen, genereer 3 representatieve prestaties
    if (list.length === 0 && coupledDeeltakenList.length > 0) {
      for (const dt of coupledDeeltakenList) {
        const dtCode = dt.code || "DT1.1";
        const dtTitel = dt.titel || "de deeltaak";
        const { ktNum, dtNum } = parseDeeltaakNumbers(dtCode);
        list.push(
          {
            id: `pres-${dtCode}-1`,
            code: formatPrestatieCode(ktNum, dtNum, 1),
            titel: `Probleemanalyse & Diagnostiek binnen ${dtTitel}`,
            omschrijving: `Analyseert en brengt de context, data en knelpunten methodisch in kaart binnen ${dtTitel} op HBO-eindniveau.`,
            deeltaakCode: dtCode,
            toetscriterium: `Methodische verantwoording conform HBO standaarden voor ${dtTitel}.`,
          },
          {
            id: `pres-${dtCode}-2`,
            code: formatPrestatieCode(ktNum, dtNum, 2),
            titel: `Ontwerp & Realisatie binnen ${dtTitel}`,
            omschrijving: `Ontwerpt, realiseert en toetst een innovatief beroepsproduct of interventie binnen ${dtTitel}.`,
            deeltaakCode: dtCode,
            toetscriterium: `Kwalitatief hoogwaardig beroepsproduct onderbouwd met actuele theorie en vakkennis.`,
          },
          {
            id: `pres-${dtCode}-3`,
            code: formatPrestatieCode(ktNum, dtNum, 3),
            titel: `Evaluatie & Kwaliteitsborging binnen ${dtTitel}`,
            omschrijving: `Evalueert het proces en de effecten van de interventie binnen ${dtTitel} en formuleert aanbevelingen voor continue kwaliteitsborging.`,
            deeltaakCode: dtCode,
            toetscriterium: `Kritische reflectie en structurele kwaliteitsborging.`,
          }
        );
      }
    }

    return list;
  }, [coupledDeeltakenList]);

  // Robust matching function to resolve indicators to their target prestatie
  const getMatchedPIsForPrestatie = useCallback(
    (
      targetP: { id?: string; code: string; titel?: string; toetscriterium?: string },
      leerprestaties: any[] | undefined
    ): any[] => {
      if (!targetP || !leerprestaties || leerprestaties.length === 0) return [];
      const pCode = targetP.code?.trim().toLowerCase();
      const pHyphen = pCode?.replace(/\./g, "-");

      return leerprestaties.filter((pi, idx) => {
        if (!pi) return false;
        const piPresCode = pi.gekoppeldePrestatieCode?.trim().toLowerCase();
        if (piPresCode && piPresCode !== "algemeen" && !piPresCode.includes("algemeen")) {
          if (piPresCode === pCode || piPresCode === pHyphen) return true;
        }
        if (pi.gekoppeldePrestatieId && targetP.id) {
          if (pi.gekoppeldePrestatieId.toLowerCase() === targetP.id.toLowerCase()) return true;
        }
        if (pi.code) {
          const c = pi.code.trim().toLowerCase();
          if (c === pCode || c.startsWith(`${pCode}.`) || c.startsWith(`${pCode}-`)) return true;
        }
        if (pi.toetscriterium) {
          const tc = pi.toetscriterium.toLowerCase();
          if (pCode && tc.includes(pCode)) return true;
          if (pHyphen && tc.includes(pHyphen)) return true;
        }
        if (pi.id) {
          const id = pi.id.toLowerCase();
          if (pCode && id.includes(pCode)) return true;
          if (pHyphen && id.includes(pHyphen)) return true;
        }
        const text = `${pi.beschrijving || ""} ${pi.formulering || ""}`.toLowerCase();
        if (pCode && (text.includes(pCode) || (pHyphen && text.includes(pHyphen)))) return true;
        if (targetP.titel && targetP.titel.length > 5 && text.includes(targetP.titel.toLowerCase())) return true;

        // Fallback round-robin if pi has no valid explicit link
        if (!piPresCode || piPresCode === "algemeen" || piPresCode.includes("algemeen")) {
          if (allCoupledPrestaties.length > 0) {
            const assigned = allCoupledPrestaties[idx % allCoupledPrestaties.length];
            if (assigned && assigned.code === targetP.code) return true;
          }
        }

        return false;
      });
    },
    [allCoupledPrestaties]
  );

  // Auto-sync missing gekoppeldePrestatieCode on activeModule.leerprestaties if unassigned
  useEffect(() => {
    if (!activeModule?.leerprestaties || activeModule.leerprestaties.length === 0 || allCoupledPrestaties.length === 0) {
      return;
    }
    const needsBackfill = activeModule.leerprestaties.some(
      (pi) =>
        !pi.gekoppeldePrestatieCode ||
        pi.gekoppeldePrestatieCode === "Algemeen" ||
        pi.gekoppeldePrestatieCode.toLowerCase().includes("algemeen") ||
        !allCoupledPrestaties.some((p) => p.code === pi.gekoppeldePrestatieCode)
    );
    if (needsBackfill) {
      const repaired = activeModule.leerprestaties.map((pi, idx) => {
        const matched = allCoupledPrestaties.find((p) => {
          const matchedList = getMatchedPIsForPrestatie(p, [pi]);
          return matchedList.length > 0;
        }) || allCoupledPrestaties[idx % allCoupledPrestaties.length];

        return {
          ...pi,
          gekoppeldePrestatieCode: matched?.code || pi.gekoppeldePrestatieCode || allCoupledPrestaties[0].code,
          gekoppeldePrestatieId: matched?.id || pi.gekoppeldePrestatieId || allCoupledPrestaties[0].id,
          prestatieReferentie: matched?.titel || matched?.omschrijving || pi.prestatieReferentie || allCoupledPrestaties[0].titel,
          gekoppeldeDeeltaakCode: matched?.deeltaakCode || pi.gekoppeldeDeeltaakCode || coupledDeeltaakCode,
        };
      });
      updateModuleDetail(activeModule.id, { leerprestaties: repaired });
    }
  }, [activeModule?.id, allCoupledPrestaties, getMatchedPIsForPrestatie]);

  // BOKSA state
  const boksa = activeModule?.cursusBoksa || {
    knowledge: activeModule?.boksa?.knowledge || [],
    skills: activeModule?.boksa?.skills || [],
    attitude: activeModule?.boksa?.attitudes || [],
  };

  const [newKnowledge, setNewKnowledge] = useState("");
  const [newSkill, setNewSkill] = useState("");
  const [newAttitude, setNewAttitude] = useState("");

  // AI Generation state
  const [isGeneratingActive, setIsGeneratingActive] = useState(false);
  const [isGeneratingBulk, setIsGeneratingBulk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{
    current: number;
    total: number;
    currentName: string;
  } | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Prestatie-indicator Form / Edit state
  const [isAddingPI, setIsAddingPI] = useState(false);
  const [editingPiId, setEditingPiId] = useState<string | null>(null);
  const [piForm, setPiForm] = useState<{
    code: string;
    beschrijving: string;
    millerNiveau: MillerLevel;
    bloomWerkwoord: string;
    toetsing: string;
    toetscriterium: string;
    gekoppeldePrestatieCode: string;
    gekoppeldePrestatieId: string;
    prestatieReferentie: string;
    kennis: string;
    vaardigheid: string;
    houding: string;
    strategischeThemas?: string[];
  }>({
    code: `PI.1`,
    beschrijving: "",
    millerNiveau: activeModule?.millerNiveau || "Shows How",
    bloomWerkwoord: "Analyseren",
    toetsing: "Beroepsproduct & Casusanalyse",
    toetscriterium: "Onderbouwing conform HBO Bachelor kwaliteitscriteria",
    gekoppeldePrestatieCode: "",
    gekoppeldePrestatieId: "",
    prestatieReferentie: "",
    kennis: "",
    vaardigheid: "",
    houding: "",
    strategischeThemas: [],
  });

  const showNotice = (type: "success" | "error", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const handleAddBoksaItem = (type: "knowledge" | "skills" | "attitude", value: string) => {
    if (!activeModule || !value.trim()) return;
    const updated = {
      ...boksa,
      [type]: [...(boksa[type] || []), value.trim()],
    };
    updateModuleDetail(activeModule.id, { cursusBoksa: updated });
    if (type === "knowledge") setNewKnowledge("");
    if (type === "skills") setNewSkill("");
    if (type === "attitude") setNewAttitude("");
  };

  const handleRemoveBoksaItem = (type: "knowledge" | "skills" | "attitude", index: number) => {
    if (!activeModule) return;
    const updated = {
      ...boksa,
      [type]: (boksa[type] || []).filter((_, i) => i !== index),
    };
    updateModuleDetail(activeModule.id, { cursusBoksa: updated });
  };

  const handleLinkDeeltaak = (deeltaakCode: string) => {
    if (!activeModule) return;
    updateModuleDetail(activeModule.id, {
      gekoppeldeDeeltaken: [deeltaakCode],
    });
    showNotice("success", `Deeltaak ${deeltaakCode} gekoppeld aan cursus ${activeModule.code}`);
  };

  // Generate for current active module (enforces 1-3 indicators per performance)
  const handleGenerateForActiveModule = async () => {
    if (!activeModule) return;
    setIsGeneratingActive(true);
    setNotice(null);

    try {
      // If no prestaties exist yet for coupled deeltaak, auto-generate them first
      if (allCoupledPrestaties.length === 0 && coupledDeeltaak) {
        generateDeeltaakPrestaties(coupledDeeltaak.id);
      }

      const defaultZelcom = (activeModule.leerjaar === 1 ? "Laag" : activeModule.leerjaar === 4 ? "Hoog" : "Midden") as ZelcomLevel;
      const defaultMiller = (activeModule.leerjaar === 1 ? "Knows How" : activeModule.leerjaar === 4 ? "Does" : "Shows How") as MillerLevel;

      const params: GenerateCourseIndicatorsParams = {
        moduleCode: activeModule.code,
        moduleTitel: activeModule.titel,
        ec: activeModule.ec || 5,
        leerjaar: activeModule.leerjaar || 1,
        niveau: activeModule.niveau,
        zelcomNiveau: activeModule.zelcomNiveau || defaultZelcom,
        millerNiveau: activeModule.millerNiveau || defaultMiller,
        korteBeschrijving: activeModule.korteBeschrijving,
        gekoppeldeDeeltaak: coupledDeeltaak
          ? {
              code: coupledDeeltaak.code,
              titel: coupledDeeltaak.titel,
              prestaties: coupledDeeltaak.prestaties,
            }
          : undefined,
        gekoppeldeDeeltaken: coupledDeeltakenList.map((dt) => ({
          code: dt.code,
          titel: dt.titel,
          prestaties: dt.prestaties,
        })),
        existingPrestaties: allCoupledPrestaties,
        existingBoksa: boksa,
        profileContext: profile.beschrijving,
        uploadedDocumentName: dossier.bronDocumentNaam || dossier.geuploadBestandNaam,
        uploadedDocumentContent: dossier.bronDocumentInhoud || dossier.geuploadDocumentTekst,
        aanvullendeDocumenten: dossier.aanvullendeDocumenten,
      };

      const result = await generateCourseIndicatorsWithAI(params);

      if (result && result.leerprestaties?.length > 0) {
        // Strikte koppeling: Prestatie: Algemeen is verboden ("dit mag niet").
        // Zorg dat elke indicator direct gekoppeld is aan een van de prestaties op eindniveau.
        const mappedPIs = result.leerprestaties.map((pi: any, idx: number) => {
          let pCode = pi.gekoppeldePrestatieCode;
          let pId = pi.gekoppeldePrestatieId;
          let pRef = pi.prestatieReferentie;

          const isInvalid =
            !pCode ||
            pCode === "Algemeen" ||
            pCode.toLowerCase().includes("algemeen") ||
            (allCoupledPrestaties.length > 0 && !allCoupledPrestaties.some((p) => p.code === pCode));

          if (isInvalid && allCoupledPrestaties.length > 0) {
            const assignedP = allCoupledPrestaties[idx % allCoupledPrestaties.length];
            pCode = assignedP.code;
            pId = assignedP.id || assignedP.code;
            pRef = assignedP.omschrijving || assignedP.titel;
          }

          const fallbackPCode =
            allCoupledPrestaties[0]?.code ||
            formatPrestatieCode(
              parseDeeltaakNumbers(coupledDeeltaakCode || "DT1.1").ktNum,
              parseDeeltaakNumbers(coupledDeeltaakCode || "DT1.1").dtNum,
              1
            );

          return {
            ...pi,
            gekoppeldePrestatieCode: pCode || fallbackPCode,
            gekoppeldePrestatieId: pId || (allCoupledPrestaties[0]?.id || ""),
            prestatieReferentie: pRef || pi.beschrijving || "",
          };
        });

        updateModuleDetail(activeModule.id, {
          cursusBoksa: result.cursusBoksa,
          leerprestaties: mappedPIs,
        });

        showNotice(
          "success",
          `Succesvol ${mappedPIs.length} prestatie-indicatoren (rechtstreeks gekoppeld aan de prestaties) en BOKSA gegenereerd voor ${activeModule.code} op Zelcom ${params.zelcomNiveau} en Miller ${params.millerNiveau}!`
        );
      } else {
        showNotice("error", "Geen prestatie-indicatoren gegenereerd. Probeer het opnieuw.");
      }
    } catch (err: any) {
      console.warn("Notice in generating indicators for module:", err);
      showNotice("error", `Fout bij genereren: ${err.message || "Onbekende fout"}`);
    } finally {
      setIsGeneratingActive(false);
    }
  };

  // Bulk generate for all courses in curriculum
  const handleGenerateBulk = async (onlyMissing: boolean = true) => {
    const targetModules = onlyMissing
      ? allModules.filter((m) => !m.leerprestaties || m.leerprestaties.length === 0)
      : allModules;

    if (targetModules.length === 0) {
      showNotice("success", "Alle cursussen hebben al prestatie-indicatoren!");
      return;
    }

    setIsGeneratingBulk(true);
    setNotice(null);

    try {
      const modulesPayload = targetModules.map((mod) => {
        const coupledDTs = (mod.gekoppeldeDeeltaken || []).map((dtC) => {
          for (const kt of profile.kerntaken || []) {
            const found = kt.deeltaken?.find((d) => d.code === dtC || d.id === dtC);
            if (found) return found;
          }
          return null;
        }).filter(Boolean) as any[];

        const primaryDT = coupledDTs[0] || null;

        const coupledPres = coupledDTs.flatMap((dt) =>
          (dt.prestaties || []).map((p: any) => ({
            ...p,
            deeltaakCode: dt.code,
          }))
        );

        const defaultZelcom = (mod.leerjaar === 1 ? "Laag" : mod.leerjaar === 4 ? "Hoog" : "Midden") as ZelcomLevel;
        const defaultMiller = (mod.leerjaar === 1 ? "Knows How" : mod.leerjaar === 4 ? "Does" : "Shows How") as MillerLevel;

        return {
          id: mod.id,
          code: mod.code,
          titel: mod.titel,
          ec: mod.ec || 5,
          leerjaar: mod.leerjaar || 1,
          niveau: mod.niveau,
          zelcomNiveau: mod.zelcomNiveau || defaultZelcom,
          millerNiveau: mod.millerNiveau || defaultMiller,
          korteBeschrijving: mod.korteBeschrijving,
          gekoppeldeDeeltaak: primaryDT
            ? {
                code: primaryDT.code,
                titel: primaryDT.titel,
                prestaties: primaryDT.prestaties,
              }
            : undefined,
          gekoppeldeDeeltaken: coupledDTs.map((dt) => ({
            code: dt.code,
            titel: dt.titel,
            prestaties: dt.prestaties,
          })),
          existingPrestaties: coupledPres,
          cursusBoksa: mod.cursusBoksa,
        };
      });

      setBulkProgress({
        current: 1,
        total: modulesPayload.length,
        currentName: `Prestatie-indicatoren genereren per prestatie voor ${modulesPayload.length} cursussen conform brondocument & Zelcom...`,
      });

      const results = await generateBulkCourseIndicatorsWithAI(
        modulesPayload,
        profile.beschrijving,
        dossier.bronDocumentNaam || dossier.geuploadBestandNaam,
        dossier.bronDocumentInhoud || dossier.geuploadDocumentTekst,
        dossier.aanvullendeDocumenten
      );

      let updatedCount = 0;
      for (const res of results) {
        if (res.leerprestaties && res.leerprestaties.length > 0) {
          updateModuleDetail(res.moduleId, {
            cursusBoksa: res.cursusBoksa,
            leerprestaties: res.leerprestaties,
          });
          updatedCount++;
        }
      }

      showNotice(
        "success",
        `Bulk generatie voltooid! Prestatie-indicatoren per prestatie en BOKSA succesvol gegenereerd voor ${updatedCount} cursussen.`
      );
    } catch (err: any) {
      console.warn("Bulk generation error:", err);
      showNotice("error", `Fout bij bulk genereren: ${err?.message || "Onbekende fout"}`);
    } finally {
      setIsGeneratingBulk(false);
      setBulkProgress(null);
    }
  };

  // Formulate 1-3 PIs for a specific target performance
  const handleGenerateForSinglePrestatie = (targetPres: {
    id?: string;
    code: string;
    titel?: string;
    omschrijving: string;
    deeltaakCode?: string;
    toetscriterium?: string;
  }) => {
    if (!activeModule) return;
    const existingForPres = getMatchedPIsForPrestatie(targetPres, activeModule.leerprestaties);

    if (existingForPres.length >= 3) {
      showNotice(
        "error",
        `Prestatie ${targetPres.code} heeft reeds ${existingForPres.length} indicatoren (het ontwerpcriterium is maximaal 3 prestatie-indicatoren per prestatie).`
      );
      return;
    }

    const zelcom = activeModule.zelcomNiveau || (activeModule.leerjaar === 1 ? "Laag" : activeModule.leerjaar === 4 ? "Hoog" : "Midden");
    const miller = activeModule.millerNiveau || (activeModule.leerjaar === 1 ? "Knows How" : activeModule.leerjaar === 4 ? "Does" : "Shows How");
    const docRef = dossier.bronDocumentNaam || dossier.geuploadBestandNaam || "het opleidingsprofiel";

    const pSummary = targetPres.titel
      ? targetPres.titel.replace(/^.*:\s*/, "")
      : targetPres.omschrijving
      ? targetPres.omschrijving.slice(0, 75).replace(/\.$/, "")
      : activeModule.titel;

    // If 0 existing: generate 2 indicators; if 1 or 2 existing: generate 1 complementary indicator
    const howManyToGenerate = existingForPres.length === 0 ? 2 : 1;
    const newPIsToAdd: Leerprestatie[] = [];
    let currentTotal = (activeModule.leerprestaties || []).length;

    for (let k = 0; k < howManyToGenerate; k++) {
      const isComplementary = existingForPres.length + k > 0;
      let bloomVerb = "Analyseert";
      let contextPhrase = "in een authentieke beroepscontext met toenemende zelfstandigheid (Zelcom Midden)";

      if (zelcom === "Laag") {
        if (!isComplementary) {
          bloomVerb = miller === "Knows" ? "Benoemt en beschrijft" : "Analyseert en verkent";
        } else {
          bloomVerb = "Past toe en demonstreert";
        }
        contextPhrase = "in een gestructureerde en afgebakende situatie onder begeleiding (Zelcom Laag)";
      } else if (zelcom === "Hoog") {
        if (!isComplementary) {
          bloomVerb = miller === "Does" ? "Regisseert en leidt" : "Diagnosticeert en ontwerpt";
        } else {
          bloomVerb = "Evalueert en borgt";
        }
        contextPhrase = "zelfstandig en integraal in een dynamische praktijkcontext op hbo-eindniveau (Zelcom Hoog)";
      } else {
        if (!isComplementary) {
          bloomVerb = miller === "Shows How" ? "Ontwerpt en structureert" : "Onderzoekt en plant";
        } else {
          bloomVerb = "Voert uit en verantwoordt";
        }
        contextPhrase = "met toenemende professionele zelfstandigheid (Zelcom Midden)";
      }

      currentTotal += 1;
      const formulering = `De student ${bloomVerb.toLowerCase()} ${isComplementary ? "de praktische uitvoering en kwaliteitsborging van" : "de inhoudelijke grondslagen en kernaspecten van"} ${pSummary} binnen ${activeModule.titel} ${contextPhrase}, conform de kwaliteitsstandaarden uit ${docRef}.`;

      const { k: pK, d: pD, p: pP } = parsePrestatieNumbers(targetPres.code, 1, 1, 1);
      const generatedPiCode = formatPrestatieIndicatorCode(pK, pD, pP, k);

      const newPI: Leerprestatie = {
        id: `pi-${activeModule.code}-${targetPres.code.replace(/[^a-zA-Z0-9]/g, "-")}-${Date.now()}-${k}`,
        code: generatedPiCode,
        beschrijving: formulering,
        formulering,
        millerNiveau: miller,
        bloomWerkwoord: bloomVerb.split(" ")[0],
        toetsing: zelcom === "Laag" ? "Casustoets & Kennisopdracht" : zelcom === "Hoog" ? "Strategisch Beroepsproduct & Praktijkassessment" : "Beroepsproduct & Criteriumgericht interview",
        toetscriterium: targetPres.toetscriterium
          ? `Aansluitend op prestatie ${targetPres.code}: Beheersing op Zelcom ${zelcom} en Miller ${miller} conform: "${targetPres.toetscriterium}".`
          : `Aansluitend op prestatie ${targetPres.code}: Voldoet aan de kwaliteitscriteria voor Miller ${miller} en Zelcom ${zelcom} conform ${docRef}.`,
        gekoppeldeDeeltaak: targetPres.deeltaakCode || coupledDeeltaakCode,
        gekoppeldeDeeltaakCode: targetPres.deeltaakCode || coupledDeeltaakCode,
        gekoppeldePrestatieId: targetPres.id || "",
        gekoppeldePrestatieCode: targetPres.code,
        prestatieReferentie: targetPres.omschrijving || targetPres.titel,
        boksaAansluiting: {
          kennis: boksa.knowledge[0] || `Vakkennis voor ${targetPres.code}`,
          vaardigheid: boksa.skills[0] || `Vaardigheid voor ${targetPres.code}`,
          houding: boksa.attitude[0] || `Beroepshouding voor ${targetPres.code}`,
        },
        beoordelingscriteria: [
          `Inhoudelijke aansluiting op prestatie ${targetPres.code}`,
          `Niveau conform Zelcom ${zelcom} en Miller ${miller}`,
        ],
      };
      newPIsToAdd.push(newPI);
    }

    const updated = [...(activeModule.leerprestaties || []), ...newPIsToAdd];
    updateModuleDetail(activeModule.id, { leerprestaties: updated });
    showNotice(
      "success",
      `${newPIsToAdd.length} prestatie-indicator(en) gekoppeld aan prestatie ${targetPres.code} toegevoegd (Zelcom ${zelcom}, Miller ${miller})!`
    );
  };

  const handleOpenAddPI = (defaultPrestatieCode?: string) => {
    const nextIdx = (activeModule?.leerprestaties?.length || 0) + 1;
    const targetPres = defaultPrestatieCode
      ? allCoupledPrestaties.find((p) => p.code === defaultPrestatieCode)
      : allCoupledPrestaties.find((p) => !(activeModule?.leerprestaties || []).some((pi) => pi.gekoppeldePrestatieCode === p.code)) || allCoupledPrestaties[0];

    const defaultBloom =
      activeModule?.millerNiveau === "Knows"
        ? "Beschrijft"
        : activeModule?.millerNiveau === "Knows How"
        ? "Analyseert"
        : activeModule?.millerNiveau === "Shows How"
        ? "Demonstreert"
        : "Realiseert";

    const defaultZelcom = activeModule?.zelcomNiveau || (activeModule?.leerjaar === 1 ? "Laag" : activeModule?.leerjaar === 4 ? "Hoog" : "Midden");
    const docRef = dossier.bronDocumentNaam || dossier.geuploadBestandNaam || "het opleidingsprofiel";

    let defaultDesc = "";
    if (targetPres) {
      const pSummary = targetPres.titel ? targetPres.titel.replace(/^.*:\s*/, "") : targetPres.omschrijving.slice(0, 75);
      const contextPhrase = defaultZelcom === "Laag"
        ? "in een gestructureerde en afgebakende context onder begeleiding (Zelcom Laag)"
        : defaultZelcom === "Hoog"
        ? "zelfstandig en integraal op hbo-eindniveau (Zelcom Hoog)"
        : "zelfstandig in een authentieke context (Zelcom Midden)";
      defaultDesc = `De student ${defaultBloom.toLowerCase()} de kernaspecten van ${pSummary} binnen ${activeModule?.titel} ${contextPhrase}, conform de kwaliteitsstandaarden uit ${docRef}.`;
    }

    const targetCode = targetPres?.code || (allCoupledPrestaties[0]?.code || "P1.1.1");
    const { k: pK, d: pD, p: pP } = parsePrestatieNumbers(targetCode, 1, 1, 1);
    const defaultPiCode = formatPrestatieIndicatorCode(pK, pD, pP, nextIdx);

    setPiForm({
      code: defaultPiCode,
      beschrijving: defaultDesc,
      millerNiveau: activeModule?.millerNiveau || "Shows How",
      bloomWerkwoord: defaultBloom,
      toetsing: defaultZelcom === "Laag" ? "Casustoets & Kennisopdracht" : defaultZelcom === "Hoog" ? "Beroepsproduct & Praktijkassessment" : "Beroepsproduct & Criteriumgericht interview",
      toetscriterium: targetPres?.toetscriterium
        ? `Aansluitend op prestatie ${targetPres.code}: Beheersing op Zelcom ${defaultZelcom} en Miller ${activeModule?.millerNiveau || "Shows How"}.`
        : `Onderbouwing conform HBO Bachelor kwaliteitscriteria en ${docRef}`,
      gekoppeldePrestatieCode: targetPres?.code || (allCoupledPrestaties[0]?.code || ""),
      gekoppeldePrestatieId: targetPres?.id || (allCoupledPrestaties[0]?.id || ""),
      prestatieReferentie: targetPres?.omschrijving || targetPres?.titel || (allCoupledPrestaties[0]?.omschrijving || ""),
      kennis: boksa.knowledge[0] || "",
      vaardigheid: boksa.skills[0] || "",
      houding: boksa.attitude[0] || "",
      strategischeThemas: targetPres?.strategischeThemas || activeModule?.gekoppeldeStrategischeThemas || [],
    });
    setEditingPiId(null);
    setIsAddingPI(true);
  };

  const handleOpenEditPI = (pi: Leerprestatie) => {
    const targetPres = allCoupledPrestaties.find((p) => p.code === pi.gekoppeldePrestatieCode) || allCoupledPrestaties[0];
    setPiForm({
      code: pi.code,
      beschrijving: pi.beschrijving || pi.formulering || "",
      millerNiveau: pi.millerNiveau || activeModule?.millerNiveau || "Shows How",
      bloomWerkwoord: pi.bloomWerkwoord || "Toepassen",
      toetsing: pi.toetsing || "Beroepsproduct",
      toetscriterium: pi.toetscriterium || "",
      gekoppeldePrestatieCode: pi.gekoppeldePrestatieCode || targetPres?.code || "",
      gekoppeldePrestatieId: pi.gekoppeldePrestatieId || targetPres?.id || "",
      prestatieReferentie: pi.prestatieReferentie || targetPres?.omschrijving || targetPres?.titel || "",
      kennis: pi.boksaAansluiting?.kennis || "",
      vaardigheid: pi.boksaAansluiting?.vaardigheid || "",
      houding: pi.boksaAansluiting?.houding || "",
      strategischeThemas: pi.strategischeThemas || targetPres?.strategischeThemas || activeModule?.gekoppeldeStrategischeThemas || [],
    });
    setEditingPiId(pi.id);
    setIsAddingPI(true);
  };

  const handleSavePI = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModule || !piForm.beschrijving.trim()) return;

    const text = piForm.beschrijving.trim();
    const targetPres = allCoupledPrestaties.find((p) => p.code === piForm.gekoppeldePrestatieCode) || allCoupledPrestaties[0];
    const defaultFallbackP = () => {
      const { ktNum, dtNum } = parseDeeltaakNumbers(coupledDeeltaakCode || "DT1.1");
      return formatPrestatieCode(ktNum, dtNum, 1);
    };
    const pCode =
      targetPres?.code ||
      (piForm.gekoppeldePrestatieCode && piForm.gekoppeldePrestatieCode !== "Algemeen"
        ? piForm.gekoppeldePrestatieCode
        : defaultFallbackP());
    const pId = targetPres?.id || piForm.gekoppeldePrestatieId || pCode;
    const pRef = targetPres?.omschrijving || targetPres?.titel || piForm.prestatieReferentie || text;
    const dtCode = targetPres?.deeltaakCode || coupledDeeltaakCode;

    if (editingPiId) {
      // Update existing
      const updated = (activeModule.leerprestaties || []).map((p) => {
        if (p.id !== editingPiId) return p;
        return {
          ...p,
          code: piForm.code,
          beschrijving: text,
          formulering: text,
          millerNiveau: piForm.millerNiveau,
          bloomWerkwoord: piForm.bloomWerkwoord,
          toetsing: piForm.toetsing,
          toetscriterium: piForm.toetscriterium,
          gekoppeldeDeeltaakCode: dtCode,
          gekoppeldePrestatieCode: pCode,
          gekoppeldePrestatieId: pId,
          prestatieReferentie: pRef,
          strategischeThemas: piForm.strategischeThemas || [],
          boksaAansluiting: {
            kennis: piForm.kennis || p.boksaAansluiting?.kennis || "",
            vaardigheid: piForm.vaardigheid || p.boksaAansluiting?.vaardigheid || "",
            houding: piForm.houding || p.boksaAansluiting?.houding || "",
          },
        };
      });
      updateModuleDetail(activeModule.id, { leerprestaties: updated });
      showNotice("success", `Prestatie-indicator ${piForm.code} bijgewerkt en direct gekoppeld aan ${pCode}.`);
    } else {
      // Add new
      const newPI: Leerprestatie = {
        id: `pi-${Date.now()}`,
        code: piForm.code,
        beschrijving: text,
        formulering: text,
        millerNiveau: piForm.millerNiveau,
        bloomWerkwoord: piForm.bloomWerkwoord,
        toetsing: piForm.toetsing,
        toetscriterium: piForm.toetscriterium,
        beoordelingscriteria: ["Inhoudelijke diepgang", "Methodische verantwoording"],
        gekoppeldeDeeltaakCode: dtCode,
        gekoppeldePrestatieCode: pCode,
        gekoppeldePrestatieId: pId,
        prestatieReferentie: pRef,
        strategischeThemas: piForm.strategischeThemas || [],
        boksaAansluiting: {
          kennis: piForm.kennis || boksa.knowledge[0] || "Vakkennis",
          vaardigheid: piForm.vaardigheid || boksa.skills[0] || "Vaardigheid",
          houding: piForm.houding || boksa.attitude[0] || "Professionele houding",
        },
      };

      const updated = [...(activeModule.leerprestaties || []), newPI];
      updateModuleDetail(activeModule.id, { leerprestaties: updated });
      showNotice("success", `Nieuwe prestatie-indicator ${newPI.code} toegevoegd en gekoppeld aan prestatie ${pCode}.`);
    }

    setIsAddingPI(false);
    setEditingPiId(null);
  };

  const handleRemovePI = (piId: string) => {
    if (!activeModule) return;
    const updated = (activeModule.leerprestaties || []).filter((p) => p.id !== piId);
    updateModuleDetail(activeModule.id, { leerprestaties: updated });
  };

  // Metrics
  const totalModules = allModules.length;
  const modulesWithPI = allModules.filter((m) => (m.leerprestaties?.length || 0) > 0);
  const modulesWithBoksa = allModules.filter(
    (m) =>
      (m.cursusBoksa?.knowledge.length || 0) +
      (m.cursusBoksa?.skills.length || 0) +
      (m.cursusBoksa?.attitude.length || 0) > 0
  );
  const totalPIs = allModules.reduce((acc, m) => acc + (m.leerprestaties?.length || 0), 0);

  return (
    <div id="step-5-cursus-boksa-container" className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header & Rule */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
            <span>Stap 7: Cursus BOKSA & Prestatie-indicatoren</span>
          </div>
          <h1 className="text-xl font-bold text-stone-900">
            BOKSA-Uitwerking & Formulering Prestatie-indicatoren
          </h1>
          <p className="text-xs text-stone-600 mt-1 max-w-2xl leading-relaxed">
            De BOKSA (Body of Knowledge, Skills & Attitude) wordt per cursus uitgewerkt.
            Op basis van de gekoppelde eindprestaties en deze BOKSA formuleert de AI of docent de
            concrete prestatie-indicatoren op het juiste Miller-niveau (Knows, Knows How, Shows How, Does).
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 w-full pt-2 border-t border-stone-200/80">
          <button
            id="btn-bulk-generate-pis"
            type="button"
            onClick={() => handleGenerateBulk(true)}
            disabled={isGeneratingBulk || isGeneratingActive}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-sm disabled:opacity-50 transition-colors cursor-pointer"
            title="Genereer automatisch BOKSA en prestatie-indicatoren voor alle cursussen die deze nog missen"
          >
            {isGeneratingBulk ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Zap className="w-4 h-4" />
            )}
            <span>
              {isGeneratingBulk
                ? `Genereren (${bulkProgress?.current}/${bulkProgress?.total})...`
                : "AI: Vul Alle Cursussen Aan"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleGenerateBulk(false)}
            disabled={isGeneratingBulk || isGeneratingActive}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-[#B91A10] hover:bg-[#99150C] text-white shadow-2xs disabled:opacity-50 transition-colors cursor-pointer"
            title="Genereer opnieuw voor alle cursussen in het curriculum"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Regenereer Alles</span>
          </button>

          <button
            id="btn-export-all-boksa-word"
            type="button"
            onClick={() => {
              const fileName = downloadAllCursusBoksaWord(dossier);
              setNotice({
                type: "success",
                text: `Word-document gedownload: ${fileName}`,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 transition-colors cursor-pointer"
            title="Exporteer Cursus en BOKSA voor alle cursussen integraal als Word-document (.doc)"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>Alle Cursussen &amp; BOKSA (.doc)</span>
          </button>
        </div>
      </div>

      {/* Progress & Notification Banners */}
      {bulkProgress && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900 space-y-2 animate-fadeIn">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600 animate-spin" />
              <span>Bulk Generatie Prestatie-indicatoren</span>
            </span>
            <span className="font-mono">
              {bulkProgress.current} van de {bulkProgress.total} cursussen
            </span>
          </div>
          <div className="w-full bg-emerald-200 h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-600 h-full transition-all duration-300"
              style={{
                width: `${(bulkProgress.current / bulkProgress.total) * 100}%`,
              }}
            />
          </div>
          <p className="text-[11px] text-emerald-800 italic truncate">
            Bezig met: {bulkProgress.currentName}
          </p>
        </div>
      )}

      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 animate-fadeIn ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-rose-50 border-rose-300 text-rose-900"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="font-medium">{notice.text}</span>
        </div>
      )}

      {/* Curriculum Coverage Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 bg-white rounded-xl border border-stone-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-stone-500">Totaal Cursussen</div>
          <div className="text-lg font-bold text-stone-900 font-mono mt-0.5">{totalModules}</div>
          <div className="text-[10px] text-stone-500">over {dossier.leerjaren.length} leerjaren</div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-stone-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-stone-500">Met Indicatoren</div>
          <div className="text-lg font-bold text-emerald-700 font-mono mt-0.5">
            {modulesWithPI.length} / {totalModules}
          </div>
          <div className="text-[10px] text-stone-500">{totalPIs} indicatoren in totaal</div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-stone-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-stone-500">Met BOKSA Uitgewerkt</div>
          <div className="text-lg font-bold text-stone-900 font-mono mt-0.5">
            {modulesWithBoksa.length} / {totalModules}
          </div>
          <div className="text-[10px] text-stone-500">Knowledge, Skills & Attitude</div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-stone-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-stone-500">Constructive Alignment</div>
          <div
            className={`text-lg font-bold font-mono mt-0.5 ${
              modulesWithPI.length === totalModules ? "text-emerald-700" : "text-amber-600"
            }`}
          >
            {Math.round((modulesWithPI.length / Math.max(1, totalModules)) * 100)}%
          </div>
          <div className="text-[10px] text-stone-500">
            {modulesWithPI.length === totalModules
              ? "Volledig gedekt!"
              : `${totalModules - modulesWithPI.length} cursussen vereisen nog PI's`}
          </div>
        </div>
      </div>

      {/* Select Course Grid */}
      <div className="p-4 bg-white rounded-xl border border-stone-200 shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
            Selecteer een cursus om BOKSA en prestatie-indicatoren te inspecteren & bewerken:
          </label>
          <span className="text-[11px] text-stone-500 font-medium">
            Geselecteerd: <strong className="text-stone-900">{activeModule?.code}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
          {allModules.map((m) => {
            const isSelected = m.id === selectedModuleId;
            const piCount = m.leerprestaties?.length || 0;
            const hasBoksa =
              (m.cursusBoksa?.knowledge.length || 0) +
              (m.cursusBoksa?.skills.length || 0) +
              (m.cursusBoksa?.attitude.length || 0) > 0;

            return (
              <button
                key={m.id}
                id={`select-module-btn-${m.code}`}
                type="button"
                onClick={() => {
                  setSelectedModuleId(m.id);
                  setIsAddingPI(false);
                  setEditingPiId(null);
                }}
                className={`p-2.5 rounded-lg border text-left transition-all text-xs relative ${
                  isSelected
                    ? "bg-stone-900 text-white border-stone-900 shadow-xs ring-2 ring-stone-900"
                    : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-bold font-mono text-[11px]">{m.code}</span>
                  <div className="flex items-center gap-1">
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        isSelected
                          ? "bg-stone-800 text-stone-200"
                          : piCount > 0
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {piCount} PI's
                    </span>
                    <span
                      className={`text-[9px] px-1 py-0.5 rounded font-mono ${
                        isSelected ? "bg-stone-800 text-stone-300" : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      {m.ec} EC
                    </span>
                  </div>
                </div>
                <div className="font-medium line-clamp-1">{m.titel}</div>
                <div className="flex flex-wrap items-center gap-1 mt-1.5 pt-1 border-t border-stone-200/60">
                  <ZelcomBadge level={m.zelcomNiveau || getZelcomLevel(m)} size="sm" showLabel={false} interactive={false} />
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                      isSelected ? "bg-stone-800 text-stone-200" : "bg-blue-50 text-blue-800 border border-blue-200/50"
                    }`}
                  >
                    Miller: {m.millerNiveau || (m.leerjaar === 1 ? "Knows How" : m.leerjaar === 4 ? "Does" : "Shows How")}
                  </span>
                  <span className="text-[10px] text-stone-400 font-mono ml-auto">J{m.leerjaar}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {activeModule && (
        <div className="space-y-6">
          {/* Active Course Banner: Actieknoppen duidelijk bovenin + Details + Gekoppelde Deeltaak */}
          <div className="p-5 bg-stone-50 rounded-xl border border-stone-200 flex flex-col gap-4">
            {/* Top Header Bar: Cursusidentiteit + Actieknoppen netjes omvloeiend */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-stone-200">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded bg-stone-900 text-white text-xs font-mono font-bold">
                    {activeModule.code}
                  </span>
                  <span className="text-xs font-bold text-stone-700">
                    Leerjaar {activeModule.leerjaar} • {activeModule.ec} EC • {activeModule.periode}
                  </span>
                  <ZelcomBadge level={activeModule.zelcomNiveau || getZelcomLevel(activeModule)} size="md" />
                  <MillerBadge level={activeModule.millerNiveau || (activeModule.leerjaar === 1 ? "Knows How" : activeModule.leerjaar === 4 ? "Does" : "Shows How")} size="md" />
                </div>
                <h3 className="text-base font-bold text-stone-900">{activeModule.titel}</h3>
              </div>

              {/* Course-Specific AI & Export Buttons cleanly wrapped at top */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  id="btn-generate-single-pi"
                  type="button"
                  onClick={handleGenerateForActiveModule}
                  disabled={isGeneratingActive || isGeneratingBulk}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                  title={`Genereer BOKSA en prestatie-indicatoren voor ${activeModule.code} met AI conform Zelcom- en Miller-niveau`}
                >
                  <Sparkles className={`w-4 h-4 ${isGeneratingActive ? "animate-spin" : ""}`} />
                  <span>
                    {isGeneratingActive
                      ? "Bezig met genereren..."
                      : `Genereer voor ${activeModule.code} (AI)`}
                  </span>
                </button>

                <button
                  id="btn-export-single-boksa-word"
                  type="button"
                  onClick={() => {
                    const fileName = downloadCursusBoksaWord(activeModule, dossier);
                    setNotice({
                      type: "success",
                      text: `Word-document gedownload: ${fileName}`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 shadow-2xs transition-colors cursor-pointer"
                  title={`Exporteer Cursus & BOKSA van ${activeModule.code} integraal als Word-document (.doc)`}
                >
                  <Download className="w-4 h-4 text-emerald-700" />
                  <span>Exporteer {activeModule.code} &amp; BOKSA (.doc)</span>
                </button>
              </div>
            </div>

            {/* Course Description, Level Selectors & Coupled Deeltaak */}
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-2.5 flex-1 min-w-0">
                <p className="text-xs text-stone-600 max-w-2xl leading-relaxed">{activeModule.korteBeschrijving}</p>

                {/* Quick Level Adjusters */}
                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-stone-200 shadow-2xs max-w-full">
                    <label className="text-[10px] font-bold text-stone-500 uppercase shrink-0">Zelcom-niveau:</label>
                    <select
                      value={activeModule.zelcomNiveau || (activeModule.leerjaar === 1 ? "Laag" : activeModule.leerjaar === 4 ? "Hoog" : "Midden")}
                      onChange={(e) => updateModuleDetail(activeModule.id, { zelcomNiveau: e.target.value as ZelcomLevel })}
                      className="text-xs font-bold text-stone-800 bg-transparent border-none p-0 focus:ring-0 cursor-pointer min-w-0"
                    >
                      <option value="Laag">Laag (J1: Uitvoeren onder begeleiding)</option>
                      <option value="Midden">Midden (J2/J3: Zelfstandig ontwerpen/analyseren)</option>
                      <option value="Hoog">Hoog (J4: Sturen, regisseren & strategisch adviseren)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-stone-200 shadow-2xs max-w-full">
                    <label className="text-[10px] font-bold text-stone-500 uppercase shrink-0">Miller-niveau:</label>
                    <select
                      value={activeModule.millerNiveau || (activeModule.leerjaar === 1 ? "Knows How" : activeModule.leerjaar === 4 ? "Does" : "Shows How")}
                      onChange={(e) => updateModuleDetail(activeModule.id, { millerNiveau: e.target.value as MillerLevel })}
                      className="text-xs font-bold text-stone-800 bg-transparent border-none p-0 focus:ring-0 cursor-pointer min-w-0"
                    >
                      <option value="Knows">Knows (Weten / Kennisfeiten)</option>
                      <option value="Knows How">Knows How (Weten hoe / Toepassen & analyseren)</option>
                      <option value="Shows How">Shows How (Laten zien / Demonstreren in context)</option>
                      <option value="Does">Does (Doen / Authentiek beroepshandelen & borgen)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="w-full lg:w-80 shrink-0">
                {/* Linked Deeltaak badge or quick picker */}
                {coupledDeeltaak ? (
                  <div className="p-3 bg-white rounded-lg border border-stone-200 text-xs text-stone-700 shadow-2xs">
                    <div className="font-bold text-stone-900 flex items-center gap-1.5 mb-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Deeltaak: {coupledDeeltaak.code}</span>
                    </div>
                    <p className="line-clamp-1 text-stone-600">{coupledDeeltaak.titel}</p>
                    <div className="text-[10px] text-stone-500 mt-0.5">
                      {coupledDeeltaak.prestaties?.length || 0} prestaties op eindniveau
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900">
                    <div className="flex items-center gap-1 font-semibold mb-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Geen deeltaak gekoppeld</span>
                    </div>
                    <select
                      onChange={(e) => handleLinkDeeltaak(e.target.value)}
                      defaultValue=""
                      className="w-full bg-white text-[11px] p-1.5 rounded border border-amber-300 text-stone-800"
                    >
                      <option value="" disabled>
                        Koppel een deeltaak...
                      </option>
                      {allDeeltaken.map((dt) => (
                        <option key={dt.code} value={dt.code}>
                          {dt.code}: {dt.titel.substring(0, 30)}...
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Document Context & Ontwerprichtlijn Banner */}
            <div className="pt-3 border-t border-stone-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span>
                  <strong>Documentafstemming:</strong> BOKSA en Prestatie-indicatoren ontlenen vaktermen direct aan{" "}
                  <span className="font-semibold text-stone-900 underline decoration-stone-300">
                    {dossier.bronDocumentNaam || dossier.geuploadBestandNaam || "het upgeloade brondocument"}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-stone-500">
                <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span>
                  <strong>Ontwerprichtlijn:</strong> Jaar 1 ~ Zelcom Laag & Miller Knows How; Jaar 4 ~ Zelcom Hoog & Miller Does.
                </span>
              </div>
            </div>
          </div>

          {/* Section 1: Cursus BOKSA (Knowledge, Skills, Attitude) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <span>1. BOKSA Specificatie voor {activeModule.code}</span>
                <span className="text-xs font-normal text-stone-500">
                  (Body of Knowledge, Skills & Attitude)
                </span>
              </h3>
              <span className="text-xs text-stone-500">
                {(boksa.knowledge?.length || 0) +
                  (boksa.skills?.length || 0) +
                  (boksa.attitude?.length || 0)}{" "}
                componenten vastgelegd
              </span>
            </div>

            <div className="p-3 bg-stone-100/80 rounded-lg border border-stone-200 text-xs text-stone-700 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Afstemming op Zelcom & Brondocumenten:</strong> Voor deze cursus op{" "}
                <span className="font-semibold text-stone-900">
                  Zelcom {activeModule.zelcomNiveau || (activeModule.leerjaar === 1 ? "Laag" : activeModule.leerjaar === 4 ? "Hoog" : "Midden")}
                </span>{" "}
                (Miller: {activeModule.millerNiveau || (activeModule.leerjaar === 1 ? "Knows How" : activeModule.leerjaar === 4 ? "Does" : "Shows How")})
                zijn Kennis, Vaardigheden en Beroepshouding afgestemd op{" "}
                {activeModule.zelcomNiveau === "Laag" || (!activeModule.zelcomNiveau && activeModule.leerjaar === 1)
                  ? "fundamentele vakkennis, theorieën en gestructureerde uitvoering onder begeleiding"
                  : activeModule.zelcomNiveau === "Hoog" || (!activeModule.zelcomNiveau && activeModule.leerjaar === 4)
                  ? "strategische theorieën, regievoering en kwaliteitsborging op hbo-afstudeerniveau"
                  : "verdiepende analysekaders, methodieken en zelfstandig ontwerpen in authentieke contexten"}
                , direct ontleend aan{" "}
                <span className="font-medium text-stone-900 underline decoration-stone-300">
                  {dossier.bronDocumentNaam || dossier.geuploadBestandNaam || "het upgeloade brondocument"}
                </span>.
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Body of Knowledge */}
              <div className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                    <span>K: Knowledge (Kennis)</span>
                  </h4>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-bold font-mono">
                    {boksa.knowledge?.length || 0}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">
                  Concepten, theorieën, methoden en vakterminologie.
                </p>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {(boksa.knowledge || []).map((k, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded bg-stone-50 text-xs text-stone-700 flex items-center justify-between gap-2 border border-stone-100"
                    >
                      <span className="line-clamp-2">• {k}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBoksaItem("knowledge", idx)}
                        className="text-stone-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-1 pt-1">
                  <input
                    type="text"
                    placeholder="Voeg kennis toe..."
                    value={newKnowledge}
                    onChange={(e) => setNewKnowledge(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddBoksaItem("knowledge", newKnowledge)}
                    className="flex-1 text-xs p-2 rounded-lg border border-stone-300 focus:outline-none focus:ring-1 focus:ring-stone-900"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddBoksaItem("knowledge", newKnowledge)}
                    className="px-2.5 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Body of Skills */}
              <div className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-emerald-600" />
                    <span>S: Skills (Vaardigheden)</span>
                  </h4>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold font-mono">
                    {boksa.skills?.length || 0}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">
                  Praktische, analytische en methodische vaardigheden.
                </p>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {(boksa.skills || []).map((s, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded bg-stone-50 text-xs text-stone-700 flex items-center justify-between gap-2 border border-stone-100"
                    >
                      <span className="line-clamp-2">• {s}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBoksaItem("skills", idx)}
                        className="text-stone-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-1 pt-1">
                  <input
                    type="text"
                    placeholder="Voeg vaardigheid toe..."
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddBoksaItem("skills", newSkill)}
                    className="flex-1 text-xs p-2 rounded-lg border border-stone-300 focus:outline-none focus:ring-1 focus:ring-stone-900"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddBoksaItem("skills", newSkill)}
                    className="px-2.5 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Body of Attitude */}
              <div className="p-4 rounded-xl border border-stone-200 bg-white shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                    <span>A: Attitude (Beroepshouding)</span>
                  </h4>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-bold font-mono">
                    {boksa.attitude?.length || 0}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">
                  Professionele houding, ethiek en reflectie.
                </p>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {(boksa.attitude || []).map((a, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded bg-stone-50 text-xs text-stone-700 flex items-center justify-between gap-2 border border-stone-100"
                    >
                      <span className="line-clamp-2">• {a}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBoksaItem("attitude", idx)}
                        className="text-stone-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-1 pt-1">
                  <input
                    type="text"
                    placeholder="Voeg attitude toe..."
                    value={newAttitude}
                    onChange={(e) => setNewAttitude(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddBoksaItem("attitude", newAttitude)}
                    className="flex-1 text-xs p-2 rounded-lg border border-stone-300 focus:outline-none focus:ring-1 focus:ring-stone-900"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddBoksaItem("attitude", newAttitude)}
                    className="px-2.5 py-2 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Ontwerpeis: Minimaal 1 en maximaal 3 Prestatie-indicatoren per Prestatie */}
          <div className="space-y-4 pt-4 border-t border-stone-200">
            {/* Header with Ontwerpeis Callout */}
            <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-stone-900 text-white">
                      Ontwerpeis
                    </span>
                    <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                      <Target className="w-4 h-4 text-[#D91E0F] shrink-0" />
                      <span>Minimaal 1 en maximaal 3 Prestatie-indicatoren per Prestatie voor {activeModule.code}</span>
                    </h3>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed max-w-3xl">
                    Per prestatie van de gekoppelde deeltaak worden minimaal 1 en maximaal 3 <strong>op zichzelf staande prestatie-indicatoren zonder stappen, fasen of onderlinge volgordelijkheid</strong> geformuleerd,
                    afgestemd op de vakinhoud van <strong>{activeModule.titel}</strong> en het cursusniveau (
                    <strong>Zelcom {activeModule.zelcomNiveau || (activeModule.leerjaar === 1 ? "Laag" : activeModule.leerjaar === 4 ? "Hoog" : "Midden")}</strong> en{" "}
                    <strong>Miller {activeModule.millerNiveau || "Shows How"}</strong>).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateForActiveModule}
                    disabled={isGeneratingActive}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isGeneratingActive ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>Genereer 1-3 PI's per prestatie (AI)</span>
                  </button>
                  <button
                    id="btn-add-pi"
                    type="button"
                    onClick={() => handleOpenAddPI()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 shadow-2xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nieuwe PI</span>
                  </button>
                </div>
              </div>

              {/* Coverage calculation for coupled performances */}
              {allCoupledPrestaties.length > 0 ? (
                <div className="pt-2 border-t border-stone-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                    <span className="font-semibold text-stone-700 flex items-center gap-1.5">
                      <span>Dekkingsstatus gekoppelde prestaties:</span>
                      <span className="font-mono text-stone-900 font-bold">
                        {
                          allCoupledPrestaties.filter((p) => {
                            const count = getMatchedPIsForPrestatie(p, activeModule.leerprestaties).length;
                            return count >= 1 && count <= 3;
                          }).length
                        }{" "}
                        / {allCoupledPrestaties.length} prestaties gedekt (elk 1-3 indicatoren)
                      </span>
                    </span>
                    <span className="text-[11px] text-stone-500 font-medium">
                      Deeltaak:{" "}
                      {coupledDeeltakenList.map((d) => `${d.code} (${d.titel})`).join(", ") ||
                        coupledDeeltaakCode ||
                        "Geen"}
                    </span>
                  </div>

                  {/* Prestatie Status Cards with explicit PI linkage */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {allCoupledPrestaties.map((p) => {
                      const matchedPIs = getMatchedPIsForPrestatie(p, activeModule.leerprestaties);

                      const isOptimal = matchedPIs.length >= 1 && matchedPIs.length <= 3;
                      const isOver = matchedPIs.length > 3;

                      return (
                        <div
                          key={p.code}
                          className={`p-3 rounded-lg border text-xs transition ${
                            isOptimal
                              ? "bg-white border-emerald-300 shadow-2xs"
                              : isOver
                              ? "bg-rose-50/60 border-rose-300"
                              : "bg-amber-50/70 border-amber-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-stone-100 text-stone-800 text-[11px]">
                                  {p.code}
                                </span>
                                {isOptimal ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                    <Check className="w-3 h-3" /> Gedekt: {matchedPIs.length} {matchedPIs.length === 1 ? 'indicator' : 'indicatoren'}
                                  </span>
                                ) : isOver ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-200 text-rose-900">
                                    <AlertTriangle className="w-3 h-3" /> {matchedPIs.length} indicatoren (max 3)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900">
                                    <AlertTriangle className="w-3 h-3" /> 0 indicatoren (1-3 vereist)
                                  </span>
                                )}
                              </div>
                              <p className="text-stone-700 font-medium text-[11px] line-clamp-2">
                                {p.titel || p.omschrijving}
                              </p>
                              {p.toetscriterium && (
                                <p className="text-[10px] text-stone-500 line-clamp-1 italic">
                                  Criterium: {p.toetscriterium}
                                </p>
                              )}

                              {/* Gekoppelde Strategische Thema's van deze Prestatie */}
                              {(() => {
                                const pLinkedThemes = availableThemes.filter((st) =>
                                  (p.strategischeThemas || []).includes(st.code) ||
                                  (p.strategischeThemas || []).includes(st.id) ||
                                  (st.koppelingen?.prestaties || []).some(
                                    (c) => normalizeTaskCode(c) === normalizeTaskCode(p.code)
                                  ) ||
                                  (st.koppelingen?.eindprestaties || []).some(
                                    (c) => normalizeTaskCode(c) === normalizeTaskCode(p.code)
                                  )
                                );
                                if (pLinkedThemes.length === 0) return null;
                                return (
                                  <div className="flex flex-wrap items-center gap-1 pt-1">
                                    {pLinkedThemes.map((st) => (
                                      <span
                                        key={st.id}
                                        className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1"
                                        title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                        <span>{st.code}</span>
                                      </span>
                                    ))}
                                  </div>
                                );
                              })()}
                            </div>

                            <div className="shrink-0 flex items-center gap-1 pt-0.5">
                              {matchedPIs.length === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => handleGenerateForSinglePrestatie(p)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold bg-[#D91E0F] hover:bg-[#B91A10] text-white rounded shadow-2xs"
                                  title="Genereer automatisch indicatoren voor deze prestatie"
                                >
                                  <Sparkles className="w-3 h-3" /> Genereer PI's
                                </button>
                              ) : matchedPIs.length < 3 ? (
                                <button
                                  type="button"
                                  onClick={() => handleGenerateForSinglePrestatie(p)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-stone-700 hover:text-stone-900 hover:bg-stone-100 rounded border border-stone-200"
                                  title="Voeg nog een indicator toe aan deze prestatie (max 3)"
                                >
                                  <Plus className="w-3 h-3" /> + PI ({matchedPIs.length}/3)
                                </button>
                              ) : null}
                            </div>
                          </div>

                          {/* List of linked indicators for this performance */}
                          {matchedPIs.length > 0 && (
                            <div className="mt-2.5 pt-2 border-t border-stone-100 space-y-1.5">
                              {matchedPIs.map((mpi) => (
                                <div
                                  key={mpi.id || mpi.code}
                                  className="flex items-start justify-between gap-2 p-1.5 bg-stone-50/80 rounded border border-stone-150 text-[11px]"
                                >
                                  <div className="space-y-0.5 flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono font-bold text-stone-800">{mpi.code}</span>
                                      {mpi.bloomWerkwoord && (
                                        <span className="font-semibold text-stone-700">[{mpi.bloomWerkwoord}]</span>
                                      )}
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-stone-200 text-stone-700">
                                        Miller: {mpi.millerNiveau || "Shows How"}
                                      </span>

                                      {/* Gekoppelde ST aan deze indicator */}
                                      {(() => {
                                        const piThemes = mpi.strategischeThemas || p.strategischeThemas || [];
                                        const linked = availableThemes.filter((st) =>
                                          piThemes.includes(st.code) || piThemes.includes(st.id)
                                        );
                                        if (linked.length === 0) return null;
                                        return (
                                          <span className="flex items-center gap-1">
                                            {linked.map((st) => (
                                              <span
                                                key={st.id}
                                                className="text-[9px] font-bold px-1 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 inline-flex items-center gap-0.5"
                                                title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                                              >
                                                <span className="w-1 h-1 rounded-full bg-indigo-500"></span>
                                                <span>{st.code}</span>
                                              </span>
                                            ))}
                                          </span>
                                        );
                                      })()}
                                    </div>
                                    <p className="text-stone-600 line-clamp-2 leading-relaxed">
                                      {mpi.beschrijving || mpi.formulering}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditPI(mpi)}
                                      className="p-1 text-stone-500 hover:text-stone-900 hover:bg-stone-200 rounded"
                                      title="Bewerken"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemovePI(mpi.id)}
                                      className="p-1 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                                      title="Verwijderen"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : coupledDeeltaak ? (
                <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">Gekoppelde deeltaak {coupledDeeltaak.code} ({coupledDeeltaak.titel}) heeft nog geen prestaties.</p>
                    <p className="text-[11px] text-amber-700">Genereer representatieve prestaties voor deze deeltaak om 1 tot 3 indicatoren per prestatie te koppelen.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      generateDeeltaakPrestaties(coupledDeeltaak.id);
                      showNotice("success", `Prestaties voor deeltaak ${coupledDeeltaak.code} succesvol gegenereerd!`);
                    }}
                    className="shrink-0 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Genereer Prestaties voor {coupledDeeltaak.code}</span>
                  </button>
                </div>
              ) : (
                <div className="pt-2 border-t border-stone-200 text-xs text-stone-500">
                  <p>
                    Koppel hierboven een deeltaak aan deze cursus om de bijbehorende prestaties te laden
                    en prestatie-indicatoren (1 tot 3 per prestatie) te formuleren.
                  </p>
                </div>
              )}
            </div>

            {/* PI Form (Add or Edit) */}
            {isAddingPI && (
              <form
                id="form-pi-edit"
                onSubmit={handleSavePI}
                className="p-5 rounded-xl border-2 border-stone-900 bg-white shadow-md space-y-4 animate-fadeIn"
              >
                <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                  <h4 className="text-xs font-bold text-stone-900">
                    {editingPiId ? "Prestatie-indicator Bewerken" : "Nieuwe Prestatie-indicator Formuleren (1-3 per Prestatie)"}
                  </h4>
                  <span className="text-[11px] text-stone-500 font-mono">
                    {activeModule.code} • Zelcom: {activeModule.zelcomNiveau || (activeModule.leerjaar === 1 ? "Laag" : activeModule.leerjaar === 4 ? "Hoog" : "Midden")} • Miller: {piForm.millerNiveau}
                  </span>
                </div>

                {/* Prestatie Mapping Selector */}
                {allCoupledPrestaties.length > 0 && (
                  <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1.5">
                    <label className="block text-xs font-bold text-stone-900">
                      Koppel aan Prestatie op eindniveau (Ontwerpeis: 1 tot 3 PI's per prestatie)
                    </label>
                    <select
                      required
                      value={piForm.gekoppeldePrestatieCode || allCoupledPrestaties[0]?.code || ""}
                      onChange={(e) => {
                        const code = e.target.value;
                        const pres = allCoupledPrestaties.find((p) => p.code === code);
                        setPiForm({
                          ...piForm,
                          gekoppeldePrestatieCode: code,
                          gekoppeldePrestatieId: pres?.id || "",
                          prestatieReferentie: pres?.omschrijving || pres?.titel || "",
                          toetscriterium: pres?.toetscriterium
                            ? `Aansluitend op prestatie ${code}: ${pres.toetscriterium}`
                            : piForm.toetscriterium,
                        });
                      }}
                      className="w-full text-xs p-2 rounded-lg border border-stone-300 bg-white font-medium"
                    >
                      {allCoupledPrestaties.map((p) => (
                        <option key={p.code} value={p.code}>
                          Prestatie {p.code}: {p.titel || p.omschrijving}
                        </option>
                      ))}
                    </select>
                    {piForm.prestatieReferentie && (
                      <p className="text-[11px] text-stone-500 italic">
                        Referentie prestatie: "{piForm.prestatieReferentie}"
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Code</label>
                    <input
                      type="text"
                      required
                      value={piForm.code}
                      onChange={(e) => setPiForm({ ...piForm, code: e.target.value })}
                      className="w-full text-xs p-2 rounded-lg border border-stone-300 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Miller Niveau
                    </label>
                    <select
                      value={piForm.millerNiveau}
                      onChange={(e) => setPiForm({ ...piForm, millerNiveau: e.target.value as MillerLevel })}
                      className="w-full text-xs p-2 rounded-lg border border-stone-300 bg-white"
                    >
                      <option value="Knows">1. Knows (Kennen / Begrijpen)</option>
                      <option value="Knows How">2. Knows How (Toepassen / Analyseren)</option>
                      <option value="Shows How">3. Shows How (Demonstreren in simulatie)</option>
                      <option value="Does">4. Does (Handelen in praktijk)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Bloom Werkwoord
                    </label>
                    <input
                      type="text"
                      value={piForm.bloomWerkwoord}
                      onChange={(e) => setPiForm({ ...piForm, bloomWerkwoord: e.target.value })}
                      placeholder="bijv. Analyseren, Ontwerpen, Toepassen"
                      className="w-full text-xs p-2 rounded-lg border border-stone-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Geformuleerde Prestatie-indicator (Zonder stappen of onderlinge volgordelijkheid) *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={piForm.beschrijving}
                    onChange={(e) => setPiForm({ ...piForm, beschrijving: e.target.value })}
                    placeholder="De student [werkwoord] [inhoud uit BOKSA] conform [kwaliteitscriterium uit eindprestatie] (formuleer als losse kwaliteitsmaatstaf zonder stappen of volgordelijkheid)..."
                    className="w-full text-xs p-2.5 rounded-lg border border-stone-300 leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Toetsvorm / Instrument
                    </label>
                    <input
                      type="text"
                      value={piForm.toetsing}
                      onChange={(e) => setPiForm({ ...piForm, toetsing: e.target.value })}
                      placeholder="bijv. Beroepsproduct & Criteriumgericht interview"
                      className="w-full text-xs p-2 rounded-lg border border-stone-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Toetscriterium
                    </label>
                    <input
                      type="text"
                      value={piForm.toetscriterium}
                      onChange={(e) => setPiForm({ ...piForm, toetscriterium: e.target.value })}
                      placeholder="bijv. De analyse is methodisch onderbouwd conform HBO Bachelor standaarden"
                      className="w-full text-xs p-2 rounded-lg border border-stone-300"
                    />
                  </div>
                </div>

                {/* BOKSA alignment selectors */}
                <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-2">
                  <div className="text-[11px] font-bold text-stone-700">
                    Koppeling met Cursus BOKSA:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-stone-500 font-semibold block mb-0.5">
                        Kennis (Knowledge):
                      </span>
                      <input
                        type="text"
                        value={piForm.kennis}
                        onChange={(e) => setPiForm({ ...piForm, kennis: e.target.value })}
                        placeholder={boksa.knowledge[0] || "Vakkennis"}
                        className="w-full text-xs p-1.5 rounded border border-stone-300 bg-white"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 font-semibold block mb-0.5">
                        Vaardigheid (Skill):
                      </span>
                      <input
                        type="text"
                        value={piForm.vaardigheid}
                        onChange={(e) => setPiForm({ ...piForm, vaardigheid: e.target.value })}
                        placeholder={boksa.skills[0] || "Vaardigheid"}
                        className="w-full text-xs p-1.5 rounded border border-stone-300 bg-white"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 font-semibold block mb-0.5">
                        Houding (Attitude):
                      </span>
                      <input
                        type="text"
                        value={piForm.houding}
                        onChange={(e) => setPiForm({ ...piForm, houding: e.target.value })}
                        placeholder={boksa.attitude[0] || "Beroepshouding"}
                        className="w-full text-xs p-1.5 rounded border border-stone-300 bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Gekoppelde Strategische Thema's Selector */}
                {availableThemes.length > 0 && (
                  <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-stone-700">
                        Gekoppelde Strategische Thema's
                      </label>
                      <span className="text-[10px] text-stone-500 italic">
                        Selecteer welke thema's in deze prestatie-indicator worden geïntegreerd
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {availableThemes.map((st) => {
                        const isSelected = (piForm.strategischeThemas || []).includes(st.code);
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              const cur = piForm.strategischeThemas || [];
                              const updated = isSelected
                                ? cur.filter((c) => c !== st.code)
                                : [...cur, st.code];
                              setPiForm({ ...piForm, strategischeThemas: updated });
                            }}
                            className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition flex items-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? "bg-indigo-700 text-white border-indigo-700 font-bold shadow-2xs"
                                : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
                            }`}
                          >
                            <span className="font-mono">{st.code}</span>
                            <span className="truncate max-w-[160px]">{st.titel}</span>
                            {isSelected && <span className="font-bold">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingPI(false);
                      setEditingPiId(null);
                    }}
                    className="px-3 py-1.5 text-xs text-stone-600 hover:text-stone-900"
                  >
                    Annuleren
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-bold bg-stone-900 text-white rounded-lg hover:bg-stone-800"
                  >
                    {editingPiId ? "Bijwerken" : "Opslaan"}
                  </button>
                </div>
              </form>
            )}

            {/* PI List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-stone-800">
                  Geformuleerde Prestatie-indicatoren ({activeModule.leerprestaties?.length || 0})
                </h4>
                <span className="text-[11px] text-stone-500">
                  Zelcom {activeModule.zelcomNiveau || (activeModule.leerjaar === 1 ? "Laag" : activeModule.leerjaar === 4 ? "Hoog" : "Midden")} • Miller {activeModule.millerNiveau || "Shows How"}
                </span>
              </div>

              {(activeModule.leerprestaties || []).length === 0 ? (
                <div className="p-8 text-center rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 space-y-3">
                  <div className="w-10 h-10 rounded-full bg-stone-200 text-stone-500 flex items-center justify-center mx-auto">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-stone-800">
                      Nog geen prestatie-indicatoren geformuleerd voor {activeModule.code}
                    </h4>
                    <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
                      Voldoe direct aan de ontwerpeis door met één klik voor elke prestatie van de gekoppelde deeltaak
                      1 tot 3 prestatie-indicatoren te genereren conform het Zelcom- en Miller-niveau.
                    </p>
                  </div>
                  <div className="flex justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleGenerateForActiveModule}
                      disabled={isGeneratingActive}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white shadow-xs disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Genereer 1-3 indicatoren per prestatie (AI)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenAddPI()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Handmatig Toevoegen</span>
                    </button>
                  </div>
                </div>
              ) : (
                (activeModule.leerprestaties || []).map((pi, piIndex) => {
                  const text = pi.beschrijving || pi.formulering || "";
                  const miller = pi.millerNiveau || activeModule.millerNiveau || "Shows How";
                  const bloom = pi.bloomWerkwoord || "Toepassen";
                  const zelcom = activeModule.zelcomNiveau || (activeModule.leerjaar === 1 ? "Laag" : activeModule.leerjaar === 4 ? "Hoog" : "Midden");

                  const effectivePrestatieCode =
                    pi.gekoppeldePrestatieCode &&
                    pi.gekoppeldePrestatieCode !== "Algemeen" &&
                    !pi.gekoppeldePrestatieCode.toLowerCase().includes("algemeen")
                      ? pi.gekoppeldePrestatieCode
                      : allCoupledPrestaties[piIndex % Math.max(1, allCoupledPrestaties.length)]?.code ||
                        formatPrestatieCode(
                          parseDeeltaakNumbers(coupledDeeltaakCode || "DT1.1").ktNum,
                          parseDeeltaakNumbers(coupledDeeltaakCode || "DT1.1").dtNum,
                          1
                        );

                  return (
                    <div
                      key={pi.id}
                      className="p-4 rounded-xl border border-stone-200 bg-white space-y-2.5 text-xs hover:border-stone-300 transition shadow-2xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold font-mono px-2 py-0.5 rounded bg-stone-900 text-white text-[11px]">
                            {pi.code}
                          </span>
                          {/* Directe prestatiekoppeling (deeltaak blijkt hier automatisch uit; DT wordt niet meer getoond) */}
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200"
                            title={`Rechtstreeks gekoppeld aan prestatie ${effectivePrestatieCode}`}
                          >
                            <Target className="w-3 h-3 text-emerald-600" />
                            Prestatie: {effectivePrestatieCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
                              miller === "Knows"
                                ? "bg-amber-100 text-amber-900"
                                : miller === "Knows How"
                                ? "bg-blue-100 text-blue-900"
                                : miller === "Shows How"
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-purple-100 text-purple-900"
                            }`}
                          >
                            Miller: {miller}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-medium">
                            Zelcom: <strong>{zelcom}</strong>
                          </span>
                          <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-medium">
                            Bloom: <strong>{bloom}</strong>
                          </span>

                          {/* Gekoppelde ST aan deze PI */}
                          {(() => {
                            const piThemes = pi.strategischeThemas || [];
                            const targetPres = allCoupledPrestaties.find((p) => p.code === effectivePrestatieCode);
                            const effectiveThemes = piThemes.length > 0 ? piThemes : (targetPres?.strategischeThemas || activeModule.gekoppeldeStrategischeThemas || []);
                            const linkedThemes = availableThemes.filter((st) =>
                              effectiveThemes.includes(st.code) || effectiveThemes.includes(st.id)
                            );
                            if (linkedThemes.length === 0) return null;
                            return (
                              <span className="flex items-center gap-1">
                                {linkedThemes.map((st) => (
                                  <span
                                    key={st.id}
                                    className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 inline-flex items-center gap-1"
                                    title={`Strategisch Thema: ${st.code} - ${st.titel}`}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                    <span>{st.code}</span>
                                  </span>
                                ))}
                              </span>
                            );
                          })()}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditPI(pi)}
                            className="p-1 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-100"
                            title="Prestatie-indicator bewerken"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemovePI(pi.id)}
                            className="p-1 rounded text-stone-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Prestatie-indicator verwijderen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Main formulation */}
                      <p className="text-stone-800 text-xs font-medium leading-relaxed">
                        {text || "Geen beschrijving opgegeven."}
                      </p>

                      {/* Performance reference snippet */}
                      {pi.prestatieReferentie && (
                        <div className="p-2 rounded bg-stone-50 border border-stone-100 text-[11px] text-stone-600 flex items-start gap-1.5">
                          <Target className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold text-stone-700">Aansluitend op prestatie: </span>
                            <span>{pi.prestatieReferentie}</span>
                          </div>
                        </div>
                      )}

                      {/* BOKSA alignment chips */}
                      {pi.boksaAansluiting && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-stone-100 text-[11px]">
                          {pi.boksaAansluiting.kennis && (
                            <div className="truncate">
                              <span className="text-blue-700 font-semibold">Kennis: </span>
                              <span className="text-stone-700">{pi.boksaAansluiting.kennis}</span>
                            </div>
                          )}
                          {pi.boksaAansluiting.vaardigheid && (
                            <div className="truncate">
                              <span className="text-emerald-700 font-semibold">Vaardigheid: </span>
                              <span className="text-stone-700">{pi.boksaAansluiting.vaardigheid}</span>
                            </div>
                          )}
                          {pi.boksaAansluiting.houding && (
                            <div className="truncate">
                              <span className="text-amber-700 font-semibold">Houding: </span>
                              <span className="text-stone-700">{pi.boksaAansluiting.houding}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Criteria & Testing method */}
                      {(pi.toetscriterium || pi.toetsing) && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-stone-500">
                          {pi.toetscriterium && (
                            <div>
                              <strong className="text-stone-700">Toetscriterium: </strong>
                              <span>{pi.toetscriterium}</span>
                            </div>
                          )}
                          {pi.toetsing && (
                            <div>
                              <strong className="text-stone-700">Toetsing: </strong>
                              <span>{pi.toetsing}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. Verification Bar */}
      <div
        id="banner-step5-verification"
        className="p-6 rounded-xl border border-stone-200 bg-white shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h4 className="text-sm font-bold text-stone-900">
              Controleer Dekking van Cursus BOKSA & Prestatie-indicatoren
            </h4>
          </div>
          <p className="text-xs text-stone-500 mt-1 max-w-xl">
            Laat controleren of de BOKSA van de cursussen en de prestatie-indicatoren goed aansluiten op de
            prestaties op eindniveau en het opleidingsdocument. Pas na controle kun je door naar Stap 8.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="btn-open-prompts-stap-7"
            type="button"
            onClick={() => openPromptModalForStep(7)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-750 hover:bg-indigo-100 shadow-2xs transition-colors cursor-pointer"
            title="Bekijk de geteste AI-prompts voor BOKSA & Prestatie-indicatoren (Stap 7)"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Prompt Opties</span>
          </button>

          <button
            id="btn-check-boksa-coverage"
            type="button"
            onClick={onOpenCoverageModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 shadow-2xs transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Controleer Dekking Nu</span>
          </button>

          <button
            id="btn-step5-approve-and-next"
            type="button"
            onClick={() => {
              if (status?.isControlled) {
                approveStep(7);
              } else {
                onOpenCoverageModal();
              }
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-lg bg-stone-900 text-white hover:bg-stone-800 shadow-sm transition-colors"
          >
            <span>
              {status?.isApproved
                ? "Ga naar Stap 8: Cursusprogramma"
                : "Controleer & Goedkeuren voor Stap 8"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
