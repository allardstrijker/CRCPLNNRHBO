import {
  StrategischThema,
  Beroepsprofiel,
  UploadedDocumentItem,
  Kerntaak,
  Deeltaak,
} from "../types";

export const DEELTAAK_MIN_THEMES = 1;
export const DEELTAAK_MAX_THEMES = 3;

/**
 * Domein-specifieke semantische analyse en koppelingen voor Strategische Thema's (ST 1, ST 2, etc.)
 * Gebaseerd op geüploade aanvullende beleids-, visie- en toetskaders en het opleidingsdomein.
 */

export interface SemanticMatchItem {
  code: string;
  titel: string;
  score: number;
  matchedConcepts: string[];
  rationale: string;
}

export interface ThemeLinkAnalysisResult {
  themaId: string;
  themaCode: string;
  themaTitel: string;
  matchedKT: SemanticMatchItem[];
  matchedDT: SemanticMatchItem[];
  matchedEP: SemanticMatchItem[];
}

/**
 * Domein-specifieke semantische conceptwoordenboeken voor strategische HBO-thema's
 */
const DOMAIN_CONCEPT_DICTIONARIES: Record<string, string[]> = {
  duurzaamheid: [
    "duurza", "circul", "klimaat", "esg", "mvo", "milieu", "ecolog", "levenscyclus",
    "maatschapp", "verantwoord", "energie", "afval", "grondstoff", "hergebruik",
    "footprint", "biodivers", "co2", "planet", "transitie", "impact", "csr", "groen"
  ],
  digitalisering: [
    "ai", "artifici", "data", "digita", "algoritme", "automati", "tech", "software",
    "dashboard", "informatie", "cyber", "security", "privacy", "avg", "machine learning",
    "ict", "architectuur", "model", "cloud", "systeem", "prompt", "code", "app"
  ],
  interdisciplinair: [
    "interdisciplin", "multidisciplin", "samenwerk", "team", "co-creatie", "stakeholder",
    "keten", "communicat", "leiderschap", "agile", "scrum", "wendbaar", "partners",
    "integraal", "grensoverschrijdend", "coördinatie", "netwerk", "dialoog", "cross"
  ],
  onderzoek: [
    "onderzoek", "method", "analyse", "evidence", "evalu", "data-analyse", "literatuur",
    "bron", "toets", "valider", "wetenschap", "verantwoording", "experiment", "synthese",
    "onderzoeksplan", "hypothese", "kritisch", "methodolog", "diagnose"
  ],
  inclusie: [
    "inclusi", "divers", "ethie", "moreel", "toegankelijk", "integriteit", "waarde",
    "norm", "beroepscode", "gelijke kansen", "discriminatie", "empathie", "intercultureel",
    "kwaliteit", "borging", "rechtvaardig", "burger", "cliënt", "patiënt"
  ]
};

/**
 * Normaliseer een code (bijv. "KT 1" -> "KT1") voor robuuste vergelijking
 */
export const normalizeTaskCode = (code: string): string =>
  (code || "").replace(/\s+/g, "").toUpperCase();

/**
 * Bereken semantische overeenkomst tussen een stuk tekst en de concepten van een strategisch thema
 */
function calculateSemanticScore(
  text: string,
  themeConcepts: string[],
  themeTitleWords: string[]
): { score: number; matchedConcepts: string[] } {
  if (!text) return { score: 0, matchedConcepts: [] };
  const lower = text.toLowerCase();
  const matched: string[] = [];
  let score = 0;

  // Check domeinconcepten
  for (const concept of themeConcepts) {
    if (lower.includes(concept.toLowerCase())) {
      matched.push(concept);
      score += 25;
    }
  }

  // Check woorden uit thetitel (minimaal 4 letters)
  for (const w of themeTitleWords) {
    if (w.length >= 4 && lower.includes(w.toLowerCase())) {
      if (!matched.includes(w)) matched.push(w);
      score += 35;
    }
  }

  return { score: Math.min(100, score), matchedConcepts: Array.from(new Set(matched)) };
}

/**
 * Haal alle gekoppelde strategische thema's op voor een specifieke deeltaak
 * (combineert dt.strategischeThemas en thema.koppelingen.deeltaken zonder duplicaten).
 */
export function getDeeltaakLinkedThemas(
  dt: Pick<Deeltaak, "code" | "strategischeThemas">,
  availableThemes: StrategischThema[]
): StrategischThema[] {
  const safeThemes = Array.isArray(availableThemes) ? availableThemes : [];
  const normDt = normalizeTaskCode(dt.code);
  return safeThemes.filter(
    (st) =>
      (dt.strategischeThemas || []).some(
        (c) => normalizeTaskCode(c) === normalizeTaskCode(st.code) || c === st.id
      ) ||
      (st.koppelingen?.deeltaken || []).some((c) => normalizeTaskCode(c) === normDt)
  );
}

/**
 * Bouwt het conceptprofiel (trefwoorden + titelwoorden) van een strategisch thema
 */
function buildThemeConceptProfile(thema: StrategischThema): {
  conceptList: string[];
  titleWords: string[];
} {
  const themeText = `${thema.titel} ${thema.beschrijving} ${thema.kernbegrippen?.join(" ") || ""} ${thema.relevantieHBO || ""}`.toLowerCase();
  const activeConcepts = new Set<string>();

  thema.kernbegrippen?.forEach((kb) => {
    if (kb.trim().length >= 3) activeConcepts.add(kb.trim().toLowerCase());
  });

  Object.entries(DOMAIN_CONCEPT_DICTIONARIES).forEach(([key, terms]) => {
    const hits = terms.filter((t) => themeText.includes(t));
    if (hits.length > 0 || themeText.includes(key)) {
      terms.forEach((t) => activeConcepts.add(t));
    }
  });

  const titleWords = (thema.titel || "")
    .toLowerCase()
    .replace(/[^a-z0-9à-ÿ\s]/gi, " ")
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 4 &&
        !["voor", "door", "naar", "over", "thema", "strategisch"].includes(w)
    );

  return {
    conceptList: Array.from(activeConcepts),
    titleWords,
  };
}

