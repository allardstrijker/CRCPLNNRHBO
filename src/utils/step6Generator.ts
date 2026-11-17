import {
  CurriculumDossier,
  LeerjaarCurriculum,
  ModuleDetail,
  Kerntaak,
  Deeltaak,
  Eindprestatie,
  StrategischThema,
  ZelcomLevel,
  MillerLevel,
} from "../types";
import { formatCursusCode } from "./codeNumbering";
import { normalizeTaskCode } from "./strategischeThemasUtil";
import { generatePrestatiesForDeeltaak } from "../services/prestatieGenerator";

/**
 * Haalt alle eindprestaties op van de deeltaken die aan een cursus zijn gekoppeld.
 */
export function getCourseCoupledPrestaties(
  course: ModuleDetail,
  allKerntaken: Kerntaak[]
): Array<Eindprestatie & { deeltaakCode: string; deeltaakTitel: string; kerntaakCode: string }> {
  const coupledDtCodes = course.gekoppeldeDeeltaken || [];
  if (coupledDtCodes.length === 0) return [];

  const results: Array<Eindprestatie & { deeltaakCode: string; deeltaakTitel: string; kerntaakCode: string }> = [];

  allKerntaken.forEach((kt) => {
    (kt.deeltaken || []).forEach((dt) => {
      const isCoupled = coupledDtCodes.some(
        (code) => normalizeTaskCode(code) === normalizeTaskCode(dt.code)
      );

      if (isCoupled) {
        const pres =
          dt.prestaties && dt.prestaties.length > 0
            ? dt.prestaties
            : generatePrestatiesForDeeltaak(dt, kt.titel);

        pres.forEach((p) => {
          results.push({
            ...p,
            deeltaakCode: dt.code,
            deeltaakTitel: dt.titel,
            kerntaakCode: kt.code,
          });
        });
      }
    });
  });

  return results;
}

/**
 * Haalt alle strategische thema's op die relevant zijn voor een cursus:
 * - Direct gekoppeld aan cursus (via gekoppeldeStrategischeThemas of thema.koppelingen.cursussen)
 * - Indirect gekoppeld via de gekoppelde deeltaken, kerntaken of prestaties
 */
export function getCourseCoupledThemas(
  course: ModuleDetail,
  allThemas: StrategischThema[],
  allKerntaken: Kerntaak[]
): StrategischThema[] {
  if (!allThemas || allThemas.length === 0) return [];

  const directCodes = course.gekoppeldeStrategischeThemas || course.strategischeThemas || [];
  const coupledDtCodes = (course.gekoppeldeDeeltaken || []).map(normalizeTaskCode);
  const coupledKtCodes = (course.gekoppeldeKerntaken || []).map(normalizeTaskCode);
  const coupledPrestaties = getCourseCoupledPrestaties(course, allKerntaken).map((p) =>
    normalizeTaskCode(p.code)
  );

  return allThemas.filter((st) => {
    // 1. Direct gekoppeld aan cursus
    if (directCodes.includes(st.code) || directCodes.includes(st.id)) return true;
    if (
      (st.koppelingen?.cursussen || []).some(
        (c) => normalizeTaskCode(c) === normalizeTaskCode(course.code)
      )
    ) {
      return true;
    }

    // 2. Gekoppeld via deeltaken van deze cursus
    if (
      (st.koppelingen?.deeltaken || []).some((dt) => coupledDtCodes.includes(normalizeTaskCode(dt)))
    ) {
      return true;
    }

    // 3. Gekoppeld via prestaties van deze cursus
    if (
      (st.koppelingen?.prestaties || []).some((p) => coupledPrestaties.includes(normalizeTaskCode(p))) ||
      (st.koppelingen?.eindprestaties || []).some((p) =>
        coupledPrestaties.includes(normalizeTaskCode(p))
      )
    ) {
      return true;
    }

    // 4. Gekoppeld via kerntaken van deze cursus
    if (
      (st.koppelingen?.kerntaken || []).some((kt) => coupledKtCodes.includes(normalizeTaskCode(kt)))
    ) {
      return true;
    }

    return false;
  });
}

/**
 * Genereert of synchroniseert de cursussen voor Stap 6 (Opleidingsprogramma):
 * - scope "all": bouwt het complete toetsprogramma op over de leerjaren met evenredige deeltaakverdeling, prestaties en thema's
 * - scope "year": bouwt alleen het gekozen leerjaar op (60 EC)
 * - scope "sync": behoudt bestaande cursussen, maar koppelt ontbrekende deeltaken, prestaties en thema's
 */
