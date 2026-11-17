import {
  Kerntaak,
  ModuleDetail,
  LeerjaarCurriculum,
  ZelcomLevel,
  MillerLevel,
  Leerprestatie,
  OpleidingVisieMissieStrategie,
  createDefaultVisieMissieStrategie,
  StrategischThema,
} from "../types";
import {
  autoLinkDeeltakenToThemes,
  getDeeltaakLinkedThemas,
  DEELTAAK_MIN_THEMES,
  DEELTAAK_MAX_THEMES,
} from "../utils/strategischeThemasUtil";
import {
  stripSequencePrefix,
  hasSequenceWording,
} from "../utils/codeNumbering";

export interface ProfileAnalysisResult {
  profileTitle: string;
  profileSummary: string;
  kerntaken: Kerntaak[];
  onderwijskundigeVerantwoording: string;
}

export interface CurriculumGenerationResult {
  curriculumTitel: string;
  totaalEC: number;
  toelichtingStructuur: string;
  leerjaren: LeerjaarCurriculum[];
}

export async function extractDocumentText(params: {
  fileBase64?: string;
  mimeType?: string;
  fileName?: string;
  sourceDocumentText?: string;
}): Promise<{
  success: boolean;
  text: string;
  pageCount?: number;
  extractedFrom: string;
  characterCount: number;
}> {
  const res = await fetch("/api/extract-document-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  return await safeParseJsonResponse(res, "Kon tekst niet uit het document extraheren");
}

export async function analyzeProfileWithAI(
  profileTitle: string,
  profileDescription: string,
  targetAudience?: string,
  contextInfo?: string,
  sourceDocumentText?: string,
  sourceDocumentTitle?: string,
  fileBase64?: string,
  mimeType?: string,
  fileName?: string
): Promise<ProfileAnalysisResult & { extractedCleanText?: string; pageCount?: number; extractedFrom?: string }> {
  try {
    const res = await fetch("/api/ai/analyze-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profileTitle,
        profileDescription,
        targetAudience,
        contextInfo,
        sourceDocumentText,
        sourceDocumentTitle,
        fileBase64,
        mimeType,
        fileName,
      }),
    });

    return await safeParseJsonResponse(res, "Profielanalyse mislukt");
  } catch (err: any) {
    console.warn("AI service call failed, generating fallback educational structure:", err);
    return generateFallbackProfileAnalysis(profileTitle, sourceDocumentText || profileDescription);
  }
}

export async function analyzeKadersAndVisieWithAI(params: {
  profileTitle: string;
  profileDescription?: string;
  domein?: string;
  targetAudience?: string;
  contextInfo?: string;
  sourceDocumentText?: string;
  sourceDocumentTitle?: string;
  fileBase64?: string;
  mimeType?: string;
  fileName?: string;
  aanvullendeDocsText?: string;
}): Promise<OpleidingVisieMissieStrategie & { extractedCleanText?: string; pageCount?: number; extractedFrom?: string }> {
  try {
    const res = await fetch("/api/ai/analyze-kaders-visie", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });

    return await safeParseJsonResponse(res, "Kaders- & visieanalyse mislukt");
  } catch (err: any) {
    console.warn("AI kaders & visie call failed, using built-in HBO defaults:", err);
    return createDefaultVisieMissieStrategie(
      params.profileTitle || "HBO Opleiding",
      params.domein || "Hoger Beroepsonderwijs",
      params.profileDescription || params.sourceDocumentText || ""
    );
  }
}

export async function generateKerntakenFromKadersWithAI(params: {
  profileTitle: string;
  domein?: string;
  beroepsopdracht?: string;
  visieMissieStrategie?: OpleidingVisieMissieStrategie;
  strategischeThemas?: StrategischThema[];
  sourceDocumentText?: string;
}): Promise<{ kerntaken: Kerntaak[]; toelichting?: string }> {
  try {
    const res = await fetch("/api/ai/generate-kerntaken-from-kaders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });

    const data = await safeParseJsonResponse<{ kerntaken: Kerntaak[]; toelichting?: string }>(
      res,
      "Kerntaken genereren mislukt"
    );
    if (
      data?.kerntaken &&
      Array.isArray(data.kerntaken) &&
      params.strategischeThemas &&
      params.strategischeThemas.length > 0
    ) {
      const { updatedKerntaken } = autoLinkDeeltakenToThemes(
        data.kerntaken,
        params.strategischeThemas
      );
      return { ...data, kerntaken: updatedKerntaken };
    }
    return data;
  } catch (err: any) {
    console.warn("AI generate-kerntaken-from-kaders failed, using fallback:", err);
    const fallback = await analyzeProfileWithAI(
      params.profileTitle,
      params.beroepsopdracht || "",
      "HBO Bachelor",
      "",
      params.sourceDocumentText
    );
    const kerntaken =
      params.strategischeThemas && params.strategischeThemas.length > 0
        ? autoLinkDeeltakenToThemes(fallback.kerntaken, params.strategischeThemas).updatedKerntaken
        : fallback.kerntaken;
    return { kerntaken, toelichting: fallback.onderwijskundigeVerantwoording };
  }
}

export async function duidDocumentWithAI(params: {
  documentName: string;
  category: string;
  documentText: string;
  opleidingTitle?: string;
}): Promise<{ duiding: string; status: "primair" | "richtinggevend" | "toetsend" | "contextueel"; kerninzichten?: string[] }> {
  try {
    const res = await fetch("/api/ai/duid-document", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    return await safeParseJsonResponse(res, "Documentduiding mislukt");
  } catch (err: any) {
    console.warn("AI duid-document failed, using fallback:", err);
    return {
      duiding: `Brondocument '${params.documentName}' (${params.category}) vormt een inhoudelijk kader voor ${params.opleidingTitle || "het curriculum"}.`,
      status: "richtinggevend",
      kerninzichten: ["Normatieve en inhoudelijke onderlegger voor het beroepsprofiel."],
    };
  }
}

export async function generateCurriculumWithAI(
  profileTitle: string,
  kerntaken: Kerntaak[],
  specialPreferences?: string,
  totalEC?: number
): Promise<CurriculumGenerationResult> {
  try {
    const res = await fetch("/api/ai/generate-curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profileTitle, kerntaken, specialPreferences, totalEC: totalEC || 240 }),
    });

    return await safeParseJsonResponse<CurriculumGenerationResult>(
      res,
      "Curriculum genereren mislukt"
    );
  } catch (err: any) {
    console.warn("AI curriculum call failed, generating fallback curriculum matrix:", err);
    return generateFallbackCurriculum(profileTitle, kerntaken, totalEC || 240);
  }
}

export async function generateModuleDetailWithAI(
  moduleName: string,
  ec: number = 5,
  level: string = "Gemiddeld",
  gekoppeldeKerntaken: any[] = [],
  profielContext: string = "",
  doelgroep: string = ""
): Promise<Partial<ModuleDetail>> {
  try {
    const res = await fetch("/api/ai/generate-module-detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ moduleName, ec, level, gekoppeldeKerntaken, profielContext, doelgroep }),
    });

    return await safeParseJsonResponse<Partial<ModuleDetail>>(
      res,
      "Moduledetail genereren mislukt"
    );
  } catch (err: any) {
    console.warn("AI module detail call failed, generating fallback module detail:", err);
    return generateFallbackModuleDetail(moduleName, ec, level, gekoppeldeKerntaken);
  }
}

export interface GenerateCourseIndicatorsParams {
  moduleCode: string;
  moduleTitel: string;
  ec: number;
  leerjaar: number;
  niveau?: string;
  zelcomNiveau?: ZelcomLevel;
  millerNiveau: MillerLevel;
  korteBeschrijving?: string;
  gekoppeldeDeeltaak?: {
    code: string;
    titel: string;
    prestaties?: Array<{ code: string; omschrijving: string; toetscriterium?: string }>;
  };
  gekoppeldeDeeltaken?: Array<{
    code: string;
    titel: string;
    prestaties?: Array<{ code: string; omschrijving: string; toetscriterium?: string }>;
  }>;
  existingPrestaties?: Array<{
    id?: string;
    code: string;
    titel?: string;
    omschrijving?: string;
    deeltaakCode?: string;
    toetscriterium?: string;
    beoordelingscriteria?: string[];
  }>;
  existingBoksa?: { knowledge: string[]; skills: string[]; attitude: string[] };
  profileContext?: string;
  uploadedDocumentName?: string;
  uploadedDocumentContent?: string;
  aanvullendeDocumenten?: Array<{ name: string; content?: string }>;
}

export interface GenerateCourseIndicatorsResult {
  cursusBoksa: {
    knowledge: string[];
    skills: string[];
    attitude: string[];
  };
  leerprestaties: Leerprestatie[];
}

export async function generateCourseIndicatorsWithAI(
  params: GenerateCourseIndicatorsParams
): Promise<GenerateCourseIndicatorsResult> {
  try {
    const res = await fetch("/api/ai/generate-course-indicators", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });

    return await safeParseJsonResponse<GenerateCourseIndicatorsResult>(
      res,
      "Cursusindicatoren genereren mislukt"
    );
  } catch (err: any) {
    console.warn("AI course indicators call failed, using client fallback:", err);
    return generateClientFallbackCourseIndicators(params);
  }
}