/**
 * Zorgt dat elke deeltaak minimaal 1 en maximaal 3 strategische thema's gekoppeld krijgt,
 * op basis van semantische overeenkomst (en behoud van geldige bestaande koppelingen).
 * Synchroniseert zowel `dt.strategischeThemas` als `thema.koppelingen.deeltaken`.
 */
export function autoLinkDeeltakenToThemes(
  kerntaken: Kerntaak[],
  themas: StrategischThema[],
  options: { preserveExistingValid?: boolean } = { preserveExistingValid: true }
): {
  updatedKerntaken: Kerntaak[];
  updatedThemas: StrategischThema[];
  adjustedCount: number;
} {
  const safeThemas = Array.isArray(themas) ? themas : [];
  const safeKerntaken = Array.isArray(kerntaken) ? kerntaken : [];

  if (safeThemas.length === 0) {
    return { updatedKerntaken: safeKerntaken, updatedThemas: safeThemas, adjustedCount: 0 };
  }

  const themeProfiles = safeThemas.map((t) => ({
    thema: t,
    ...buildThemeConceptProfile(t),
  }));

  let adjustedCount = 0;
  let roundRobinCursor = 0;

  const deeltaakToCodes = new Map<string, string[]>();

  const updatedKerntaken = safeKerntaken.map((kt) => ({
    ...kt,
    deeltaken: (kt.deeltaken || []).map((dt) => {
      const existingLinked = getDeeltaakLinkedThemas(dt, safeThemas).map((t) => t.code);

      if (
        options.preserveExistingValid &&
        existingLinked.length >= DEELTAAK_MIN_THEMES &&
        existingLinked.length <= DEELTAAK_MAX_THEMES
      ) {
        deeltaakToCodes.set(normalizeTaskCode(dt.code), existingLinked);
        return {
          ...dt,
          strategischeThemas: existingLinked,
        };
      }

      adjustedCount++;

      // Score alle thema's t.o.v. deze deeltaak + bovenliggende kerntaak
      const dtText = `${dt.code} ${dt.titel} ${dt.beschrijving || ""} ${kt.titel || ""}`;
      const scored = themeProfiles.map((tp, idx) => {
        const match = calculateSemanticScore(dtText, tp.conceptList, tp.titleWords);
        const ktLinked =
          (kt.strategischeThemas || []).includes(tp.thema.code) ||
          (tp.thema.koppelingen?.kerntaken || []).some(
            (kc) => normalizeTaskCode(kc) === normalizeTaskCode(kt.code)
          );
        const alreadyLinked = existingLinked.includes(tp.thema.code);
        const bonus = (ktLinked ? 18 : 0) + (alreadyLinked ? 15 : 0);
        return {
          code: tp.thema.code,
          score: match.score + bonus,
          idx,
        };
      });

      scored.sort((a, b) => b.score - a.score);

      let chosen: string[];
      if (existingLinked.length > DEELTAAK_MAX_THEMES) {
        // Trim naar maximaal 3 hoogst scorende thema's uit de bestaande selectie
        chosen = scored
          .filter((s) => existingLinked.includes(s.code))
          .slice(0, DEELTAAK_MAX_THEMES)
          .map((s) => s.code);
      } else {
        // Kies de best scorende thema's (min 1, max 3; typisch 1-2 bij duidelijke match)
        const strongMatches = scored
          .filter((s) => s.score >= 25)
          .slice(0, DEELTAAK_MAX_THEMES)
          .map((s) => s.code);

        if (strongMatches.length >= DEELTAAK_MIN_THEMES) {
          chosen = strongMatches;
        } else {
          // Zorg voor spreiding over alle beschikbare thema's als tekstuele overlap klein is
          const primary =
            scored[0]?.score > 0
              ? scored[0].code
              : safeThemas[roundRobinCursor % safeThemas.length].code;
          roundRobinCursor++;
          chosen = [primary];
          if (safeThemas.length >= 2 && scored[1] && scored[1].score >= 15) {
            chosen.push(scored[1].code);
          }
        }
      }

      const uniqueChosen = Array.from(new Set(chosen)).slice(0, DEELTAAK_MAX_THEMES);
      deeltaakToCodes.set(normalizeTaskCode(dt.code), uniqueChosen);

      return {
        ...dt,
        strategischeThemas: uniqueChosen,
      };
    }),
  }));

  // Rebuild thema.koppelingen.deeltaken vanuit de gegarandeerde 1-3 mapping per deeltaak
  const updatedThemas = safeThemas.map((thema) => {
    const linkedDtCodes: string[] = [];
    updatedKerntaken.forEach((kt) => {
      (kt.deeltaken || []).forEach((dt) => {
        const codes = deeltaakToCodes.get(normalizeTaskCode(dt.code)) || dt.strategischeThemas || [];
        if (codes.some((c) => normalizeTaskCode(c) === normalizeTaskCode(thema.code))) {
          linkedDtCodes.push(dt.code);
        }
      });
    });
    return {
      ...thema,
      koppelingen: {
        ...thema.koppelingen,
        deeltaken: Array.from(new Set(linkedDtCodes)),
      },
    };
  });

  return { updatedKerntaken, updatedThemas, adjustedCount };
}

/**
 * Grondige semantische analyse en automatische koppeling van Strategische Thema's
 * aan Kerntaken (Stap 3), Deeltaken (Stap 4) en Prestaties op Eindniveau (Stap 5).
 */