export function generateStep6CurriculumModules(
  dossier: CurriculumDossier,
  scope: "all" | "year" | "sync" = "all",
  targetYear: number = 1
): { updatedLeerjaren: LeerjaarCurriculum[]; count: number; message: string } {
  const profile = dossier.beroepsprofiel;
  const allKerntaken = profile?.kerntaken || [];
  const allThemas = profile?.strategischeThemas || dossier.strategischeThemas || [];
  const targetEC = profile?.totaalEC || 240;

  // Flatten all deeltaken with parent kerntaak info
  const allDeeltakenList: Array<Deeltaak & { kerntaakCode: string; kerntaakTitel: string }> = [];
  allKerntaken.forEach((kt) => {
    (kt.deeltaken || []).forEach((dt) => {
      allDeeltakenList.push({
        ...dt,
        kerntaakCode: kt.code,
        kerntaakTitel: kt.titel,
      });
    });
  });

  // Als er nog geen deeltaken zijn, kunnen we niet koppelen
  if (allDeeltakenList.length === 0) {
    return {
      updatedLeerjaren: dossier.leerjaren || [],
      count: 0,
      message: "Geen deeltaken gevonden in het profiel. Voer eerst Stap 4 (Deeltaken) uit.",
    };
  }

  // Helper om passende deeltaken te selecteren voor een cursus
  const selectDeeltakenForCourse = (
    year: number,
    ec: number,
    startIndex: number,
    preferZelcom?: ZelcomLevel
  ): string[] => {
    const suggestedCount = Math.max(1, Math.round(ec / 5));
    const selected: string[] = [];

    // Filter candidate deeltaken op niveau indien beschikbaar
    let candidates = allDeeltakenList;
    if (preferZelcom) {
      const filtered = allDeeltakenList.filter((dt) => dt.zelcomNiveau === preferZelcom);
      if (filtered.length >= suggestedCount) {
        candidates = filtered;
      }
    }

    for (let i = 0; i < suggestedCount; i++) {
      const idx = (startIndex + i) % candidates.length;
      const dt = candidates[idx];
      if (dt && !selected.includes(dt.code)) {
        selected.push(dt.code);
      }
    }

    // Vul aan als round-robin doublures gaf
    if (selected.length < suggestedCount) {
      allDeeltakenList.forEach((dt) => {
        if (selected.length < suggestedCount && !selected.includes(dt.code)) {
          selected.push(dt.code);
        }
      });
    }

    return selected;
  };

  // Helper om strategische thema's te koppelen o.b.v. deeltaken & kerntaken
  const findRelevantThemes = (dtCodes: string[], ktCodes: string[]): string[] => {
    const linkedCodes = new Set<string>();

    allThemas.forEach((st) => {
      const isDtLinked = (st.koppelingen?.deeltaken || []).some((dt) =>
        dtCodes.map(normalizeTaskCode).includes(normalizeTaskCode(dt))
      );
      const isKtLinked = (st.koppelingen?.kerntaken || []).some((kt) =>
        ktCodes.map(normalizeTaskCode).includes(normalizeTaskCode(kt))
      );
      if (isDtLinked || isKtLinked) {
        linkedCodes.add(st.code);
      }
    });

    // Zorg dat altijd minstens 1 thema gekoppeld wordt als er thema's beschikbaar zijn
    if (linkedCodes.size === 0 && allThemas.length > 0) {
      const roundRobinThema = allThemas[(dtCodes.length + ktCodes.length) % allThemas.length];
      if (roundRobinThema) linkedCodes.add(roundRobinThema.code);
    }

    return Array.from(linkedCodes);
  };

  // =========================================================================
  // SCOPE: SYNC (Behoud bestaande cursussen, koppel ontbrekende deeltaken, prestaties en thema's)
  // =========================================================================
  if (scope === "sync") {
    let touchedCount = 0;
    let globalDtCursor = 0;

    const updated = (dossier.leerjaren || []).map((lj) => ({
      ...lj,
      modules: (lj.modules || []).map((mod) => {
        touchedCount++;
        const ec = mod.ec || 5;
        const suggestedCount = Math.max(1, Math.round(ec / 5));

        // 1. Deeltaken koppelen
        let deeltaken = mod.gekoppeldeDeeltaken || [];
        if (deeltaken.length === 0) {
          // Haal uit bestaande leerprestaties of selecteer passende deeltaken
          const fromPis = (mod.leerprestaties || [])
            .map((lp) => lp.gekoppeldeDeeltaak || lp.gekoppeldeDeeltaakCode)
            .filter(Boolean) as string[];

          if (fromPis.length > 0) {
            deeltaken = Array.from(new Set(fromPis));
          } else {
            deeltaken = selectDeeltakenForCourse(
              mod.leerjaar || lj.jaar,
              ec,
              globalDtCursor,
              mod.zelcomNiveau || (lj.jaar === 1 ? "Laag" : lj.jaar === 4 ? "Hoog" : "Midden")
            );
            globalDtCursor += suggestedCount;
          }
        }

        // 2. Kerntaken afleiden
        const kerntaken = Array.from(
          new Set(
            deeltaken
              .map((dtCode) => {
                const match = allDeeltakenList.find((d) => d.code === dtCode);
                return match ? match.kerntaakCode : dtCode.replace(/\.\d+.*$/, "");
              })
              .filter(Boolean)
          )
        );

        // 3. Strategische thema's koppelen
        let themas = mod.gekoppeldeStrategischeThemas || mod.strategischeThemas || [];
        if (themas.length === 0) {
          themas = findRelevantThemes(deeltaken, kerntaken);
        }

        // 4. Prestatie-indicatoren synchroniseren met prestaties van de deeltaken
        let pis = mod.leerprestaties || [];
        if (pis.length === 0) {
          const coupledPres = getCourseCoupledPrestaties(
            { ...mod, gekoppeldeDeeltaken: deeltaken },
            allKerntaken
          );

          if (coupledPres.length > 0) {
            pis = coupledPres.slice(0, Math.min(6, suggestedCount * 2)).map((p, idx) => ({
              id: `pi-${mod.code}-${idx + 1}`,
              code: `${mod.code}.PI${idx + 1}`,
              beschrijving: p.omschrijving || p.titel || `Prestatie-indicator voor ${p.code}`,
              formulering: p.omschrijving || p.titel || `Prestatie-indicator voor ${p.code}`,
              millerNiveau: mod.millerNiveau || (lj.jaar === 1 ? "Knows How" : lj.jaar === 4 ? "Does" : "Shows How"),
              bloomWerkwoord: lj.jaar === 1 ? "Toepassen" : lj.jaar === 4 ? "Realiseren" : "Analyseren",
              gekoppeldeDeeltaak: p.deeltaakCode,
              gekoppeldeDeeltaakCode: p.deeltaakCode,
              gekoppeldePrestatieCode: p.code,
              gekoppeldePrestatieId: p.id,
              prestatieReferentie: p.titel || p.omschrijving,
              toetscriterium: p.toetscriterium || `Conform standaarden voor ${p.code}`,
              beoordelingscriteria: p.beoordelingscriteria || ["Inhoudelijke kwaliteit", "Methodische verantwoording"],
              strategischeThemas: themas,
            }));
          }
        }

        return {
          ...mod,
          gekoppeldeDeeltaken: deeltaken,
          gekoppeldeKerntaken: kerntaken.length > 0 ? kerntaken : mod.gekoppeldeKerntaken,
          gekoppeldeStrategischeThemas: themas,
          strategischeThemas: themas,
          leerprestaties: pis,
        };
      }),
    }));

    return {
      updatedLeerjaren: updated,
      count: touchedCount,
      message: `Alle ${touchedCount} bestaande cursussen zijn succesvol gesynchroniseerd met deeltaken, prestaties en strategische thema's!`,
    };
  }

  // =========================================================================
  // SCOPE: ALL of YEAR (Genereer verse, gebalanceerde cursussen)
  // =========================================================================
  const oplTitel = profile?.opleiding || "HBO Opleiding";
  const domein = profile?.domein || "Domein HBO";

  const buildYearModules = (
    year: number,
    startDtCursor: number,
    startCourseNumber: number = 1
  ): { modules: ModuleDetail[]; nextCursor: number; nextCourseNumber: number } => {
    let cursor = startDtCursor;
    let courseNum = startCourseNumber;
    const yearMods: ModuleDetail[] = [];

    if (year === 1) {
      // Leerjaar 1 (Propedeuse): bij voorkeur 5 EC per cursus (beslist <= 10 EC) -> 12 x 5 EC = 60 EC
      const templates = [
        { titel: `Oriëntatie & Beroepsbeeld ${oplTitel}`, periode: "Blok 1", weken: 10, miller: "Knows" as MillerLevel },
        { titel: `Basisconcepten & Vaktermen ${domein}`, periode: "Blok 1", weken: 10, miller: "Knows" as MillerLevel },
        { titel: `Beroepscommunicatie & Samenwerking`, periode: "Blok 1", weken: 10, miller: "Knows How" as MillerLevel },
        { titel: `Methodisch Analyseren Basis`, periode: "Blok 2", weken: 10, miller: "Knows How" as MillerLevel },
        { titel: `Onderzoeksvaardigheden & Databasis`, periode: "Blok 2", weken: 10, miller: "Knows How" as MillerLevel },
        { titel: `Casuïstiek & Praktijkoriëntatie ${domein}`, periode: "Blok 2", weken: 10, miller: "Knows How" as MillerLevel },
        { titel: `Ontwerpprincipes & Prototyping Basis`, periode: "Blok 3", weken: 10, miller: "Knows How" as MillerLevel },
        { titel: `Praktijkgericht Project Basis`, periode: "Blok 3", weken: 10, miller: "Shows How" as MillerLevel },
        { titel: `Kwaliteit & Standaarden in ${domein}`, periode: "Blok 3", weken: 10, miller: "Knows How" as MillerLevel },
        { titel: `Professioneel Handelen & Beroepsethiek`, periode: "Blok 4", weken: 10, miller: "Knows How" as MillerLevel },
        { titel: `Integrale Propedeusecasus`, periode: "Blok 4", weken: 10, miller: "Shows How" as MillerLevel },
        { titel: `Propedeuseportfolio & Reflectie`, periode: "Blok 4", weken: 10, miller: "Shows How" as MillerLevel },
      ];

      templates.forEach((tmpl, idx) => {
        const cCode = formatCursusCode(courseNum++);
        const dtSelected = selectDeeltakenForCourse(1, 5, cursor, "Laag");
        cursor += dtSelected.length;

        const ktSelected = Array.from(
          new Set(
            dtSelected.map((code) => {
              const dt = allDeeltakenList.find((d) => d.code === code);
              return dt ? dt.kerntaakCode : code.replace(/\.\d+.*$/, "");
            })
          )
        );

        const stSelected = findRelevantThemes(dtSelected, ktSelected);

        yearMods.push({
          id: `mod-y1-${idx + 1}-${Date.now()}`,
          code: cCode,
          titel: tmpl.titel,
          ec: 5,
          studiebelastingUur: 140,
          leerjaar: 1,
          periode: tmpl.periode,
          aantalWeken: tmpl.weken,
          niveau: "Laag",
          zelcomNiveau: "Laag",
          millerNiveau: tmpl.miller,
          korteBeschrijving: `Compacte 5 EC propedeusecursus waarin de student onder begeleiding methodisch werkt aan afgebakende beroepsvraagstukken conform Zelcom Laag en Miller ${tmpl.miller}.`,
          gekoppeldeKerntaken: ktSelected,
          gekoppeldeDeeltaken: dtSelected,
          gekoppeldeStrategischeThemas: stSelected,
          strategischeThemas: stSelected,
          leerprestaties: [],
          toetsing: {
            toetsvorm: tmpl.miller === "Knows" ? "Kennistoets & Casus" : "Beroepsproduct & Casusanalyse",
            millerNiveau: tmpl.miller,
            toetsmatrijs: [],
            beoordelingsschaal: "Cijfer 1.0 - 10.0",
          },
          weekplanning10Weken: [],
          onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
          oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
        });
      });
    } else if (year === 2) {
      // Leerjaar 2 (Hoofdfase 1): 4 x 15 EC = 60 EC
      const templates = [
        { titel: `Verdieping Beroepsspecialisatie in ${domein}`, periode: "Blok 1", weken: 10 },
        { titel: `Complexe Praktijkanalyse & Ontwerp`, periode: "Blok 2", weken: 10 },
        { titel: `Beroepspraktijkstage 1 (Beroepshandelen)`, periode: "Blok 3", weken: 10 },
        { titel: `Kwaliteitszorg, Data & Innovatie`, periode: "Blok 4", weken: 10 },
      ];

      templates.forEach((tmpl, idx) => {
        const cCode = formatCursusCode(courseNum++);
        const dtSelected = selectDeeltakenForCourse(2, 15, cursor, "Midden");
        cursor += dtSelected.length;

        const ktSelected = Array.from(
          new Set(
            dtSelected.map((code) => {
              const dt = allDeeltakenList.find((d) => d.code === code);
              return dt ? dt.kerntaakCode : code.replace(/\.\d+.*$/, "");
            })
          )
        );

        const stSelected = findRelevantThemes(dtSelected, ktSelected);

        yearMods.push({
          id: `mod-y2-${idx + 1}-${Date.now()}`,
          code: cCode,
          titel: tmpl.titel,
          ec: 15,
          studiebelastingUur: 420,
          leerjaar: 2,
          periode: tmpl.periode,
          aantalWeken: tmpl.weken,
          niveau: "Gemiddeld",
          zelcomNiveau: "Midden",
          millerNiveau: idx === 2 ? "Does" : "Shows How",
          korteBeschrijving: `Hoofdfase 1 module waarin de student deels nieuwe vraagstukken analyseert en zelfstandig ontwerpt conform Zelcom Midden en Miller Shows How.`,
          gekoppeldeKerntaken: ktSelected,
          gekoppeldeDeeltaken: dtSelected,
          gekoppeldeStrategischeThemas: stSelected,
          strategischeThemas: stSelected,
          leerprestaties: [],
          toetsing: {
            toetsvorm: "Beroepsproduct & Criteriumgericht Interview",
            millerNiveau: idx === 2 ? "Does" : "Shows How",
            toetsmatrijs: [],
            beoordelingsschaal: "Cijfer 1.0 - 10.0",
          },
          weekplanning10Weken: [],
          onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
          oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
        });
      });
    } else if (year === 3) {
      // Leerjaar 3: 30 EC Interdisciplinair + 30 EC Minor = 60 EC
      const c1Code = formatCursusCode(courseNum++);
      const dtSelected1 = selectDeeltakenForCourse(3, 30, cursor, "Midden");
      cursor += dtSelected1.length;
      const ktSelected1 = Array.from(
        new Set(
          dtSelected1.map((code) => {
            const dt = allDeeltakenList.find((d) => d.code === code);
            return dt ? dt.kerntaakCode : code.replace(/\.\d+.*$/, "");
          })
        )
      );
      const stSelected1 = findRelevantThemes(dtSelected1, ktSelected1);

      const c2Code = formatCursusCode(courseNum++);
      const dtSelected2 = selectDeeltakenForCourse(3, 30, cursor, "Midden");
      cursor += dtSelected2.length;
      const ktSelected2 = Array.from(
        new Set(
          dtSelected2.map((code) => {
            const dt = allDeeltakenList.find((d) => d.code === code);
            return dt ? dt.kerntaakCode : code.replace(/\.\d+.*$/, "");
          })
        )
      );
      const stSelected2 = findRelevantThemes(dtSelected2, ktSelected2);

      yearMods.push({
        id: `mod-y3-1-${Date.now()}`,
        code: c1Code,
        titel: `Interdisciplinaire Maatschappelijke Praktijkinnovatie`,
        ec: 30,
        studiebelastingUur: 840,
        leerjaar: 3,
        periode: "Semester 1",
        aantalWeken: 20,
        niveau: "Gemiddeld",
        zelcomNiveau: "Midden",
        millerNiveau: "Shows How",
        isInterdisciplinair: true,
        korteBeschrijving: `Groot 30 EC semesterproject waarin de student over domeingrenzen heen samenwerkt aan complexe maatschappelijke vraagstukken.`,
        gekoppeldeKerntaken: ktSelected1,
        gekoppeldeDeeltaken: dtSelected1,
        gekoppeldeStrategischeThemas: stSelected1,
        strategischeThemas: stSelected1,
        leerprestaties: [],
        toetsing: {
          toetsvorm: "Interdisciplinair Portfolio & Validatieassessment",
          millerNiveau: "Shows How",
          toetsmatrijs: [],
          beoordelingsschaal: "Cijfer 1.0 - 10.0",
        },
        weekplanning10Weken: [],
        onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
        oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
      });

      yearMods.push({
        id: `mod-y3-2-${Date.now()}`,
        code: c2Code,
        titel: `Profilering & Verdiepende Keuzeminor`,
        ec: 30,
        studiebelastingUur: 840,
        leerjaar: 3,
        periode: "Semester 2",
        aantalWeken: 20,
        niveau: "Gemiddeld",
        zelcomNiveau: "Midden",
        millerNiveau: "Shows How",
        korteBeschrijving: `Keuzeruimte van 30 EC ter profilering en verdieping van de student in een actueel specialisatiedomein.`,
        gekoppeldeKerntaken: ktSelected2,
        gekoppeldeDeeltaken: dtSelected2,
        gekoppeldeStrategischeThemas: stSelected2,
        strategischeThemas: stSelected2,
        leerprestaties: [],
        toetsing: {
          toetsvorm: "Minor-portfolio & Eindbeoordeling",
          millerNiveau: "Shows How",
          toetsmatrijs: [],
          beoordelingsschaal: "Voldaan / Cijfer",
        },
        weekplanning10Weken: [],
        onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
        oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
      });
    } else {
      // Leerjaar 4: 20 EC Onderzoek/Beroepsmodule + 40 EC Afstuderen = 60 EC
      const c1Code = formatCursusCode(courseNum++);
      const dtSelected1 = selectDeeltakenForCourse(4, 20, cursor, "Hoog");
      cursor += dtSelected1.length;
      const ktSelected1 = Array.from(
        new Set(
          dtSelected1.map((code) => {
            const dt = allDeeltakenList.find((d) => d.code === code);
            return dt ? dt.kerntaakCode : code.replace(/\.\d+.*$/, "");
          })
        )
      );
      const stSelected1 = findRelevantThemes(dtSelected1, ktSelected1);

      const c2Code = formatCursusCode(courseNum++);
      const dtSelected2 = selectDeeltakenForCourse(4, 40, cursor, "Hoog");
      cursor += dtSelected2.length;
      const ktSelected2 = allKerntaken.map((k) => k.code);
      const stSelected2 = allThemas.map((t) => t.code);

      yearMods.push({
        id: `mod-y4-1-${Date.now()}`,
        code: c1Code,
        titel: `Onderzoeksmethodiek & Strategisch Beroepsadvies`,
        ec: 20,
        studiebelastingUur: 560,
        leerjaar: 4,
        periode: "Semester 1",
        aantalWeken: 20,
        niveau: "Hoog",
        zelcomNiveau: "Hoog",
        millerNiveau: "Shows How",
        korteBeschrijving: `Voorbereidende afstudeermodule waarin de student zelfstandig regie neemt en strategisch adviseert op hbo-eindniveau.`,
        gekoppeldeKerntaken: ktSelected1,
        gekoppeldeDeeltaken: dtSelected1,
        gekoppeldeStrategischeThemas: stSelected1,
        strategischeThemas: stSelected1,
        leerprestaties: [],
        toetsing: {
          toetsvorm: "Onderzoeksplan & Prototype Advies",
          millerNiveau: "Shows How",
          toetsmatrijs: [],
          beoordelingsschaal: "Cijfer 1.0 - 10.0",
        },
        weekplanning10Weken: [],
        onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
        oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
      });

      yearMods.push({
        id: `mod-y4-2-${Date.now()}`,
        code: c2Code,
        titel: `Afstudeerproject & Meesterproef in de Beroepspraktijk`,
        ec: 40,
        studiebelastingUur: 1120,
        leerjaar: 4,
        periode: "Semester 2",
        aantalWeken: 20,
        niveau: "Hoog",
        zelcomNiveau: "Hoog",
        millerNiveau: "Does",
        korteBeschrijving: `Zelfstandig meesterstuk waarin de student aantoont startbekwaam te functioneren in de authentieke beroepspraktijk conform Miller Does.`,
        gekoppeldeKerntaken: ktSelected2,
        gekoppeldeDeeltaken: dtSelected2,
        gekoppeldeStrategischeThemas: stSelected2,
        strategischeThemas: stSelected2,
        leerprestaties: [],
        toetsing: {
          toetsvorm: "Afstudeerzitting, Beroepsproduct & Examencommissie",
          millerNiveau: "Does",
          toetsmatrijs: [],
          beoordelingsschaal: "Cijfer 1.0 - 10.0",
        },
        weekplanning10Weken: [],
        onderwijsmateriaal: { literatuurEnBronnen: [], praktijkopdrachten: [], rubrics: [] },
        oktModelFasering: { ontwerp: "", ontwikkeling: "", implementatie: "", evaluatie: "" },
      });
    }

    // Vul automatisch leerprestaties in o.b.v. de prestaties van de gekoppelde deeltaken
    yearMods.forEach((mod) => {
      const coupledPres = getCourseCoupledPrestaties(mod, allKerntaken);
      if (coupledPres.length > 0) {
        mod.leerprestaties = coupledPres.slice(0, Math.min(6, Math.max(2, Math.round(mod.ec / 5) * 2))).map((p, idx) => ({
          id: `pi-${mod.code}-${idx + 1}`,
          code: `${mod.code}.PI${idx + 1}`,
          beschrijving: p.omschrijving || p.titel || `Prestatie-indicator voor ${p.code}`,
          formulering: p.omschrijving || p.titel || `Prestatie-indicator voor ${p.code}`,
          millerNiveau: mod.millerNiveau,
          bloomWerkwoord: year === 1 ? "Toepassen" : year === 4 ? "Realiseren" : "Analyseren",
          gekoppeldeDeeltaak: p.deeltaakCode,
          gekoppeldeDeeltaakCode: p.deeltaakCode,
          gekoppeldePrestatieCode: p.code,
          gekoppeldePrestatieId: p.id,
          prestatieReferentie: p.titel || p.omschrijving,
          toetscriterium: p.toetscriterium || `Conform kwaliteitskader voor ${p.code}`,
          beoordelingscriteria: p.beoordelingscriteria || ["Inhoudelijke kwaliteit", "Methodische verantwoording"],
          strategischeThemas: mod.gekoppeldeStrategischeThemas,
        }));
      }
    });

    return { modules: yearMods, nextCursor: cursor, nextCourseNumber: courseNum };
  };

  if (scope === "year") {
    // Regenerate only the target year
    const existingYears = dossier.leerjaren || [];
    const precedingModulesCount = existingYears
      .filter((y) => y.jaar < targetYear)
      .reduce((acc, y) => acc + (y.modules?.length || 0), 0);
    const startCursor = (targetYear - 1) * 3;
    const { modules } = buildYearModules(targetYear, startCursor, precedingModulesCount + 1);

    const yearTitles: Record<number, { titel: string; niveau: "Laag" | "Gemiddeld" | "Hoog"; miller: string }> = {
      1: { titel: "Propedeuse / Basisniveau", niveau: "Laag", miller: "Knows & Knows How" },
      2: { titel: "Hoofdfase 1 / Verdiepend niveau", niveau: "Gemiddeld", miller: "Shows How" },
      3: { titel: "Hoofdfase 2 / Interdisciplinair & Profilering", niveau: "Gemiddeld", miller: "Shows How & Does" },
      4: { titel: "Afstudeerfase / Beroepsbekwaam", niveau: "Hoog", miller: "Does" },
    };

    const targetDef = yearTitles[targetYear] || yearTitles[1];

    let found = false;
    const updated = existingYears.map((y) => {
      if (y.jaar === targetYear) {
        found = true;
        return {
          ...y,
          titel: y.titel || targetDef.titel,
          niveau: targetDef.niveau,
          millerFocus: targetDef.miller,
          totaalEC: 60,
          modules,
        };
      }
      return y;
    });

    if (!found) {
      updated.push({
        jaar: targetYear,
        titel: targetDef.titel,
        niveau: targetDef.niveau,
        millerFocus: targetDef.miller,
        totaalEC: 60,
        modules,
      });
      updated.sort((a, b) => a.jaar - b.jaar);
    }

    return {
      updatedLeerjaren: updated,
      count: modules.length,
      message: `Leerjaar ${targetYear} succesvol opnieuw gegenereerd met ${modules.length} cursussen, deeltaken, prestaties en strategische thema's!`,
    };
  }

  // scope === "all"
  let cursor = 0;
  let globalCourseNum = 1;
  const numYears =
    dossier.kwaliteitskader?.aantalJaren ||
    profile?.aantalJaren ||
    (targetEC <= 60 ? 1 : targetEC <= 120 ? 2 : targetEC <= 180 ? 3 : 4);
  const newYears: LeerjaarCurriculum[] = [];

  const yearDefs: Record<number, { titel: string; niveau: "Laag" | "Gemiddeld" | "Hoog"; miller: string }> = {
    1: { titel: "Propedeuse / Basisniveau", niveau: "Laag", miller: "Knows & Knows How" },
    2: { titel: "Hoofdfase 1 / Verdiepend niveau", niveau: "Gemiddeld", miller: "Shows How" },
    3: { titel: "Hoofdfase 2 / Interdisciplinair & Profilering", niveau: "Gemiddeld", miller: "Shows How & Does" },
    4: { titel: "Afstudeerfase / Beroepsbekwaam", niveau: "Hoog", miller: "Does" },
  };

  let totalModulesGenerated = 0;
  for (let yr = 1; yr <= numYears; yr++) {
    const { modules, nextCursor, nextCourseNumber } = buildYearModules(yr, cursor, globalCourseNum);
    cursor = nextCursor;
    globalCourseNum = nextCourseNumber;
    totalModulesGenerated += modules.length;

    const def = yearDefs[yr] || {
      titel: `Leerjaar ${yr} / Beroepsbekwaam`,
      niveau: "Hoog" as const,
      miller: "Does",
    };
    newYears.push({
      jaar: yr,
      titel: def.titel,
      niveau: def.niveau,
      millerFocus: def.miller,
      totaalEC: 60,
      modules,
    });
  }

  return {
    updatedLeerjaren: newYears,
    count: totalModulesGenerated,
    message: `Volledig opleidingsprogramma (${numYears} leerjaren • ${totalModulesGenerated} cursussen) succesvol opnieuw gegenereerd met alle deeltaken, prestaties en strategische thema's!`,
  };
}

