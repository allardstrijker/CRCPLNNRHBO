import { Deeltaak, Eindprestatie, ZelcomLevel } from "../types";
import { formatPrestatieCode, parseDeeltaakNumbers } from "../utils/codeNumbering";

/**
 * Intelligent generator for HBO Bachelor (NLQF 6) Eindprestaties and Beoordelingscriteria.
 * In the Dutch HBO bachelor structure:
 * - Each deeltaak has 1 to 3 prestaties on graduation level.
 * - Each prestatie must have concrete beoordelingscriteria.
 */

interface PrestatieTemplate {
  titel: string;
  omschrijvingTemplate: (dtTitel: string, dtBeschrijving: string, domein?: string) => string;
  criteria: (dtTitel: string) => string[];
  zelcomNiveau: ZelcomLevel;
}

const TEMPLATES: Record<string, PrestatieTemplate[]> = {
  analyse: [
    {
      titel: "Integrale Probleem- en Contextanalyse",
      omschrijvingTemplate: (dtTitel, dtBeschrijving) =>
        `De afgestudeerde HBO-professional levert een methodisch verantwoorde contextanalyse op voor '${dtTitel}'. ${dtBeschrijving} De analyse legt complexe oorzaak-gevolgrelaties bloot en identificeert concrete verbeterkansen voor het werkveld.`,
      criteria: (dtTitel) => [
        `Methodische verantwoording: De probleemanalyse binnen '${dtTitel}' is gebaseerd op valide bronnen en erkende onderzoeksmethoden.`,
        "Kritische data-interpretatie: Kwalitatieve en kwantitatieve gegevens zijn systematisch gesynthetiseerd tot toetsbare conclusies.",
        "Stakeholdervalidatie: Belangen en perspectieven van relevante belanghebbenden zijn aantoonbaar meegewogen.",
        "Relevantie & toepasbaarheid: De analyse mondt uit in scherpe randvoorwaarden voor vervolginterventies.",
      ],
      zelcomNiveau: "Midden",
    },
    {
      titel: "Onderbouwd Behoefte- en Eisenkader",
      omschrijvingTemplate: (dtTitel) =>
        `De professional vertaalt de uitkomsten van '${dtTitel}' naar een SMART geformuleerd eisen- en wensenprofiel, afgestemd op de professionele standaarden van het domein.`,
      criteria: () => [
        "Volledigheid van specificaties: Zowel functionele, kwalitatieve als randvoorwaardelijke eisen zijn expliciet gemaakt.",
        "Prioritering & haalbaarheid: Eisen zijn realistisch geprioriteerd in nauw overleg met opdrachtgevers.",
        "Toetsbaarheid: De geformuleerde criteria zijn meetbaar en controleerbaar geformuleerd.",
      ],
      zelcomNiveau: "Hoog",
    },
  ],
  ontwerp: [
    {
      titel: "Methodisch Beroepsontwerp / Concept",
      omschrijvingTemplate: (dtTitel, dtBeschrijving) =>
        `De professional ontwerpt een innovatieve, evidence-based oplossing binnen het kader van '${dtTitel}'. ${dtBeschrijving} Het concept combineert vakkennis met creativiteit en praktische toepasbaarheid.`,
      criteria: (dtTitel) => [
        `Ontwerpkwaliteit: Het concept voor '${dtTitel}' sluit naadloos aan op de geformuleerde vraagstelling en ontwerpeisen.`,
        "Theoretische onderbouwing: Ontwerpkeuzes zijn expliciet verantwoord vanuit recente vakliteratuur en professionele standaarden.",
        "Validatie & iteratie: Het concept is iteratief getoetst bij eindgebruikers en experts, met aantoonbare verwerking van feedback.",
        "Duurzaamheid & haalbaarheid: Het ontwerp houdt rekening met organisatorische, financiële en maatschappelijke randvoorwaarden.",
      ],
      zelcomNiveau: "Hoog",
    },
    {
      titel: "Prototype en Haalbaarheidstoetsing",
      omschrijvingTemplate: (dtTitel) =>
        `De afgestudeerde professional toetst de praktische en technische werking van het ontwerp voor '${dtTitel}' aan de hand van een gevalideerd prototype of proefopstelling.`,
      criteria: () => [
        "Toetsopzet: De validatietest is methodisch correct ingericht met duidelijke succesindicatoren.",
        "Resultaatanalyse: Testresultaten zijn objectief geanalyseerd en vertaald naar concrete optimalisaties.",
        "Presentatie: Het geteste prototype wordt helder en overtuigend gedemonstreerd aan belanghebbenden.",
      ],
      zelcomNiveau: "Midden",
    },
  ],
  realisatie: [
    {
      titel: "Gerealiseerd Beroepsproduct & Kwaliteitsborging",
      omschrijvingTemplate: (dtTitel, dtBeschrijving) =>
        `De afgestudeerde professional realiseert een volwaardig beroepsproduct conform de kwaliteitsstandaarden van '${dtTitel}'. ${dtBeschrijving} Het product is operationeel inzetbaar in de authentieke beroepspraktijk.`,
      criteria: (dtTitel) => [
        `Professioneel vakmanschap: Het gerealiseerde product binnen '${dtTitel}' voldoet aan vigerende wet- en regelgeving, normen en richtlijnen.`,
        "Functionele betrouwbaarheid: Het product functioneert conform de vooraf opgestelde specificaties zonder kritieke tekortkomingen.",
        "Documentatie & overdracht: Volledige gebruikers- en beheerdocumentatie is beschikbaar voor een soepele implementatie.",
        "Kwaliteitsborging: Borgingsmechanismen zijn ingebouwd om continuïteit en veiligheid te garanderen.",
      ],
      zelcomNiveau: "Hoog",
    },
    {
      titel: "Implementatieplan & Stakeholderbegeleiding",
      omschrijvingTemplate: (dtTitel) =>
        `De professional stelt een gedragen implementatie- en borgingsplan op voor de uitrol van '${dtTitel}' in de instelling of het werkveld.`,
      criteria: () => [
        "Draagvlak & adoptie: Het plan bevat concrete interventies om weerstand te mitigeren en adoptie te bevorderen.",
        "Risicomanagement: Mogelijke implementatierisico's zijn geïdentificeerd inclusief mitigerende maatregelen.",
        "Evaluatiestructuur: Er is een heldere PDCA-cyclus ingericht om effectiviteit na uitrol te monitoren.",
      ],
      zelcomNiveau: "Hoog",
    },
  ],
  evaluatie: [
    {
      titel: "Evaluatierapport & Impactmeting",
      omschrijvingTemplate: (dtTitel, dtBeschrijving) =>
        `De professional voert een systematische evaluatie uit van de effecten en opbrengsten van '${dtTitel}'. ${dtBeschrijving} Het rapport biedt data-onderbouwde inzichten in behaalde doelstellingen en maatschappelijke meerwaarde.`,
      criteria: (dtTitel) => [
        `Evaluatiemethodiek: De evaluatie van '${dtTitel}' hanteert betrouwbare en valide meetinstrumenten.`,
        "Onderbouwd advies: Conclusies worden direct vertaald naar gefundeerde verbeteradviezen voor de instelling.",
        "Kritische reflectie: Onvoorziene neveneffecten en methodische beperkingen zijn transparant geduid.",
      ],
      zelcomNiveau: "Hoog",
    },
    {
      titel: "Professionele Verantwoording & Ethische Reflectie",
      omschrijvingTemplate: (dtTitel) =>
        `De afgestudeerde professional verantwoordt het eigen professioneel handelen bij '${dtTitel}' vanuit beroepsethiek, maatschappelijke verantwoordelijkheid en persoonlijke leiderschapsontwikkeling.`,
      criteria: () => [
        "Ethisch oordeelsvermogen: Ethische dilemma's en professionele keuzes zijn methodisch afgewogen.",
        "Zelfsturend leren: De professional toont diepgaand inzicht in eigen kwaliteiten en formuleert concrete vervolgontwikkeldoelen.",
        "Disseminatie: Kennis en geleerde lessen worden proactief gedeeld met collega's en de beroepsgemeenschap.",
      ],
      zelcomNiveau: "Hoog",
    },
  ],
};