export function analyzeAndLinkStrategischeThemas(
  themas: StrategischThema[],
  kerntaken: Kerntaak[]
): {
  updatedThemas: StrategischThema[];
  report: ThemeLinkAnalysisResult[];
} {
  const report: ThemeLinkAnalysisResult[] = [];
  const safeThemas = Array.isArray(themas) ? themas : [];
  const safeKerntaken = Array.isArray(kerntaken) ? kerntaken : [];

  const updatedThemas = safeThemas.map((thema, themeIdx) => {
    // 1. Bepaal het conceptuele profiel van dit thema
    const themeText = `${thema.titel} ${thema.beschrijving} ${thema.kernbegrippen?.join(" ") || ""} ${thema.relevantieHBO || ""}`.toLowerCase();
    
    // Verzamel relevante concepten uit alle relevante categorieën
    const activeConcepts = new Set<string>();
    
    // Voeg expliciet gedefinieerde kernbegrippen toe
    thema.kernbegrippen?.forEach((kb) => {
      if (kb.trim().length >= 3) activeConcepts.add(kb.trim().toLowerCase());
    });

    // Detecteer welke domeinwoordenboeken van toepassing zijn
    Object.entries(DOMAIN_CONCEPT_DICTIONARIES).forEach(([key, terms]) => {
      const hits = terms.filter((t) => themeText.includes(t));
      if (hits.length > 0 || themeText.includes(key)) {
        terms.forEach((t) => activeConcepts.add(t));
      }
    });

    // Woorden uit de titel
    const titleWords = (thema.titel || "")
      .toLowerCase()
      .replace(/[^a-z0-9à-ÿ\s]/gi, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !["voor", "door", "naar", "over", "thema", "strategisch"].includes(w));

    const conceptList = Array.from(activeConcepts);

    // 2. Analyseer alle Kerntaken
    const ktScores: SemanticMatchItem[] = [];
    safeKerntaken.forEach((kt) => {
      // Analyseer kerntaaktekst
      const ktText = `${kt.code} ${kt.titel} ${kt.beschrijving || ""}`;
      const ktMatch = calculateSemanticScore(ktText, conceptList, titleWords);

      // Inspecteer ook de deeltaken onder deze kerntaak om dieperliggende hits mee te wegen
      let childBonus = 0;
      kt.deeltaken?.forEach((dt) => {
        const dtText = `${dt.titel} ${dt.beschrijving || ""}`;
        const dtMatch = calculateSemanticScore(dtText, conceptList, titleWords);
        if (dtMatch.score > 0) childBonus += Math.min(20, dtMatch.score * 0.2);
      });

      const totalKtScore = Math.min(100, ktMatch.score + childBonus);

      let rationale = "";
      if (ktMatch.matchedConcepts.length > 0) {
        rationale = `Match op kerntaakinhoud: '${ktMatch.matchedConcepts.slice(0, 4).join("', '")}'`;
      } else if (childBonus > 0) {
        rationale = "Match geconstateerd binnen onderliggende deeltaken";
      } else {
        rationale = `Kwalitatieve HBO-aansluiting op Zelcom-niveau ${kt.zelcomNiveau || "Midden"}`;
      }

      ktScores.push({
        code: kt.code,
        titel: kt.titel,
        score: Math.round(totalKtScore),
        matchedConcepts: ktMatch.matchedConcepts,
        rationale,
      });
    });

    // Sorteer kerntaken op score
    ktScores.sort((a, b) => b.score - a.score);

    // Bepaal de gekoppelde kerntaken:
    // Neem kerntaken met score >= 25, of minimaal de top 1-2 kerntaken als fallback
    let matchedKT = ktScores.filter((k) => k.score >= 25);
    if (matchedKT.length === 0 && ktScores.length > 0) {
      // Fallback: koppel de meest strategisch passende kerntaak op basis van positie/Zelcom
      const fallbackIdx = Math.min(themeIdx % ktScores.length, ktScores.length - 1);
      const chosen = ktScores[fallbackIdx];
      matchedKT = [{
        ...chosen,
        score: Math.max(20, chosen.score),
        rationale: `Strategisch toegewezen aan ${chosen.code} als primair dragende kerntaak`,
      }];
    }
    // Maximaal 3 kerntaken primair gekoppeld per thema om focus te houden
    if (matchedKT.length > 3) {
      matchedKT = matchedKT.slice(0, 3);
    }

    const matchedKTCodes = new Set(matchedKT.map((k) => normalizeTaskCode(k.code)));

    // 3. Analyseer alle Deeltaken (zowel binnen de gekoppelde kerntaken als daarbuiten)
    const dtScores: SemanticMatchItem[] = [];
    kerntaken.forEach((kt) => {
      const isParentKTMatched = matchedKTCodes.has(normalizeTaskCode(kt.code));
      kt.deeltaken?.forEach((dt) => {
        const dtText = `${dt.code} ${dt.titel} ${dt.beschrijving || ""}`;
        const dtMatch = calculateSemanticScore(dtText, conceptList, titleWords);
        
        let totalScore = dtMatch.score;
        if (isParentKTMatched) {
          totalScore += 20; // Bonus want valt onder primair gekoppelde kerntaak
        }

        let rationale = "";
        if (dtMatch.matchedConcepts.length > 0) {
          rationale = `Match op handelingsinhoud: '${dtMatch.matchedConcepts.slice(0, 3).join("', '")}'`;
        } else if (isParentKTMatched) {
          rationale = `Valt onder gekoppelde kerntaak ${kt.code}`;
        } else {
          rationale = "Algemene curriculaire relevantie";
        }

        dtScores.push({
          code: dt.code,
          titel: dt.titel,
          score: Math.min(100, Math.round(totalScore)),
          matchedConcepts: dtMatch.matchedConcepts,
          rationale,
        });
      });
    });

    dtScores.sort((a, b) => b.score - a.score);

    // Koppel deeltaken met hoge score of top deeltaken onder de gekoppelde kerntaken
    let matchedDT = dtScores.filter((d) => d.score >= 35);
    if (matchedDT.length === 0 && dtScores.length > 0) {
      // Zoek eerste deeltaak van gekoppelde KT of fallback
      const inMatchedKT = dtScores.find((d) => {
        const parentPrefix = d.code.replace(/[^\d.]/g, "").split(".")[0];
        return Array.from(matchedKTCodes).some((kc) => kc.includes(parentPrefix));
      });
      matchedDT = inMatchedKT ? [inMatchedKT] : [dtScores[0]];
    }

    const matchedDTCodes = new Set(matchedDT.map((d) => normalizeTaskCode(d.code)));

    // 4. Analyseer alle Prestaties op Eindniveau (Stap 5)
    const epScores: SemanticMatchItem[] = [];
    kerntaken.forEach((kt) => {
      kt.deeltaken?.forEach((dt) => {
        const isParentDTMatched = matchedDTCodes.has(normalizeTaskCode(dt.code));
        dt.prestaties?.forEach((p) => {
          const criteriaText = Array.isArray(p.beoordelingscriteria)
            ? p.beoordelingscriteria.join(" ")
            : `${p.toetscriteria || ""} ${p.toetscriterium || ""}`;
          const pText = `${p.code} ${p.omschrijving || ""} ${p.beschrijving || ""} ${p.titel || ""} ${criteriaText}`;
          const pMatch = calculateSemanticScore(pText, conceptList, titleWords);

          let totalScore = pMatch.score;
          if (isParentDTMatched) {
            totalScore += 25; // Bonus want valt onder gekoppelde deeltaak
          }

          let rationale = "";
          if (pMatch.matchedConcepts.length > 0) {
            rationale = `Toetscriteria toetsen '${pMatch.matchedConcepts.slice(0, 3).join("', '")}'`;
          } else if (isParentDTMatched) {
            rationale = `Eindprestatie van gekoppelde deeltaak ${dt.code}`;
          } else {
            rationale = "Authentiek beroepsproduct";
          }

          epScores.push({
            code: p.code,
            titel: p.omschrijving || p.beschrijving || p.titel || p.code,
            score: Math.min(100, Math.round(totalScore)),
            matchedConcepts: pMatch.matchedConcepts,
            rationale,
          });
        });
      });
    });

    epScores.sort((a, b) => b.score - a.score);

    let matchedEP = epScores.filter((e) => e.score >= 35);
    if (matchedEP.length === 0 && epScores.length > 0) {
      matchedEP = [epScores[0]];
    }
    // Maximaal 4 eindprestaties per thema
    if (matchedEP.length > 4) {
      matchedEP = matchedEP.slice(0, 4);
    }

    report.push({
      themaId: thema.id,
      themaCode: thema.code,
      themaTitel: thema.titel,
      matchedKT,
      matchedDT,
      matchedEP,
    });

    return {
      ...thema,
      koppelingen: {
        kerntaken: matchedKT.map((k) => k.code),
        deeltaken: matchedDT.map((d) => d.code),
        eindprestaties: matchedEP.map((e) => e.code),
      },
    };
  });

  // Garandeer na analyse dat elke deeltaak minimaal 1 en maximaal 3 thema's gekoppeld heeft
  if (safeKerntaken.length > 0 && updatedThemas.length > 0) {
    const dtToThemes = new Map<string, string[]>();
    safeKerntaken.forEach((kt) => {
      (kt.deeltaken || []).forEach((dt) => {
        const normDt = normalizeTaskCode(dt.code);
        const linked = updatedThemas
          .filter((t) =>
            (t.koppelingen?.deeltaken || []).some((c) => normalizeTaskCode(c) === normDt)
          )
          .map((t) => t.code);
        dtToThemes.set(normDt, linked);
      });
    });

    const { updatedKerntaken: syncedKts, updatedThemas: enforcedThemas } = autoLinkDeeltakenToThemes(
      safeKerntaken.map((kt) => ({
        ...kt,
        deeltaken: (kt.deeltaken || []).map((dt) => ({
          ...dt,
          strategischeThemas: dtToThemes.get(normalizeTaskCode(dt.code)) || dt.strategischeThemas || [],
        })),
      })),
      updatedThemas,
      { preserveExistingValid: true }
    );

    const syncedReport = report.map((item) => {
      const targetTheme = enforcedThemas.find((t) => t.id === item.themaId);
      const dtCodes = new Set((targetTheme?.koppelingen?.deeltaken || []).map(normalizeTaskCode));
      const extraDts: SemanticMatchItem[] = [];
      syncedKts.forEach((kt) => {
        (kt.deeltaken || []).forEach((dt) => {
          if (
            dtCodes.has(normalizeTaskCode(dt.code)) &&
            !item.matchedDT.some((m) => normalizeTaskCode(m.code) === normalizeTaskCode(dt.code))
          ) {
            extraDts.push({
              code: dt.code,
              titel: dt.titel,
              score: 50,
              matchedConcepts: [],
              rationale: "Gekoppeld om richtlijn (min. 1 en max. 3 thema's per deeltaak) te borgen",
            });
          }
        });
      });
      return {
        ...item,
        matchedDT: [
          ...item.matchedDT.filter((m) => dtCodes.has(normalizeTaskCode(m.code))),
          ...extraDts,
        ],
      };
    });

    return { updatedThemas: enforcedThemas, report: syncedReport };
  }

  return { updatedThemas, report };
}