/**
 * Synchroniseert of genereert deeltaken, prestaties en strategische thema's voor een enkele cursus.
 */
export function syncSingleCourse(
  course: ModuleDetail,
  allKerntaken: Kerntaak[],
  allThemas: StrategischThema[],
  activeYear: number = 1
): Partial<ModuleDetail> {
  const ec = course.ec || 5;
  const suggestedCount = Math.max(1, Math.round(ec / 5));

  // Flatten all deeltaken
  const allDeeltakenList: Array<Deeltaak & { kerntaakCode: string; kerntaakTitel: string }> = [];
  allKerntaken.forEach((kt) => {
    (kt.deeltaken || []).forEach((dt) => {
      allDeeltakenList.push({
        ...dt,
        kerntaakCode: kt.code,
        kerntaakTitel: kt.titel,
      });
    });
  });

  // 1. Deeltaken
  let deeltaken = course.gekoppeldeDeeltaken || [];
  if (deeltaken.length === 0 && allDeeltakenList.length > 0) {
    const targetZelcom =
      course.zelcomNiveau || (activeYear === 1 ? "Laag" : activeYear === 4 ? "Hoog" : "Midden");
    const matching = allDeeltakenList.filter((dt) => dt.zelcomNiveau === targetZelcom);
    const pool = matching.length >= suggestedCount ? matching : allDeeltakenList;
    deeltaken = pool.slice(0, suggestedCount).map((d) => d.code);
  }

  // 2. Kerntaken
  const kerntaken = Array.from(
    new Set(
      deeltaken
        .map((dtCode) => {
          const match = allDeeltakenList.find((d) => d.code === dtCode);
          return match ? match.kerntaakCode : dtCode.replace(/\.\d+.*$/, "");
        })
        .filter(Boolean)
    )
  );

  // 3. Strategische thema's
  let themas = course.gekoppeldeStrategischeThemas || course.strategischeThemas || [];
  if (themas.length === 0 && allThemas.length > 0) {
    const linkedCodes = new Set<string>();
    allThemas.forEach((st) => {
      const isDtLinked = (st.koppelingen?.deeltaken || []).some((dt) =>
        deeltaken.map(normalizeTaskCode).includes(normalizeTaskCode(dt))
      );
      const isKtLinked = (st.koppelingen?.kerntaken || []).some((kt) =>
        kerntaken.map(normalizeTaskCode).includes(normalizeTaskCode(kt))
      );
      if (isDtLinked || isKtLinked) {
        linkedCodes.add(st.code);
      }
    });
    if (linkedCodes.size === 0 && allThemas.length > 0) {
      linkedCodes.add(allThemas[0].code);
    }
    themas = Array.from(linkedCodes);
  }

  // 4. Prestaties (leerprestaties)
  const coupledPres = getCourseCoupledPrestaties(
    { ...course, gekoppeldeDeeltaken: deeltaken },
    allKerntaken
  );

  const pis = coupledPres.slice(0, Math.min(6, Math.max(2, suggestedCount * 2))).map((p, idx) => ({
    id: `pi-${course.code}-${idx + 1}`,
    code: `${course.code}.PI${idx + 1}`,
    beschrijving: p.omschrijving || p.titel || `Prestatie-indicator voor ${p.code}`,
    formulering: p.omschrijving || p.titel || `Prestatie-indicator voor ${p.code}`,
    millerNiveau:
      course.millerNiveau || (activeYear === 1 ? "Knows How" : activeYear === 4 ? "Does" : "Shows How"),
    bloomWerkwoord: activeYear === 1 ? "Toepassen" : activeYear === 4 ? "Realiseren" : "Analyseren",
    gekoppeldeDeeltaak: p.deeltaakCode,
    gekoppeldeDeeltaakCode: p.deeltaakCode,
    gekoppeldePrestatieCode: p.code,
    gekoppeldePrestatieId: p.id,
    prestatieReferentie: p.titel || p.omschrijving,
    toetscriterium: p.toetscriterium || `Conform standaarden voor ${p.code}`,
    beoordelingscriteria: p.beoordelingscriteria || [
      "Inhoudelijke kwaliteit",
      "Methodische verantwoording",
    ],
    strategischeThemas: themas,
  }));

  return {
    gekoppeldeDeeltaken: deeltaken,
    gekoppeldeKerntaken: kerntaken.length > 0 ? kerntaken : course.gekoppeldeKerntaken,
    gekoppeldeStrategischeThemas: themas,
    strategischeThemas: themas,
    leerprestaties: pis.length > 0 ? pis : course.leerprestaties,
  };
}