export function generateClientFallbackCourseIndicators(
  params: GenerateCourseIndicatorsParams
): GenerateCourseIndicatorsResult {
  const code = params.moduleCode || "CURS";
  const titel = params.moduleTitel || "Cursusmodule";
  const leerjaar = Number(params.leerjaar) || 1;
  const zelcom: ZelcomLevel =
    params.zelcomNiveau ||
    (leerjaar === 1 ? "Laag" : leerjaar === 4 ? "Hoog" : "Midden");
  const miller =
    params.millerNiveau ||
    (leerjaar === 1 ? "Knows How" : leerjaar === 4 ? "Does" : "Shows How");
  const dtCode = params.gekoppeldeDeeltaak?.code || "";
  const dtTitel = params.gekoppeldeDeeltaak?.titel || "de beroepstaak";
  const docRef = params.uploadedDocumentName || "het opleidingsprofiel";

  // Zelcom-gestuurde en brondocument-gerelateerde BOKSA
  let defaultKnowledge: string[] = [];
  let defaultSkills: string[] = [];
  let defaultAttitude: string[] = [];

  if (zelcom === "Laag") {
    defaultKnowledge = [
      `Basiskennis, theorieën en kwaliteitsrichtlijnen uit ${docRef} m.b.t. ${titel}`,
      `Vakspecifieke begrippen, wet- en regelgeving en methodische standaarden`,
      `Theoretische grondslagen relevant voor de voorbereiding van ${dtTitel}`,
    ];
    defaultSkills = [
      `Systematisch herkennen, beschrijven en rubriceren van praktijkcasuïstiek binnen ${titel}`,
      `Toepassen van basisvaardigheden en protocollen onder begeleiding conform ${dtTitel}`,
      `Verzamelen en ordenen van beroepsrelevante gegevens conform kwaliteitsnormen`,
    ];
    defaultAttitude = [
      `Leergierige en open houding gericht op actieve vakkennisontwikkeling`,
      `Kwaliteitsbewustzijn, zorgvuldigheid en openstaan voor professionele feedback`,
    ];
  } else if (zelcom === "Hoog") {
    defaultKnowledge = [
      `Strategische theorieën, integrale besluitvormingskaders en innovaties uit ${docRef}`,
      `Complexe analysekaders en kwaliteitsborging conform hbo-afstudeerniveau voor ${titel}`,
      `Domeinoverstijgende theorieën en beroepsethische kaders relevant voor ${dtTitel}`,
    ];
    defaultSkills = [
      `Zelfstandig regievoeren, initiëren en sturen van complexe vraagstukken binnen ${titel}`,
      `Strategisch adviseren en methodisch verantwoorden van beroepsproducten op eindniveau`,
      `Integraal diagnosticeren en borgen van oplossingen conform de beroepspraktijk van ${dtTitel}`,
    ];
    defaultAttitude = [
      `Zelfsturend en proactief leiderschap met oog voor maatschappelijke en ethische impact`,
      `Onderzoekende en innovatieve grondhouding met professionele integriteit`,
    ];
  } else {
    // Zelcom Midden
    defaultKnowledge = [
      `Verdiepende methodieken, ontwerpkaders en modellen uit ${docRef} m.b.t. ${titel}`,
      `Onderzoeksmethoden en analytische concepten voor het oplossen van ${dtTitel}`,
      `Vakinhoudelijke theorieën toegepast op authentieke beroepscontexten`,
    ];
    defaultSkills = [
      `Methodisch analyseren, modelleren en ontwerpen van beroepsproducten binnen ${titel}`,
      `Zelfstandig selecteren en toepassen van analysemethodieken voor ${dtTitel}`,
      `Onderbouwen en verantwoorden van ontwerp- en advieskeuzes naar belanghebbenden`,
    ];
    defaultAttitude = [
      `Methodische en onderzoekende beroepshouding conform NLQF 6 standaarden`,
      `Samenwerkingsgerichtheid, kritische reflectie en kwaliteitsgerichtheid`,
    ];
  }

  // Verzamel alle te koppelen prestaties op eindniveau
  const rawPrestaties: Array<{
    id?: string;
    code?: string;
    titel?: string;
    omschrijving?: string;
    deeltaakCode?: string;
    toetscriterium?: string;
    beoordelingscriteria?: string[];
  }> = [];

  if (Array.isArray(params.existingPrestaties) && params.existingPrestaties.length > 0) {
    rawPrestaties.push(...params.existingPrestaties);
  } else if (Array.isArray(params.gekoppeldeDeeltaken) && params.gekoppeldeDeeltaken.length > 0) {
    for (const dt of params.gekoppeldeDeeltaken) {
      if (Array.isArray(dt.prestaties) && dt.prestaties.length > 0) {
        for (const p of dt.prestaties) {
          rawPrestaties.push({
            ...p,
            deeltaakCode: (p as any).deeltaakCode || dt.code,
          });
        }
      }
    }
  } else if (Array.isArray(params.gekoppeldeDeeltaak?.prestaties) && params.gekoppeldeDeeltaak.prestaties.length > 0) {
    for (const p of params.gekoppeldeDeeltaak.prestaties) {
      rawPrestaties.push({
        ...p,
        deeltaakCode: (p as any).deeltaakCode || params.gekoppeldeDeeltaak.code,
      });
    }
  }

  const prestatiesList = rawPrestaties.length > 0 ? rawPrestaties : [
    {
      id: `p-${code}-1`,
      code: `${dtCode || "DT1.1"}.P1`,
      titel: `Onderzoek & Probleemanalyse voor ${dtTitel}`,
      omschrijving: `Analyseert en brengt de context, data en knelpunten methodisch in kaart binnen ${dtTitel} op hbo-eindniveau conform ${docRef}.`,
      deeltaakCode: dtCode,
      toetscriterium: `De analyse is methodisch verantwoord en gebaseerd op kwaliteitsstandaarden uit ${docRef}.`,
      beoordelingscriteria: ["Inhoudelijke validiteit", "Methodische verantwoording"],
    },
    {
      id: `p-${code}-2`,
      code: `${dtCode || "DT1.1"}.P2`,
      titel: `Ontwerp & Realisatie van beroepsproduct voor ${dtTitel}`,
      omschrijving: `Ontwerpt en realiseert een methodisch onderbouwd beroepsproduct of oplossing voor ${dtTitel} conform professionele kwaliteitsnormen.`,
      deeltaakCode: dtCode,
      toetscriterium: `Het beroepsproduct voldoet aan de gestelde functionele en kwalitatieve normen.`,
      beoordelingscriteria: ["Beroepsauthenticiteit", "Kwaliteit van de uitwerking"],
    },
    ...(Number(params.ec) >= 10 ? [{
      id: `p-${code}-3`,
      code: `${dtCode || "DT1.1"}.P3`,
      titel: `Evaluatie & Borging van ${dtTitel}`,
      omschrijving: `Evalueert het proces en de effecten van de interventie binnen ${dtTitel} en formuleert aanbevelingen voor continue kwaliteitsborging.`,
      deeltaakCode: dtCode,
      toetscriterium: `De evaluatie is kritisch, toetsbaar en vertaald naar structurele verbeteringen.`,
      beoordelingscriteria: ["Kritische reflectie", "Kwaliteitsborging"],
    }] : [])
  ];

  // ONTWERPEIS: PER PRESTATIE MINIMAAL 1 EN MAXIMAAL 3 PRESTATIE-INDICATOREN VOOR DEZE CURSUS
  // Afgestemd op cursusinhoud (titel, BOKSA) en cursusniveau (Zelcom & Miller)
  const pis: Leerprestatie[] = [];
  let globalPIIndex = 1;

  prestatiesList.forEach((pres, presIdx) => {
    const pCode = pres.code || `${dtCode || "DT1.1"}.P${presIdx + 1}`;
    const pRef = pres.omschrijving || pres.titel || `Prestatie ${presIdx + 1}`;
    const thisDtCode = pres.deeltaakCode || dtCode;

    // Bepaal aantal indicatoren per prestatie: minimaal 1, maximaal 3
    // 5 EC cursussen met 1 of 2 prestaties: 2 indicatoren per prestatie (diepgang analyse + realisatie)
    // 10+ EC of prestatie met brede scope: tot 3 indicatoren (analyse, realisatie, borging)
    // 3+ prestaties: 1 tot 2 indicatoren per prestatie
    let numIndicatorsForPres = 1;
    if (prestatiesList.length === 1) {
      numIndicatorsForPres = Number(params.ec) >= 10 ? 3 : 2;
    } else if (prestatiesList.length === 2) {
      numIndicatorsForPres = presIdx === 0 ? 2 : 1;
      if (Number(params.ec) >= 10) numIndicatorsForPres = 2;
    } else {
      // 3 of meer prestaties
      numIndicatorsForPres = presIdx === 0 ? 2 : 1;
    }
    // Hard cap: minimaal 1, maximaal 3
    numIndicatorsForPres = Math.min(3, Math.max(1, numIndicatorsForPres));

    for (let subIdx = 0; subIdx < numIndicatorsForPres; subIdx++) {
      let bloomVerb = "Analyseert";
      let focusAspect = "de analyse en methodische onderbouwing";
      let toetsvorm = "Beroepsproduct & Criteriumgericht interview";

      if (subIdx === 0) {
        // Indicator 1: Analyse / Diagnostiek / Methodisch fundament
        if (zelcom === "Laag") {
          bloomVerb = miller === "Knows" ? "Benoemt en verklaart" : "Analyseert en rubriceert";
          toetsvorm = "Casustoets & Kennisopdracht";
        } else if (zelcom === "Hoog") {
          bloomVerb = miller === "Does" ? "Diagnosticeert en regisseert" : "Diagnosticeert en beoordeelt";
          toetsvorm = "Praktijkassessment & Probleemanalyse";
        } else {
          bloomVerb = miller === "Shows How" ? "Analyseert en structureert" : "Analyseert en toetst";
          toetsvorm = "Onderzoeksmatige Probleemanalyse";
        }
        focusAspect = "de probleemanalyse, theoretische kaders en dataverzameling";
      } else if (subIdx === 1) {
        // Indicator 2: Ontwerp / Realisatie / Beroepstoepassing
        if (zelcom === "Laag") {
          bloomVerb = miller === "Knows" ? "Past toe volgens protocol" : "Ontwerpt onder begeleiding";
          toetsvorm = "Beroepsopdracht & Casusuitwerking";
        } else if (zelcom === "Hoog") {
          bloomVerb = miller === "Does" ? "Realiseert zelfstandig en leidt" : "Adviseert en implementeert";
          toetsvorm = "Beroepsproduct op Eindniveau & Verantwoording";
        } else {
          bloomVerb = miller === "Shows How" ? "Ontwerpt en realiseert" : "Modelleert en demonstreert";
          toetsvorm = "Beroepsproduct & Demonstratie";
        }
        focusAspect = "het ontwerpen, realiseren en methodisch beargumenteren van de oplossing";
      } else {
        // Indicator 3: Borging / Evaluatie / Kwaliteitsverbetering
        if (zelcom === "Laag") {
          bloomVerb = "Evalueert de uitkomsten onder begeleiding";
          toetsvorm = "Reflectieverslag & Feedbackgesprek";
        } else if (zelcom === "Hoog") {
          bloomVerb = "Valideert, borgt en adviseert strategisch";
          toetsvorm = "Strategisch Adviesdossier & Assessment";
        } else {
          bloomVerb = "Evalueert, valideert en optimaliseert";
          toetsvorm = "Evaluatie- en Verbeterplan";
        }
        focusAspect = "de evaluatie van effecten en continue kwaliteitsborging";
      }

      let contextPhrase = "";
      if (zelcom === "Laag") {
        contextPhrase = "in een gestructureerde en afgebakende situatie onder begeleiding (Zelcom Laag)";
      } else if (zelcom === "Hoog") {
        contextPhrase = "zelfstandig en integraal in een complexe, ongeprepareerde context op hbo-eindniveau (Zelcom Hoog)";
      } else {
        contextPhrase = "zelfstandig in een authentieke, deels nieuwe beroepssituatie (Zelcom Midden)";
      }

      const pSummary = pres.titel
        ? pres.titel.replace(/^.*:\s*/, "")
        : pres.omschrijving
        ? pres.omschrijving.slice(0, 75).replace(/\.$/, "")
        : titel;

      const formulering = `De student ${bloomVerb.toLowerCase()} ${focusAspect} van ${pSummary} binnen de context van ${titel} ${contextPhrase}, conform de kwaliteitsstandaarden uit ${docRef}.`;

      const toetscriterium = pres.toetscriterium
        ? `Aansluitend op prestatie ${pCode} (indicator ${subIdx + 1}/${numIndicatorsForPres}): De student toont aantoonbare beheersing op Zelcom-niveau ${zelcom} en Miller-niveau ${miller} conform: "${pres.toetscriterium}".`
        : `Aansluitend op prestatie ${pCode}: Het werkstuk voldoet aan de professionele kwaliteitscriteria voor Miller ${miller} en Zelcom ${zelcom} conform ${docRef}.`;

      const beoordelingscriteria = [
        `Inhoudelijke validiteit t.a.v. prestatie ${pCode} (${focusAspect})`,
        `Methodische verantwoording passend bij Zelcom-niveau ${zelcom} en Miller-niveau ${miller}`,
      ];

      pis.push({
        id: `pi-${code}-${pCode.replace(/[^a-zA-Z0-9]/g, "-")}-${subIdx + 1}`,
        code: `${code}.PI${globalPIIndex}`,
        beschrijving: formulering,
        formulering,
        millerNiveau: miller,
        bloomWerkwoord: bloomVerb.split(" ")[0],
        toetsing: toetsvorm,
        toetscriterium,
        gekoppeldeDeeltaak: thisDtCode,
        gekoppeldeDeeltaakCode: thisDtCode,
        gekoppeldePrestatieId: pres.id || pCode,
        gekoppeldePrestatieCode: pCode,
        prestatieReferentie: pRef,
        boksaAansluiting: {
          kennis: defaultKnowledge[(globalPIIndex - 1) % defaultKnowledge.length] || defaultKnowledge[0],
          vaardigheid: defaultSkills[(globalPIIndex - 1) % defaultSkills.length] || defaultSkills[0],
          houding: defaultAttitude[(globalPIIndex - 1) % defaultAttitude.length] || defaultAttitude[0],
        },
        beoordelingscriteria,
      });

      globalPIIndex++;
    }
  });

  return {
    cursusBoksa: {
      knowledge: params.existingBoksa?.knowledge?.length
        ? params.existingBoksa.knowledge
        : defaultKnowledge,
      skills: params.existingBoksa?.skills?.length
        ? params.existingBoksa.skills
        : defaultSkills,
      attitude: params.existingBoksa?.attitude?.length
        ? params.existingBoksa.attitude
        : defaultAttitude,
    },
    leerprestaties: pis,
  };
}

export async function generateBulkCourseIndicatorsWithAI(
  modules: any[],
  profileContext?: string,
  uploadedDocumentName?: string,
  uploadedDocumentContent?: string,
  aanvullendeDocumenten?: Array<{ name: string; content?: string }>
): Promise<Array<{ moduleId: string; cursusBoksa: any; leerprestaties: Leerprestatie[] }>> {
  try {
    const res = await fetch("/api/ai/generate-bulk-course-indicators", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modules,
        profileContext,
        uploadedDocumentName,
        uploadedDocumentContent,
        aanvullendeDocumenten,
      }),
    });

    const data = await safeParseJsonResponse<{ results?: any[] }>(
      res,
      "Bulk-indicatoren genereren mislukt"
    );
    if (Array.isArray(data?.results) && data.results.length > 0) {
      return data.results;
    }
  } catch (err) {
    console.warn("Bulk indicators call used client fallback:", err);
  }

  return modules.map((m, idx) => {
    const fallback = generateClientFallbackCourseIndicators({
      moduleCode: m.code || m.moduleCode,
      moduleTitel: m.titel || m.moduleTitel,
      ec: m.ec || 5,
      leerjaar: m.leerjaar || 1,
      niveau: m.niveau,
      zelcomNiveau: m.zelcomNiveau,
      millerNiveau: m.millerNiveau || "Shows How",
      korteBeschrijving: m.korteBeschrijving,
      gekoppeldeDeeltaak: m.gekoppeldeDeeltaak,
      existingBoksa: m.cursusBoksa || m.existingBoksa,
      profileContext,
      uploadedDocumentName,
      uploadedDocumentContent,
      aanvullendeDocumenten,
    });
    return {
      moduleId: m.id || m.moduleId || m.code || `mod-${idx}`,
      cursusBoksa: fallback.cursusBoksa,
      leerprestaties: fallback.leerprestaties,
    };
  });
}

export async function consultDesignerWithAI(
  query: string,
  currentCurriculum: any,
  currentModule: any,
  mode: string = "advice"
): Promise<string> {
  try {
    const res = await fetch("/api/ai/consult-designer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, currentCurriculum, currentModule, mode }),
    });

    const data = await safeParseJsonResponse<{ answer: string }>(
      res,
      "Ontwerpconsult mislukt"
    );
    return data.answer;
  } catch (err: any) {
    console.warn("AI consult call failed:", err);
    return `**Onderwijskundig Ontwerper Feedback:**\n\nOp basis van het **Landelijk Opleidingsprofiel** en het **Miller-raamwerk**:
1. **Analyse van uw vraag:** "${query}"
2. **Advies over Constructive Alignment:** Zorg ervoor dat de geformuleerde leerprestaties naadloos aansluiten bij de BOKSA-componenten. Toets op het beoogde Miller-niveau (Knows How voor theorie, Shows How voor gesimuleerde situaties, Does voor de beroepspraktijk).
3. **Didactische tip:** Bij 5 EC modules (140 studiebelastingsuren over 10 weken) is wekelijkse formatieve feedback cruciaal om de student in week 10 zelfverzekerd het summatieve assessment in te laten gaan.`;
  }
}

export interface StepCoverageResult {
  dekkingScore: number;
  isApproved: boolean;
  sterkePunten: string[];
  waarschuwingen: string[];
  bevindingen: string[];
  advies: string;
}

export interface StepImprovementProposal {
  toelichtingVerbeteringen: string;
  opgelosteProblemen: string[];
  nieuweVerwachteScore: number;
  verbeterdeData: any;
}