/**
 * Genereer standaard strategische thema's indien nog niet aanwezig.
 * Maakt direct gebruik van de semantische analyse voor sluitende koppelingen.
 */
export function generateDefaultStrategischeThemas(
  profile: Beroepsprofiel,
  uploadedDocs: UploadedDocumentItem[] = []
): StrategischThema[] {
  const themeTemplates = [
    {
      titel: "Duurzaamheid & Circulaire Economie",
      beschrijving:
        "Borging van maatschappelijk verantwoord ondernemen (MVO), circulaire grondstof- en processtromen, en ESG-rapportage binnen het domein.",
      kernbegrippen: ["Duurzaamheid", "Circulair", "ESG", "MVO", "Milieu-impact", "Transitie"],
      relevantieHBO:
        "Afgestudeerde HBO-bachelors zijn in staat duurzame keuzes te verantwoorden, ketens te verduurzamen en complexe ecologische dilemma's methodisch op te lossen.",
      didactischeAccenten:
        "Stimuleer toekomstgericht denken, meervoudige waardecreatie, maatschappelijke impact en ketenverantwoordelijkheid in onderwijsprojecten en authentieke praktijkopdrachten.",
      suggestieKT:
        "Integreer duurzaamheid expliciet in de analyserende en adviserende kerntaken (bijv. levenscyclusanalyse en circulaire businessmodellen).",
      suggestieDT:
        "Concrete deeltaak: 'Analyseren en reduceren van de ecologische voetafdruk en opstellen van een circulair transitieadvies'.",
      suggestieEP:
        "Prestatie: 'Een integraal verduurzamingsadviesrapport conform ESG-richtlijnen inclusief stakeholderanalyse'.",
      suggestieCursus:
        "Module Jaar 2 of Jaar 3: 'Duurzaam Transitiemanagement & Circulaire Innovatie' (5-10 EC).",
      suggestieBoksa: {
        kennis: "Circulaire economie principes, CSRD/ESG-wetgeving, LCA (Life Cycle Assessment) methodiek, SDG's.",
        vaardigheden: "Ketenanalyses uitvoeren, impactmeting, multi-criteriamatrix opstellen, verduurzamingsplannen presenteren.",
        houding: "Maatschappelijk verantwoordelijkheidsgevoel, rentmeesterschap, ethische alertheid en toekomstgericht denken.",
      },
    },
    {
      titel: "Digitalisering, Data-gedreven Werken & AI",
      beschrijving:
        "Toepassing van digitale innovaties, data-analyses, automatisering en verantwoorde kunstmatige intelligentie in de beroepspraktijk.",
      kernbegrippen: ["Digitalisering", "AI & Automatisering", "Data-analyse", "Informatiebeveiliging", "Ethiek", "Dashboards"],
      relevantieHBO:
        "HBO-professionals moeten kritisch en vaardig kunnen opereren in een technologisch gedreven beroepscontext en databronnen kunnen valideren.",
      didactischeAccenten:
        "Ontwikkel datageletterdheid, ethisch reflectievermogen t.a.v. technologie en praktische bekwaamheid met verantwoorde AI-tools, dataverwerking en dashboards.",
      suggestieKT:
        "Veranker datagedreven besluitvorming in de kerntaken die gaan over procesoptimalisatie, diagnostiek of beleidsontwerp.",
      suggestieDT:
        "Concrete deeltaak: 'Verzamelen, valideren en interpreteren van proces- en gebruikersdata met moderne tooling'.",
      suggestieEP:
        "Prestatie: 'Een interactief dashboard en data-analyseverslag met gevalideerde beleidsaanbevelingen'.",
      suggestieCursus:
        "Module Jaar 1 of Jaar 2: 'Toegepaste Data-analyse, Digitale Systemen & Verantwoorde AI' (5 EC).",
      suggestieBoksa: {
        kennis: "Data-analysemodellen, AVG & cyberveiligheid, AI-grondbeginselen (LLMs, voorspellende modellen), prompt engineering.",
        vaardigheden: "Data cleaning, dashboarding (BI), statistische interpretatie, kritische validatie van AI-outputs.",
        houding: "Kritische onderzoekende houding t.a.v. algoritmen, privacybewustzijn en technologische nieuwsgierigheid.",
      },
    },
    {
      titel: "Interdisciplinaire Samenwerking & Wendbaar Vakmanschap",
      beschrijving:
        "Samenwerken over vak- en instellingsgrenzen heen met diverse stakeholders aan complexe maatschappelijke vraagstukken.",
      kernbegrippen: ["Interdisciplinair", "Agile & Wendbaarheid", "Co-creatie", "Stakeholderregie", "Communicatie", "Teamdynamiek"],
      relevantieHBO:
        "Complexe vraagstukken kunnen niet meer vanuit één discipline worden opgelost; afgestudeerden moeten bruggen kunnen slaan en processen kunnen regisseren.",
      didactischeAccenten:
        "Integreer cross-sectorale samenwerking, co-creatie met externe stakeholders, communicatieve flexibiliteit en wendbare methodieken (Agile/Scrum).",
      suggestieKT:
        "Koppel aan de regisserende kerntaak (Zelcom: Sturen & Adviseren) en de verplichte 30 EC interdisciplinaire module in Jaar 3.",
      suggestieDT:
        "Concrete deeltaak: 'Regisseren van multidisciplinaire overleggen en co-creatiesessies met externe ketenpartners'.",
      suggestieEP:
        "Prestatie: 'Een interdisciplinair innovatie-ontwerp gerealiseerd in samenwerking met minimaal 2 andere disciplines'.",
      suggestieCursus:
        "Verplichte module Jaar 3: 'Interdisciplinair Innovatielab & Maatschappelijke Transities' (30 EC).",
      suggestieBoksa: {
        kennis: "Interdisciplinaire samenwerkingsmodellen, conflicthantering, stakeholdertheorie, Agile/Scrum methodiek.",
        vaardigheden: "Constructief debatteren, grensoverschrijdend communiceren, leidinggeven aan diverse teams, visuele facilitatie.",
        houding: "Empathisch vermogen, respect voor andermans vakkennis, openheid voor feedback en flexibiliteit.",
      },
    },
    {
      titel: "Onderzoekend Vermogen & Evidence-Informed Handelen",
      beschrijving:
        "Onderbouwen van beroepshandelen met betrouwbare bronnen, methodisch kwalitatief/kwantitatief onderzoek en praktijkvalidatie.",
      kernbegrippen: ["Onderzoekend Vermogen", "Evidence-Informed", "Methodologie", "Bronkritiek", "Validatie", "Evaluatie"],
      relevantieHBO:
        "Startbekwame bachelors nemen beslissingen op basis van feiten, valideerbare praktijkdata en vakliteratuur in plaats van aannames.",
      didactischeAccenten:
        "Veranker een onderzoekende en nieuwsgierige grondhouding, methodologische zorgvuldigheid en kritische bronvalidatie in alle leerjaren.",
      suggestieKT:
        "Verweef onderzoekend vermogen als funderend element in alle ontwerptaken en de afstudeerfase.",
      suggestieDT:
        "Concrete deeltaak: 'Methodisch ontwerpen, uitvoeren en analyseren van een praktijkgericht praktijkonderzoek'.",
      suggestieEP:
        "Prestatie: 'Een evidence-informed adviesrapport inclusief methodologische verantwoording en triangulatie'.",
      suggestieCursus:
        "Onderzoeksleerlijn door de jaren heen met een synthese in de afstudeermodule van Jaar 4.",
      suggestieBoksa: {
        kennis: "Kwalitatieve en kwantitatieve onderzoeksmethoden, bronkritiek, ethische toetsing, validiteit en betrouwbaarheid.",
        vaardigheden: "Interviews afnemen, enquêteren, coderen, bronnenonderzoek, wetenschappelijke literatuur synthetiseren.",
        houding: "Kritisch-analytische blik, intellectuele integriteit, nieuwsgierigheid en feitenoriëntatie.",
      },
    },
  ];

  const docNames = uploadedDocs.map((d) => d.name);
  const kerntaken = profile.kerntaken || [];

  // Bouw initieel de StrategischThema objecten
  const initialThemas: StrategischThema[] = themeTemplates.map((tpl, index) => {
    const nummer = index + 1;
    const code = `ST ${nummer}`;
    const bronnen = docNames.length > 0
      ? [docNames[index % docNames.length], "Opleidingsprofiel"]
      : ["Opleidingskader & Visiedocumenten", profile.titel || "Landelijk Opleidingsprofiel"];

    return {
      id: `st-${nummer}-${Date.now().toString(36)}`,
      code,
      nummer,
      titel: tpl.titel,
      beschrijving: tpl.beschrijving,
      bronDocumenten: bronnen,
      kernbegrippen: tpl.kernbegrippen,
      relevantieHBO: tpl.relevantieHBO,
      didactischeAccenten: tpl.didactischeAccenten,
      koppelingen: {
        kerntaken: [],
        deeltaken: [],
        eindprestaties: [],
      },
      suggesties: {
        kerntaken: tpl.suggestieKT,
        deeltaken: tpl.suggestieDT,
        eindprestaties: tpl.suggestieEP,
        cursussen: tpl.suggestieCursus,
        boksa: tpl.suggestieBoksa,
      },
    };
  });

  // Voer direct de geavanceerde semantische analyse uit op de kerntaken
  if (kerntaken.length > 0) {
    const { updatedThemas } = analyzeAndLinkStrategischeThemas(initialThemas, kerntaken);
    return updatedThemas;
  }

  return initialThemas;
}