function detectCategory(title: string, desc: string): keyof typeof TEMPLATES {
  const combined = `${title} ${desc}`.toLowerCase();
  if (combined.includes("ontwerp") || combined.includes("design") || combined.includes("concept") || combined.includes("ontwikkel")) {
    return "ontwerp";
  }
  if (
    combined.includes("realise") ||
    combined.includes("bouw") ||
    combined.includes("implement") ||
    combined.includes("uitvoer") ||
    combined.includes("beheer") ||
    combined.includes("campagne") ||
    combined.includes("zorg")
  ) {
    return "realisatie";
  }
  if (
    combined.includes("evalu") ||
    combined.includes("reflect") ||
    combined.includes("ethie") ||
    combined.includes("kwaliteit") ||
    combined.includes("onderzoek")
  ) {
    return "evaluatie";
  }
  return "analyse";
}

/**
 * Generate 2 concrete HBO Eindprestaties with detailed beoordelingscriteria for a given deeltaak.
 */
export function generatePrestatiesForDeeltaak(
  deeltaak: Deeltaak,
  parentKerntaakTitel?: string,
  domeinContext?: string
): Eindprestatie[] {
  const category = detectCategory(deeltaak.titel, deeltaak.beschrijving);
  const templates = TEMPLATES[category];

  return templates.slice(0, 2).map((tmpl, idx) => {
    const { k, d } = parseDeeltaakNumbers(deeltaak.code, 1, 1);
    const code = formatPrestatieCode(k, d, idx + 1);
    const id = `ep-${deeltaak.id}-${idx + 1}-${Date.now().toString(36)}`;
    const criteria = tmpl.criteria(deeltaak.titel);
    const omschrijving = tmpl.omschrijvingTemplate(
      deeltaak.titel,
      deeltaak.beschrijving,
      domeinContext || parentKerntaakTitel
    );

    return {
      id,
      code,
      titel: `${tmpl.titel}: ${deeltaak.titel}`,
      omschrijving,
      beschrijving: omschrijving,
      zelcomNiveau: tmpl.zelcomNiveau,
      toetscriterium: criteria[0] || `Voldoet aan de HBO-standaarden voor ${deeltaak.titel}.`,
      toetscriteria: criteria.join(" | "),
      beoordelingscriteria: criteria,
    };
  });
}
