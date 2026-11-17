import { ModuleDetail, WeekPlanningItem, Lesopbouw, MillerLevel, Leerprestatie, LesActiviteit } from "../types";
import {
  getCourseNumber,
  formatCursusCode,
  formatWeekCode,
  formatLeeractiviteitCode,
  formatToetsCode,
} from "./codeNumbering";

/**
 * Normaliseert een willekeurige periodewaarde (string, number, object, null) veilig naar een leesbare string.
 */
export function formatPeriodLabel(p: unknown, fallback: string = "Blok 1"): string {
  if (typeof p === "string") return p.trim() || fallback;
  if (typeof p === "number" && !Number.isNaN(p)) return `Blok ${p}`;
  if (p && typeof p === "object") {
    const candidate =
      (p as Record<string, unknown>).naam ??
      (p as Record<string, unknown>).titel ??
      (p as Record<string, unknown>).label ??
      (p as Record<string, unknown>).periode ??
      (p as Record<string, unknown>).name;
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    if (typeof candidate === "number" && !Number.isNaN(candidate)) return `Blok ${candidate}`;
  }
  return fallback;
}

/**
 * Bepaalt het aantal weken voor een module op basis van het opleidingsprogramma (Stap 4).
 * Volgt strikt het aantal weken dat in het blok of in het semester is aangegeven.
 */
export function getWeeksForModule(module: Partial<ModuleDetail> | null | undefined): number {
  if (!module) return 10;

  // 1. Expliciet vastgelegd aantal weken in de module
  if (typeof module.aantalWeken === "number" && module.aantalWeken > 0) {
    return Math.round(module.aantalWeken);
  }

  const periode = formatPeriodLabel(module.periode, "");
  if (!periode) {
    if (module.ec && module.ec >= 30) return 20;
    return 10;
  }

  // 2. Direct expliciet aantal weken vermeld: bijv. "20 weken", "10 weken", "8 weken"
  const directWekenMatch = periode.match(/(\d+)\s*weken?/i);
  if (directWekenMatch) {
    const w = parseInt(directWekenMatch[1], 10);
    if (!isNaN(w) && w > 0) return w;
  }

  // 3. Weeknummer-bereik: bijv. "Weken 1 - 10", "Weken 11 t/m 20", "Weken 1 - 20"
  const rangeMatch = periode.match(/weken?\s*(\d+)\s*(?:-|t\/m)\s*(\d+)/i);
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1], 10);
    const end = parseInt(rangeMatch[2], 10);
    if (!isNaN(start) && !isNaN(end) && end >= start) {
      return end - start + 1;
    }
  }

  const pLower = periode.toLowerCase();

  // 4. Dubbel blok / multi-blok aanduiding: bijv. "Blok 1 & 2", "Blok 1 en 2" -> 20 weken
  if (/blok\s*\d+\s*(?:&|en|\+)\s*\d+/i.test(periode)) {
    return 20;
  }

  // 5. Specifieke aanduiding van één enkel blok binnen een semester: bijv. "Semester 1 (Blok 2)" -> 10 weken
  if (/blok\s*[1-4]\b/i.test(periode) && !pLower.includes("volledig semester") && !pLower.includes("gehele semester")) {
    return 10;
  }

  // 6. Semester aanduiding (geen specifiek enkel blok): standaard 20 weken in HBO
  if (pLower.includes("semester")) {
    return 20;
  }

  // 7. Jaarvak / geheel studiejaar: 40 weken
  if (pLower.includes("jaarvak") || pLower.includes("studiejaar") || pLower.includes("gehele jaar")) {
    return 40;
  }

  // 8. Blok / kwartiel / periode algemeen: 10 weken
  if (pLower.includes("blok") || pLower.includes("kwartiel") || pLower.includes("periode")) {
    return 10;
  }

  // 9. Fallback op basis van EC
  if (module.ec && module.ec >= 30) return 20;
  return 10;
}

/**
 * Backward-compatible wrapper: accepteert zowel een module als een getal (EC)
 */
export function getRequiredWeeksForModule(arg: Partial<ModuleDetail> | number | null | undefined): number {
  if (typeof arg === "object" && arg !== null) {
    return getWeeksForModule(arg);
  }
  if (typeof arg === "number") {
    if (arg >= 30) return 20;
    return 10;
  }
  return 10;
}

/**
 * Didactische fasen en werkvormen per positie in de leergang
 */
interface WeekTemplatePattern {
  themaPrefix: string;
  defaultMiller: MillerLevel;
  toetsType: "Geen" | "Formatief" | "Summatief";
  toetsOmschrijving: string;
  werkvormen: string[];
  activerendPrincipe: string;
  werkvormTitel: string;
  fase1Min: number;
  fase2Min: number;
  fase3Min: number;
  fase4Min: number;
  fase5Min: number;
}