/**
 * Prompt Generator voor het opvragen van gerichte AI-prompts
 * bij de verschillende onderdelen van een Strategisch Thema.
 */
export type PromptType =
  | "integrale-inbedding"
  | "kerntaken"
  | "deeltaken"
  | "eindprestaties"
  | "cursussen"
  | "boksa"
  | "stap1-overdracht";

export interface GeneratedPromptInfo {
  doel: string;
  titel: string;
  doelStap: string;
  promptText: string;
  toelichting: string;
}

export function generatePromptForThemePart(
  thema: StrategischThema,
  part: PromptType,
  profile: Beroepsprofiel
): GeneratedPromptInfo {
  const opleiding = profile.opleiding || profile.titel || "HBO Opleiding";
  const domein = profile.domein || "Hoger Beroepsonderwijs";
  const bronnen = thema.bronDocumenten?.join(", ") || "Aanvullende visie- en toetskaders";

  switch (part) {
    case "kerntaken":
      return {
        doel: "Vervolgstap naar Stap 3: Kerntaken",
        titel: `Prompt voor Kerntaken o.b.v. ${thema.code} (${thema.titel})`,
        doelStap: "Stap 3: Kerntaken & Beroepsbeschrijvingen",
        toelichting: "Gebruik deze prompt om het strategische thema te verankeren in substantiële kerntaken die de beroepsverantwoordelijkheden op NLQF 6-niveau dekken.",
        promptText: `Als ervaren HBO Onderwijskundig Ontwerper vraag ik je om de kerntaken voor de opleiding '${opleiding}' (${domein}, NLQF 6) te verrijken op basis van Strategisch Thema '${thema.code}: ${thema.titel}'.

CONTEXT EN BRONNEN:
- Opleiding: ${opleiding} (Domein: ${domein})
- Strategisch Thema: ${thema.code} - ${thema.titel}
- Beschrijving Thema: ${thema.beschrijving}
- Kernbegrippen: ${thema.kernbegrippen?.join(", ") || "Geen specifieke begrippen"}
- Gekoppelde documenten: ${bronnen}
- Suggestie vanuit beleidsanalyse: ${thema.suggesties.kerntaken}

INSTRUCTIE VOOR DE VERVOLGSTAP (Stap 3: Kerntaken):
1. Formuleer minimaal 1 nieuwe kerntaak OF herformuleer bestaande kerntaken zodat '${thema.code}' integraal en herkenbaar is verankerd in de beroepsverantwoordelijkheden van de afgestudeerde bachelor.
2. Zorg dat elke kerntaak een op zichzelf staand beroepsdomein beschrijft zonder stappen, fasen of onderlinge volgordelijkheid (gebruik géén 'Stap 1:', 'Fase 1:', 'Eerst...' of 'Vervolgens...').
3. Zorg voor een substantiële beschrijving (minstens 3 alinea's) die ingaat op:
   - De maatschappelijke/professionele context en noodzaak van dit thema;
   - De concrete beroepsactiviteiten en besluitvormingsprocessen;
   - Het Zelcom-niveau (Propedeuse/Uitvoeren, Hoofdfase 1/Ontwerpen, of Hoofdfase 2/Sturen & Adviseren).
4. Let op: BOKSA (kennis/vaardigheden/houding) hoort hier NOG NIET thuis; focus zuiver op de beroepstaken en verantwoordelijkheden.

Geef het resultaat overzichtelijk weer in het formaat van de curriculumtool:
Code (bijv. KT...), Titel, Zelcom-niveau, en Kerntaakbeschrijving.`,
      };

    case "deeltaken":
      return {
        doel: "Vervolgstap naar Stap 4: Deeltaken per Kerntaak",
        titel: `Prompt voor Deeltaken o.b.v. ${thema.code} (${thema.titel})`,
        doelStap: "Stap 4: Deeltaken per Kerntaak",
        toelichting: "Gebruik deze prompt om concrete deeltaken uit te werken als op zichzelf uit te voeren onderdelen van een kerntaak zonder volgordelijkheid.",
        promptText: `Als HBO Onderwijskundig Ontwerper vraag ik je om concrete deeltaken uit te werken voor de opleiding '${opleiding}' op basis van Strategisch Thema '${thema.code}: ${thema.titel}'.

CONTEXT:
- Opleiding: ${opleiding} (NLQF 6)
- Strategisch Thema: ${thema.code} - ${thema.titel}
- Kernbegrippen: ${thema.kernbegrippen?.join(", ")}
- Gekoppelde Kerntaak codes: ${thema.koppelingen.kerntaken.join(", ") || "Relevante kerntaken"}
- Suggestie voor deeltaken: ${thema.suggesties.deeltaken}

INSTRUCTIE VOOR DE VERVOLGSTAP (Stap 4: Deeltaken):
1. Werk 2 tot 8 concrete deeltaken uit die op zichzelf uit te voeren onderdelen zijn van de gekoppelde kerntaken en '${thema.code}' operationaliseren in de beroepspraktijk.
2. Vermijd stappen en onderlinge volgordelijkheid: formuleer géén 'Stap 1:', 'Stap 2:', fasen of opeenvolgende volgorde in de deeltaken.
3. Koppel aan elke deeltaak minimaal 1 en maximaal 3 strategische thema's (waaronder '${thema.code}').
4. Formuleer per deeltaak:
   - Code (bijv. DT1.2, DT2.3);
   - Een actieve titel zonder stap-aanduiding (bijv. 'Circulaire materiaalstromen analyseren');
   - Een heldere, zelfstandig leesbare deeltaakbeschrijving van de beroepsactiviteit en context (zonder stappenplan);
   - Het Zelcom-niveau van zelfstandigheid en complexiteit;
   - Gekoppelde Strategische Thema's (min. 1, max. 3).
5. Waarborg dat de deeltaken direct voorbereiden op de prestaties op eindniveau (Stap 5).`,
      };

    case "eindprestaties":
      return {
        doel: "Vervolgstap naar Stap 5: Prestaties op Eindniveau",
        titel: `Prompt voor Eindprestaties & Toetscriteria o.b.v. ${thema.code}`,
        doelStap: "Stap 5: Prestaties op Eindniveau",
        toelichting: "Gebruik deze prompt om meetbare, authentieke eindprestaties en beoordelingscriteria op te stellen.",
        promptText: `Als HBO Onderwijskundig Toetsexpert vraag ik je om authentieke prestaties op eindniveau (en toetscriteria) te formuleren voor '${opleiding}' op basis van Strategisch Thema '${thema.code}: ${thema.titel}'.

CONTEXT:
- Opleiding: ${opleiding} (NLQF 6, HBO Bachelor)
- Strategisch Thema: ${thema.code} - ${thema.titel}
- Relevantie voor bachelor: ${thema.relevantieHBO}
- Suggestie voor eindprestaties: ${thema.suggesties.eindprestaties}

INSTRUCTIE VOOR DE VERVOLGSTAP (Stap 5: Prestaties op Eindniveau):
1. Formuleer per gekoppelde deeltaak maximaal 1 tot 2 op zichzelf staande prestaties op eindniveau van de bacheloropleiding, zonder stappen, fasen of onderlinge volgordelijkheid (vermijd 'Stap 1:', 'Fase 1:', 'Eerst...' of 'Vervolgens...').
2. Zorg dat elke prestatie:
   - Een authentiek beroepsproduct of beroepshandeling beschrijft (bijv. adviesrapport, data-analyse, implementatieplan);
   - Aantoont dat de student '${thema.code}' zelfstandig beheerst op startbekwaam bachelorniveau;
   - Voorzien is van 3 tot 5 concrete beoordelingscriteria (rubric-aspecten) die het kwaliteitsniveau 'voldoende' en 'goed' markeren.
3. Sluit aan bij het Miller-niveau 'Shows How' of 'Does'.`,
      };

    case "cursussen":
      return {
        doel: "Vervolgstap naar Stap 6 & 8: Opleidingsprogramma & Cursusprogramma",
        titel: `Prompt voor Cursus- & Moduleontwerp o.b.v. ${thema.code}`,
        doelStap: "Stap 6: Opleidingsprogramma & Stap 8: Cursusprogramma",
        toelichting: "Gebruik deze prompt om het strategische thema te vertalen naar aantrekkelijke cursussen (5-30 EC) verdeeld over de leerjaren.",
        promptText: `Als HBO Curriculum Ontwerper vraag ik je om cursussen en leertrajecten te ontwerpen voor '${opleiding}' waarin Strategisch Thema '${thema.code}: ${thema.titel}' centraal staat.

CURRICULUMKADERS:
- Opleiding: ${opleiding} (60 EC per voltijd leerjaar)
- Ontwerprichtlijn 1: ~1 deeltaak per 5 EC (cursussen van 5 t/m 30 EC)
- Ontwerprichtlijn 2 (Leerjaar 1): maak cursussen bij voorkeur 5 EC en beslist niet groter dan 10 EC
- 30 EC interdisciplinaire cursus in Jaar 3 (bij 240 EC bachelor)
- Strategisch Thema: ${thema.code} - ${thema.titel}
- Didactische suggestie cursussen: ${thema.suggesties.cursussen}

INSTRUCTIE VOOR DE VERVOLGSTAP:
1. Stel een curriculaire leerlijn voor over de leerjaren:
   - Basis/Propedeuse: Oriënterende cursus / introductie;
   - Hoofdfase 1: Verdiepende beroepstaak;
   - Hoofdfase 2: Interdisciplinair semester of project;
   - Afstudeerfase: Afstudeeropdracht of complex adviesvraagstuk.
2. Geef per cursus: titel, aantal EC, leerjaar, periode, doelstelling, werkvormen en gewenste toetsvorm.`,
      };

    case "boksa":
      return {
        doel: "Vervolgstap naar Stap 7: Cursus BOKSA & Prestatie-indicatoren",
        titel: `Prompt voor BOKSA Specificatie o.b.v. ${thema.code}`,
        doelStap: "Stap 7: Cursus BOKSA & Prestatie-indicatoren",
        toelichting: "Gebruik deze prompt om de Body of Knowledge, Skills en Attitude voor dit strategische thema tot in detail uit te werken.",
        promptText: `Als HBO Vakdidacticus vraag ik je om de BOKSA (Body of Knowledge, Skills en Attitude) en prestatie-indicatoren uit te werken voor Strategisch Thema '${thema.code}: ${thema.titel}' binnen de opleiding '${opleiding}'.

THEMA DETAILS:
- Thema: ${thema.code} - ${thema.titel}
- Doelgroep: Startbekwame HBO Bachelors (NLQF 6)
- Kernbegrippen: ${thema.kernbegrippen?.join(", ")}
- Basis-BOKSA suggestie:
  * Kennis: ${thema.suggesties.boksa.kennis}
  * Vaardigheden: ${thema.suggesties.boksa.vaardigheden}
  * Houding: ${thema.suggesties.boksa.houding}

INSTRUCTIE VOOR DE VERVOLGSTAP (Stap 7: Cursus BOKSA):
1. Werk een gedetailleerde BOKSA-lijst uit:
   - Minimaal 4 specifieke theoretische concepten, wetten of modellen (Kennis);
   - Minimaal 4 praktische vaardigheden met handelingswerkwoorden (Vaardigheden);
   - Minimaal 3 professionele attitudes of ethische waarden (Houding).
2. Formuleer 2 op zichzelf staande prestatie-indicatoren zonder stappen, fasen of onderlinge volgordelijkheid (géén 'Stap 1:', 'Fase 1:', 'Eerst...' of 'Vervolgens...') volgens de standaard: 'De student toont aan dat hij/zij [werkwoord] [beroepstaak] met inachtneming van [BOKSA-kennis/attitude] op Miller-niveau Shows How/Does'.`,
      };

    case "stap1-overdracht":
    default:
      return {
        doel: "Integrale Overdracht naar Stap 3 (Kerntaken)",
        titel: `Integrale Transfer Prompt: Van ${thema.code} naar Stap 3 Kerntaken`,
        doelStap: "Stap 3: Kerntaken",
        toelichting: "Met deze complete prompt integreer je alle inzichten uit deze tussenstap direct in de officiële kerntakenlijst van Stap 3.",
        promptText: `Je bent de HBO Hoofdontwerper voor de opleiding '${opleiding}'. We hebben zojuist de aanvullende visie- en beleidsdocumenten geanalyseerd en het strategische thema '${thema.code}: ${thema.titel}' vastgesteld.

We gaan nu door naar STAP 3: KERNTAKEN & BESCHRIJVINGEN.

VOLLEDIGE THEMA BRIEFING:
- Code & Titel: ${thema.code} - ${thema.titel}
- Beschrijving: ${thema.beschrijving}
- Relevantie HBO: ${thema.relevantieHBO}
- Kernbegrippen: ${thema.kernbegrippen?.join(", ")}
- Gekoppelde documenten: ${bronnen}
- Didactische suggesties:
  * Kerntaken: ${thema.suggesties.kerntaken}
  * Deeltaken: ${thema.suggesties.deeltaken}
  * Prestaties: ${thema.suggesties.eindprestaties}
  * Cursussen: ${thema.suggesties.cursussen}
  * BOKSA Kennis: ${thema.suggesties.boksa.kennis}
  * BOKSA Vaardigheden: ${thema.suggesties.boksa.vaardigheden}
  * BOKSA Houding: ${thema.suggesties.boksa.houding}

OPDRACHT VOOR STAP 3:
Geef een compleet voorstel om dit thema naadloos te laten landen in Stap 3. Bepaal of we een aparte nieuwe kerntaak toevoegen (bijv. KT8 of KT9) of dat we bestaande kerntaken (${thema.koppelingen.kerntaken.join(", ") || "KT1 t/m KT7"}) uitbreiden.
Lever de volledige kerntaaktekst op, klaar om direct in te voeren in de curriculumtool.`,
      };
  }
}