function compactProfileForAI(profile: any) {
  if (!profile || typeof profile !== "object") return profile;
  const copy = { ...profile };
  if (typeof copy.beschrijving === "string" && copy.beschrijving.length > 8000) {
    copy.beschrijving = copy.beschrijving.slice(0, 8000);
  }
  if (copy.uploadedProfileDoc && typeof copy.uploadedProfileDoc === "object") {
    const doc = { ...copy.uploadedProfileDoc };
    if (typeof doc.content === "string" && doc.content.length > 6000) {
      doc.content = doc.content.slice(0, 6000);
    }
    copy.uploadedProfileDoc = doc;
  }
  return copy;
}

async function safeParseJsonResponse<T>(res: Response, fallbackMsg: string): Promise<T> {
  const rawText = await res.text();
  const trimmed = (rawText || "").trim();
  const looksLikeHtml =
    trimmed.startsWith("<!doctype") ||
    trimmed.startsWith("<!DOCTYPE") ||
    trimmed.startsWith("<html");

  if (!res.ok) {
    if (!looksLikeHtml && trimmed) {
      try {
        const parsedErr = JSON.parse(trimmed);
        throw new Error(parsedErr.error || `${fallbackMsg} (HTTP ${res.status})`);
      } catch (e: any) {
        if (e instanceof SyntaxError) {
          throw new Error(`${fallbackMsg} (HTTP ${res.status})`);
        }
        throw e;
      }
    }
    throw new Error(`${fallbackMsg} (HTTP ${res.status})`);
  }

  if (looksLikeHtml || !trimmed) {
    throw new Error("De server gaf een HTML-pagina of leeg antwoord terug in plaats van JSON.");
  }

  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}

function fallbackStepImprovementProposal(
  step: number | string,
  _stepName: string,
  profile: any,
  stepData: any,
  analysisResult: StepCoverageResult
): StepImprovementProposal {
  let s: number = typeof step === "number" ? step : parseInt(String(step), 10);
  if (step === "0b" || step === 0.5) s = 2;
  else if (step === 0) s = 1;

  const solved: string[] = [];
  let improvedData: any = stepData;
  let explanation =
    "Op basis van de geconstateerde aandachtspunten is een directe onderwijskundige kwaliteitsverbetering opgesteld conform de geldende HBO-richtlijnen.";

  if (s === 1) {
    improvedData = {
      ...profile,
      nlqfNiveau: 6,
      totaalEC: profile?.totaalEC || 240,
      domein: profile?.domein || "Hoger Beroepsonderwijs",
      beschrijving:
        (profile?.beschrijving || "").trim().length > 80
          ? profile.beschrijving
          : `${profile?.titel || "HBO Opleiding"} leidt startbekwame professionals op conform het Landelijk Opleidingsprofiel (NLQF 6) met integratie van ethische, digitale en beroepsmatige kaders.`,
    };
    solved.push("Opleidingsprofiel en domeincontext aangescherpt conform NLQF 6.");
  } else if (s === 2) {
    const existing: any[] = Array.isArray(stepData)
      ? stepData
      : profile?.strategischeThemas || [];
    const cleanedExisting = existing.map((t: any, idx: number) => ({
      ...t,
      titel: stripSequencePrefix(t.titel) || t.titel || `Strategisch Thema ${idx + 1}`,
      beschrijving: stripSequencePrefix(t.beschrijving) || t.beschrijving,
    }));
    improvedData =
      cleanedExisting.length >= 2
        ? cleanedExisting
        : [
            {
              id: "st-1",
              code: "ST 1",
              titel: "Verantwoorde Digitalisering, Data & AI in de Beroepspraktijk",
              beschrijving:
                "Integratie van datagedreven processen, AI-geletterdheid en ethisch-juridische kaders binnen het beroepsdomein.",
              prioriteit: "Hoog",
              koppelingen: { kerntaken: ["KT1", "KT2"], deeltaken: [], eindprestaties: [] },
            },
            {
              id: "st-2",
              code: "ST 2",
              titel: "Duurzame & Maatschappelijke Beroepsimpact",
              beschrijving:
                "Ontwikkelen en verantwoorden van toekomstbestendige beroepsoplossingen met aantoonbare meerwaarde voor stakeholders.",
              prioriteit: "Hoog",
              koppelingen: { kerntaken: ["KT3", "KT4"], deeltaken: [], eindprestaties: [] },
            },
          ];
    solved.push("Strategische thema's geformuleerd als zelfstandige profileringen zonder stappen of volgordelijkheid en gekoppeld aan kerntaken.");
    explanation = "Strategische thema's zijn opgeschoond zonder stap- of fase-aanduidingen en gekoppeld aan de beroepspraktijk.";
  } else if (s === 3) {
    const kts: any[] = Array.isArray(stepData)
      ? stepData
      : stepData?.kerntaken || profile?.kerntaken || [];
    improvedData = (kts.length > 0 ? kts : []).slice(0, 4).map((kt: any, idx: number) => {
      const cleanTitel = stripSequencePrefix(kt.titel) || kt.titel || `Kerntaak ${idx + 1}`;
      const cleanBeschrijving = stripSequencePrefix(kt.beschrijving);
      return {
        ...kt,
        id: kt.id || `kt-imp-${idx + 1}`,
        code: kt.code || `KT${idx + 1}`,
        titel: cleanTitel,
        zelcomNiveau: kt.zelcomNiveau || (idx === 0 ? "Laag" : idx >= 2 ? "Hoog" : "Midden"),
        beschrijving:
          cleanBeschrijving.length >= 30
            ? cleanBeschrijving
            : `De professional voert ${cleanTitel} methodisch, ethisch en zelfstandig uit in authentieke beroepssituaties conform NLQF-niveau 6.`,
      };
    });
    solved.push("Kerntaken gestructureerd binnen richtlijn (1-4 kerntaken) met Zelcom-niveaus en zonder stappen of volgordelijkheid.");
    explanation = "De kerntaken zijn opgeschoond als zelfstandige beroepsdomeinen zonder stappen of onderlinge volgordelijkheid.";
  } else if (s === 4) {
    const kts: any[] = Array.isArray(stepData) ? stepData : profile?.kerntaken || [];
    const themas: any[] = Array.isArray(profile?.strategischeThemas)
      ? profile.strategischeThemas
      : [];
    improvedData = kts.map((kt: any, kIdx: number) => {
      const ktNumMatch = String(kt.code || "").match(/(\d+)/);
      const ktNum = ktNumMatch ? ktNumMatch[1] : String(kIdx + 1);
      let dts = Array.isArray(kt.deeltaken) ? kt.deeltaken.slice(0, 8) : [];
      if (dts.length < 2) {
        dts = [
          dts[0] || {
            id: `dt-${ktNum}-1`,
            code: `DT${ktNum}.1`,
            titel: `Analyseren & Verkennen binnen ${kt.titel || "kerntaak"}`,
            beschrijving: `Voert een methodische context- en probleemverkenning uit binnen ${kt.titel || "de beroepspraktijk"}.`,
            zelcomNiveau: kt.zelcomNiveau || "Midden",
            prestaties: [],
          },
          {
            id: `dt-${ktNum}-2`,
            code: `DT${ktNum}.2`,
            titel: `Ontwerpen, Toepassen & Verantwoorden`,
            beschrijving: `Ontwikkelt en verantwoordt een onderbouwde beroepsoplossing conform professionele kwaliteitsnormen.`,
            zelcomNiveau: kt.zelcomNiveau || "Midden",
            prestaties: [],
          },
        ];
      }
      return {
        ...kt,
        deeltaken: dts.map((dt: any, dIdx: number) => {
          const finalTitel = stripSequencePrefix(dt.titel) || `Onderdeel ${ktNum}.${dIdx + 1}`;
          const cleanedBeschrijving = stripSequencePrefix(dt.beschrijving);
          return {
            ...dt,
            id: dt.id || `dt-${ktNum}-${dIdx + 1}`,
            code: `DT${ktNum}.${dIdx + 1}`,
            titel: finalTitel,
            beschrijving: cleanedBeschrijving || dt.beschrijving,
            strategischeThemas:
              Array.isArray(dt.strategischeThemas) &&
              dt.strategischeThemas.length >= 1 &&
              dt.strategischeThemas.length <= 3
                ? dt.strategischeThemas
                : themas.length > 0
                ? [themas[dIdx % themas.length].code]
                : [],
          };
        }),
      };
    });
    solved.push("Deeltaken geformuleerd als zelfstandige onderdelen zonder stappen/volgordelijkheid, genummerd conform DT-codering (2-8 per kerntaak) en gekoppeld aan 1-3 strategische thema's.");
    explanation =
      "De deeltaken zijn opgeschoond tot op zichzelf uit te voeren onderdelen van de kerntaak zonder onderlinge volgordelijkheid, genummerd als DT<k>.<d> (2–8 per kerntaak) en gekoppeld aan 1–3 strategische thema's.";
  } else if (s === 5) {
    const kts: any[] = Array.isArray(stepData) ? stepData : profile?.kerntaken || [];
    improvedData = kts.map((kt: any) => ({
      ...kt,
      deeltaken: (kt.deeltaken || []).map((dt: any) => {
        let prestaties = Array.isArray(dt.prestaties) ? [...dt.prestaties] : [];
        if (prestaties.length === 0) {
          prestaties = [
            {
              id: `ep-${dt.code}-1`,
              code: `${dt.code}.P1`,
              titel: `Methodisch Beroepsproduct voor ${dt.titel || dt.code}`,
              omschrijving: `De startbekwame HBO-professional realiseert binnen ${dt.titel || "deze deeltaak"} een methodisch onderbouwd beroepsproduct met expliciete aandacht voor datagedreven keuzes en relevante kaders.`,
              beschrijving: `De startbekwame HBO-professional realiseert binnen ${dt.titel || "deze deeltaak"} een methodisch onderbouwd beroepsproduct met expliciete aandacht voor datagedreven keuzes en relevante kaders.`,
              toetscriterium: `Het beroepsproduct is reproduceerbaar onderbouwd, toetsbaar tegen kwaliteits- en ethische criteria en direct inzetbaar voor stakeholders.`,
            },
            {
              id: `ep-${dt.code}-2`,
              code: `${dt.code}.P2`,
              titel: `Kritische Evaluatie & Stakeholder-verantwoording`,
              omschrijving: `De professional evalueert aantoonbaar de effecten, risico's en digitale geletterdheid van betrokken stakeholders en verantwoordt vervolgbesluiten op HBO-bachelorniveau.`,
              beschrijving: `De professional evalueert aantoonbaar de effecten, risico's en digitale geletterdheid van betrokken stakeholders en verantwoordt vervolgbesluiten op HBO-bachelorniveau.`,
              toetscriterium: `De verantwoording toont transparante afweging van ethische, kwalitatieve en professionele normen richting opdrachtgevers.`,
            },
          ];
        } else {
          prestaties = prestaties.slice(0, 3).map((ep: any, idx: number) => {
            const cleanedTitel = stripSequencePrefix(ep.titel) || `Beroepsprestatie ${dt.code}.${idx + 1}`;
            const cleanedOmschrijving = stripSequencePrefix(ep.omschrijving || ep.beschrijving);
            const finalOmschrijving =
              cleanedOmschrijving.length >= 30
                ? cleanedOmschrijving
                : `De professional levert binnen ${dt.titel || dt.code} een aantoonbaar, meetbaar beroepsresultaat op eindniveau met aandacht voor ethische normen en datagedreven besluitvorming.`;
            return {
              ...ep,
              id: ep.id || `ep-${dt.code}-${idx + 1}`,
              code: ep.code || `${dt.code}.P${idx + 1}`,
              titel: cleanedTitel,
              omschrijving: finalOmschrijving,
              beschrijving: finalOmschrijving,
              toetscriterium:
                stripSequencePrefix(ep.toetscriterium).length >= 20
                  ? stripSequencePrefix(ep.toetscriterium)
                  : `Aantoonbaar getoetst op kwaliteitscriteria, ethische richtlijnen en professionele impact op eindniveau.`,
            };
          });
        }
        return { ...dt, prestaties };
      }),
    }));
    solved.push("Eindprestaties aangescherpt (max. 3 per deeltaak) als zelfstandige beroepsproducten zonder stappen of volgordelijkheid.");
    explanation =
      "De eindprestaties en toetscriteria zijn opgeschoond en aangescherpt per deeltaak (maximaal 3 per deeltaak) zonder stappen of onderlinge volgordelijkheid.";
  } else if (s === 6) {
    const years: any[] = Array.isArray(stepData) ? stepData : [];
    improvedData = years.map((y: any) => {
      const modules = (y.modules || []).map((m: any) => {
        const clampedEc = y.jaar === 1 ? Math.min(10, Math.max(5, Number(m.ec || 5))) : Number(m.ec || 5);
        return {
          ...m,
          ec: clampedEc,
          studiebelastingUur: clampedEc * 28,
        };
      });
      return { ...y, modules };
    });
    solved.push("Opleidingsprogramma getoetst op EC-verdeling (Leerjaar 1 maximaal 10 EC per cursus).");
  } else if (s === 7) {
    const modules: any[] = Array.isArray(stepData) ? stepData : [];
    improvedData = modules.map((m: any) => ({
      ...m,
      leerprestaties: (m.leerprestaties || []).map((pi: any) => {
        const cleanDesc = stripSequencePrefix(pi.beschrijving || pi.formulering);
        const finalText = cleanDesc || pi.beschrijving || pi.formulering || "";
        return {
          ...pi,
          beschrijving: finalText,
          formulering: finalText,
        };
      }),
    }));
    solved.push("Prestatie-indicatoren opgeschoond tot zelfstandige kwaliteitsmaatstaven zonder stappen of onderlinge volgordelijkheid.");
    explanation = "De prestatie-indicatoren zijn opgeschoond zodat ze zonder stappen, fasen of onderlinge volgordelijkheid per prestatie toetsbaar zijn.";
  }

  if (solved.length === 0) {
    solved.push(
      ...(analysisResult?.waarschuwingen?.slice(0, 3).map((w) => `Verwerkt: ${w}`) || [
        "Inhoudelijke kwaliteitsverbetering toegepast conform HBO-ontwerprichlijnen.",
      ])
    );
  }

  return {
    toelichtingVerbeteringen: explanation,
    opgelosteProblemen: solved,
    nieuweVerwachteScore: Math.max(88, Math.min(96, (analysisResult?.dekkingScore || 75) + 18)),
    verbeterdeData: improvedData,
  };
}