function get10WeekPattern(weekInCycle: number): WeekTemplatePattern {
  switch (weekInCycle) {
    case 1:
      return {
        themaPrefix: "Kick-off, Beroepscontext & Probleemverkenning",
        defaultMiller: "Knows",
        toetsType: "Geen",
        toetsOmschrijving: "Geen formele toetsing. Oriëntatie op toetscriteria en rubric.",
        werkvormen: ["Interactief hoorcollege", "Casusverkenning in duo's", "Leervraagarticulatie"],
        activerendPrincipe: "Voorkennis activeren & Betekenisvol leren",
        werkvormTitel: "Authentieke Beroepscasus & Probleemverkenning",
        fase1Min: 20,
        fase2Min: 40,
        fase3Min: 80,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 2:
      return {
        themaPrefix: "Theoretische Grondslagen & Conceptueel Kader",
        defaultMiller: "Knows How",
        toetsType: "Geen",
        toetsOmschrijving: "Formatieve zelftest op theoriebegrippen en definities.",
        werkvormen: ["Flipped classroom bespreking", "Expertgroepen (Jigsaw)", "Begrippenmap opstellen"],
        activerendPrincipe: "Sociaal-constructivistisch leren & Jigsaw",
        werkvormTitel: "Jigsaw Expertmethode & Conceptmapping",
        fase1Min: 15,
        fase2Min: 45,
        fase3Min: 75,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 3:
      return {
        themaPrefix: "Onderzoeksmethodiek & Beroepssituatie-analyse",
        defaultMiller: "Knows How",
        toetsType: "Geen",
        toetsOmschrijving: "Formatieve peer-review op de onderzoeksopzet / analyseaanpak.",
        werkvormen: ["Werkcollege data-analyse", "Casusanalyse", "Methode-vergelijking"],
        activerendPrincipe: "Probleemgestuurd Onderwijs (PGO)",
        werkvormTitel: "Methode-atelier & Casusdiagnose",
        fase1Min: 15,
        fase2Min: 40,
        fase3Min: 85,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 4:
      return {
        themaPrefix: "Ontwerp van Oplossingsrichtingen & Beroepsproduct",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Tussenpeiling conceptversie plan van aanpak.",
        werkvormen: ["Design sprint sessie", "Brainstorm & prioritering", "Peer feedback carrousel"],
        activerendPrincipe: "Design Thinking & Prototyping",
        werkvormTitel: "Design Sprint & Oplossingsgeneratie",
        fase1Min: 15,
        fase2Min: 30,
        fase3Min: 95,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 5:
      return {
        themaPrefix: "Formatieve Toetsing: Tussentijdse Mijlpaal & Review",
        defaultMiller: "Shows How",
        toetsType: "Formatief",
        toetsOmschrijving: "Formatieve tussenbeoordeling: Peer- en docentfeedback op concept beroepsproduct conform rubric.",
        werkvormen: ["Posterpresentatie", "Rubric-intercalibratie", "Formatief consult met docent"],
        activerendPrincipe: "Assessment as Learning & Peer-assessment",
        werkvormTitel: "Formatieve Reviewmarkt & Criteriumcheck",
        fase1Min: 15,
        fase2Min: 20,
        fase3Min: 100,
        fase4Min: 35,
        fase5Min: 10,
      };
    case 6:
      return {
        themaPrefix: "Verdieping, Feedbackverwerking & Iteratie",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Voortgangscontrole op verwerkte verbeteracties uit week 5.",
        werkvormen: ["Begeleid practicum", "Iteratiesessie", "Individuele coaching"],
        activerendPrincipe: "Reflectief leren & Continue verbetering",
        werkvormTitel: "Feedback-iteratie Lab & Verdieping",
        fase1Min: 15,
        fase2Min: 30,
        fase3Min: 95,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 7:
      return {
        themaPrefix: "Beroepsauthenticiteit, Praktijkvalidatie & Ethiek",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Formatieve toetsing op professioneel handelen en ethische verantwoording.",
        werkvormen: ["Praktijkvalidatiesessie", "Ethisch dilemma debat", "Stakeholder-interview"],
        activerendPrincipe: "Socratisch gesprek & Beroepsethiek",
        werkvormTitel: "Praktijkvalidatie & Stakeholderdialoog",
        fase1Min: 15,
        fase2Min: 35,
        fase3Min: 85,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 8:
      return {
        themaPrefix: "Synthese, Verantwoording & Kwaliteitsborging",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Pre-summatieve checklist en rubric-audit.",
        werkvormen: ["Kwaliteitsaudit", "Mock-assessment", "Dossiercontrole"],
        activerendPrincipe: "Metacognitie & Kwaliteitsbewaking",
        werkvormTitel: "Kwaliteitsaudit & Proefverdediging",
        fase1Min: 15,
        fase2Min: 25,
        fase3Min: 95,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 9:
      return {
        themaPrefix: "Finale Afronding & Oplevering Beroepsproduct",
        defaultMiller: "Does",
        toetsType: "Formatief",
        toetsOmschrijving: "Oplevering definitief beroepsproduct / portfolio. Toelatingscheck tot eindtoetsing.",
        werkvormen: ["Definitieve dossierinlevering", "Pitches van beroepsproduct", "Zelfevaluatieverslag"],
        activerendPrincipe: "Zelfregulatie & Professionele presentatie",
        werkvormTitel: "Opleveringssymposium & Zelfevaluatie",
        fase1Min: 15,
        fase2Min: 20,
        fase3Min: 100,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 10:
    default:
      return {
        themaPrefix: "Summatieve Toetsing: Beoordeling & Criteriumgericht Interview",
        defaultMiller: "Does",
        toetsType: "Summatief",
        toetsOmschrijving: "Summatieve toetsing conform toetsmatrijs: Criteriumgericht Interview (CGI) en/of rubricbeoordeling.",
        werkvormen: ["Criteriumgericht Interview (CGI)", "Mondelinge verdediging", "Reflectie- en feedbackgesprek"],
        activerendPrincipe: "Constructive Alignment & Authentiek Assessment",
        werkvormTitel: "Summatief Assessment & CGI Verdediging",
        fase1Min: 10,
        fase2Min: 15,
        fase3Min: 110,
        fase4Min: 35,
        fase5Min: 10,
      };
  }
}

function get20WeekSemesterPattern(weekNr: number): WeekTemplatePattern {
  switch (weekNr) {
    case 1:
      return {
        themaPrefix: "Semester Kick-off, Beroepscontext & Vraagarticulatie (Semester Deel 1)",
        defaultMiller: "Knows",
        toetsType: "Geen",
        toetsOmschrijving: "Geen formele toetsing. Oriëntatie op toetscriteria, semesterdoelen en rubric.",
        werkvormen: ["Plenaire kick-off & hoorcollege", "Beroepscasus verkenning in teams", "Formuleren leervragen"],
        activerendPrincipe: "Voorkennis activeren & Betekenisvol leren",
        werkvormTitel: "Authentieke Beroepscasus & Probleemverkenning",
        fase1Min: 20,
        fase2Min: 40,
        fase3Min: 80,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 2:
      return {
        themaPrefix: "Theoretische Grondslagen & Conceptueel Kader",
        defaultMiller: "Knows How",
        toetsType: "Geen",
        toetsOmschrijving: "Formatieve zelftest op theoriebegrippen en definities.",
        werkvormen: ["Flipped classroom bespreking", "Expertgroepen (Jigsaw)", "Begrippenmap opstellen"],
        activerendPrincipe: "Sociaal-constructivistisch leren & Jigsaw",
        werkvormTitel: "Jigsaw Expertmethode & Conceptmapping",
        fase1Min: 15,
        fase2Min: 45,
        fase3Min: 75,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 3:
      return {
        themaPrefix: "Onderzoeksmethodiek, Dataverkenning & Beroepssituatie",
        defaultMiller: "Knows How",
        toetsType: "Geen",
        toetsOmschrijving: "Formatieve feedback op onderzoeksopzet en bronnenverkenning.",
        werkvormen: ["Werkcollege onderzoeksmethodiek", "Data-analyse casus", "Methodevergelijking"],
        activerendPrincipe: "Probleemgestuurd Onderwijs (PGO)",
        werkvormTitel: "Methode-atelier & Casusdiagnose",
        fase1Min: 15,
        fase2Min: 40,
        fase3Min: 85,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 4:
      return {
        themaPrefix: "Probleemanalyse, Veldonderzoek & Stakeholder-inbreng",
        defaultMiller: "Knows How",
        toetsType: "Geen",
        toetsOmschrijving: "Tussenpeiling op afbakening van het beroepsvraagstuk.",
        werkvormen: ["Stakeholder interview simulatie", "Probleemboom constructie", "Plenaire synthese"],
        activerendPrincipe: "Authentiek Leren & Stakeholderperspectief",
        werkvormTitel: "Stakeholder-analyse & Probleemdefinitie",
        fase1Min: 15,
        fase2Min: 30,
        fase3Min: 95,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 5:
      return {
        themaPrefix: "Formatieve Toetsing: Eerste Tussenmeting & Onderzoeksverantwoording",
        defaultMiller: "Shows How",
        toetsType: "Formatief",
        toetsOmschrijving: "Formatieve tussenpeiling: Peer- en docentreview op de onderzoeks- en analysefase conform rubric.",
        werkvormen: ["Reviewcarrousel", "Formatieve rubric scorekaart", "Docentconsult"],
        activerendPrincipe: "Assessment as Learning & Formatieve Dialoog",
        werkvormTitel: "Formatieve Tussenpeiling & Onderzoeksreview",
        fase1Min: 15,
        fase2Min: 20,
        fase3Min: 100,
        fase4Min: 35,
        fase5Min: 10,
      };
    case 6:
      return {
        themaPrefix: "Ontwerp van Oplossingsrichtingen & Conceptontwikkeling",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Peer feedback op ontwerpcriteria en conceptrichtingen.",
        werkvormen: ["Design sprint sessie", "Ideation workshops", "Prioriteringsmatrix"],
        activerendPrincipe: "Design Thinking & Creatieve Ideation",
        werkvormTitel: "Design Sprint & Conceptvorming",
        fase1Min: 15,
        fase2Min: 30,
        fase3Min: 95,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 7:
      return {
        themaPrefix: "Prototyping, Simulatie & Gebruikersparticipatie",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Tussenvalidatie prototype met medestudenten en praktijkcases.",
        werkvormen: ["Prototyping lab", "Gebruikersscenario's testen", "Feedback canvas"],
        activerendPrincipe: "Leren door Maken (Constructivisme)",
        werkvormTitel: "Prototyping & Gebruikerstest Lab",
        fase1Min: 15,
        fase2Min: 30,
        fase3Min: 95,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 8:
      return {
        themaPrefix: "Iteratieve Verfijning, Feedbackverwerking & Methodevalidatie",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Voortgangscheck op iteraties en theoretische onderbouwing.",
        werkvormen: ["Iteratieworkshop", "Intervisie", "Onderbouwingsmatrix opstellen"],
        activerendPrincipe: "Reflectief & Iteratief Leren",
        werkvormTitel: "Iteratie-atelier & Kwaliteitsverfijning",
        fase1Min: 15,
        fase2Min: 30,
        fase3Min: 95,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 9:
      return {
        themaPrefix: "Voorbereiding Mid-term Mijlpaal & Tussendossier Samenstelling",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Checklistcontrole op volledigheid tussenproducten voor de mid-term review.",
        werkvormen: ["Dossierconsult", "Peer audit", "Proefpresentatie"],
        activerendPrincipe: "Zelfregulatie & Peer-assessment",
        werkvormTitel: "Pre-review Audit & Dossierconsolidatie",
        fase1Min: 15,
        fase2Min: 25,
        fase3Min: 95,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 10:
      return {
        themaPrefix: "Formatieve Toetsing: Semester Mid-term Review & Mijlpaal-assessment",
        defaultMiller: "Shows How",
        toetsType: "Formatief",
        toetsOmschrijving: "Formatieve Semester Mid-term Beoordeling: Formele presentatie van het concept-beroepsproduct en rubricscore.",
        werkvormen: ["Mijlpaalpresentaties", "Plenaire commissiebeoordeling", "Feedforward planning"],
        activerendPrincipe: "Programmatisch Toetsen & Feedforward",
        werkvormTitel: "Semester Mid-term Mijlpaalmarkt",
        fase1Min: 15,
        fase2Min: 20,
        fase3Min: 100,
        fase4Min: 35,
        fase5Min: 10,
      };
    case 11:
      return {
        themaPrefix: "Kick-off Semester Deel 2: Verdieping & Praktijkinbedding",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Verificatie van verbeterdoelen en planning voor de tweede semesterhelft.",
        werkvormen: ["Interactieve bijeenkomst", "Doelen kalibratie", "Praktijkoverleg"],
        activerendPrincipe: "Doelgericht & Contextueel Leren",
        werkvormTitel: "Semester Deel 2 Kick-off & Verdieping",
        fase1Min: 20,
        fase2Min: 35,
        fase3Min: 85,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 12:
      return {
        themaPrefix: "Geavanceerde Modellen, Vakliteratuur & Beroepsstandaarden",
        defaultMiller: "Shows How",
        toetsType: "Geen",
        toetsOmschrijving: "Formatieve literatuurtoets op complexe beroepsstandaarden.",
        werkvormen: ["Verdiepend seminar", "Kritische bronanalyse", "Standaardentoetsing"],
        activerendPrincipe: "Kritisch Denken & Diepteleren",
        werkvormTitel: "Geavanceerd Theorie-seminar",
        fase1Min: 15,
        fase2Min: 45,
        fase3Min: 75,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 13:
      return {
        themaPrefix: "Praktijkexperimenten, Beroepstoepassing & Realisatie",
        defaultMiller: "Does",
        toetsType: "Geen",
        toetsOmschrijving: "Praktijkcheck op realisatie van het beroepsproduct in een authentieke setting.",
        werkvormen: ["Practicum realisatie", "Veldproef", "Expertconsultatie"],
        activerendPrincipe: "Werkplekleren & Authentieke Realisatie",
        werkvormTitel: "Realisatielab & Veldexperiment",
        fase1Min: 15,
        fase2Min: 30,
        fase3Min: 95,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 14:
      return {
        themaPrefix: "Kwaliteitsborging, Integriteit & Ethische Toetsing",
        defaultMiller: "Does",
        toetsType: "Geen",
        toetsOmschrijving: "Toetsing op ethische codes, privacy en beroepskwaliteit.",
        werkvormen: ["Ethisch beraad", "Kwaliteitsaudit", "Risicoanalyse"],
        activerendPrincipe: "Beroepsethiek & Socratische Dialoog",
        werkvormTitel: "Kwaliteitsaudit & Ethisch Beraad",
        fase1Min: 15,
        fase2Min: 35,
        fase3Min: 85,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 15:
      return {
        themaPrefix: "Formatieve Toetsing: Tweede Reviewronde & Stakeholder-consultatie",
        defaultMiller: "Does",
        toetsType: "Formatief",
        toetsOmschrijving: "Formatieve evaluatie: Stakeholder-feedback en rubricbeoordeling van de geavanceerde tussenversie.",
        werkvormen: ["Stakeholder adviesronde", "Rubric calibratie", "Docent feedbackdialoog"],
        activerendPrincipe: "Stakeholder-gevalideerd Leren",
        werkvormTitel: "Stakeholder Review & Formatieve Evaluatie",
        fase1Min: 15,
        fase2Min: 20,
        fase3Min: 100,
        fase4Min: 35,
        fase5Min: 10,
      };
    case 16:
      return {
        themaPrefix: "Integratie, Praktijkvalidatie & Effectmeting",
        defaultMiller: "Does",
        toetsType: "Geen",
        toetsOmschrijving: "Validering van meetresultaten en praktijkimpact.",
        werkvormen: ["Effectmetingsworkshop", "Validatiegesprekken", "Data-interpretatie"],
        activerendPrincipe: "Evidence-based Professionalisering",
        werkvormTitel: "Impactvalidatie & Effectmeting",
        fase1Min: 15,
        fase2Min: 30,
        fase3Min: 95,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 17:
      return {
        themaPrefix: "Optimalisatie, Implementatieplan & Overdrachtsdocument",
        defaultMiller: "Does",
        toetsType: "Geen",
        toetsOmschrijving: "Check op implementeerbaarheid en overdracht aan de beroepspraktijk.",
        werkvormen: ["Implementatie-atelier", "Overdrachtsdocument opstellen", "Borgingsplan review"],
        activerendPrincipe: "Professionele Implementatie",
        werkvormTitel: "Implementatie & Borgingsatelier",
        fase1Min: 15,
        fase2Min: 30,
        fase3Min: 95,
        fase4Min: 25,
        fase5Min: 15,
      };
    case 18:
      return {
        themaPrefix: "Verfijning Beroepsproduct & Portfolio-samenstelling",
        defaultMiller: "Does",
        toetsType: "Geen",
        toetsOmschrijving: "Zelfevaluatie op basis van de definitieve beoordelingsrubric.",
        werkvormen: ["Portfolio-atelier", "Zelfevaluatieworkshop", "Collegiale pre-check"],
        activerendPrincipe: "Reflectieve Zelfevaluatie",
        werkvormTitel: "Portfolio Atelier & Zelfevaluatie",
        fase1Min: 15,
        fase2Min: 25,
        fase3Min: 95,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 19:
      return {
        themaPrefix: "Finale Afronding, Oplevering Beroepsproduct & Toelatingscheck",
        defaultMiller: "Does",
        toetsType: "Formatief",
        toetsOmschrijving: "Definitieve inlevering beroepsproduct en toelatingscheck tot summatief assessment.",
        werkvormen: ["Dossierinlevering", "Kwaliteitsverificatie", "CGI voorbespreking"],
        activerendPrincipe: "Zelfregulatie & Professionele Oplevering",
        werkvormTitel: "Oplevering & Toelatingsverificatie",
        fase1Min: 15,
        fase2Min: 20,
        fase3Min: 100,
        fase4Min: 30,
        fase5Min: 15,
      };
    case 20:
    default:
      return {
        themaPrefix: "Summatieve Toetsing: Beoordeling, Criteriumgericht Interview & Verdediging",
        defaultMiller: "Does",
        toetsType: "Summatief",
        toetsOmschrijving: "Summatieve toetsing conform toetsmatrijs: Criteriumgericht Interview (CGI) en/of rubricbeoordeling.",
        werkvormen: ["Criteriumgericht Interview (CGI)", "Mondelinge verdediging", "Reflectiegesprek"],
        activerendPrincipe: "Constructive Alignment & Authentiek Assessment",
        werkvormTitel: "Summatief Assessment & CGI Verdediging",
        fase1Min: 10,
        fase2Min: 15,
        fase3Min: 110,
        fase4Min: 35,
        fase5Min: 10,
      };
  }
}

function getGenericWeekPattern(weekNr: number, totalWeeks: number): WeekTemplatePattern {
  if (weekNr === 1) {
    return get10WeekPattern(1);
  }
  if (weekNr === totalWeeks) {
    return get10WeekPattern(10);
  }
  if (weekNr === totalWeeks - 1) {
    return get10WeekPattern(9);
  }
  const midPoint = Math.max(2, Math.round(totalWeeks / 2));
  if (weekNr === midPoint) {
    return get10WeekPattern(5);
  }

  // Ratio-based mapping op de 10 didactische fasen
  const progressRatio = (weekNr - 1) / (totalWeeks - 1);
  const mappedIndex = Math.max(2, Math.min(8, Math.round(progressRatio * 9) + 1));
  return get10WeekPattern(mappedIndex);
}

function getCyclePattern(weekNr: number, totalWeeks: number = 10): WeekTemplatePattern {
  if (totalWeeks === 10) {
    const weekInCycle = ((weekNr - 1) % 10) + 1;
    return get10WeekPattern(weekInCycle);
  }
  if (totalWeeks === 20) {
    return get20WeekSemesterPattern(Math.max(1, Math.min(20, weekNr)));
  }
  return getGenericWeekPattern(weekNr, totalWeeks);
}

/**
 * Genereert gestructureerde, contextbewuste lesactiviteiten met een expliciete koppeling aan:
 * 1. Prestatie-indicatoren (PI code, toetscriteria en formulering)
 * 2. BOKSA (Kennis, Vaardigheden en Beroepshouding)
 * 3. Indeling op Formatieve en Summatieve toetsing
 */
export function generateSmartLessonActivities(
  weekItem: Partial<WeekPlanningItem>,
  module: ModuleDetail,
  patternInput?: WeekTemplatePattern
): LesActiviteit[] {
  const weekNr = weekItem.week || 1;
  const totalWeeks = getWeeksForModule(module);
  const pattern = patternInput || getCyclePattern(weekNr, totalWeeks);
  const cNum = getCourseNumber(module);

  const pis = module.leerprestaties || [];
  const piIndex = (weekNr - 1) % Math.max(1, pis.length);
  const activePI = pis[piIndex];
  const piCode = (weekItem.gekoppeldePrestatieIndicatoren && weekItem.gekoppeldePrestatieIndicatoren[0])
    || activePI?.code
    || activePI?.id
    || `PI.${((weekNr - 1) % 2) + 1}`;
  const piText = activePI?.formulering || activePI?.beschrijving || activePI?.prestatieReferentie || `Beroepsbekwaamheid conform ${formatCursusCode(cNum)}`;
  const criteriaText = activePI?.toetscriterium || (activePI?.beoordelingscriteria && activePI.beoordelingscriteria[0]) || `kwaliteitsstandaard van ${module.titel}`;

  const kList = module.cursusBoksa?.knowledge || module.boksa?.knowledge || [];
  const sList = module.cursusBoksa?.skills || module.boksa?.skills || [];
  const aList = module.cursusBoksa?.attitude || module.boksa?.attitudes || [];

  const kItem = (weekItem.gekoppeldeBoksa?.kennis && weekItem.gekoppeldeBoksa.kennis[0])
    || kList[(weekNr - 1) % Math.max(1, kList.length)]
    || `Theoretische kaders en actuele standaarden van ${module.titel}`;
  const sItem = (weekItem.gekoppeldeBoksa?.vaardigheden && weekItem.gekoppeldeBoksa.vaardigheden[0])
    || sList[(weekNr - 1) % Math.max(1, sList.length)]
    || `Praktische toepassing en methode-uitvoering voor ${module.titel}`;
  const aItem = (weekItem.gekoppeldeBoksa?.houding && weekItem.gekoppeldeBoksa.houding[0])
    || aList[(weekNr - 1) % Math.max(1, aList.length)]
    || "Kritische en onderzoekende beroepshouding conform HBO NLQF 6";

  const toetsType = weekItem.toetsType || pattern.toetsType || "Geen";
  const miller = weekItem.millerFocus || pattern.defaultMiller || "Shows How";

  const result: LesActiviteit[] = [];

  // Specifieke operationele lesdoelen afgeleid van de actieve prestatie-indicator en BOKSA
  const lesdoel1 = `De student kan de kernconcepten van ${kItem.slice(0, 45)} benoemen en relateren aan prestatie-indicator ${piCode}.`;
  const lesdoel2 = `De student demonstreert de vaardigheid '${sItem.slice(0, 45)}' op Miller-niveau ${miller}.`;
  const lesdoel3 = `De student verantwoordt het beroepsproduct conform de kwaliteitsstandaard (${criteriaText.slice(0, 50)}).`;

  // 1. ACTIVATIE (15-20 min)
  let act1Title = "Voorkennis Activatie & Contextualisering";
  let act1Werkvorm = "Think-Pair-Share & Voorkennis Mapping";
  let act1Desc = `Activerende opening (${pattern.fase1Min} min): De docent peilt voorkennis en koppelt de voorbereiding aan de leervragen voor ${weekItem.thema || pattern.themaPrefix}. Studenten formuleren in duo's wat zij al weten over "${kItem}" en leggen het verband met prestatie-indicator ${piCode}.`;
  if (weekNr === 1) {
    act1Title = "Beroepscontext Intake & Vraagarticulatie";
    act1Werkvorm = "Casus-intake & Leervragencarrousel";
    act1Desc = `Oriënterende start (${pattern.fase1Min} min): Introductie van het authentieke beroepsvraagstuk voor ${module.titel}. Studenten formuleren hun persoonlijke leervragen en verbinden deze met prestatie-indicator ${piCode}.`;
  } else if (toetsType === "Summatief") {
    act1Title = "Assessment Intake & Kalibratie";
    act1Werkvorm = "Kalibratie & Formele Toetsbriefing";
    act1Desc = `Examenopening (${pattern.fase1Min} min): Toelichting op de officiële toetsingsprocedure, assessmentmatrix en rubricbeoordeling voor ${module.titel}. Studenten kalibreren hun gereedheid voor ${piCode}.`;
  } else if (toetsType === "Formatief") {
    act1Title = "Formatieve Doelenkalibratie & Rubric Verkenning";
    act1Werkvorm = "Doelenafstemming & Rubric-scan";
    act1Desc = `Doelgerichte start (${pattern.fase1Min} min): De docent introduceert de formatieve meetlat en succescriteria voor ${piCode}. Studenten markeren in hun conceptwerk waarop zij vandaag gerichte feedback willen ontvangen.`;
  }

  result.push({
    id: `act-${cNum}-${weekNr}-1`,
    code: formatLeeractiviteitCode(cNum, weekNr, 1),
    titel: act1Title,
    fase: "Activatie",
    toetsType: "Geen",
    isFormatief: false,
    duurMinuten: pattern.fase1Min || 15,
    werkvorm: act1Werkvorm,
    beschrijving: act1Desc,
    gekoppeldePrestatieIndicator: piCode,
    heeftSpecifiekeLesdoelen: true,
    specifiekeLesdoelen: [lesdoel1],
    gekoppeldeBoksaType: "Kennis",
    gekoppeldBoksaItem: kItem,
    docentRol: "Facilitator die voorkennis peilt, nieuwsgierigheid prikkelt en de leerdoelen scherpstelt",
    studentRol: "Actieve deelnemer die voorkennis deelt, leervragen formuleert en de relatie met de praktijk zoekt",
  });

  // 2. INSTRUCTIE / BOKSA KENNIS (25-45 min)
  let act2Title = `Theorie & Kaders: ${kItem.slice(0, 42)}...`;
  let act2Werkvorm = "Interactief Werkcollege & Modellenanalyse";
  let act2Toets: "Geen" | "Formatief" = "Geen";
  let act2Desc = `Inhoudelijke instructie (${pattern.fase2Min} min): Didactische kern waarin de docent theorie, concepten en vakkaders toelicht rondom: "${kItem}". Studenten annoteren modellen, stellen diagnostische begripsvragen en leggen het verband met ${piCode} ("${piText.slice(0, 55)}...").`;

  if (toetsType === "Summatief") {
    act2Title = "Pre-assessment Protocol & Toetscriteria Synthese";
    act2Werkvorm = "Examenprotocol Check & Criteriumsynthese";
    act2Desc = `Laatste instructie (${pattern.fase2Min} min): Bespreking van de beoordelingsdimensies uit de toetscriteria: "${criteriaText}". Toelichting op de rol van bewijsvoering in het portfolio.`;
  } else if (weekNr % 2 === 0) {
    act2Werkvorm = "Jigsaw Expertgroepen & Kennisconstructie";
    act2Toets = "Formatief";
    act2Desc = `Coöperatieve kennisinstructie (${pattern.fase2Min} min): Studenten bestuderen in expertgroepen verschillende deelaspecten van "${kItem}" en instrueren elkaar daarna. De docent houdt een formatieve begripspeiling.`;
  }

  result.push({
    id: `act-${cNum}-${weekNr}-2`,
    code: formatLeeractiviteitCode(cNum, weekNr, 2),
    titel: act2Title,
    fase: "Instructie",
    toetsType: act2Toets,
    isFormatief: act2Toets === "Formatief",
    formatieveAanpak: act2Toets === "Formatief" ? "Coöperatieve begripspeiling met gerichte feedback op vakkennis" : undefined,
    duurMinuten: pattern.fase2Min || 30,
    werkvorm: act2Werkvorm,
    beschrijving: act2Desc,
    gekoppeldePrestatieIndicator: piCode,
    heeftSpecifiekeLesdoelen: true,
    specifiekeLesdoelen: [lesdoel1, lesdoel2],
    gekoppeldeBoksaType: "Kennis",
    gekoppeldBoksaItem: kItem,
    docentRol: "Inhoudelijk expert die kaders toelicht, misconcepties ontkracht en diagnostische vragen stelt",
    studentRol: "Kritische luisteraar die theorie verwerkt, schema's tekent en verbanden legt met het beroepsproduct",
  });

  // 3. BEROEPSGERICHTE VERWERKING / BOKSA VAARDIGHEID (60-95 min)
  let act3Title = `Beroepstaak: ${pattern.werkvormTitel}`;
  let act3Werkvorm = pattern.werkvormTitel;
  let act3Desc = `Toepassing in de praktijk (${pattern.fase3Min} min): Studenten werken hands-on aan de beroepstaak en trainen de BOKSA-vaardigheid: "${sItem}". Werkvorm '${pattern.werkvormTitel}' gericht op Miller-niveau ${miller}. Er wordt gewerkt aan authentieke tussenproducten conform de kwaliteitsstandaard van ${formatCursusCode(cNum)}.`;

  if (toetsType === "Summatief") {
    act3Title = "Summatieve Proeve: CGI & Mondelinge Verantwoording";
    act3Werkvorm = "Criteriumgericht Interview & Rubric Score";
    act3Desc = `Formele toetsafname (${pattern.fase3Min} min): Individuele afname van het Criteriumgericht Interview (CGI) of formele presentatie voor assessoren. Toetsing op beheersing van ${piCode} conform de gevalideerde toetscriteria: "${criteriaText}".`;
  } else if (toetsType === "Formatief") {
    act3Title = "Product-realisatie & Rubric-calibratie Sprint";
    act3Werkvorm = "Ontwerpatelier & Formatieve Tussensprint";
    act3Desc = `Intensieve praktijksessie (${pattern.fase3Min} min): Studenten werken aan hun beroepsproduct, passen vaardigheid "${sItem}" toe en bereiden de conceptuitwerking voor op de formatieve reviewronde.`;
  }

  const act3IsSummatief = toetsType === "Summatief";
  result.push({
    id: `act-${cNum}-${weekNr}-3`,
    code: formatLeeractiviteitCode(cNum, weekNr, 3),
    toetsCode: act3IsSummatief ? formatToetsCode(cNum, weekNr, 3) : undefined,
    titel: act3Title,
    fase: "Verwerking",
    toetsType: act3IsSummatief ? "Summatief" : "Geen",
    isFormatief: false,
    duurMinuten: pattern.fase3Min || 90,
    werkvorm: act3Werkvorm,
    beschrijving: act3Desc,
    gekoppeldePrestatieIndicator: piCode,
    heeftSpecifiekeLesdoelen: true,
    specifiekeLesdoelen: [lesdoel2],
    gekoppeldeBoksaType: "Vaardigheid",
    gekoppeldBoksaItem: sItem,
    docentRol: toetsType === "Summatief"
      ? "Onafhankelijk examinator die criteria toetst via diepte-interviews"
      : "Procescoach die over de schouder meekijkt, feedforward geeft en blokkades opruimt",
    studentRol: toetsType === "Summatief"
      ? "Kandidaat die zelfstandig en beargumenteerd bekwaamheid aantoont"
      : "Zelfsturende ontwerper/onderzoeker die iteratief beroepsproducten ontwikkelt",
  });

  // 4. FORMATIEVE LEERACTIVITEIT: TOETSING & SYNTHESE (20-35 min)
  // ONTWERPEIS: FORMATIEVE LEERACTIVITEITEN MAKEN DEEL UIT VAN ELKE BIJEENKOMST!
  let act4Title = "";
  let act4Werkvorm = "";
  let act4Type: "Formatief" | "Summatief" = "Formatief";
  let act4Desc = "";
  let act4Aanpak = "Formatieve check met criteria-matrix & feedbacklus";

  if (toetsType === "Summatief") {
    // Zelfs bij summatieve toetsweken bevat de bijeenkomst een formatieve peer-kalibratie en feedforward
    act4Title = "Formatieve Kalibratie & Summatieve Vaststelling";
    act4Werkvorm = "Rubric Scorebepaling & Feedforward Dialoog";
    act4Type = "Summatief";
    act4Desc = `Formatief-summatieve afronding (${pattern.fase4Min} min): De assessoren stellen de beoordeling vast volgens de toetscriteria van ${formatCursusCode(cNum)}. De student ontvangt diagnostische feedforward op getoonde bekwaamheid m.b.t. prestatie-indicator ${piCode}.`;
    act4Aanpak = "Diagnostische feedforward op basis van analytische rubric";
  } else if (toetsType === "Formatief") {
    act4Title = "Formatieve Leeractiviteit: Rubric Peer- & Docentfeedback";
    act4Werkvorm = "Gestructureerde Peer-review & Formatieve Meetlat";
    act4Type = "Formatief";
    act4Desc = `Formatieve leeractiviteit (${pattern.fase4Min} min): Gestructureerde feedbackronde op het conceptwerk aan de hand van de toetscriteria voor prestatie-indicator ${piCode}. Studenten scoren elkaars tussenproduct op de formatieve meetlat en formuleren concrete verbeteracties voor hun portfolio.`;
    act4Aanpak = "Peer-review met single-point rubric en docent-feedforward";
  } else {
    act4Title = "Formatieve Leeractiviteit: Synthese & Succescriteria Peiling";
    act4Werkvorm = "Plenaire Pitch & Succescriteria Check";
    act4Type = "Formatief";
    act4Desc = `Formatieve leeractiviteit (${pattern.fase4Min} min): Plenaire terugkoppeling waarin studenten hun tussenresultaten presenteren. Docent en medestudenten verifiëren of de uitwerking voldoet aan de succescriteria voor ${piCode} en geven gerichte feedforward.`;
    act4Aanpak = "Formatieve check op succescriteria & exit-ticket";
  }

  result.push({
    id: `act-${cNum}-${weekNr}-4`,
    code: formatLeeractiviteitCode(cNum, weekNr, 4),
    toetsCode: formatToetsCode(cNum, weekNr, 4),
    titel: act4Title,
    fase: "Toetsing",
    toetsType: act4Type,
    isFormatief: true, // Voldoet aan eis: formatieve leeractiviteit in elke bijeenkomst!
    formatieveAanpak: act4Aanpak,
    duurMinuten: pattern.fase4Min || 25,
    werkvorm: act4Werkvorm,
    beschrijving: act4Desc,
    gekoppeldePrestatieIndicator: piCode,
    heeftSpecifiekeLesdoelen: true,
    specifiekeLesdoelen: [lesdoel2, lesdoel3],
    gekoppeldeBoksaType: "Kennis",
    gekoppeldBoksaItem: kItem,
    docentRol: act4Type === "Summatief"
      ? "Examinator die valideert of voldaan is aan de toetscriteria en het cijfer/oordeel vaststelt"
      : "Didactisch feedbackgever die diagnosticeert waar de leemtes zitten en succescriteria expliciteert",
    studentRol: act4Type === "Summatief"
      ? "Kandidaat die het eindoordeel in ontvangst neemt en toelichting bespreekt"
      : "Kritische peer-reviewer die feedback ontvangt, reflecteert en een iteratieplan opstelt",
  });

  // 5. TRANSFER & BEROEPSHOUDING (10-15 min)
  let act5Title = "Reflectieve Transfer & Beroepshouding";
  let act5Werkvorm = "Transfermatrix & Zelfstudie Briefing";
  let act5Desc = `Afronding & Transfer (${pattern.fase5Min} min): Studenten reflecteren op hun professionele beroepshouding ("${aItem}") en bepalen hoe de theorie en vaardigheden worden ingezet in hun eigen praktijksituatie. Uitgifte van de zelfstudieopdracht (${weekItem.voorbereiding || "literatuurstudie en doorontwikkeling beroepsproduct"}).`;

  if (toetsType === "Summatief") {
    act5Title = "Examenreflectie & Professionele Ontwikkeling";
    act5Werkvorm = "Eindevaluatie & Loopbaantransfer";
    act5Desc = `Borging (${pattern.fase5Min} min): Evaluatie van het doorlopen leerproces van ${module.titel}. De student formuleert doelen voor de verdere beroepsontwikkeling en rondt het administratieve examendossier af.`;
  }

  result.push({
    id: `act-${cNum}-${weekNr}-5`,
    code: formatLeeractiviteitCode(cNum, weekNr, 5),
    titel: act5Title,
    fase: "Transfer",
    toetsType: "Geen",
    isFormatief: false,
    duurMinuten: pattern.fase5Min || 15,
    werkvorm: act5Werkvorm,
    beschrijving: act5Desc,
    gekoppeldePrestatieIndicator: piCode,
    heeftSpecifiekeLesdoelen: true,
    specifiekeLesdoelen: [lesdoel3],
    gekoppeldeBoksaType: "Houding",
    gekoppeldBoksaItem: aItem,
    docentRol: "Mentor die aanzet tot zelfreflectie, professionele attitude stimuleert en kaders meegeeft voor de zelfstudie",
    studentRol: "Reflectieve professional die leerwinst expliciteert en zelfstandig doelen formuleert",
  });

  return result;
}

/**
 * Genereert de 5-fasen lesopbouw voor Stap 7
 */
export function generateSmartLessonPlan(
  weekItem: WeekPlanningItem,
  module: ModuleDetail
): Lesopbouw {
  const weekNr = weekItem.week;
  const totalWeeks = getWeeksForModule(module);
  const pattern = getCyclePattern(weekNr, totalWeeks);

  const pis = module.leerprestaties || [];
  const activePI = pis[(weekNr - 1) % Math.max(1, pis.length)];
  const piCode = (weekItem.gekoppeldePrestatieIndicatoren && weekItem.gekoppeldePrestatieIndicatoren[0])
    || activePI?.code
    || activePI?.id
    || `PI.${((weekNr - 1) % 2) + 1}`;

  const kList = module.cursusBoksa?.knowledge || module.boksa?.knowledge || [];
  const sList = module.cursusBoksa?.skills || module.boksa?.skills || [];
  const aList = module.cursusBoksa?.attitude || module.boksa?.attitudes || [];

  const kItem = (weekItem.gekoppeldeBoksa?.kennis && weekItem.gekoppeldeBoksa.kennis[0])
    || kList[(weekNr - 1) % Math.max(1, kList.length)]
    || `Theorie en kernbegrippen van ${module.titel}`;
  const sItem = (weekItem.gekoppeldeBoksa?.vaardigheden && weekItem.gekoppeldeBoksa.vaardigheden[0])
    || sList[(weekNr - 1) % Math.max(1, sList.length)]
    || `Toepassing in een praktijkvraagstuk voor ${module.titel}`;
  const aItem = (weekItem.gekoppeldeBoksa?.houding && weekItem.gekoppeldeBoksa.houding[0])
    || aList[(weekNr - 1) % Math.max(1, aList.length)]
    || "Kritische en onderzoekende beroepshouding conform NLQF 6";

  const activiteiten = generateSmartLessonActivities(weekItem, module, pattern);

  return {
    titel: `Lesontwerp Week ${weekNr}: ${weekItem.thema || pattern.themaPrefix}`,
    duurMinuten: 180,
    werkvormTitel: pattern.werkvormTitel,
    activerendPrincipe: pattern.activerendPrincipe,
    fasen: {
      fase1Activatie: activiteiten[0]?.beschrijving || `Activatie & Voorkennis: Voorbereiding op ${piCode}.`,
      fase2Instructie: activiteiten[1]?.beschrijving || `Theoretische kern over "${kItem}".`,
      fase3Verwerking: activiteiten[2]?.beschrijving || `Beroepsgerichte werkvorm gericht op vaardigheid "${sItem}".`,
      fase4Formatief: activiteiten[3]?.beschrijving || `Formatieve check op succescriteria van ${piCode}.`,
      fase5Vooruitblik: activiteiten[4]?.beschrijving || `Reflectie op beroepshouding ("${aItem}") en zelfstudie.`,
    },
    docentRol:
      pattern.toetsType === "Summatief"
        ? "Examinator & onafhankelijk beoordelaar conform landelijke HBO-criteria"
        : pattern.toetsType === "Formatief"
        ? "Didactisch coach die diagnostische vragen stelt en formatieve feedback geeft"
        : "Inhoudelijk expert en facilitator van het actieve groepswerk",
    studentRol:
      pattern.toetsType === "Summatief"
        ? "Kandidaat die zelfstandig de beroepsbekwaamheid mondeling en schriftelijk aantoont"
        : "Zelfsturend onderzoeker en collegiale peer-reviewer",
    formatieveMeetlat: pattern.toetsOmschrijving,
    benodigdeMaterialen: [
      `Casusdossier en opdrachtbeschrijving voor ${module.titel}`,
      `Toetsmatrijs & rubric voor ${module.code} (${piCode})`,
      "Laptops en collaborative whiteboard (Miro/Teams)",
      `Relevante vakliteratuur / handboek ${module.titel}`,
    ],
    toetsType: pattern.toetsType,
    toetsOmschrijving: pattern.toetsOmschrijving,
    gekoppeldePrestatieIndicatoren: [piCode],
    gekoppeldeBoksa: {
      kennis: [kItem],
      vaardigheden: [sItem],
      houding: [aItem],
    },
    activiteiten,
  };
}

/**
 * Genereert een complete, didactisch doortimmerde 10-weekse cyclus (of veelvoud van 10) per 5 EC
 */
export function generateSmartWeekSchedule(
  module: ModuleDetail,
  _profileContext?: string
): WeekPlanningItem[] {
  const totalWeeks = getWeeksForModule(module);
  const studielastUur = (module.ec || 5) * 28;
  const contactUrenPerWeek = Math.max(2, Math.round((studielastUur * 0.25) / totalWeeks));
  const zelfstudiePerWeek = Math.max(4, Math.round((studielastUur * 0.65) / totalWeeks));
  const begeleidingPerWeek = Math.max(1, Math.round((studielastUur * 0.1) / totalWeeks));

  const pis: Leerprestatie[] = module.leerprestaties || [];
  const boksaK = module.cursusBoksa?.knowledge || module.boksa?.knowledge || [];
  const boksaS = module.cursusBoksa?.skills || module.boksa?.skills || [];
  const boksaA = module.cursusBoksa?.attitude || module.boksa?.attitudes || [];

  const defaultK = [
    `Theoretische kaders en actuele standaarden van ${module.titel}`,
    `Onderzoeksmethodologie en data-analyse voor ${module.titel}`,
    `Beroepsspecifieke richtlijnen en kwaliteitsmodellen`,
  ];
  const defaultS = [
    `Methodisch analyseren van complexe situaties binnen ${module.titel}`,
    `Ontwerpen en realiseren van een gevalideerd beroepsproduct`,
    `Professioneel communiceren en verantwoorden van keuzes`,
  ];
  const defaultA = [
    `Onderzoekende en reflectieve werkhouding conform NLQF 6`,
    `Kwaliteitsgericht en integer professioneel handelen`,
  ];

  const knowledgePool = boksaK.length > 0 ? boksaK : defaultK;
  const skillsPool = boksaS.length > 0 ? boksaS : defaultS;
  const attitudePool = boksaA.length > 0 ? boksaA : defaultA;

  const weeks: WeekPlanningItem[] = [];

  for (let w = 1; w <= totalWeeks; w++) {
    const cycleNr = Math.floor((w - 1) / 10) + 1;
    const pattern = getCyclePattern(w, totalWeeks);

    const boogSuffix = totalWeeks > 10 && totalWeeks !== 20 ? ` (Leergang Boog ${cycleNr})` : "";
    const thema = `${pattern.themaPrefix}${boogSuffix}: ${module.titel}`;

    // Select coupled indicators
    const piCount = pis.length;
    let coupledPIs: string[] = [];
    if (piCount > 0) {
      if (totalWeeks === 20) {
        if (w <= 5) {
          coupledPIs = [pis[0].code || pis[0].id];
        } else if (w <= 10) {
          coupledPIs = piCount > 1 ? [pis[1].code || pis[1].id] : [pis[0].code || pis[0].id];
        } else if (w <= 15) {
          coupledPIs = piCount > 2 ? [pis[2].code || pis[2].id] : [pis[Math.min(1, piCount - 1)].code || pis[Math.min(1, piCount - 1)].id];
        } else {
          coupledPIs = pis.map((p) => p.code || p.id);
        }
      } else {
        const weekInCycle = ((w - 1) % 10) + 1;
        if (weekInCycle <= 4) {
          coupledPIs = [pis[0].code || pis[0].id];
        } else if (weekInCycle <= 8) {
          coupledPIs = piCount > 1 ? [pis[1].code || pis[1].id] : [pis[0].code || pis[0].id];
        } else {
          coupledPIs = pis.map((p) => p.code || p.id);
        }
      }
    } else {
      coupledPIs = [`${module.code}.PI1`];
    }

    // Select coupled BOKSA items
    const kSelected = [knowledgePool[(w - 1) % knowledgePool.length]];
    const sSelected = [skillsPool[(w - 1) % skillsPool.length]];
    const aSelected = [attitudePool[(w - 1) % attitudePool.length]];

    const leerdoelen = [
      `De student kan de theorie van '${kSelected[0]}' toepassen op een casus binnen ${module.titel}.`,
      `De student traint de vaardigheid '${sSelected[0]}' gericht op Miller-niveau ${pattern.defaultMiller}.`,
    ];

    const voorbereiding =
      w === 1
        ? `Bestudeer de modulewijzer en lees hoofdstuk 1 van de verplichte literatuur voor ${module.titel}.`
        : pattern.toetsType === "Formatief"
        ? `Werk conceptversie van het beroepsproduct uit en bereid de rubric-feedbackronde voor.`
        : w === totalWeeks - 1
        ? `Rond het definitieve beroepsproduct af en lever in via het toetssysteem.`
        : w === totalWeeks
        ? `Bereid de mondelinge verdediging (CGI) voor aan de hand van de zelfevaluatiematrix.`
        : `Lees de aangewezen literatuur en bereid de wekelijkse beroepsopdracht voor.`;

    const opleveren =
      pattern.toetsType === "Formatief"
        ? `Formatieve conceptversie Beroepsproduct (feedbackronde)`
        : w === totalWeeks - 1
        ? `Definitief Beroepsproduct & Verantwoordingsverslag`
        : w === totalWeeks
        ? `Criteriumgericht Interview & Rubric Scorekaart`
        : `Wekelijkse tussenuitwerking / notitie`;

    const cNum = getCourseNumber(module);
    const weekCode = formatWeekCode(cNum, w);
    const cursusCode = formatCursusCode(cNum);

    const weekItem: WeekPlanningItem = {
      week: w,
      weekCode,
      cursusCode,
      thema,
      millerFocus: pattern.defaultMiller,
      leerdoelen,
      werkvormen: pattern.werkvormen,
      voorbereiding,
      zelfstudieUren: zelfstudiePerWeek,
      begeleidingUren: begeleidingPerWeek + contactUrenPerWeek,
      formatieveFeedback: pattern.toetsOmschrijving,
      opleveren,
      toetsType: pattern.toetsType,
      toetsOmschrijving: pattern.toetsOmschrijving,
      gekoppeldePrestatieIndicatoren: coupledPIs,
      gekoppeldeBoksa: {
        kennis: kSelected,
        vaardigheden: sSelected,
        houding: aSelected,
      },
      leeractiviteiten: [],
    };

    // Genereer direct de gedetailleerde lesopbouw met activiteiten voor Stap 7
    const lesopbouw = generateSmartLessonPlan(weekItem, module);
    weekItem.lesopbouw = lesopbouw;

    // Construeer betekenisvolle, contextbewuste leeractiviteiten met toetsclassificatie en BOKSA-koppeling
    weekItem.leeractiviteiten = lesopbouw.activiteiten && lesopbouw.activiteiten.length > 0
      ? lesopbouw.activiteiten.map((act) => {
          const typeBadge = act.toetsType === "Summatief"
            ? `[${act.toetsCode || formatToetsCode(cNum, w, 4)} • Summatief]`
            : act.toetsType === "Formatief"
            ? `[${act.toetsCode || formatToetsCode(cNum, w, 4)} • Formatief]`
            : `[${act.code || "LA"} • ${act.fase}]`;
          const boksaBadge = act.gekoppeldeBoksaType ? `(BOKSA ${act.gekoppeldeBoksaType})` : "";
          return `${typeBadge} ${act.werkvorm}: ${act.titel} ${boksaBadge}`.trim();
        })
      : [
          `[${formatLeeractiviteitCode(cNum, w, 1)} • Activatie] Didactische instructie over '${kSelected[0]}' gekoppeld aan ${coupledPIs[0] || cursusCode}`,
          `[${formatLeeractiviteitCode(cNum, w, 2)} • Instructie] ${pattern.werkvormTitel}: praktische oefening en toepassing`,
          pattern.toetsType === "Summatief"
            ? `[${formatToetsCode(cNum, w, 3)} • Summatief] Criteriumgericht Interview (CGI) & rubricbeoordeling voor ${coupledPIs.join(", ")}`
            : pattern.toetsType === "Formatief"
            ? `[${formatToetsCode(cNum, w, 3)} • Formatief] Peer-review & rubricfeedback op het concept-beroepsproduct (${coupledPIs[0] || cursusCode})`
            : `[${formatLeeractiviteitCode(cNum, w, 3)} • Verwerking] Diagnostische synthese & succescriteria check`,
          `[${formatLeeractiviteitCode(cNum, w, 4)} • Transfer] Professionele reflectie en transfer: '${aSelected[0]}'`,
        ];

    weeks.push(weekItem);
  }

  return weeks;
}

/**
 * Genereert een specifiek voorstel voor een veld in Stap 6
 */
export function generateFieldProposal(
  field:
    | "thema"
    | "millerFocus"
    | "toetsType"
    | "toetsOmschrijving"
    | "leerdoelen"
    | "werkvormen"
    | "voorbereiding"
    | "opleveren"
    | "prestatieIndicatoren"
    | "boksa"
    | "leeractiviteiten",
  weekNr: number,
  module: ModuleDetail
): any {
  const totalWeeks = getWeeksForModule(module);
  const pattern = getCyclePattern(weekNr, totalWeeks);
  const pis = module.leerprestaties || [];

  const kList = module.cursusBoksa?.knowledge || module.boksa?.knowledge || [];
  const sList = module.cursusBoksa?.skills || module.boksa?.skills || [];
  const aList = module.cursusBoksa?.attitude || module.boksa?.attitudes || [];

  switch (field) {
    case "thema":
      return `${pattern.themaPrefix}: ${module.titel}`;
    case "millerFocus":
      return pattern.defaultMiller;
    case "toetsType":
      return pattern.toetsType;
    case "toetsOmschrijving":
      return pattern.toetsOmschrijving;
    case "leerdoelen":
      return [
        `De student kan de kernbegrippen van ${module.titel} koppelen aan de beroepspraktijk.`,
        `De student toont methodische vaardigheid conform Miller-niveau ${pattern.defaultMiller}.`,
      ];
    case "werkvormen":
      return pattern.werkvormen;
    case "voorbereiding":
      return weekNr === 1
        ? `Bestudeer de modulewijzer en bestudeer de introductieliteratuur voor ${module.titel}.`
        : pattern.toetsType === "Formatief"
        ? `Werk de conceptversie van het beroepsproduct uit ter voorbereiding op de formatieve review.`
        : weekNr === totalWeeks - 1
        ? `Rond het definitieve beroepsproduct af en dien in via het toetssysteem.`
        : weekNr === totalWeeks
        ? `Bereid het Criteriumgericht Interview (CGI) voor met de zelfevaluatiematrix.`
        : `Bestudeer de theorie over ${module.titel} en bereid de opdrachten voor week ${weekNr} voor.`;
    case "opleveren":
      return pattern.toetsType === "Formatief"
        ? "Formatieve tussenversie beroepsproduct (peer- en docentfeedback)"
        : weekNr === totalWeeks - 1
        ? "Definitief beroepsproduct & verantwoordingsdossier"
        : weekNr === totalWeeks
        ? "Criteriumgericht Interview (CGI) & Rubric beoordeling"
        : `Wekelijkse tussenuitwerking / notitie voor week ${weekNr}`;
    case "prestatieIndicatoren":
      return pis.length > 0
        ? weekNr <= Math.round(totalWeeks * 0.4)
          ? [pis[0].code || pis[0].id]
          : weekNr <= Math.round(totalWeeks * 0.8)
          ? [pis[Math.min(1, pis.length - 1)].code || pis[Math.min(1, pis.length - 1)].id]
          : pis.map((p) => p.code || p.id)
        : [`${module.code}.PI1`];
    case "boksa":
      return {
        kennis: kList.length > 0 ? [kList[(weekNr - 1) % kList.length]] : [`Theorie en standaarden voor ${module.titel}`],
        vaardigheden: sList.length > 0 ? [sList[(weekNr - 1) % sList.length]] : [`Toepassing en analyse voor ${module.titel}`],
        houding: aList.length > 0 ? [aList[(weekNr - 1) % aList.length]] : ["Kritische en kwaliteitsgerichte beroepshouding (NLQF 6)"],
      };
    case "leeractiviteiten": {
      const activities = generateSmartLessonActivities(
        { week: weekNr, toetsType: pattern.toetsType },
        module,
        pattern
      );
      return activities.map((act) => {
        const typeBadge = act.toetsType === "Summatief"
          ? "[Summatieve Toets]"
          : act.toetsType === "Formatief"
          ? "[Formatieve Toets]"
          : `[Leeractiviteit - ${act.fase}]`;
        const boksaBadge = act.gekoppeldeBoksaType ? `(BOKSA ${act.gekoppeldeBoksaType})` : "";
        return `${typeBadge} ${act.werkvorm}: ${act.titel} ${boksaBadge}`.trim();
      });
    }
  }
}

/**
 * Levert meerdere contextuele voorstellen op per veld in Stap 6,
 * zodat docenten eenvoudig kunnen kiezen uit didactisch passende alternatieven.
 */
export function getFieldProposalOptions(
  field:
    | "thema"
    | "toetsOmschrijving"
    | "werkvormen"
    | "voorbereiding"
    | "opleveren"
    | "boksaKennis"
    | "boksaVaardigheden"
    | "boksaHouding"
    | "leeractiviteiten",
  weekNr: number,
  module: ModuleDetail
): string[] {
  const totalWeeks = getWeeksForModule(module);
  const pattern = getCyclePattern(weekNr, totalWeeks);
  const kList = module.cursusBoksa?.knowledge || module.boksa?.knowledge || [];
  const sList = module.cursusBoksa?.skills || module.boksa?.skills || [];
  const aList = module.cursusBoksa?.attitude || module.boksa?.attitudes || [];

  switch (field) {
    case "thema":
      return [
        `${pattern.themaPrefix}: ${module.titel}`,
        `Week ${weekNr}: Beroepssituatie, Casus & Praktijkopdracht ${module.titel}`,
        `Didactische Verdieping & Miller '${pattern.defaultMiller}': ${module.titel}`,
      ];

    case "toetsOmschrijving":
      if (pattern.toetsType === "Formatief") {
        return [
          "Formatieve tussenbeoordeling: Peer- en docentfeedback op concept beroepsproduct conform rubric.",
          "Diagnostisch feedbackmoment: Tussentijdse rubric-scorekaart en actieplan voor iteratie.",
          "Formatieve reviewmarkt: Posterpresentatie van het conceptontwerp met gestructureerde feedback.",
        ];
      }
      if (weekNr === totalWeeks - 1) {
        return [
          "Oplevering definitief beroepsproduct / portfolio. Toelatingscheck tot summatief assessment.",
          "Pre-assessment check: Inlevering compleet verantwoordingsdossier inclusief rubric zelfevaluatie.",
          "Definitieve summatieve inlevering beroepsproduct via examencommissie toetssysteem.",
        ];
      }
      if (weekNr === totalWeeks || pattern.toetsType === "Summatief") {
        return [
          "Summatieve toetsing conform toetsmatrijs: Criteriumgericht Interview (CGI) en rubricbeoordeling.",
          "Mondelinge CGI verdediging van het beroepsproduct met 2 examinatoren conform NLQF 6.",
          "Summatief assessment: Toetsing op integratie van kennis, vaardigheden en professioneel gedrag.",
        ];
      }
      return [
        pattern.toetsOmschrijving,
        `Formatieve check: Korte diagnostische zelftest & leervraagarticulatie over weekthema.`,
        `Formatieve peer-feedback in duo's aan de hand van succescriteria voor ${module.code}.`,
      ];

    case "werkvormen":
      return [
        pattern.werkvormen.join(", "),
        "Flipped classroom bespreking, interactief werkcollege en casusuitwerking",
        "Jigsaw expertgroepen, discussie en plenaire formatieve synthese",
        "Design sprint sessie, peer feedback carrousel en individuele coaching",
      ];

    case "voorbereiding":
      if (weekNr === 1) {
        return [
          `Bestudeer de modulewijzer en lees de introductieliteratuur voor ${module.titel}.`,
          `Verken de beroepscontext en formuleer je persoonlijke leervragen voor ${module.code}.`,
          `Bekijk de introductievideo en bereid de startcasus voor.`,
        ];
      }
      if (pattern.toetsType === "Formatief") {
        return [
          `Werk de conceptversie van het beroepsproduct uit en print de rubric voor de review.`,
          `Rond de conceptanalyse af en formuleer 3 gerichte feedbackvragen voor de docent.`,
          `Bereid een 5-minuten pitch voor over de voortgang van je beroepsproduct.`,
        ];
      }
      if (weekNr === totalWeeks - 1) {
        return [
          `Rond het definitieve beroepsproduct af en lever in via het toetssysteem.`,
          `Voer de finale rubric-zelfevaluatie uit en voeg de reflectienotitie toe.`,
          `Controleer alle bronvermeldingen conform APA-richtlijnen en voltooi het dossier.`,
        ];
      }
      if (weekNr === totalWeeks || pattern.toetsType === "Summatief") {
        return [
          `Bereid de mondelinge verdediging (CGI) voor aan de hand van de zelfevaluatiematrix.`,
          `Oefen de verantwoording van je ontwerpkeuzes met behulp van de STARR-methode.`,
          `Breng je definitieve portfolio en onderbouwing mee naar het assessment.`,
        ];
      }
      return [
        `Bestudeer de aangewezen literatuur en bereid de wekelijkse casusopdracht voor.`,
        `Lees hoofdstuk ${weekNr} en maak de voorbereidende formatieve zelftest.`,
        `Werk verder aan de wekelijkse tussenstap van het beroepsproduct voor ${module.titel}.`,
      ];

    case "opleveren":
      if (pattern.toetsType === "Formatief") {
        return [
          "Formatieve tussenversie beroepsproduct (peer- en docentfeedback)",
          "Conceptanalyse met rubric zelfscore en 3 feedbackvragen",
          "Tussenpresentatie / poster van het ontwerpvoorstel",
        ];
      }
      if (weekNr === totalWeeks - 1) {
        return [
          "Definitief Beroepsproduct & Verantwoordingsverslag",
          "Compleet portfolio inclusief procesreflectie en bronnenlijst",
          "Eindrapportage met managementsamenvatting conform toetscriteria",
        ];
      }
      if (weekNr === totalWeeks || pattern.toetsType === "Summatief") {
        return [
          "Criteriumgericht Interview (CGI) & Rubric Scorekaart",
          "Mondelinge verdediging en reflectiegesprek met examinatoren",
          "Formele assessmentbeoordeling (voldoende / goed / excellent)",
        ];
      }
      return [
        `Wekelijkse tussenuitwerking / casusnotitie voor week ${weekNr}`,
        `Onderzoeksnotitie & conceptmodel`,
        `Uitgewerkt werkblad met collegiale feedbackaantekeningen`,
      ];

    case "boksaKennis":
      return kList.length > 0
        ? kList
        : [
            `Theoretische kaders en actuele standaarden van ${module.titel}`,
            `Onderzoeksmethodologie en data-analyse voor ${module.titel}`,
            `Beroepsspecifieke richtlijnen, wetgeving en kwaliteitsmodellen`,
          ];

    case "boksaVaardigheden":
      return sList.length > 0
        ? sList
        : [
            `Methodisch analyseren en diagnosticeren van praktijksituaties binnen ${module.titel}`,
            `Ontwerpen en realiseren van een gevalideerd beroepsproduct conform HBO standaarden`,
            `Professioneel communiceren, adviseren en verantwoorden van keuzes`,
          ];

    case "boksaHouding":
      return aList.length > 0
        ? aList
        : [
            "Onderzoekende en reflectieve werkhouding conform NLQF 6",
            "Kwaliteitsgericht, zorgvuldig en integer professioneel handelen",
            "Proactieve en constructieve samenwerking met stakeholders",
          ];

    case "leeractiviteiten": {
      const pis = module.leerprestaties || [];
      const piCode = pis[(weekNr - 1) % Math.max(1, pis.length)]?.code || `${module.code}.PI1`;
      const actK = kList[(weekNr - 1) % Math.max(1, kList.length)] || module.titel;
      const actS = sList[(weekNr - 1) % Math.max(1, sList.length)] || "Praktijktoepassing";
      const actA = aList[(weekNr - 1) % Math.max(1, aList.length)] || "Beroepshouding";

      return [
        `[Theorie - BOKSA Kennis] Activerend hoorcollege & analyse: '${actK}' gekoppeld aan ${piCode}`,
        `[Beroepstaak - BOKSA Vaardigheden] ${pattern.werkvormTitel}: hands-on atelier rondom '${actS}' (Miller ${pattern.defaultMiller})`,
        pattern.toetsType === "Summatief"
          ? `[Summatieve Toets] Criteriumgericht Interview (CGI) op ${piCode} met beoordelingsrubric`
          : pattern.toetsType === "Formatief"
          ? `[Formatieve Toets] Gestructureerde rubric peer-review & diagnostische feedback op ${piCode}`
          : `[Formatieve Check] Plenaire synthese & verificatie van succescriteria voor ${piCode}`,
        `[Transfer - BOKSA Houding] Reflectieve borging en praktijktransfer: '${actA}'`,
      ];
    }
  }
}

/**
 * Genereert een compleet gevulde weekplanning met alle voorstellen voor een specifieke week
 */
export function getAllFieldProposalsForWeek(weekNr: number, module: ModuleDetail): WeekPlanningItem {
  const totalWeeks = getWeeksForModule(module);
  const pattern = getCyclePattern(weekNr, totalWeeks);
  const cycleNr = Math.floor((weekNr - 1) / 10) + 1;
  const boogSuffix = totalWeeks > 10 && totalWeeks !== 20 ? ` (Leergang Boog ${cycleNr})` : "";

  const studielastUur = (module.ec || 5) * 28;
  const contactUrenPerWeek = Math.max(2, Math.round((studielastUur * 0.25) / totalWeeks));
  const zelfstudiePerWeek = Math.max(4, Math.round((studielastUur * 0.65) / totalWeeks));
  const begeleidingPerWeek = Math.max(1, Math.round((studielastUur * 0.1) / totalWeeks));

  const pis = module.leerprestaties || [];
  const piCodes =
    pis.length > 0
      ? weekNr <= Math.round(totalWeeks * 0.4)
        ? [pis[0].code || pis[0].id]
        : weekNr <= Math.round(totalWeeks * 0.8)
        ? [pis[Math.min(1, pis.length - 1)].code || pis[Math.min(1, pis.length - 1)].id]
        : pis.map((p) => p.code || p.id)
      : [`${module.code}.PI1`];

  const kList = module.cursusBoksa?.knowledge || module.boksa?.knowledge || [];
  const sList = module.cursusBoksa?.skills || module.boksa?.skills || [];
  const aList = module.cursusBoksa?.attitude || module.boksa?.attitudes || [];

  const kSelected = [kList.length > 0 ? kList[(weekNr - 1) % kList.length] : `Kennisaspect van ${module.titel}`];
  const sSelected = [sList.length > 0 ? sList[(weekNr - 1) % sList.length] : `Beroepsvaardigheid voor ${module.titel}`];
  const aSelected = [aList.length > 0 ? aList[(weekNr - 1) % aList.length] : "Professionele houding conform NLQF 6"];

  const weekItem: WeekPlanningItem = {
    week: weekNr,
    thema: `${pattern.themaPrefix}${boogSuffix}: ${module.titel}`,
    millerFocus: pattern.defaultMiller,
    leerdoelen: [
      `De student past theorie over '${kSelected[0]}' toe in een authentieke casus van ${module.titel}.`,
      `De student toont de vaardigheid '${sSelected[0]}' op Miller-niveau ${pattern.defaultMiller}.`,
    ],
    werkvormen: pattern.werkvormen,
    voorbereiding: generateFieldProposal("voorbereiding", weekNr, module),
    zelfstudieUren: zelfstudiePerWeek,
    begeleidingUren: begeleidingPerWeek + contactUrenPerWeek,
    formatieveFeedback: pattern.toetsOmschrijving,
    opleveren: generateFieldProposal("opleveren", weekNr, module),
    toetsType: pattern.toetsType,
    toetsOmschrijving: pattern.toetsOmschrijving,
    gekoppeldePrestatieIndicatoren: piCodes,
    gekoppeldeBoksa: {
      kennis: kSelected,
      vaardigheden: sSelected,
      houding: aSelected,
    },
    leeractiviteiten: [],
  };

  const lesopbouw = generateSmartLessonPlan(weekItem, module);
  weekItem.lesopbouw = lesopbouw;
  weekItem.leeractiviteiten = lesopbouw.activiteiten && lesopbouw.activiteiten.length > 0
    ? lesopbouw.activiteiten.map((act) => {
        const typeBadge = act.toetsType === "Summatief"
          ? "[Summatieve Toets]"
          : act.toetsType === "Formatief"
          ? "[Formatieve Toets]"
          : `[Leeractiviteit - ${act.fase}]`;
        const boksaBadge = act.gekoppeldeBoksaType ? `(BOKSA ${act.gekoppeldeBoksaType})` : "";
        return `${typeBadge} ${act.werkvorm}: ${act.titel} ${boksaBadge}`.trim();
      })
    : [
        `[Theorie & BOKSA Kennis] Plenaire instructie over '${kSelected[0]}'`,
        `[Praktijk & BOKSA Vaardigheid] ${pattern.werkvormTitel}: hands-on atelier`,
        pattern.toetsType === "Summatief"
          ? `[Summatieve Toets] Formele CGI beoordeling conform toetscriteria`
          : pattern.toetsType === "Formatief"
          ? `[Formatieve Toets] Rubric peer-review en diagnostische feedforward`
          : `[Formatieve Check] Succescriteria check en plenaire synthese`,
        `[Transfer & BOKSA Houding] Professionele reflectie en zelfstudie: '${aSelected[0]}'`,
      ];

  return weekItem;
}