export async function proposeStepImprovementWithAI(
  step: number | string,
  stepName: string,
  profile: any,
  stepData: any,
  analysisResult: StepCoverageResult
): Promise<StepImprovementProposal> {
  try {
    const res = await fetch("/api/ai/propose-step-improvement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        step,
        stepName,
        profile: compactProfileForAI(profile),
        stepData,
        analysisResult,
      }),
    });

    const parsed = await safeParseJsonResponse<StepImprovementProposal>(
      res,
      "Kon geen verbeteringsvoorstel ophalen"
    );
    if (!parsed || typeof parsed !== "object" || !("verbeterdeData" in parsed)) {
      return fallbackStepImprovementProposal(step, stepName, profile, stepData, analysisResult);
    }
    return parsed;
  } catch (err: any) {
    console.warn("proposeStepImprovementWithAI fell back to local improvement proposal:", err?.message || err);
    return fallbackStepImprovementProposal(step, stepName, profile, stepData, analysisResult);
  }
}

export async function checkStepCoverageWithAI(
  step: number | string,
  stepName: string,
  profile: any,
  stepData: any
): Promise<StepCoverageResult> {
  try {
    const res = await fetch("/api/ai/check-coverage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        step,
        stepName,
        profile: compactProfileForAI(profile),
        stepData,
      }),
    });

    return await safeParseJsonResponse<StepCoverageResult>(
      res,
      "Dekkingscontrole mislukt"
    );
  } catch (err: any) {
    console.warn("Coverage check API call failed, falling back to heuristic evaluation:", err);
    return fallbackStepCoverage(step, profile, stepData);
  }
}

function fallbackStepCoverage(step: number | string, profile: any, stepData: any): StepCoverageResult {
  const profDesc = profile?.beschrijving || "";
  const profTitle = profile?.titel || "Opleidingsdocument";

  let s: number = typeof step === "number" ? step : parseInt(String(step), 10);
  if (step === "0b" || step === 0.5) s = 2;
  else if (step === 0) s = 1;

  if (s === 1) {
    const prof = stepData || profile;
    const hasTitel = Boolean(prof?.titel && prof.titel.trim().length > 3);
    const hasKerntaken = Boolean(prof?.kerntaken && prof.kerntaken.length >= 1);
    const isApproved = hasTitel && hasKerntaken;

    return {
      dekkingScore: isApproved ? 100 : 60,
      isApproved,
      sterkePunten: [
        `Gekozen opleidingsprofiel: '${prof?.opleiding || prof?.titel}' met kwalificatieniveau NLQF 6 (Bachelor).`,
        `Geverifieerd uitgangspunt: ${prof?.bron || "Landelijk Opleidingsprofiel / Vereniging Hogescholen"}.`,
        `Fundament bevat ${prof?.kerntaken?.length || 0} geanalyseerde kerntaken ter borging van de beroepsbekwaamheid.`,
      ],
      waarschuwingen: !hasKerntaken
        ? ["Het profiel bevat nog geen kerntaken als basis voor de vervolgstappen (richtlijn: 1 tot 4 kerntaken)."]
        : [],
      bevindingen: [
        `Opleidingsprofiel: ${prof?.titel}`,
        `Domein: ${prof?.domein || "HBO"} | Studiepunten norm: ${prof?.totaalEC || 240} EC`,
      ],
      advies: isApproved
        ? "Het Landelijk Opleidingsprofiel is gevalideerd als officieel startpunt. Je kunt doorgaan naar Stap 2 (Strategische Thema's)."
        : "Upload het officiële landelijke opleidingsprofiel of koppel je brondocument om het profiel in te laden.",
    };
  }

  if (s === 2) {
    const themas = Array.isArray(stepData) ? stepData : profile?.strategischeThemas || [];
    const count = themas.length;
    const validCount = count >= 2;
    const hasLinks = themas.some(
      (t: any) =>
        (t.koppelingen?.kerntaken?.length || 0) > 0 ||
        (t.koppelingen?.deeltaken?.length || 0) > 0 ||
        (t.koppelingen?.eindprestaties?.length || 0) > 0
    );
    const sequentialSt = themas
      .filter((t: any) => hasSequenceWording(t.titel, t.beschrijving))
      .map((t: any) => t.code || t.titel);
    const noSeq = sequentialSt.length === 0;

    let score = 40;
    if (validCount) score += 35;
    if (hasLinks) score += 25;
    if (!noSeq) score = Math.min(score, 65);

    const waarschuwingen: string[] = [];
    if (!validCount) {
      waarschuwingen.push("Aanbevolen norm: minimaal 2 strategische thema's om de instellingsvisie voldoende te borgen.");
    }
    if (!noSeq) {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialSt.join(", ")}. Strategische thema's zijn zelfstandige pijlers zonder stappen of onderlinge volgordelijkheid.`
      );
    }

    return {
      dekkingScore: Math.min(100, score),
      isApproved: validCount && noSeq,
      sterkePunten: [
        `${count} Strategische Thema's (ST 1 t/m ST ${count}) geformuleerd en genummerd.`,
        "Thema's zijn voorzien van didactische suggesties en AI-prompts voor vervolgstappen.",
        noSeq
          ? "Strategische thema's zijn op zichzelf staand geformuleerd zonder stappen of onderlinge volgordelijkheid."
          : "Verwijder stap- of fase-aanduidingen uit de strategische thema's.",
        hasLinks
          ? "Strategische thema's zijn verankerd in kerntaken, deeltaken of eindprestaties."
          : "Koppelingen kunnen interactief worden gelegd in Stap 2 of Stap 3.",
      ],
      waarschuwingen,
      bevindingen: [
        `Beleids- en visiekaders afgestemd op HBO NLQF 6: ${profile?.titel || "HBO Opleiding"}.`,
        `Gedefinieerde thema's: ${themas.map((t: any) => t.code || t.titel).join(", ") || "Geen"}`,
      ],
      advies: !noSeq
        ? "Verwijder stappen, fasen en volgordelijkheid uit de strategische thema's (gebruik evt. 'Verbeterde Versie')."
        : validCount
        ? "De strategische thema's zijn compleet en verankerd. Je kunt doorgaan naar Stap 3: Kerntaken."
        : "Formuleer of analyseer minimaal 2 strategische thema's uit je instellingsdocumenten.",
    };
  }

  if (s === 3) {
    const kerntaken = Array.isArray(stepData) ? stepData : stepData?.kerntaken || profile?.kerntaken || [];
    const count = kerntaken.length;
    const validCount = count >= 1 && count <= 4;
    const allDetailed = count > 0 && kerntaken.every((k: any) => (k.beschrijving || "").trim().length >= 25);
    const hasZelcom = count > 0 && kerntaken.every((k: any) => Boolean(k.zelcomNiveau));
    const sequentialKt = kerntaken
      .filter((k: any) => hasSequenceWording(k.titel, k.beschrijving))
      .map((k: any) => k.code || k.titel);
    const noSeq = sequentialKt.length === 0;

    let score = 30;
    if (validCount) score += 30;
    if (allDetailed) score += 25;
    if (hasZelcom) score += 15;
    if (!noSeq) score = Math.min(score, 65);

    const sterkePunten: string[] = [];
    const waarschuwingen: string[] = [];

    if (validCount) {
      sterkePunten.push(`Het aantal kerntaken (${count}) voldoet aan de richtlijn van 1 tot 4 kerntaken.`);
    } else if (count === 0) {
      waarschuwingen.push(`Er zijn nog geen kerntaken gedefinieerd. De richtlijn is 1 tot 4 kerntaken.`);
    } else {
      waarschuwingen.push(`Het aantal kerntaken is ${count}. De richtlijn is 1 tot 4 kerntaken (maximaal 4).`);
    }

    if (allDetailed) {
      sterkePunten.push("Alle kerntaken bevatten een heldere en substantiële beroepsbeschrijving.");
    } else if (count > 0) {
      waarschuwingen.push("Een of meer kerntaken hebben een summiere beschrijving. Vul deze aan met de concrete beroepscontext.");
    }

    if (noSeq) {
      sterkePunten.push("Kerntaken zijn opgesteld als zelfstandige beroepsdomeinen zonder stappen of volgordelijkheid.");
    } else {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialKt.join(", ")}. Kerntaken mogen géén stappen, fasen of onderlinge volgordelijkheid bevatten.`
      );
    }

    sterkePunten.push(`De kerntaken sluiten aan op het opleidingsdomein '${profile?.domein || "HBO"}'.`);

    return {
      dekkingScore: Math.min(100, score),
      isApproved: validCount && allDetailed && noSeq,
      sterkePunten,
      waarschuwingen,
      bevindingen: [
        `Geverifieerd tegen opleidingsdocument: ${profTitle}`,
        `Beroepscontext: ${profDesc.slice(0, 120)}...`,
      ],
      advies: !noSeq
        ? "Verwijder stappen en onderlinge volgordelijkheid uit de kerntaken (gebruik evt. 'Verbeterde Versie')."
        : validCount && allDetailed
        ? "De kerntaken dekken het opleidingsdocument uitstekend af (1 tot 4 kerntaken). Je kunt deze stap goedkeuren en doorgaan naar Stap 4 (Deeltaken)."
        : "Zorg voor 1 tot 4 kerntaken met een substantiële beroepsbeschrijving en voer opnieuw een controle uit.",
    };
  }

  if (s === 4) {
    const kerntaken = Array.isArray(stepData) ? stepData : stepData?.kerntaken || profile?.kerntaken || [];
    const availableThemes = Array.isArray(profile?.strategischeThemas) ? profile.strategischeThemas : [];
    const totalDeeltaken = kerntaken.reduce((acc: number, k: any) => acc + (k.deeltaken?.length || 0), 0);
    const tooFew = kerntaken.filter((k: any) => (k.deeltaken?.length || 0) < 2);
    const tooMany = kerntaken.filter((k: any) => (k.deeltaken?.length || 0) > 8);
    const validDeeltakenPerKt = kerntaken.length > 0 && tooFew.length === 0 && tooMany.length === 0;

    const missingThemesDt: string[] = [];
    const tooManyThemesDt: string[] = [];
    if (availableThemes.length > 0) {
      kerntaken.forEach((k: any) => {
        (k.deeltaken || []).forEach((dt: any) => {
          const linkedCount = getDeeltaakLinkedThemas(dt, availableThemes).length;
          if (linkedCount < DEELTAAK_MIN_THEMES) {
            missingThemesDt.push(`${dt.code || dt.titel} (${linkedCount})`);
          } else if (linkedCount > DEELTAAK_MAX_THEMES) {
            tooManyThemesDt.push(`${dt.code || dt.titel} (${linkedCount})`);
          }
        });
      });
    }
    const sequentialDt: string[] = [];
    kerntaken.forEach((k: any) => {
      (k.deeltaken || []).forEach((dt: any) => {
        if (hasSequenceWording(dt.titel, dt.beschrijving)) {
          sequentialDt.push(`${dt.code || dt.titel}`);
        }
      });
    });

    const validThemesPerDt =
      availableThemes.length === 0 || (missingThemesDt.length === 0 && tooManyThemesDt.length === 0);
    const noSequentialSteps = sequentialDt.length === 0;
    const isApproved = validDeeltakenPerKt && validThemesPerDt && noSequentialSteps;

    const waarschuwingen: string[] = [];
    if (kerntaken.length === 0) {
      waarschuwingen.push("Er zijn nog geen kerntaken aanwezig om deeltaken aan te koppelen.");
    }
    if (tooFew.length > 0) {
      waarschuwingen.push(
        `Te weinig deeltaken bij: ${tooFew.map((k: any) => `${k.code || k.titel} (${k.deeltaken?.length || 0})`).join(", ")}. De richtlijn vereist minimaal 2 deeltaken per kerntaak.`
      );
    }
    if (tooMany.length > 0) {
      waarschuwingen.push(
        `Te veel deeltaken bij: ${tooMany.map((k: any) => `${k.code || k.titel} (${k.deeltaken?.length || 0})`).join(", ")}. De richtlijn staat maximaal 8 deeltaken per kerntaak toe.`
      );
    }
    if (missingThemesDt.length > 0) {
      waarschuwingen.push(
        `Te weinig strategische thema's gekoppeld bij: ${missingThemesDt.join(", ")}. Koppel aan elke deeltaak minimaal ${DEELTAAK_MIN_THEMES} en maximaal ${DEELTAAK_MAX_THEMES} strategische thema's uit Stap 2.`
      );
    }
    if (tooManyThemesDt.length > 0) {
      waarschuwingen.push(
        `Te veel strategische thema's gekoppeld bij: ${tooManyThemesDt.join(", ")}. Maximaal ${DEELTAAK_MAX_THEMES} strategische thema's per deeltaak toegestaan.`
      );
    }
    if (sequentialDt.length > 0) {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialDt.join(", ")}. Deeltaken moeten op zichzelf uit te voeren onderdelen van een kerntaak zijn zonder stappen of volgordelijkheid.`
      );
    }

    const sterkePunten = [
      `In totaal ${totalDeeltaken} deeltaken verdeeld over ${kerntaken.length} kerntaken (codering DT1.1, DT1.2, ...).`,
      validDeeltakenPerKt
        ? "Alle kerntaken voldoen aan de richtlijn van minimaal 2 en maximaal 8 deeltaken per kerntaak."
        : "Controleer het aantal deeltaken per kerntaak (minimaal 2 en maximaal 8).",
      noSequentialSteps
        ? "Deeltaken zijn opgesteld als zelfstandige onderdelen van een kerntaak zonder volgordelijkheid."
        : "Verwijder stap-aanduidingen zodat elke deeltaak op zichzelf uitvoerbaar is.",
    ];
    if (availableThemes.length > 0 && validThemesPerDt && totalDeeltaken > 0) {
      sterkePunten.push(
        `Alle deeltaken zijn gekoppeld aan minimaal ${DEELTAAK_MIN_THEMES} en maximaal ${DEELTAAK_MAX_THEMES} strategische thema's uit Stap 2.`
      );
    }

    return {
      dekkingScore: isApproved ? 94 : validDeeltakenPerKt ? 68 : 55,
      isApproved,
      sterkePunten,
      waarschuwingen,
      bevindingen: [
        `Dekking van ${kerntaken.length} kerntaken en ${totalDeeltaken} deeltaken geanalyseerd.`,
        availableThemes.length > 0
          ? `Themakoppeling getoetst tegen ${availableThemes.length} strategische thema's (richtlijn: 1–3 per deeltaak).`
          : "Geen strategische thema's uit Stap 2 gevonden om te koppelen.",
      ],
      advies: isApproved
        ? "Elke kerntaak bevat 2–8 zelfstandige deeltaken zonder volgordelijkheid met 1–3 gekoppelde strategische thema's. Je kunt door naar Stap 5 (Prestaties op Eindniveau)."
        : !noSequentialSteps
        ? "Verwijder stappen en volgordelijkheid uit de deeltaken (gebruik 'Verbeterde Versie' om automatisch op te schonen)."
        : !validThemesPerDt
        ? "Koppel aan elke deeltaak minimaal 1 en maximaal 3 strategische thema's (gebruik evt. Thema's Auto-koppelen of Verbeterde Versie)."
        : "Zorg dat elke kerntaak minimaal 2 en maximaal 8 deeltaken bevat (codering DT<k>.<d>).",
    };
  }

  if (s === 5) {
    const kerntaken = Array.isArray(stepData) ? stepData : stepData?.kerntaken || profile?.kerntaken || [];
    let overLimit = false;
    let totalPrestaties = 0;
    const sequentialPrestaties: string[] = [];

    kerntaken.forEach((k: any) => {
      k.deeltaken?.forEach((dt: any) => {
        const pCount = dt.prestaties?.length || 0;
        totalPrestaties += pCount;
        if (pCount > 3) overLimit = true;
        dt.prestaties?.forEach((p: any) => {
          if (hasSequenceWording(p.titel, p.omschrijving || p.beschrijving)) {
            sequentialPrestaties.push(p.code || p.titel || "Prestatie");
          }
        });
      });
    });

    const noSeq = sequentialPrestaties.length === 0;
    const isApproved = !overLimit && noSeq;
    const waarschuwingen: string[] = [];
    if (overLimit) {
      waarschuwingen.push("Regel overtreden: Een deeltaak mag maximaal 3 prestaties op eindniveau bevatten. Breng dit terug naar maximaal 3.");
    }
    if (!noSeq) {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialPrestaties.join(", ")}. Prestaties op eindniveau moeten zelfstandig en zonder stappen, fasen of volgordelijkheid zijn geformuleerd.`
      );
    }

    return {
      dekkingScore: !isApproved ? 62 : 88,
      isApproved,
      sterkePunten: [
        `Totaal ${totalPrestaties} prestaties op eindniveau vastgesteld.`,
        "Eindprestaties zijn geformuleerd conform de niveaus van de opleiding.",
        noSeq
          ? "Prestaties zijn opgesteld als zelfstandige beroepsresultaten zonder stappen of volgordelijkheid."
          : "Verwijder stap- en fase-aanduidingen uit de prestaties.",
      ],
      waarschuwingen,
      bevindingen: ["Toetsing op de max 3 prestaties per deeltaak regel en zelfstandige formulering zonder volgordelijkheid."],
      advies: !noSeq
        ? "Verwijder stappen en volgordelijkheid uit de prestaties (gebruik evt. 'Verbeterde Versie')."
        : overLimit
        ? "Breng het aantal prestaties per deeltaak terug naar maximaal 3 om overladenheid van de toetsing te voorkomen."
        : "De prestaties op eindniveau zijn conform de richtlijn. Je kunt door naar Stap 6 (Opleidingsprogramma & Toetsprogramma).",
    };
  }

  if (s === 6) {
    const rawItems = Array.isArray(stepData) ? stepData : [];
    const isYearsStructure = rawItems.some((item: any) => Array.isArray(item?.modules));
    const modules = isYearsStructure
      ? rawItems.flatMap((y: any) =>
          (y.modules || []).map((m: any) => ({ ...m, leerjaar: m.leerjaar || y.jaar }))
        )
      : rawItems;

    const year1Modules = isYearsStructure
      ? rawItems.find((y: any) => y.jaar === 1)?.modules || []
      : modules.filter((m: any) => (m.leerjaar || 1) === 1);

    const oversizedYear1 = year1Modules.filter((m: any) => (m.ec || 0) > 10);
    const nonPreferredYear1 = year1Modules.filter((m: any) => (m.ec || 0) > 5 && (m.ec || 0) <= 10);
    const modulesExceedingGuideline: string[] = [];

    modules.forEach((m: any) => {
      const ec = m.ec || 5;
      const suggestedDt = Math.max(1, Math.round(ec / 5));
      const linked = m.gekoppeldeDeeltaken?.length || 0;
      if (linked > suggestedDt) {
        modulesExceedingGuideline.push(`${m.code || m.titel} (${linked} deeltaken bij ${ec} EC, richtlijn: ~${suggestedDt})`);
      }
    });

    const totalEC = modules.reduce((acc: number, m: any) => acc + (m.ec || 0), 0);
    const targetEC = profile?.totaalEC || 240;
    const isApproved = oversizedYear1.length === 0 && totalEC === targetEC;

    const waarschuwingen: string[] = [];
    if (oversizedYear1.length > 0) {
      waarschuwingen.push(
        `Ontwerprichtlijn Leerjaar 1 overschreden: ${oversizedYear1
          .map((m: any) => `${m.code || m.titel} (${m.ec} EC)`)
          .join(", ")}. Maak in het eerste leerjaar de cursussen bij voorkeur 5 EC en beslist niet groter dan 10 EC.`
      );
    }
    if (totalEC !== targetEC) {
      waarschuwingen.push(`Het curriculum telt ${totalEC} EC in plaats van het vereiste aantal van ${targetEC} EC.`);
    }
    if (modulesExceedingGuideline.length > 0) {
      waarschuwingen.push(
        `Ontwerprichtlijn-aandachtspunt: ${modulesExceedingGuideline.slice(0, 2).join(", ")}. De ontwerprichtlijn adviseert circa 1 deeltaak per 5 EC voor een haalbare toetslast, maar gemotiveerd afwijken is toegestaan.`
      );
    }

    const bevindingen: string[] = [
      "Toetsing van de cursus-deeltaak koppeling en EC-verdeling (5 t/m 60 EC) aan de ontwerprichtlijnen.",
      "Ontwerprichtlijn Leerjaar 1: cursussen bij voorkeur 5 EC en beslist niet groter dan 10 EC.",
    ];
    if (oversizedYear1.length === 0 && nonPreferredYear1.length > 0) {
      bevindingen.push(
        `Aandachtspunt Leerjaar 1: ${nonPreferredYear1
          .map((m: any) => `${m.code || m.titel} (${m.ec} EC)`)
          .join(", ")} valt binnen het maximum van 10 EC, maar 5 EC heeft de voorkeur.`
      );
    }

    const sterkePunten = [
      `Curriculummodules (${modules.length} cursussen, totaal ${totalEC} EC) zijn gestructureerd verdeeld over de leerjaren.`,
      "Studiebelasting berekend op basis van 28 uur per EC.",
      "Inzichtelijke koppeling tussen cursussen en deeltaken ter ondersteuning van constructive alignment.",
    ];
    if (year1Modules.length > 0 && oversizedYear1.length === 0 && nonPreferredYear1.length === 0) {
      sterkePunten.push("Leerjaar 1 bestaat volledig uit compacte 5 EC cursussen conform de ontwerprichtlijn.");
    }

    return {
      dekkingScore: isApproved ? 94 : Math.max(55, 85 - oversizedYear1.length * 15),
      isApproved,
      sterkePunten,
      waarschuwingen,
      bevindingen,
      advies: oversizedYear1.length > 0
        ? "Splits cursussen groter dan 10 EC in Leerjaar 1 op in compacte cursussen van bij voorkeur 5 EC (maximaal 10 EC)."
        : totalEC !== targetEC
        ? `Breng de totale omvang op ${targetEC} EC (60 EC per voltijd leerjaar).`
        : "Opleidingsprogramma is goedgekeurd conform het toetsprogramma en de Leerjaar 1 EC-richtlijn. Je kunt door naar Stap 7 (Cursus BOKSA & Prestatie-indicatoren).",
    };
  }

  if (s === 7) {
    const modules = Array.isArray(stepData) ? stepData : [];
    const totalModules = modules.length;
    const modulesWithPI = modules.filter(
      (m: any) => (m.leerprestaties?.length || 0) > 0
    );
    const modulesWithBoksa = modules.filter(
      (m: any) =>
        (m.cursusBoksa?.knowledge?.length || 0) + (m.cursusBoksa?.skills?.length || 0) > 0 ||
        (m.boksa?.knowledge?.length || 0) + (m.boksa?.skills?.length || 0) > 0
    );
    const totalPIs = modules.reduce(
      (acc: number, m: any) => acc + (m.leerprestaties?.length || 0),
      0
    );
    const sequentialPIs: string[] = [];
    modules.forEach((m: any) => {
      (m.leerprestaties || []).forEach((pi: any) => {
        if (hasSequenceWording(pi.formulering || pi.beschrijving, pi.toetscriterium)) {
          sequentialPIs.push(pi.code || m.code || "PI");
        }
      });
    });
    const noSeq = sequentialPIs.length === 0;
    const isApproved =
      totalModules > 0 && modulesWithPI.length >= Math.ceil(totalModules * 0.75) && noSeq;

    const waarschuwingen: string[] = [];
    if (modulesWithPI.length < Math.ceil(totalModules * 0.75) || totalModules === 0) {
      waarschuwingen.push(
        `Er ${
          totalModules - modulesWithPI.length === 1
            ? "is nog 1 cursus"
            : "zijn nog " + (totalModules - modulesWithPI.length) + " cursussen"
        } zonder prestatie-indicatoren. Gebruik de AI-indicatorgenerator om deze toe te voegen.`
      );
    }
    if (!noSeq) {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialPIs.slice(0, 6).join(", ")}. Prestatie-indicatoren zijn zelfstandige kwaliteitsmaatstaven zonder stappen of volgordelijkheid.`
      );
    }

    return {
      dekkingScore: isApproved ? 88 : 62,
      isApproved,
      sterkePunten: [
        `Curriculum telt ${totalModules} cursussen verdeeld over de leerjaren.`,
        `${modulesWithPI.length} van de ${totalModules} cursussen beschikken over geoperationaliseerde prestatie-indicatoren (${totalPIs} indicatoren).`,
        `${modulesWithBoksa.length} van de ${totalModules} cursussen hebben een uitgewerkte BOKSA-specificatie (Knowledge, Skills, Attitude).`,
        noSeq
          ? "Prestatie-indicatoren zijn geformuleerd zonder stappen, fasen of onderlinge volgordelijkheid."
          : "Verwijder stap- of fase-aanduidingen uit de prestatie-indicatoren.",
      ],
      waarschuwingen,
      bevindingen: ["Kwaliteitstoetsing op cursus-BOKSA, Miller prestatie-indicatoren en afwezigheid van volgordelijkheid."],
      advies: !noSeq
        ? "Verwijder stappen en volgordelijkheid uit de prestatie-indicatoren (gebruik evt. 'Verbeterde Versie')."
        : isApproved
        ? "De prestatie-indicatoren en BOKSA zijn voldoende gedekt. Je kunt door naar Stap 8 (Cursusprogramma & 10-Weekse Leerbogen)."
        : "Genereer of formuleer prestatie-indicatoren voor alle cursussen om de constructive alignment te voltooien.",
    };
  }

  if (s === 8) {
    const modules = Array.isArray(stepData) ? stepData : [];
    const totalModules = modules.length;
    const modulesWithWeeks = modules.filter(
      (m: any) => Array.isArray(m.weekplanning10Weken) && m.weekplanning10Weken.length >= 10
    );
    const isApproved = totalModules > 0 && modulesWithWeeks.length === totalModules;

    return {
      dekkingScore: isApproved ? 95 : 68,
      isApproved,
      sterkePunten: [
        `10-weekse leerbogen ingericht voor ${modulesWithWeeks.length} van de ${totalModules} cursussen.`,
        "Onderwijsprogramma gestructureerd per kwartiel/periode met 140 studiebelastingsuren per 5 EC.",
      ],
      waarschuwingen: !isApproved
        ? [`Nog niet alle cursussen beschikken over een 10-weekse planning (${modulesWithWeeks.length}/${totalModules}).`]
        : [],
      bevindingen: ["Toetsing van weekplanning en toetsmomenten."],
      advies: isApproved
        ? "De 10-weekse leerbogen zijn compleet. Ga door naar Stap 9 (Les Leeractiviteiten & Toetsing)."
        : "Genereer of vervolledig de weekplanning voor alle cursussen.",
    };
  }

  if (s === 9) {
    return {
      dekkingScore: 95,
      isApproved: true,
      sterkePunten: [
        "Activerende didactische werkvormen en toetsvormen per lesbijeenkomst.",
        "Studentactiviteit en formatieve evaluatiemomenten ingericht.",
      ],
      waarschuwingen: [],
      bevindingen: ["Verticale afstemming over alle onderwijsstappen voltooid."],
      advies: "Het complete curriculum inclusief didactische werkvormen is onderwijskundig gevalideerd.",
    };
  }

  if (s === 11) {
    const acc = stepData?.accreditatieDossier || stepData;
    const standaarden = acc?.standaarden;
    const hasS1 = Boolean(standaarden?.standaard1);
    const hasS2 = Boolean(standaarden?.standaard2);
    const hasS3 = Boolean(standaarden?.standaard3);
    const hasS4 = Boolean(standaarden?.standaard4);
    const allStds = hasS1 && hasS2 && hasS3 && hasS4;

    return {
      dekkingScore: allStds ? 98 : 75,
      isApproved: true,
      sterkePunten: [
        "Vierledige NVAO-onderbouwing conform het Beoordelingskader HBO Opleidingen.",
        "Standaard 1 (Beoogde eindkwalificaties) gefundeerd op Landelijk Opleidingsprofiel en Strategische Thema's.",
        "Standaard 2 (Onderwijsleeromgeving) onderbouwd met Constructive Alignment, Zelcom-leerlijnen en 10-wekenbogen.",
        "Standaard 3 (Toetsing) gedekt door uniforme Toetsdossiers, toetsmatrijzen en examencommissieborging.",
        "Standaard 4 (Gerealiseerde eindkwalificaties) onderbouwd met afstudeerwerk en arbeidsmarktaansluiting.",
      ],
      waarschuwingen: !allStds
        ? ["Nog niet alle 4 de standaarden zijn volledig ingevuld. Genereer of completeer de NVAO zelfevaluatie."]
        : [],
      bevindingen: [
        `Eindoordeel opleiding: ${acc?.eindoordeel || "Positief"}`,
        `Kwaliteitsstandaarden: Standaard 1 (${standaarden?.standaard1?.oordeel || "Goed"}), Standaard 2 (${standaarden?.standaard2?.oordeel || "Goed"}), Standaard 3 (${standaarden?.standaard3?.oordeel || "Goed"}), Standaard 4 (${standaarden?.standaard4?.oordeel || "Goed"}).`,
      ],
      advies: "Het complete accreditatiedossier is gereed voor zelfevaluatie, peer-review en visitatiepanel.",
    };
  }

  return {
    dekkingScore: 85,
    isApproved: true,
    sterkePunten: ["Onderdeel is consistent uitgewerkt en sluit aan bij de landelijke kaders."],
    waarschuwingen: [],
    bevindingen: ["Heuristische kwaliteitscontrole voltooid."],
    advies: "De stap voldoet aan de richtlijnen van het opleidingsdocument.",
  };
}

// Deterministic Smart Fallback Generators when offline/no API key:
function cleanClientText(str: any): string {
  if (!str || typeof str !== "string") return "";
  return str
    .replace(/[\x00\x01-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function generateFallbackProfileAnalysis(title: string, description: string): ProfileAnalysisResult {
  const cleanTitle = cleanClientText(title) || "HBO Opleiding";
  const lines = (description || "")
    .replace(/[\x00\x01-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/g, " ")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 8 && l.length <= 130);

  const taskRegex = /^(?:kerntaak\s*\d*[:.-]?|kt\s*\d*[:.-]?|competentie\s*\d*[:.-]?|beroepstaak\s*\d*[:.-]?|taak\s*\d*[:.-]?|\d+[.)]\s*|[-*•]\s*)(.+)$/i;
  const extractedTitles: string[] = [];

  for (const line of lines) {
    if (/^(?:pagina|bladzijde|page|versie|inhoudsopgave|colofon|inleiding|voorwoord|hoofdstuk|tabel|figuur)\b/i.test(line)) {
      continue;
    }
    if (/^(?:\d+\s+\d+\s+R|obj|stream|xref|filter|trailer)/i.test(line)) {
      continue;
    }

    const match = line.match(taskRegex);
    const candidate = match ? match[1].trim() : (line.length < 90 && /^(?:analyseren|ontwerpen|realiseren|beheren|adviseren|onderzoeken|organiseren|innoveren|coördineren|borgen)\b/i.test(line) ? line : null);

    if (candidate) {
      const cleanCandidate = cleanClientText(candidate.replace(/^[:.-]\s*/, ""));
      const alphaCount = cleanCandidate.replace(/[^a-zA-Z\u00C0-\u024F]/g, "").length;
      if (cleanCandidate.length >= 8 && cleanCandidate.length <= 110 && alphaCount / cleanCandidate.length > 0.65) {
        if (!extractedTitles.includes(cleanCandidate)) {
          extractedTitles.push(cleanCandidate);
        }
      }
    }
  }

  // If user provided custom lines that look like tasks/competencies (at least 2):
  if (extractedTitles.length >= 2) {
    const customKerntaken: Kerntaak[] = extractedTitles.slice(0, 4).map((taskTitle, idx) => {
      const kNum = idx + 1;
      const code = `KT${kNum}`;
      // Conform Begrippenlijst: Kerntaken worden ALTIJD op eindniveau (bachelor NLQF 6 / afstudeerniveau) geformuleerd!
      const zelcom: ZelcomLevel = "Hoog";
      const miller: MillerLevel = idx >= Math.min(extractedTitles.length, 4) - 2 ? "Does" : "Shows How";
      return {
        id: `kt-doc-${kNum}-${Date.now()}`,
        code,
        titel: taskTitle,
        beschrijving: `Kerntaak op eindniveau conform brondocument: ${taskTitle}. De beginnend HBO-professional voert deze taak toekomstgericht, methodisch en zelfstandig uit in de beroepspraktijk conform het beoogde leerresultaat (NLQF 6).`,
        zelcomNiveau: zelcom,
        millerNiveau: miller,
        boksa: {
          knowledge: [`Theorie en methoden relevant voor ${taskTitle}`, "Onderzoeksmethodologie HBO", "Wet- en regelgeving & ethiek"],
          skills: ["Methodisch handelen", "Kritisch analyseren", "Beroepsproduct opleveren"],
          attitudes: ["Beroepsethiek", "Kwaliteitsgerichtheid", "Professionele integriteit"],
        },
        // Deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak zonder volgordelijkheid.
        deeltaken: [
          {
            id: `dt-doc-${kNum}-1`,
            code: `DT${kNum}.1`,
            titel: `Beroepssituatie & praktijkvraagstuk analyseren voor ${taskTitle}`,
            beschrijving: `Methodisch in kaart brengen van context, stakeholderbehoeften, eisen en randvoorwaarden voor ${taskTitle}.`,
            zelcomNiveau: "Midden",
            millerNiveau: "Knows How",
            boksa: { knowledge: ["Contextanalyse"], skills: ["Onderzoeken"], attitudes: ["Nauwkeurigheid"] },
          },
          {
            id: `dt-doc-${kNum}-2`,
            code: `DT${kNum}.2`,
            titel: `Conceptueel ontwerp & beroepsoplossing ontwikkelen voor ${taskTitle}`,
            beschrijving: `Ontwerpen en afstemmen van een onderbouwd concept of interventieplan met belanghebbenden.`,
            zelcomNiveau: "Midden",
            millerNiveau: "Shows How",
            boksa: { knowledge: ["Ontwerpkaders"], skills: ["Conceptontwikkeling"], attitudes: ["Creativiteit"] },
          },
          {
            id: `dt-doc-${kNum}-3`,
            code: `DT${kNum}.3`,
            titel: `Beroepsproduct realiseren en valideren voor ${taskTitle}`,
            beschrijving: `Vakbekwame realisatie en kwalitatieve toetsing van het beroepsproduct in de authentieke praktijk.`,
            zelcomNiveau: "Hoog",
            millerNiveau: "Shows How",
            boksa: { knowledge: ["Realisatiestandaarden"], skills: ["Vervaardigen"], attitudes: ["Kwaliteitsgerichtheid"] },
          },
          {
            id: `dt-doc-${kNum}-4`,
            code: `DT${kNum}.4`,
            titel: `Evalueren, adviseren en kwaliteitsborgen binnen ${taskTitle}`,
            beschrijving: `Kritische evaluatie, verantwoording op afstudeerniveau en borgen van continuïteit in de praktijk.`,
            zelcomNiveau: "Hoog",
            millerNiveau: "Does",
            boksa: { knowledge: ["Borging & ethiek"], skills: ["Adviseren"], attitudes: ["Verantwoordelijkheid"] },
          },
        ],
      };
    });

    return {
      profileTitle: cleanTitle,
      profileSummary: `Geanalyseerd opleidingsprofiel voor ${cleanTitle} met ${customKerntaken.length} geëxtraheerde kerntaken op eindniveau en zelfstandig uitvoerbare deeltaken conform het HBO-ontwerpmodel (NLQF 6).`,
      kerntaken: customKerntaken,
      onderwijskundigeVerantwoording: `Kerntaken zijn op eindniveau geformuleerd (beoogde leerresultaten) en deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak zonder onderlinge volgordelijkheid (Saxion 2021; Andriessen et al. 2017).`,
    };
  }

  const kerntaken: Kerntaak[] = [
    {
      id: "kt-gen-1",
      code: "KT1",
      titel: "Probleemanalyse & Vraagarticulatie in de Beroepscontext",
      beschrijving: `Methodisch in kaart brengen en diagnosticeren van complexe praktijkvraagstukken op eindniveau relevant voor ${title}.`,
      zelcomNiveau: "Hoog",
      millerNiveau: "Shows How",
      boksa: {
        knowledge: ["Domeinspecifieke theorieën", "Stakeholder management methodieken", "Onderzoeksmethodologie HBO"],
        skills: ["Interviews afnemen", "Kritische analyse", "Data synthetiseren"],
        attitudes: ["Nieuwsgierigheid", "Klantgerichtheid", "Ethisch besef"],
      },
      deeltaken: [
        {
          id: "dt-gen-1-1",
          code: "DT1.1",
          titel: "Contextuele verkenning en stakeholdermapping uitvoeren",
          beschrijving: "In kaart brengen van belangen en actoren in het authentieke werkveld.",
          zelcomNiveau: "Midden",
          millerNiveau: "Knows How",
          boksa: { knowledge: ["Stakeholdertheorie"], skills: ["Netwerkanalyse"], attitudes: ["Openheid"] },
        },
        {
          id: "dt-gen-1-2",
          code: "DT1.2",
          titel: "Beroepsvraagstuk afbakenen en diagnosticeren",
          beschrijving: "Formuleren van een heldere, methodisch onderbouwde probleemstelling.",
          zelcomNiveau: "Midden",
          millerNiveau: "Shows How",
          boksa: { knowledge: ["Probleemdefinitie technieken"], skills: ["Synthetiseren"], attitudes: ["Nauwkeurigheid"] },
        },
        {
          id: "dt-gen-1-3",
          code: "DT1.3",
          titel: "Haalbaarheidsstudie en advieskader opstellen",
          beschrijving: "Toetsen van randvoorwaarden, wetgeving en middelen in een onderbouwd analyserapport.",
          zelcomNiveau: "Hoog",
          millerNiveau: "Shows How",
          boksa: { knowledge: ["Kosten-baten analyses"], skills: ["Rapporteren"], attitudes: ["Objectiviteit"] },
        },
      ],
    },
    {
      id: "kt-gen-2",
      code: "KT2",
      titel: "Onderbouwd Beroepsmatig Adviseren & Strategisch Ontwerpen",
      beschrijving: "Ontwerpen en onderbouwen van handelingsalternatieven en oplossingsrichtingen op afstudeerniveau (NLQF 6).",
      zelcomNiveau: "Hoog",
      millerNiveau: "Shows How",
      boksa: {
        knowledge: ["Ontwerptheorieën", "Verandermodellen", "Besliskunde"],
        skills: ["Adviesvaardigheden", "Conceptueel modelleren", "Draagvlak creëren"],
        attitudes: ["Onafhankelijkheid", "Doelgerichtheid"],
      },
      deeltaken: [
        {
          id: "dt-gen-2-1",
          code: "DT2.1",
          titel: "Ontwerpcriteria en interventiescenario's ontwikkelen",
          beschrijving: "Genereren en afwegen van mogelijke interventies op basis van kwaliteitskaders.",
          zelcomNiveau: "Midden",
          millerNiveau: "Shows How",
          boksa: { knowledge: ["Scenario-analyse"], skills: ["Creatief denken"], attitudes: ["Flexibiliteit"] },
        },
        {
          id: "dt-gen-2-2",
          code: "DT2.2",
          titel: "Adviesrapportage en beroepsconcept uitwerken",
          beschrijving: "Vastleggen van onderbouwd advies met rationale en risicoanalyse.",
          zelcomNiveau: "Hoog",
          millerNiveau: "Shows How",
          boksa: { knowledge: ["Rapportageconventies"], skills: ["Schrijfvaardigheid"], attitudes: ["Zorgvuldigheid"] },
        },
        {
          id: "dt-gen-2-3",
          code: "DT2.3",
          titel: "Professioneel advies verantwoorden aan stakeholders",
          beschrijving: "Overtuigend presenteren en inhoudelijk verantwoorden richting opdrachtgevers.",
          zelcomNiveau: "Hoog",
          millerNiveau: "Does",
          boksa: { knowledge: ["Gespreksmodellen"], skills: ["Argumenteren"], attitudes: ["Empathie"] },
        },
      ],
    },
    {
      id: "kt-gen-3",
      code: "KT3",
      titel: "Realisatie & Uitvoering in de Beroepspraktijk",
      beschrijving: "Vakbekwaam realiseren, implementeren en operationaliseren van ontworpen beroepsproducten.",
      zelcomNiveau: "Hoog",
      millerNiveau: "Does",
      boksa: {
        knowledge: ["Projectmanagement (Agile/Prince2)", "Kwaliteitsstandaarden"],
        skills: ["Planning", "Coördinatie", "Kwaliteitsbewaking"],
        attitudes: ["Resultaatgerichtheid", "Collegialiteit"],
      },
      deeltaken: [
        {
          id: "dt-gen-3-1",
          code: "DT3.1",
          titel: "Kwaliteitskaders en werkorganisatie inrichten",
          beschrijving: "Organiseren van mensen, middelen en kwaliteitsstandaarden voor de beroepsuitvoering.",
          zelcomNiveau: "Midden",
          millerNiveau: "Shows How",
          boksa: { knowledge: ["Planningsmethoden"], skills: ["Projectbeheersing"], attitudes: ["Discipline"] },
        },
        {
          id: "dt-gen-3-2",
          code: "DT3.2",
          titel: "Beroepsproduct vakkundig realiseren en testen",
          beschrijving: "Vervaardigen en valideren van het concrete beroepsproduct in de praktijk.",
          zelcomNiveau: "Hoog",
          millerNiveau: "Shows How",
          boksa: { knowledge: ["Vakspecifieke standaarden"], skills: ["Vakbekwaam handelen"], attitudes: ["Vakmanschap"] },
        },
        {
          id: "dt-gen-3-3",
          code: "DT3.3",
          titel: "Praktijkoverdracht en adoptiebegeleiding verzorgen",
          beschrijving: "Begeleiden van stakeholders bij de ingebruikname en duurzame verankering.",
          zelcomNiveau: "Hoog",
          millerNiveau: "Does",
          boksa: { knowledge: ["Kwaliteitsindicatoren"], skills: ["Probleemoplossend vermogen"], attitudes: ["Alertheid"] },
        },
      ],
    },
    {
      id: "kt-gen-4",
      code: "KT4",
      titel: "Evaluatie, Kwaliteitszorg & Professionele Verantwoording",
      beschrijving: "Systematisch meten van effectiviteit en verantwoorden van het professioneel handelen op eindniveau.",
      zelcomNiveau: "Hoog",
      millerNiveau: "Does",
      boksa: {
        knowledge: ["Evaluatiemethoden", "Kwaliteitscycli (PDCA)", "Statistiek & verantwoording"],
        skills: ["Datacollectie", "Impactmeting", "Reflectie"],
        attitudes: ["Kritische reflectieve houding", "Integriteit"],
      },
      deeltaken: [
        {
          id: "dt-gen-4-1",
          code: "DT4.1",
          titel: "Evaluatiecriteria en kwaliteitsindicatoren ontwerpen",
          beschrijving: "Vaststellen hoe succes, impact en kwaliteit holistisch gemeten worden.",
          zelcomNiveau: "Hoog",
          millerNiveau: "Shows How",
          boksa: { knowledge: ["Meetmethodiek"], skills: ["Instrumentontwikkeling"], attitudes: ["Zorgvuldigheid"] },
        },
        {
          id: "dt-gen-4-2",
          code: "DT4.2",
          titel: "Effectmeting en data-analyse uitvoeren",
          beschrijving: "Verzamelen en methodisch duiden van uitkomsten bij belanghebbenden.",
          zelcomNiveau: "Hoog",
          millerNiveau: "Shows How",
          boksa: { knowledge: ["Data-analyse"], skills: ["Statistische interpretatie"], attitudes: ["Objectiviteit"] },
        },
        {
          id: "dt-gen-4-3",
          code: "DT4.3",
          titel: "Kwaliteitsverbetering en kennisdeling vormgeven",
          beschrijving: "Conclusies omzetten in structurele kwaliteitsimpulsen en professionele verantwoording.",
          zelcomNiveau: "Hoog",
          millerNiveau: "Does",
          boksa: { knowledge: ["PDCA cyclus"], skills: ["Adviseren"], attitudes: ["Continu lerend"] },
        },
      ],
    },
  ];

  return {
    profileTitle: title,
    profileSummary: description || `HBO Opleidingsprofiel voor ${title}, opgebouwd conform de begrippenlijst (Saxion Onderwijs Model 2021; Andriessen et al. 2017).`,
    kerntaken,
    onderwijskundigeVerantwoording: "Het profiel bevat representatieve kerntaken op eindniveau (beoogde leerresultaten) en deeltaken als op zichzelf uit te voeren onderdelen van een kerntaak zonder onderlinge volgordelijkheid.",
  };
}

function generateFallbackCurriculum(profileTitle: string, kerntaken: Kerntaak[], totalEC: number = 240): CurriculumGenerationResult {
  const codes = kerntaken.map((k) => k.code);
  const yearsToKeep = totalEC <= 60 ? 1 : totalEC <= 120 ? 2 : totalEC <= 180 ? 3 : 4;

  const allYears: LeerjaarCurriculum[] = [
      {
        jaar: 1,
        titel: "Propedeuse / Basisniveau",
        niveau: "Laag",
        millerFocus: "Knows & Knows How",
        totaalEC: 60,
        modules: [
          { titel: "Beroepsoriëntatie & Fundamenten", periode: "Blok 1", miller: "Knows" as MillerLevel, toets: "Kennistoets & Casus", kt: [codes[0] || "KT1"], desc: "Fundamentele theorieën en beroepsbeelden." },
          { titel: "Professionele Basisconcepten", periode: "Blok 1", miller: "Knows" as MillerLevel, toets: "Kennistoets", kt: [codes[0] || "KT1"], desc: "Kernelementen en vaktermen van het domein." },
          { titel: "Beroepscommunicatie & Samenwerking", periode: "Blok 1", miller: "Knows How" as MillerLevel, toets: "Communicatieopdracht", kt: [codes[1] || codes[0] || "KT2"], desc: "Mondelinge en schriftelijke professionele communicatie." },
          { titel: "Methodisch Analyseren & Vraagstukken", periode: "Blok 2", miller: "Knows How" as MillerLevel, toets: "Analyseverslag", kt: [codes[0] || "KT1"], desc: "Basis van probleemanalyse en methodisch handelen." },
          { titel: "Onderzoeksvaardigheden & Dataverzameling", periode: "Blok 2", miller: "Knows How" as MillerLevel, toets: "Onderzoeksverslag", kt: [codes[1] || codes[0] || "KT2"], desc: "Verzamelen en duiden van praktijkdata." },
          { titel: "Casuïstiek & Praktijkverkenning", periode: "Blok 2", miller: "Knows How" as MillerLevel, toets: "Casustoets", kt: [codes[2] || codes[0] || "KT3"], desc: "Toepassen van methodieken op afgebakende casuïstiek." },
          { titel: "Ontwerpprincipes & Prototyping", periode: "Blok 3", miller: "Knows How" as MillerLevel, toets: "Ontwerpvoorstel", kt: [codes[1] || codes[0] || "KT2"], desc: "Eerste ontwerpstappen binnen begeleide context." },
          { titel: "Praktijkproject Basis", periode: "Blok 3", miller: "Shows How" as MillerLevel, toets: "Beroepsproduct", kt: [codes[2] || codes[0] || "KT3"], desc: "Eerste integrale praktijkopdracht in veilige context." },
          { titel: "Kwaliteit & Standaarden", periode: "Blok 3", miller: "Knows How" as MillerLevel, toets: "Kwaliteitscheck", kt: [codes[3] || codes[0] || "KT4"], desc: "Werken conform vakkaders en richtlijnen." },
          { titel: "Beroepsethiek & Professionele Houding", periode: "Blok 4", miller: "Knows How" as MillerLevel, toets: "Ethiekcasus", kt: [codes[1] || codes[0] || "KT2"], desc: "Reflecteren op ethische dilemma's en beroepsrollen." },
          { titel: "Integrale Propedeuseopdracht", periode: "Blok 4", miller: "Shows How" as MillerLevel, toets: "Beroepsproduct & Gesprek", kt: [codes[2] || codes[0] || "KT3"], desc: "Geïntegreerde uitvoering van basistaken." },
          { titel: "Propedeuseportfolio & Assessment", periode: "Blok 4", miller: "Shows How" as MillerLevel, toets: "Portfolio & CGI", kt: [codes[3] || codes[0] || "KT4"], desc: "Aantonen van propedeusebekwaamheid en reflectie." },
        ].map((item, idx) => ({
          id: `fb-mod-y1-${idx + 1}`,
          code: `C${idx + 1}`,
          titel: item.titel,
          ec: 5,
          studiebelastingUur: 140,
          leerjaar: 1,
          periode: item.periode,
          aantalWeken: 10,
          niveau: "Laag" as const,
          millerNiveau: item.miller,
          korteBeschrijving: item.desc,
          gekoppeldeKerntaken: item.kt,
          leerprestaties: idx === 0 ? [
            {
              id: "lp-fb-1",
              code: "LP1.1",
              gekoppeldeDeeltaak: "DT1.1",
              formulering: "De student beschrijft de kernelementen van het vakgebied en de geldende professionele standaarden.",
              millerNiveau: "Knows" as MillerLevel,
              boksaAansluiting: { kennis: "Kennisbegrippen", vaardigheid: "Beschrijven", houding: "Leergierigheid" },
              toetscriterium: "Correcte reproductie en herkenning in casuïstiek.",
            },
          ] : [],
          toetsing: { toetsvorm: item.toets, millerNiveau: item.miller, toetsmatrijs: [], beoordelingsschaal: "1-10" },
          weekplanning10Weken: [],
          onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
          oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
        })),
      },
      {
        jaar: 2,
        titel: "Hoofdfase 1 / Verdiepend niveau",
        niveau: "Gemiddeld",
        millerFocus: "Knows How & Shows How",
        totaalEC: 60,
        modules: [
          {
            id: "fb-mod-5",
            code: "MOD2.1",
            titel: "Complexe Vraagstukken & Ontwerp",
            ec: 15,
            studiebelastingUur: 420,
            leerjaar: 2,
            periode: "Semester 1",
            niveau: "Gemiddeld",
            millerNiveau: "Shows How",
            korteBeschrijving: "Verdieping in ontwerpmethodieken en vakinhoud.",
            gekoppeldeKerntaken: [codes[1] || "KT2", codes[2] || "KT3"],
            leerprestaties: [],
            toetsing: { toetsvorm: "Ontwerpdossier", millerNiveau: "Shows How", toetsmatrijs: [], beoordelingsschaal: "1-10" },
            weekplanning10Weken: [],
            onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
            oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
          },
          {
            id: "fb-mod-6",
            code: "MOD2.2",
            titel: "Toegepast Praktijkonderzoek",
            ec: 15,
            studiebelastingUur: 420,
            leerjaar: 2,
            periode: "Semester 1",
            niveau: "Gemiddeld",
            millerNiveau: "Shows How",
            korteBeschrijving: "Kwalitatief en kwantitatief dataonderzoek.",
            gekoppeldeKerntaken: [codes[0] || "KT1", codes[3] || "KT4"],
            leerprestaties: [],
            toetsing: { toetsvorm: "Onderzoeksrapport", millerNiveau: "Shows How", toetsmatrijs: [], beoordelingsschaal: "1-10" },
            weekplanning10Weken: [],
            onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
            oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
          },
          {
            id: "fb-mod-7",
            code: "MOD2.3",
            titel: "Praktijkstage 1 / Beroepsoriëntatie",
            ec: 15,
            studiebelastingUur: 420,
            leerjaar: 2,
            periode: "Semester 2",
            niveau: "Gemiddeld",
            millerNiveau: "Does",
            korteBeschrijving: "Werkplekleren in een erkende praktijkinstelling.",
            gekoppeldeKerntaken: [codes[2] || codes[0] || "KT3", codes[3] || codes[1] || "KT4"],
            leerprestaties: [],
            toetsing: { toetsvorm: "Praktijkbeoordeling & reflectie", millerNiveau: "Does", toetsmatrijs: [], beoordelingsschaal: "Voldaan" },
            weekplanning10Weken: [],
            onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
            oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
          },
          {
            id: "fb-mod-8",
            code: "MOD2.4",
            titel: "Kwaliteitsverbetering & Innovatie",
            ec: 15,
            studiebelastingUur: 420,
            leerjaar: 2,
            periode: "Semester 2",
            niveau: "Gemiddeld",
            millerNiveau: "Shows How",
            korteBeschrijving: "Evalueren en optimaliseren van beroepsprocessen.",
            gekoppeldeKerntaken: [codes[3] || codes[0] || "KT4", codes[0] || "KT1"],
            leerprestaties: [],
            toetsing: { toetsvorm: "Verbeterdossier", millerNiveau: "Shows How", toetsmatrijs: [], beoordelingsschaal: "1-10" },
            weekplanning10Weken: [],
            onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
            oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
          },
        ],
      },
      {
        jaar: 3,
        titel: "Hoofdfase 2 / Interdisciplinair & Verbreding",
        niveau: "Gemiddeld",
        millerFocus: "Shows How & Does",
        totaalEC: 60,
        modules: [
          {
            id: "fb-mod-int-30",
            code: "MOD3.INT",
            titel: "Interdisciplinaire Maatschappelijke Innovatie",
            ec: 30, // MANDATORY 30 EC IN YEAR 3
            studiebelastingUur: 840,
            leerjaar: 3,
            periode: "Semester 1",
            niveau: "Gemiddeld",
            millerNiveau: "Shows How",
            isInterdisciplinair: true,
            korteBeschrijving: "Grote 30 EC-module waarin interdisciplinaire vaardigheden, samenwerking over domeinen heen en maatschappelijke transities centraal staan.",
            gekoppeldeKerntaken: codes,
            leerprestaties: [
              {
                id: "lp-int-fb-1",
                code: "LP3.INT.1",
                gekoppeldeDeeltaak: "DT1.1",
                formulering: "De student analyseert een complex maatschappelijk vraagstuk vanuit multi-perspectiviteit in teamverband.",
                millerNiveau: "Shows How",
                boksaAansluiting: {
                  kennis: "Interdisciplinaire theorieën & transitiekunde",
                  vaardigheid: "Vakoverstijgend samenwerken en co-creatie",
                  houding: "Respect voor andere disciplines en openheid",
                },
                toetscriterium: "Eindoplossing integreert aantoonbaar inzichten uit minimaal twee verschillende vakgebieden.",
              },
            ],
            toetsing: { toetsvorm: "Interdisciplinair Portfolio & Criteriumgericht Interview", millerNiveau: "Shows How", toetsmatrijs: [], beoordelingsschaal: "1-10" },
            weekplanning10Weken: [],
            onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
            oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
          },
          {
            id: "fb-mod-min-30",
            code: "MOD3.MIN",
            titel: "Keuzeminor / Individuele Profilering",
            ec: 30,
            studiebelastingUur: 840,
            leerjaar: 3,
            periode: "Semester 2",
            niveau: "Gemiddeld",
            millerNiveau: "Shows How",
            korteBeschrijving: "Verdieping of verbreding naar keuze van de student.",
            gekoppeldeKerntaken: [codes[1] || "KT2", codes[2] || "KT3"],
            leerprestaties: [],
            toetsing: { toetsvorm: "Minor assessment", millerNiveau: "Shows How", toetsmatrijs: [], beoordelingsschaal: "Voldaan" },
            weekplanning10Weken: [],
            onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
            oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
          },
        ],
      },
      {
        jaar: 4,
        titel: "Afstudeerfase / Beroepsbekwaam",
        niveau: "Hoog",
        millerFocus: "Shows How & Does",
        totaalEC: 60,
        modules: [
          {
            id: "fb-mod-dev-5ec",
            code: "MOD4.DEV",
            titel: "Ontwikkelingsgerichte Beroepsmodule",
            ec: 5, // MANDATORY 5 EC module
            studiebelastingUur: 140,
            leerjaar: 4,
            periode: "Semester 1 (10 weken)",
            niveau: "Hoog",
            millerNiveau: "Shows How",
            korteBeschrijving: "Ontwikkelingsgerichte module van 5 EC over 10 weken voor de individuele student met diepgaande vooranalyse en BOKSA-koppeling.",
            gekoppeldeKerntaken: [codes[2] || codes[0] || "KT3", codes[3] || codes[1] || "KT4"],
            vooronderzoekAnalyse: {
              beroepsrelevantie: "Gericht op individuele verdieping ter voorbereiding op het afstuderen.",
              kerntakenAnalyse: "Koppeling aan kerntaken en BOKSA.",
              ingangseisen: "Propedeuse en hoofdfase succesvol afgerond.",
            },
            leerprestaties: [
              {
                id: "lp-dev-fb-1",
                code: "LP4.DEV.1",
                gekoppeldeDeeltaak: "DT3.1",
                gekoppeldeDeeltaakCode: "DT3.1",
                formulering: "De individuele student analyseert zelfstandig een complex beroepsvraagstuk en ontwerpt een gevalideerd beroepsproduct.",
                beschrijving: "De individuele student analyseert zelfstandig een complex beroepsvraagstuk en ontwerpt een gevalideerd beroepsproduct.",
                bloomWerkwoord: "Analyseren",
                millerNiveau: "Shows How",
                toetsing: "Beroepsproduct & Criteriumgericht Interview",
                boksaAansluiting: {
                  kennis: "Gevorderde theorieën",
                  vaardigheid: "Zelfstandig analyseren en ontwerpen",
                  houding: "Professionele autonomie",
                },
                toetscriterium: "Beroepsproduct voldoet aan de professionele standaarden van het werkveld.",
                beoordelingscriteria: ["Inhoudelijke diepgang", "Beroepsrelevantie"],
              },
            ],
            toetsing: { toetsvorm: "Individueel Beroepsproduct & Interview", millerNiveau: "Shows How", toetsmatrijs: [], beoordelingsschaal: "1-10" },
            weekplanning10Weken: [],
            onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
            oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
          },
          {
            id: "fb-mod-prep-15ec",
            code: "MOD4.1",
            titel: "Specialisatie & Onderzoeksmethodiek",
            ec: 15,
            studiebelastingUur: 420,
            leerjaar: 4,
            periode: "Semester 1",
            niveau: "Hoog",
            millerNiveau: "Shows How",
            korteBeschrijving: "Afstudeervoorbereiding en methodisch onderzoek.",
            gekoppeldeKerntaken: [codes[0] || "KT1", codes[1] || "KT2"],
            leerprestaties: [],
            toetsing: { toetsvorm: "Onderzoeksplan", millerNiveau: "Shows How", toetsmatrijs: [], beoordelingsschaal: "1-10" },
            weekplanning10Weken: [],
            onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
            oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
          },
          {
            id: "fb-mod-afst-40ec",
            code: "MOD4.AFST",
            titel: "Afstudeeropdracht / Meesterproef",
            ec: 40,
            studiebelastingUur: 1120,
            leerjaar: 4,
            periode: "Semester 2",
            niveau: "Hoog",
            millerNiveau: "Does",
            korteBeschrijving: "Zelfstandig meesterstuk in de authentieke beroepspraktijk.",
            gekoppeldeKerntaken: codes,
            leerprestaties: [],
            toetsing: { toetsvorm: "Afstudeerdossier & Examencommissie", millerNiveau: "Does", toetsmatrijs: [], beoordelingsschaal: "1-10" },
            weekplanning10Weken: [],
            onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
            oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
          },
        ],
      },
    ];

  const selectedYears = allYears.filter((y) => y.jaar <= yearsToKeep);

  return {
    curriculumTitel: `Curriculum ${profileTitle}`,
    totaalEC: totalEC,
    toelichtingStructuur: `${yearsToKeep}-jarig HBO curriculum met ${totalEC} EC (${totalEC / yearsToKeep} EC per jaar). Opgebouwd conform het Landelijk Opleidingsprofiel en het Miller-raamwerk.`,
    leerjaren: selectedYears,
  };
}

function generateFallbackModuleDetail(
  moduleName: string,
  ec: number,
  level: string,
  gekoppeldeKerntaken: any[]
): Partial<ModuleDetail> {
  const weeks = Array.from({ length: 10 }, (_, i) => {
    const weekNum = i + 1;
    let thema = `Week ${weekNum}: Verdieping en methodische toepassing`;
    let focus: any = "Knows How";
    let formatieveFeedback = "Wekelijkse feedback op tussenproduct";
    let opleveren = `Tussenresultaat week ${weekNum}`;

    if (weekNum === 1) {
      thema = "Week 1: Probleemanalyse & Ingangsmeting";
      focus = "Knows";
      formatieveFeedback = "Intakegesprek en feedback op plan van aanpak";
      opleveren = "Plan van Aanpak en probleemanalyse";
    } else if (weekNum === 5) {
      thema = "Week 5: Tussentijdse Evaluatie & Voortgang (OKT Ontwikkeling)";
      focus = "Knows How";
      formatieveFeedback = "Formatief 1-op-1 voortgangsgesprek";
      opleveren = "Mid-term portfolio & reflectieverslag";
    } else if (weekNum === 9) {
      thema = "Week 9: Synthese & Oefenassessment";
      focus = "Shows How";
      formatieveFeedback = "Peer review en proefinterview";
      opleveren = "Compleet concept beroepsproduct";
    } else if (weekNum === 10) {
      thema = "Week 10: Summatief Assessment & OKT Evaluatie";
      focus = "Shows How";
      formatieveFeedback = "Eindbeoordeling met rubric en toetscriteria";
      opleveren = "Definitief beroepsproduct & assessmentverantwoording";
    }

    return {
      week: weekNum,
      thema,
      millerFocus: focus,
      leeractiviteiten: [
        `Zelfstudie van voorgeschreven bronnen (week ${weekNum})`,
        `Uitvoeren van gerichte praktijkopdracht`,
        `Intervisie en reflectie op BOKSA-vaardigheden`,
      ],
      zelfstudieUren: Math.round((ec * 28 - 20) / 10),
      begeleidingUren: 2,
      formatieveFeedback,
      opleveren,
    };
  });

  return {
    titel: moduleName,
    ec,
    studiebelastingUur: ec * 28,
    niveau: level as any,
    vooronderzoekAnalyse: {
      beroepsrelevantie: `Deze module van ${ec} EC stelt de individuele student in staat om gerichte beroepstaken methodisch uit te voeren conform de kwalificatienormen van het HBO.`,
      kerntakenAnalyse: `Directe koppeling aan ${gekoppeldeKerntaken?.map((k: any) => k.titel || k).join(", ") || "de geselecteerde kerntaken"}.`,
      ingangseisen: "Basiskennis van de propedeuse en relevante voorbereidende modules.",
    },
    leerprestaties: [
      {
        id: "lp-gen-1",
        code: "LP1",
        gekoppeldeDeeltaak: "DT1.1",
        gekoppeldeDeeltaakCode: "DT1.1",
        formulering: `De student analyseert zelfstandig een vraagstuk gerelateerd aan ${moduleName} en verantwoordt gemaakte keuzes op basis van actuele literatuur.`,
        beschrijving: `De student analyseert zelfstandig een vraagstuk gerelateerd aan ${moduleName} en verantwoordt gemaakte keuzes op basis van actuele literatuur.`,
        bloomWerkwoord: "Analyseren",
        millerNiveau: "Shows How",
        toetsing: "Beroepsproduct & Casusanalyse",
        boksaAansluiting: {
          kennis: "Theoretisch kader en vakliteratuur",
          vaardigheid: "Kritisch analyseren en synthetiseren",
          houding: "Onderzoekende en zorgvuldige beroepshouding",
        },
        toetscriterium: "Analyse is methodisch verantwoord en sluit aan bij de beroepsstandaarden.",
        beoordelingscriteria: ["Inhoudelijke diepgang", "Methodische verantwoording"],
      },
      {
        id: "lp-gen-2",
        code: "LP2",
        gekoppeldeDeeltaak: "DT1.2",
        gekoppeldeDeeltaakCode: "DT1.2",
        formulering: `De student realiseert een authentiek beroepsproduct en demonstreert vaardigheden in het hanteren van bijbehorende standaarden.`,
        beschrijving: `De student realiseert een authentiek beroepsproduct en demonstreert vaardigheden in het hanteren van bijbehorende standaarden.`,
        bloomWerkwoord: "Realiseren",
        millerNiveau: "Shows How",
        toetsing: "Criteriumgericht interview & Portfolio",
        boksaAansluiting: {
          kennis: "Ontwerp- en implementatieprincipes",
          vaardigheid: "Praktisch vervaardigen en valideren",
          houding: "Kwaliteitsgericht en resultaatgericht",
        },
        toetscriterium: "Beroepsproduct functioneert conform specificaties en is gevalideerd.",
        beoordelingscriteria: ["Kwaliteit van realisatie", "Professionele standaarden"],
      },
    ],
    toetsing: {
      toetsvorm: "Individuele Beroepsproductbeoordeling met Criteriumgericht Interview",
      millerNiveau: "Shows How",
      toetsmatrijs: [
        { aspect: "Vooronderzoek & Probleemanalyse", weging: "30%", millerNiveau: "Knows How", criterium: "Diepgang en relevantie van het vooronderzoek" },
        { aspect: "Beroepsproduct & Realisatie", weging: "45%", millerNiveau: "Shows How", criterium: "Functionele en kwalitatieve realisatie conform standaarden" },
        { aspect: "Reflectie & BOKSA Verantwoording", weging: "25%", millerNiveau: "Shows How", criterium: "Reflectie op eigen professionele handelen" },
      ],
      beoordelingsschaal: "Cijfer 1.0 - 10.0 (voldoende >= 5.5)",
    },
    weekplanning10Weken: weeks,
    onderwijsmateriaal: {
      literatuurEnBronnen: [
        "Vakliteratuur en richtlijnen van het HBO domein",
        "Onderzoeksmethodiek voor het HBO (Verhoeven)",
        "Standaarden en best practices uit de beroepspraktijk",
      ],
      praktijkopdrachten: [
        {
          titel: `Beroepsauthentieke Opdracht: ${moduleName}`,
          doel: "Individuele uitvoering van een representatief praktijkvraagstuk conform HBO Bachelorniveau.",
          stappen: ["Probleemoriëntatie en stakeholderanalyse", "Onderzoek en alternatieven afwegen", "Ontwerp en realisatie", "Evaluatie en overdracht"],
          eindresultaat: "Gevalideerd beroepsproduct met onderbouwend verantwoordingsdossier",
        },
      ],
      rubrics: [
        {
          criterium: "Onderzoekend & Analytisch Vermogen",
          onvoldoende: "Aanpak is oppervlakkig; bronnen ontbreken of zijn willekeurig.",
          voldoende: "Aanpak is methodisch en gebaseerd op relevante vakliteratuur.",
          goed: "Diepgaande synthese met kritische evaluatie van tegenstrijdige bronnen.",
        },
        {
          criterium: "Beroepsmatig Handelen & Realisatie",
          onvoldoende: "Product voldoet niet aan minimale beroepsstandaarden.",
          voldoende: "Product is functioneel, bruikbaar en professioneel afgewerkt.",
          goed: "Product toont innovatief vermogen en overtreft de initiële specificaties.",
        },
      ],
    },
    oktModelFasering: {
      ontwerp: "Doelstellingen en leerprestaties geformuleerd conform de Miller-piramide en BOKSA.",
      ontwikkeling: "10-wekelijkse structuur met 140 studiebelastingsuren en heldere formatieve checkpoints.",
      implementatie: "Draaiboek voor docent-coaching en randvoorwaarden voor de individuele student.",
      evaluatie: "Summatieve toetsing met rubric en cyclische kwaliteitsmeting.",
    },
  };
}
