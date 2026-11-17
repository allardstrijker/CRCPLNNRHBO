export type MillerLevel = "Knows" | "Knows How" | "Shows How" | "Does";

export type OKTPhase = "ontwerp" | "ontwikkeling" | "implementatie" | "evaluatie";

export type CurriculumLevel = "Laag" | "Gemiddeld" | "Hoog";

// Zelcom Model definities conform HBO niveauopbouw:
// In eerste instantie (beroepsprofiel, kerntaken, deeltaken, cursussen) wordt uitgegaan van het Zelcom-model.
// Pas in de prestatie-indicatoren (leerprestaties) van de cursussen wordt uitgegaan van Miller.
export type ZelcomLevel = "Laag" | "Midden" | "Hoog";

export interface ZelcomDefinition {
  niveau: ZelcomLevel;
  fase: string; // e.g. "Propedeuse – Uitvoeren"
  label: string; // "Laag niveau (propedeuse – uitvoeren)"
  vraagstuk: string; // "Bekend en afgebakend vraagstuk; standaardoplossingen"
  begeleiding: string; // "Werkt onder begeleiding en volgt gegeven stappen"
  interdisciplinariteit: string; // "Binnen eigen discipline, beperkte samenwerking"
  laatZien: string[]; // ["beschrijven", "herkennen", "toepassen"]
}

export const ZELCOM_DEFINITIONS: Record<ZelcomLevel, ZelcomDefinition> = {
  Laag: {
    niveau: "Laag",
    fase: "Propedeuse – Uitvoeren",
    label: "Laag niveau (propedeuse – uitvoeren)",
    vraagstuk: "Bekend en afgebakend vraagstuk; standaardoplossingen",
    begeleiding: "Werkt onder begeleiding en volgt gegeven stappen",
    interdisciplinariteit: "Binnen eigen discipline, beperkte samenwerking",
    laatZien: ["beschrijven", "herkennen", "toepassen"],
  },
  Midden: {
    niveau: "Midden",
    fase: "Hoofdfase 1 – Ontwerpen",
    label: "Middenniveau (hoofdfase 1 – ontwerpen)",
    vraagstuk: "Deels nieuw vraagstuk; analyse en afweging nodig",
    begeleiding: "Grotendeels zelfstandig met beperkte begeleiding",
    interdisciplinariteit: "Samenwerking binnen het domein (meerdere stakeholders)",
    laatZien: ["analyseren", "onderbouwen", "ontwerpen", "optimaliseren"],
  },
  Hoog: {
    niveau: "Hoog",
    fase: "Hoofdfase 2 – Sturen en Adviseren",
    label: "Hoog niveau (hoofdfase 2 – sturen en adviseren)",
    vraagstuk: "Complex en nieuw vraagstuk; geen standaardaanpak",
    begeleiding: "Volledig zelfstandig; neemt regie en verantwoordelijkheid",
    interdisciplinariteit: "Domeinoverstijgend; samenwerking met diverse disciplines",
    laatZien: ["initiëren", "adviseren", "sturen", "innoveren", "verantwoorden"],
  },
};

export function getZelcomLevel(item?: {
  zelcomNiveau?: ZelcomLevel;
  millerNiveau?: MillerLevel;
  niveau?: CurriculumLevel | ZelcomLevel;
  leerjaar?: number;
}): ZelcomLevel {
  if (item?.zelcomNiveau) return item.zelcomNiveau;
  if (item?.leerjaar === 1) return "Laag";
  if (item?.leerjaar === 4) return "Hoog";
  if (item?.niveau === "Laag" || item?.niveau === "Hoog") return item.niveau;
  if (item?.niveau === "Gemiddeld") return "Midden";
  if (item?.millerNiveau) {
    if (item.millerNiveau === "Knows" || item.millerNiveau === "Knows How") return "Laag";
    if (item.millerNiveau === "Shows How") return "Midden";
    if (item.millerNiveau === "Does") return "Hoog";
  }
  return "Midden";
}

/**
 * Ontwerprichtlijn voor Zelcom en Miller niveau per leerjaar:
 * - Jaar 1 (Propedeuse): Zelcom Laag (Uitvoeren) & Miller Knows / Knows How
 * - Jaar 2-3 (Hoofdfase 1): Zelcom Midden (Ontwerpen) & Miller Shows How
 * - Jaar 4 (Hoofdfase 2 / Afstuderen): Zelcom Hoog (Sturen & Adviseren) & Miller Does
 */
export function getRecommendedLevelsForYear(leerjaar: number = 1): {
  zelcomNiveau: ZelcomLevel;
  millerNiveau: MillerLevel;
  zelcomToelichting: string;
  millerToelichting: string;
  faseNaam: string;
} {
  switch (leerjaar) {
    case 1:
      return {
        zelcomNiveau: "Laag",
        millerNiveau: "Knows How",
        zelcomToelichting: "Propedeuse – Uitvoeren: Bekend en afgebakend vraagstuk onder begeleiding",
        millerToelichting: "Weten en weten hoe: feitenkennis, theorie en gestructureerde casustoepassing",
        faseNaam: "Propedeuse",
      };
    case 2:
      return {
        zelcomNiveau: "Midden",
        millerNiveau: "Shows How",
        zelcomToelichting: "Hoofdfase 1 – Ontwerpen: Deels nieuw vraagstuk, analyse en methodische afweging",
        millerToelichting: "Laten zien: ontwerpen en demonstreren van een authentiek beroepsproduct",
        faseNaam: "Hoofdfase 1",
      };
    case 3:
      return {
        zelcomNiveau: "Midden",
        millerNiveau: "Shows How",
        zelcomToelichting: "Hoofdfase 1/2 – Verdiepen & Toepassen: Zelfstandig handelen in beroepspraktijk (bijv. stage/minor)",
        millerToelichting: "Laten zien / Doen: integrale toepassing van kennis en vaardigheden in reële context",
        faseNaam: "Hoofdfase 1 / Verdieping",
      };
    case 4:
    default:
      return {
        zelcomNiveau: "Hoog",
        millerNiveau: "Does",
        zelcomToelichting: "Hoofdfase 2 – Sturen & Adviseren: Complex en nieuw vraagstuk, zelfstandig regie nemen",
        millerToelichting: "Doen: authentiek zelfstandig functioneren op startbekwaam hbo-bachelorniveau",
        faseNaam: "Hoofdfase 2 (Afstuderen)",
      };
  }
}

export interface BOKSA {
  knowledge: string[];
  skills: string[];
  attitudes: string[];
}

export interface Eindprestatie {
  id: string;
  code: string; // e.g. "EP1.1.1"
  titel?: string;
  omschrijving: string; // duidelijke omschrijving van de prestatie op eindniveau
  beschrijving?: string;
  zelcomNiveau?: ZelcomLevel;
  toetscriterium?: string;
  toetscriteria?: string;
  beoordelingscriteria?: string[];
  strategischeThemas?: string[]; // Gekoppelde ST codes bijv. ["ST 1", "ST 2"]
}

export interface Deeltaak {
  id: string;
  code: string;
  titel: string;
  beschrijving: string;
  zelcomNiveau?: ZelcomLevel;
  millerNiveau?: MillerLevel; // Legacy/optioneel
  prestaties?: Eindprestatie[]; // Maximaal 3 prestaties per deeltaak
  boksa?: BOKSA; // Optioneel/legacy; BOKSA hoort pas in de cursus thuis
  strategischeThemas?: string[]; // Minimaal 1 en maximaal 3 gekoppelde ST codes bijv. ["ST 1", "ST 2"]
}

export interface Kerntaak {
  id: string;
  code: string;
  titel: string;
  beschrijving: string;
  zelcomNiveau?: ZelcomLevel;
  millerNiveau?: MillerLevel; // Legacy/optioneel
  deeltaken: Deeltaak[];
  boksa?: BOKSA; // Optioneel/legacy; BOKSA hoort pas in de cursus thuis
  strategischeThemas?: string[]; // Gekoppelde ST codes bijv. ["ST 1", "ST 2"]
}

export interface VisieVierluik {
  kernwaarden: string; // Waarvoor je instelling staat
  hogerDoel: string; // Waarom een instelling bestaat
  gewaagdDoel: string; // Waar een instelling heengaat (toekomstbeeld)
  kernkwaliteit: string; // Waarin je instelling uitblinkt
}

export interface OpleidingVisieMissieStrategie {
  visie: {
    kern: string; // Waar willen we naartoe? (toekomstbeeld)
    vierluik: VisieVierluik;
  };
  missie: string; // Waarom bestaan we en wat doen we? (doel en bestaansreden)
  strategie: string; // Hoe komen we daar? (plan en aanpak)
  beroepsopdracht: string; // Beschrijving van de centrale beroepsopdracht van de hbo-professional
  kaderSamenhang: {
    landelijkOpleidingsprofiel: string;
    nvaoStandaarden: string;
    instellingsagendaEnVisie: string;
    toetsEnAiKaders: string;
    syntheseVerbanden: string;
  };
}

export function createDefaultVisieMissieStrategie(
  opleidingNaam: string = "HBO Opleiding",
  domein: string = "Hoger Beroepsonderwijs",
  beschrijving: string = ""
): OpleidingVisieMissieStrategie {
  return {
    visie: {
      kern: `De opleiding ${opleidingNaam} leidt wendbare, toekomstbestendige professionals op die vanuit een onderzoekende houding en ethisch kompas complexe praktijkvraagstukken oplossen en innovatie aanjagen in een dynamische, gedigitaliseerde samenleving.`,
      vierluik: {
        kernwaarden: "Professionele integriteit, nieuwsgierigheid, duurzaamheid, maatschappelijke betrokkenheid en inclusieve samenwerking.",
        hogerDoel: `Bijdragen aan een veerkrachtige en humane samenleving door het opleiden van kritisch denkende beroepsprofessionals die het verschil maken in het domein ${domein}.`,
        gewaagdDoel: `Binnen 5 jaar dé toonaangevende landelijke hbo-opleiding zijn waarin innovatief onderwijs, authentieke beroepsvraagstukken, ethische AI-geletterdheid en praktijkgericht onderzoek naadloos zijn verweven.`,
        kernkwaliteit: "Het verbinden van diepgaande vakkennis met praktijkgericht ontwerpen, methodische reflectie en wendbaar multidisciplinair handelen.",
      },
    },
    missie: `Waarom bestaan we en wat doen we? Wij bieden studenten een uitdagende, authentieke en veilige leeromgeving waarin zij zich ontwikkelen tot zelfstandige, startbekwame professionals die waarde toevoegen aan het beroepenveld van ${opleidingNaam} en de maatschappij.`,
    strategie: `Hoe komen we daar? Door een modulair, competentiegericht curriculum met een geleidelijke Zelcom-niveauopbouw (Uitvoeren -> Ontwerpen -> Sturen & Adviseren), nauwe co-creatie met het regionale en landelijke werkveld, formatief handelen en programmatisch toetsen met authentieke beroepsproducten.`,
    beroepsopdracht: `De centrale beroepsopdracht van de startbekwame bachelor in ${opleidingNaam}: Het zelfstandig en methodisch signaleren, analyseren, ontwerpen, realiseren en evalueren van integrale oplossingen voor complexe beroepsvraagstukken, in continue dialoog met stakeholders en met verantwoording conform de professionele standaarden van het werkveld.`,
    kaderSamenhang: {
      landelijkOpleidingsprofiel: `Het Landelijk Opleidingsprofiel (LOP) vormt het landelijke kader voor de eindkwalificaties (NLQF 6) en definieert het speelveld van de beginnend beroepsbeoefenaar in ${domein}.`,
      nvaoStandaarden: `Het NVAO accreditatiekader borgt de beoogde leerresultaten (Standaard 1), de onderwijsleeromgeving en didactische opbouw (Standaard 2), het toetssysteem en de toetskwaliteit (Standaard 3) en de gerealiseerde leerresultaten (Standaard 4).`,
      instellingsagendaEnVisie: `De strategische agenda van de instelling geeft richting aan overkoepelende thema's als wendbaarheid, maatschappelijke impact, duurzaamheid en studentenwelzijn.`,
      toetsEnAiKaders: `De visie op toetsing (programmatisch, formatief, betrouwbaar) en de instellingsvisie op verantwoorde AI borgen dat studenten methodisch verantwoorde beroepsproducten opleveren met behoud van academische en professionele integriteit.`,
      syntheseVerbanden: `De landelijke kaders bepalen 'wat' de afgestudeerde moet kunnen (NLQF 6 eindniveau), de instellingskaders bepalen 'vanuit welke waarden en strategische context' we opleiden, en het opleidingskader met de OER structureert 'hoe' dit programma-inhoudelijk en toetstechnisch is uitgewerkt in de opeenvolgende studiejaren.`,
    },
  };
}

export interface UploadedDocumentItem {
  id: string;
  name: string;
  category:
    | "Landelijk Opleidingsprofiel (LOP)"
    | "NVAO Accreditatiekader"
    | "Instellingsagenda & Strategie"
    | "Visie op Onderwijs"
    | "Visie op Toetsing & AI"
    | "Opleidingskader & OER"
    | "Strategiedocument"
    | "Visie"
    | "Toetskader"
    | "OER"
    | "Kwaliteitskader"
    | "Overig";
  size?: number;
  uploadedAt: string;
  content?: string;
  duiding?: string; // Inhoudelijke toelichting & context: wat staat erin en welke rol speelt het in het curriculum?
  instellingOfBron?: string; // E.g. "Vereniging Hogescholen", "NVAO", "Hogeschool", etc.
  pageCount?: number;
  status?: "primair" | "richtinggevend" | "toetsend" | "contextueel";
  mimeType?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  driveSyncedAt?: string;
}

export interface StrategischThemaKoppeling {
  kerntaken: string[]; // Codes e.g. ["KT1", "KT2"]
  deeltaken: string[]; // Codes e.g. ["DT1.1", "DT2.3"]
  eindprestaties: string[]; // Codes e.g. ["EP1.1.1", "DT1.1.P1"]
  prestaties?: string[]; // Alias voor eindprestaties
  cursussen?: string[]; // Cursuscodes e.g. ["C1", "C2"]
}

export interface StrategischThemaSuggesties {
  kerntaken?: string;
  deeltaken?: string;
  eindprestaties?: string;
  cursussen?: string;
  boksa?: {
    kennis: string;
    vaardigheden: string;
    houding: string;
  };
}

export interface StrategischThema {
  id: string;
  code: string; // e.g. "ST 1", "ST 2"
  nummer: number; // 1, 2, 3...
  titel: string;
  beschrijving: string;
  bronDocumenten?: string[];
  kernbegrippen?: string[];
  relevantieHBO?: string;
  didactischeAccenten?: string; // Algemene onderwijskundige vertaling & didactische visie
  koppelingen: StrategischThemaKoppeling;
  suggesties?: StrategischThemaSuggesties;
}

export type ProgrammaType =
  | "bachelor" // Hbo-bachelor (standaard): 4 jaar, 240 EC
  | "associate_degree" // Associate degree (Ad): 2 jaar, 120 EC
  | "versneld" // Versneld traject: 3 jaar, 180 of 240 EC
  | "master" // Hbo-master: 1 tot 2 jaar, 60 of 120 EC
  | "deeltijd_duaal" // Deeltijd of duaal: 4 jaar of langer, 240 EC
  | "leergang"; // Leergang / post-hbo: 1 jaar, 30 tot 60 EC

export interface ProgrammaTypeOptie {
  id: ProgrammaType;
  titel: string;
  subtitel: string;
  jaren: number;
  standaardEC: number;
  beschrijving: string;
  nlqfNiveau: number;
  graad: string;
}

export const PROGRAMMA_TYPE_OPTIES: ProgrammaTypeOptie[] = [
  {
    id: "bachelor",
    titel: "Hbo-bachelor (standaard)",
    subtitel: "4 jaar • 240 EC (voltijd)",
    jaren: 4,
    standaardEC: 240,
    beschrijving:
      "Standaard: 4 jaar (goed voor 240 studiepunten of ects). Dit geldt voor een voltijds bacheloropleiding.",
    nlqfNiveau: 6,
    graad: "Bachelor (NLQF 6)",
  },
  {
    id: "associate_degree",
    titel: "Associate degree (Ad)",
    subtitel: "2 jaar • 120 EC",
    jaren: 2,
    standaardEC: 120,
    beschrijving:
      "2 jaar. Dit is een kortere hbo-opleiding die tussen mbo-4 en een volledige bachelor in zit.",
    nlqfNiveau: 5,
    graad: "Associate Degree (NLQF 5)",
  },
  {
    id: "versneld",
    titel: "Versneld traject",
    subtitel: "Soms 3 jaar • 180 of 240 EC",
    jaren: 3,
    standaardEC: 240,
    beschrijving:
      "Soms 3 jaar. Dit hangt af van je vooropleiding (zoals een vwo-achtergrond) of vrijstellingen die je kunt krijgen.",
    nlqfNiveau: 6,
    graad: "Bachelor Versneld (NLQF 6)",
  },
  {
    id: "master",
    titel: "Hbo-master",
    subtitel: "1 tot 2 jaar • 60 of 120 EC",
    jaren: 1,
    standaardEC: 60,
    beschrijving:
      "1 tot 2 jaar. Dit doe je optioneel na het afronden van je bachelor.",
    nlqfNiveau: 7,
    graad: "Master (NLQF 7)",
  },
  {
    id: "deeltijd_duaal",
    titel: "Deeltijd of duaal",
    subtitel: "Vaak 4 jaar of langer • 240 EC",
    jaren: 4,
    standaardEC: 240,
    beschrijving:
      "Vaak 4 jaar of langer, omdat je studeren combineert met een baan.",
    nlqfNiveau: 6,
    graad: "Bachelor Deeltijd/Duaal (NLQF 6)",
  },
  {
    id: "leergang",
    titel: "Leergang / Post-hbo",
    subtitel: "1 jaar • 30 tot 60 EC",
    jaren: 1,
    standaardEC: 60,
    beschrijving:
      "Kortdurende leergang of post-hbo traject opgebouwd uit gerichte cursussen voor specifieke deskundigheid.",
    nlqfNiveau: 6,
    graad: "Post-hbo Certificaat",
  },
];

export interface Beroepsprofiel {
  id: string;
  titel: string;
  bron: string; // e.g., "Vereniging Hogescholen Profielenbank" or "Maatwerk HBO"
  pdfUrl?: string; // Direct link to official PDF document
  bronDocumentTitel?: string; // E.g. "Landelijk Opleidingsprofiel.pdf"
  uploadedProfileDoc?: {
    name: string;
    size?: number;
    uploadedAt: string;
    content?: string;
    mimeType?: string;
    driveFileId?: string;
    driveWebViewLink?: string;
    driveSyncedAt?: string;
  };
  aanvullendeDocumenten?: UploadedDocumentItem[];
  strategischeThemas?: StrategischThema[];
  crohoCode?: string; // E.g. "34114"
  vaststellingsjaar?: string; // E.g. "2022-2027"
  landelijkOverleg?: string; // E.g. "Landelijk Opleidingsoverleg (LOO)"
  sectorId?: string; // E.g. "sector-domein"
  tags?: string[];
  opleiding: string;
  domein: string;
  beschrijving: string;
  nlqfNiveau: number; // typically 6 for HBO Bachelor, 5 for Ad, 7 for Master
  totaalEC?: number; // Curriculum omvang in EC (standaard 240, of bijv. 120, 180, 60)
  programmaType?: ProgrammaType;
  aantalJaren?: number;
  kerntaken: Kerntaak[];
  visieMissieStrategie?: OpleidingVisieMissieStrategie;
  onderwijskundigeKaders: {
    plompFase: OKTPhase;
    zelcomFocus?: string;
    millerFocus?: string;
    keuzeverantwoording: string;
  };
}

export interface Leerprestatie {
  id: string;
  code: string;
  gekoppeldeDeeltaak?: string; // code or id
  gekoppeldeDeeltaakCode?: string;
  gekoppeldePrestatieId?: string; // ID of the eindprestatie from deeltaak
  gekoppeldePrestatieCode?: string; // e.g. "DT1.1.P1" or "EP1.1.1"
  prestatieReferentie?: string; // Text/title of the original eindprestatie
  formulering?: string; // e.g. "De student kan ..."
  beschrijving?: string;
  millerNiveau: MillerLevel;
  bloomWerkwoord?: string;
  toetsing?: string;
  boksaAansluiting?: {
    kennis: string;
    vaardigheid: string;
    houding: string;
  };
  toetscriterium?: string;
  beoordelingscriteria?: string[];
  strategischeThemas?: string[]; // Gekoppelde ST codes bijv. ["ST 1", "ST 2"]
}

export interface ToetsmatrijsItem {
  aspect: string;
  weging: string;
  millerNiveau: MillerLevel;
  criterium: string;
}

export type ToetsClassificatie = "Geen" | "Formatief" | "Summatief";

export interface LesActiviteit {
  id: string;
  code?: string; // e.g. "LA6.3.1"
  toetsCode?: string; // e.g. "T6.3.4"
  titel: string;
  fase: "Activatie" | "Instructie" | "Verwerking" | "Toetsing" | "Transfer";
  toetsType: ToetsClassificatie;
  isFormatief?: boolean;
  duurMinuten: number;
  werkvorm: string;
  beschrijving: string;
  gekoppeldePrestatieIndicator?: string;
  gekoppeldeBoksaType?: "Kennis" | "Vaardigheid" | "Houding";
  gekoppeldBoksaItem?: string;
  docentRol?: string;
  studentRol?: string;
  heeftSpecifiekeLesdoelen?: boolean;
  specifiekeLesdoelen?: string[];
  formatieveAanpak?: string;
}

export interface LesFasen {
  fase1Activatie: string; // Opening, activeren voorkennis & terugblik
  fase2Instructie: string; // Didactische kern & theorie (BOKSA Kennis)
  fase3Verwerking: string; // Actieve beroepstaak/oefening (BOKSA Vaardigheden)
  fase4Formatief: string; // Formatieve check & synthese
  fase5Vooruitblik: string; // Transfer & zelfstudie-opdracht
}

export interface Lesopbouw {
  titel?: string;
  duurMinuten?: number; // bijv. 180 min contacttijd
  werkvormTitel?: string; // bijv. "Casusmethode & Peer Review"
  activerendPrincipe?: string; // bijv. "Probleemgestuurd Onderwijs"
  fasen: LesFasen;
  docentRol?: string;
  studentRol?: string;
  formatieveMeetlat?: string;
  benodigdeMaterialen?: string[];
  toetsType?: ToetsClassificatie;
  toetsOmschrijving?: string;
  gekoppeldePrestatieIndicatoren?: string[];
  gekoppeldeBoksa?: {
    kennis?: string[];
    vaardigheden?: string[];
    houding?: string[];
  };
  activiteiten?: LesActiviteit[];
}

export interface WeekPlanningItem {
  week: number;
  weekCode?: string; // e.g. "W6.3"
  cursusCode?: string; // e.g. "C6"
  thema: string;
  millerFocus?: MillerLevel;
  leeractiviteiten?: string[];
  leerdoelen?: string[];
  werkvormen?: string[];
  voorbereiding?: string;
  zelfstudieUren?: number;
  begeleidingUren?: number;
  formatieveFeedback?: string;
  opleveren?: string;

  // Stap 6: Toetsing & Koppeling per bijeenkomst
  toetsType?: "Geen" | "Formatief" | "Summatief";
  toetsOmschrijving?: string;
  gekoppeldePrestatieIndicatoren?: string[]; // Codes/titels van prestatie-indicatoren uit Stap 5
  gekoppeldeBoksa?: {
    kennis?: string[];
    vaardigheden?: string[];
    houding?: string[];
  };

  // Stap 7: Gedetailleerde lesopbouw per week
  lesopbouw?: Lesopbouw;
}

export type WeekplanningItem = WeekPlanningItem;

export interface PraktijkOpdracht {
  titel: string;
  doel: string;
  stappen: string[];
  eindresultaat: string;
}

export interface RubricItem {
  criterium: string;
  onvoldoende: string;
  voldoende: string;
  goed: string;
}

export interface HbsToetsOnderdeel {
  titel: string;
  omschrijving: string;
  wegingPercentage: number;
}

export interface HbsStudentinstructie {
  toetsopdrachtOmschrijving: string;
  werkvorm: "individueel" | "groep" | "individueel met groepsonderdeel";
  groepsgrootte?: number;
  beroepsproductTitel: string;
  beroepsproductOmschrijving: string;
  onderdelen: {
    titel: string;
    instructie: string;
    aanpakOptie: "standaard" | "stappenplan" | "structuur";
  }[];
  vormgevingRichtlijnen: string;
  oerEnHuisregelsInfo: string;
  aiToegestaan: boolean;
  aiRichtlijnTekst: string;
  deadlineWeek: string;
  deadlineWeekBison?: string;
  deadlineToelichting: string;
  inleverwijze: string;
  heeftVideoInlevering: boolean;
  videoInstructieUrl?: string;
  plagiaatscanInfo: string;
  beoordelingsTermijnDagen: number;
  toetsinzageProcedure: string;
  vragenContactpersoon: string;
  herkansingsProcedure: string;
  herkansingGroepsuitzondering?: string;
  houdbaarheidstermijn?: string;
}

export interface HbsToetsmatrijsRij {
  id: string;
  deeltaakCode: string;
  deeltaakTitel: string;
  prestatieCode: string;
  prestatieTitel: string;
  indicatorCode: string;
  indicatorOmschrijving: string;
  wegingPercentage: number;
  millerNiveau: MillerLevel;
}

export interface HbsRubricNiveau {
  niveau0: string; // Onvoldoende
  niveau1: string; // Matig / Beginnend
  niveau2: string; // Voldoende / Functioneel
  niveau3: string; // Goed / Excellent
}

export interface HbsBeoordelingsIndicator {
  code: string;
  titel: string;
  wegingPercentage: number;
  niveaus: HbsRubricNiveau;
  beoordelaarsinstructie: string;
}

export interface HbsCesuurRij {
  punten: number;
  cijfer: string;
  isCesuur?: boolean;
}

export interface HbsPdcaInterventie {
  id: string;
  welke: string;
  wie: string;
  wanneer: string;
  resultaat?: string;
  vervolg?: string;
  akkoordCC: boolean;
  status: "Voorgesteld" | "In uitvoering" | "Afgerond";
}

export interface HbsToetsdossier {
  // Document Metadata conform landelijk Format Toetsplan/Toetsdossier
  documentTitel: string; // "Format Toetsplan/toetsdossier"
  versieDatum: string; // "Versie 7 April 2026"
  copyright: string; // "Alle rechten voorbehouden..."
  auteur: string; // "Allard Strijker"
  versieNummer: string; // "Versie 0.1"
  datumVaststelling: string; // "16-06-2026"
  inleidingTekst?: string;

  // 1. Onderwerp, achtergrond en prestatieindicatoren (Digitale leeromgeving, Onderwijs administratiesysteem)
  algemeneGegevens: {
    opleiding: string;
    opleidingsfase: string;
    onderwijseenheid: string;
    coordinator: string;
    ecOnderwijseenheid: number;
    toetsnaam: string;
    toetscode: string;
    toetsvorm: string;
    individueelOfGroep: "Individuele toets" | "Groepstoets" | "Combinatie";
    groepsgrootte?: number;
    ecToets: number;
    beroepsproduct: string;
    zelcomNiveau: ZelcomLevel;
    millerNiveau: MillerLevel;
    cursusnaamDlo: string;
    cursusomschrijvingDlo: string;
    cursusnaamBrightspace?: string;
    cursusomschrijvingBrightspace?: string;
    prestatieindicatorenTekst: string;
  };

  // 2. Toetsvorm-/opdrachtomschrijving (Digitale leeromgeving, Onderwijs administratiesysteem)
  toetsvormOmschrijving: {
    onderdelen: HbsToetsOnderdeel[];
    indelingOnderbouwing: string;
    korteBeschrijvingToets: string;
    toetsvormOnderbouwing: string;
  };

  // 3. Studentinstructie (Digitale leeromgeving)
  studentinstructie: HbsStudentinstructie;

  // 4. Toetsmatrijs (Digitaal Archief)
  toetsmatrijs: {
    rijen: HbsToetsmatrijsRij[];
    toelichtingWeging: string;
  };

  // 5. Beoordelingsformulier (Digitaal Archief)
  beoordelingsformulier: {
    cursusnaam: string;
    toetsvorm: string;
    indicatoren: HbsBeoordelingsIndicator[];
    algemeneToelichting: string;
  };

  // 6. Cesuurvoorstel (Digitaal Archief)
  cesuurvoorstel: {
    maxPunten: number;
    voldoendePunten: number;
    cesuurPercentage: number;
    tabel: HbsCesuurRij[];
    toelichting: string;
  };

  // 7. Toetsdossier: Toetsitem-/taakanalyse & PDCA (Toetssysteem)
  tosDossier: {
    toetsitemTaakAnalyse: string;
    evaluatieAfnamePlanDo: string;
    checkResultaten: {
      slaagpercentage?: number;
      gemiddeldCijfer?: number;
      aantalDeelnemers?: number;
      opvallendeUitkomsten: string;
    };
    actInterventies: HbsPdcaInterventie[];
  };
}

export interface ModuleDetail {
  id: string;
  code: string; // e.g. "C6"
  cursusCode?: string; // e.g. "C6"
  cursusNummer?: number; // e.g. 6
  institutioneleCode?: string; // e.g. "55506"
  titel: string;
  ec: number; // 5 - 15 EC (or 30 EC for Year 3 interdisciplinary)
  studiebelastingUur: number; // ec * 28
  leerjaar: number; // 1, 2, 3, 4
  periode: string; // e.g. "Semester 1 (Blok 1)"
  aantalWeken?: number; // Aantal onderwijsweken o.b.v. blok (bijv. 10) of semester (bijv. 20) uit het opleidingsprogramma
  niveau: CurriculumLevel;
  zelcomNiveau?: ZelcomLevel; // Zelcom niveau van de cursus (Laag = Propedeuse, Midden = Hoofdfase 1, Hoog = Hoofdfase 2)
  millerNiveau: MillerLevel;
  isInterdisciplinair?: boolean;
  korteBeschrijving: string;
  gekoppeldeKerntaken: string[]; // Codes e.g. ["KT1", "KT2"]
  gekoppeldeDeeltaken?: string[]; // Per 5 EC wordt exact één deeltaak getoetst! (Bijv. 15 EC = exact 3 deeltaken)
  gekoppeldeStrategischeThemas?: string[]; // Gekoppelde ST codes bijv. ["ST 1", "ST 2"]
  strategischeThemas?: string[]; // Alias voor gekoppeldeStrategischeThemas
  boksa?: BOKSA; // HIER wordt de BOKSA van de cursus uitgewerkt (pas in cursus, niet eerder)
  cursusBoksa?: {
    knowledge: string[];
    skills: string[];
    attitude: string[];
  };
  vooronderzoekAnalyse?: {
    beroepsrelevantie: string;
    kerntakenAnalyse: string;
    ingangseisen: string;
  };
  leerprestaties: Leerprestatie[]; // Prestatie-indicatoren geformuleerd o.b.v. eindprestaties en BOKSA
  toetsing: {
    toetsvorm: string;
    millerNiveau: MillerLevel;
    toetsmatrijs: ToetsmatrijsItem[];
    beoordelingsschaal: string;
  };
  toetsdossier?: HbsToetsdossier; // Format Toetsplan / Toetsdossier (Versie 7 April 2026)
  weekplanning10Weken: WeekPlanningItem[]; // Leerbogen van 10 weken per 5 ec
  onderwijsmateriaal: {
    literatuurEnBronnen: string[];
    praktijkopdrachten: PraktijkOpdracht[];
    rubrics: RubricItem[];
  };
  oktModelFasering: {
    ontwerp: string;
    ontwikkeling: string;
    implementatie: string;
    evaluatie: string;
  };
}

export type CurriculumStep = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export const ORDERED_STEPS: CurriculumStep[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export interface StepDefinition {
  step: CurriculumStep;
  titel: string;
  korteNaam: string;
  subtitel: string;
  beschrijving: string;
  instructie: string;
}

export const STEP_DEFINITIONS: StepDefinition[] = [
  {
    step: 0,
    titel: "0. Start & Curricula Overzicht",
    korteNaam: "0. Start & Curricula",
    subtitel: "Kies voor een nieuw curriculum, een bestaand curriculum of een landelijk referentieprofiel",
    beschrijving:
      "Startpunt van de curriculumplanner. Bepaal of je een volledig nieuw curriculum wilt opzetten, een eerder opgeslagen curriculum (lokaal of via Google Drive) verder wilt uitwerken, of een landelijk geaccrediteerd HBO-referentieprofiel wilt openen.",
    instructie:
      "Kies hier eerst of je een nieuw of bestaand curriculum wilt uitwerken voordat je doorgaat naar 1. Kaders & Visie.",
  },
  {
    step: 1,
    titel: "1. Opleidingskaders, Visie, Missie & Beroepsopdracht",
    korteNaam: "1. Kaders & Visie",
    subtitel: "Landelijke & instellingskaders, visie (4-luik), missie, strategie & beroepsopdracht",
    beschrijving:
      "Vraag om verschillende landelijke kaders (zoals het Landelijk Opleidingsprofiel en NVAO), instellingskaders (zoals strategische agenda, visie op onderwijs, toetsing en AI) en opleidingskaders. Beschrijf de opleiding in termen van visie (kernwaarden, hoger doel, gewaagd doel, kernkwaliteit), missie (doel en bestaansreden), strategie (plan en aanpak) en de beroepsopdracht. Ga hier nog NIET in op de kerntaken; die worden pas in Stap 3 uitgewerkt!",
    instructie:
      "Upload en koppel de landelijke en instellingskaders. Werk de visie (toekomstbeeld), missie (bestaansreden), strategie (aanpak) en de beroepsopdracht uit, en leg de onderlinge verbanden tussen de kaders vast.",
  },
  {
    step: 2,
    titel: "2. Strategische Thema's & Visiekaders",
    korteNaam: "2. Strategische Thema's",
    subtitel: "Analyse van aanvullende documenten & formulering van strategische thema's (ST 1, ST 2, ...)",
    beschrijving:
      "Analyseer visie-, strategie- en toetskaders en formuleer gelijkwaardige, op zichzelf staande strategische thema's (ST 1, ST 2, ...) zonder stappen, fasen of onderlinge volgordelijkheid. In deze stap focussen we puur op de thema's, instellingsvisie, maatschappelijke trends en didactische profilering, zónder al in te gaan op kerntaken, deeltaken, prestaties of BOKSA.",
    instructie:
      "Formuleer minimaal 2 op zichzelf staande strategische thema's (ST 1, ST 2) zonder stappen of volgordelijkheid op basis van de visiedocumenten en het opleidingsdomein. Werk per thema de titel, maatschappelijke relevantie, kernbegrippen en hbo-relevantie uit.",
  },
  {
    step: 3,
    titel: "3. Kerntaken & Beroepstaken",
    korteNaam: "3. Kerntaken",
    subtitel: "Zelfstandige kerntaken uitgewerkt op basis van de landelijke en instellingskaders",
    beschrijving:
      "Werk in deze stap de kerntaken uit als op zichzelf staande beroepsdomeinen zonder stappen, fasen of onderlinge volgordelijkheid op basis van de kaders uit Stap 1 (Landelijk Opleidingsprofiel, NVAO, instellingsagenda, visie op onderwijs/toetsing/AI) en verrijk ze met de strategische thema's uit Stap 2. BOKSA hoort hier nog NIET thuis.",
    instructie:
      "Formuleer 1 tot 4 op zichzelf staande kerntaken op hbo-eindniveau zonder stappen of volgordelijkheid vanuit het Landelijk Opleidingsprofiel en de kaders, en koppel per kerntaak de relevante strategische thema's.",
  },
  {
    step: 4,
    titel: "4. Deeltaken per Kerntaak",
    korteNaam: "4. Deeltaken",
    subtitel: "Op zichzelf uit te voeren deeltaken zonder volgordelijkheid, met 1–3 strategische thema's",
    beschrijving:
      "Werk per kerntaak minimaal 2 en maximaal 8 op zichzelf uit te voeren deeltaken uit zonder stappen, fasen of onderlinge volgordelijkheid, op basis van het Landelijk Opleidingsprofiel en verrijkt met de strategische thema's. Gebruik codering DT<k>.<d> waarbij de nummering de kerntaken volgt (bijv. DT1.1, DT1.2 bij KT1). Koppel per deeltaak minimaal 1 en maximaal 3 strategische thema's. BOKSA hoort hier nog NIET thuis.",
    instructie:
      "Formuleer per kerntaak minimaal 2 en maximaal 8 zelfstandige deeltaken zonder stappen of volgordelijkheid (codering DT1.1, DT1.2, ...) conform het LOP en koppel aan elke deeltaak minimaal 1 en maximaal 3 strategische thema's.",
  },
  {
    step: 5,
    titel: "5. Prestaties & Prestatie-indicatoren",
    korteNaam: "5. Prestaties",
    subtitel: "Op zichzelf staande eindniveau prestaties zonder volgordelijkheid & integratie van strategische thema's",
    beschrijving:
      "Formuleer per deeltaak maximaal 3 op zichzelf staande prestaties en toetscriteria op eindniveau zonder stappen, fasen of onderlinge volgordelijkheid, met het Landelijk Opleidingsprofiel als basis en integrale verwerking van strategische thema's. Geef bij de prestaties aan welke strategische thema's gekoppeld zijn.",
    instructie:
      "Stel op zichzelf staande prestaties en toetscriteria op zonder stappen of volgordelijkheid conform het LOP en geef bij elke prestatie aan welke strategische thema's gekoppeld zijn.",
  },
  {
    step: 6,
    titel: "6. Opleidingsprogramma & Toetsprogramma",
    korteNaam: "6. Opleidingsprogramma",
    subtitel: "Cursussen over leerjaren & EC met koppeling naar strategische thema's en deeltaken",
    beschrijving:
      "Verdeel cursussen over de leerjaren en EC's (van 5 tot 60 EC). Ontwerprichtlijnen: circa 1 deeltaak per 5 EC, en maak in het eerste leerjaar de cursussen bij voorkeur 5 EC maar beslist niet groter dan 10 EC. Geef bij elke cursus aan welke strategische thema's gekoppeld zijn!",
    instructie:
      "Structureer het toetsprogramma over de leerjaren (in leerjaar 1 bij voorkeur 5 EC per cursus en maximaal 10 EC) en geef bij elke cursus aan welke strategische thema's en deeltaken aan de orde komen.",
  },
  {
    step: 7,
    titel: "7. Cursus BOKSA & Prestatie-indicatoren",
    korteNaam: "7. Cursus & BOKSA",
    subtitel: "Prestaties vertaald naar 1-3 op zichzelf staande prestatie-indicatoren & BOKSA per cursus",
    beschrijving:
      "Voor elke cursus worden de gekoppelde prestaties omgezet naar 1 tot 3 op zichzelf staande prestatie-indicatoren per prestatie zonder stappen, fasen of onderlinge volgordelijkheid, verrijkt met de cursus-BOKSA afgestemd op de inhoud en het Zelcom/Miller-niveau van die cursus.",
    instructie:
      "Zet de prestaties van de gekoppelde deeltaken per cursus om naar 1-3 zelfstandige prestatie-indicatoren zonder stappen of volgordelijkheid en werk de cursus-BOKSA uit. Controleer de dekking voor je naar stap 8 gaat.",
  },
  {
    step: 8,
    titel: "8. Toetsdossier & Toetsplan",
    korteNaam: "8. Toetsdossier",
    subtitel: "Format Toetsplan/Toetsdossier conform accreditatie-eisen (Versie 7 April 2026)",
    beschrijving:
      "Stel per cursus het officiële Toetsplan en Toetsdossier op conform de accreditatie-eisen van de Vereniging Hogescholen, inclusief studentinstructie, toetsmatrijs, beoordelingsformulier, cesuurvoorstel en PDCA-toetsevaluatie.",
    instructie:
      "Kies een cursus en genereer of verfijn het Toetsplan/Toetsdossier. Alle onderdelen worden automatisch ingevuld op basis van de beschikbare curriculumdata (deeltaken, prestaties, indicatoren, Miller, Zelcom en BOKSA).",
  },
  {
    step: 9,
    titel: "9. Cursusprogramma & Leerbogen",
    korteNaam: "9. Leerbogen",
    subtitel: "Cursusplanning o.b.v. aantal weken van blok of semester uit opleidingsprogramma",
    beschrijving:
      "Maak een cursusprogramma op basis van de prestatie-indicatoren en BOKSA, waarbij de leerboog exact uitgaat van het aantal weken van het blok of semester uit Stap 6.",
    instructie:
      "Bouw de wekelijkse leerboog op basis van de periode uit het opleidingsprogramma. Pas weken aan, voeg toe of verwijder. Controleer de dekking voor je naar stap 10 gaat.",
  },
  {
    step: 10,
    titel: "10. Les Leeractiviteiten & Toetsing",
    korteNaam: "10. Lesactiviteiten",
    subtitel: "Voor elke les een actieve didactische leeractiviteit",
    beschrijving:
      "Maak voor elke les/bijeenkomst een didactische leeractiviteit met studentactiviteit en formatieve toetsing. Controleer of ze het opleidingsdocument goed dekken.",
    instructie:
      "Werk voor elke les een leeractiviteit uit. Pas ze aan, voeg toe of verwijder. Controleer de integrale dekking van het curriculum.",
  },
  {
    step: 11,
    titel: "11. NVAO Accreditatie & Kwaliteitsborging",
    korteNaam: "11. Accreditatie",
    subtitel: "Verantwoording en onderbouwing conform het NVAO Beoordelingskader HBO (Standaard 1 t/m 4)",
    beschrijving:
      "Onderbouw het curriculum integraal conform de standaarden van het NVAO Beoordelingskader Opleidingen HBO. Breng Standaard 1 (Beoogde eindkwalificaties), Standaard 2 (Onderwijsleeromgeving), Standaard 3 (Toetsing) en Standaard 4 (Gerealiseerde eindkwalificaties) stap voor stap in kaart met concrete audittrails, bewijsstukken en zelfevaluatie.",
    instructie:
      "Evalueer de 4 NVAO-standaarden, onderbouw de borging met de uitgewerkte curriculumonderdelen uit Stappen 1 t/m 10, leg de toetskwaliteit en examencommissieborging vast en genereer het formele NVAO Zelfevaluatierapport.",
  },
];

export type NVAOOordeel = "Voldoende" | "Goed" | "Uitmuntend" | "Onvoldoende";
export type NVAOEindoordeel = "Positief" | "Positief onder voorwaarden" | "Negatief";

export interface NVAOStandaardOnderdeel {
  id: string;
  criterium: string;
  toelichting: string;
  gekoppeldeStappen: number[];
  bewijsstukkenUitDossier: string[];
  status: "volledig" | "aandachtspunt" | "in_ontwikkeling";
}

export interface NVAOStandaardOnderbouwing {
  standaardNummer: 1 | 2 | 3 | 4;
  standaardTitel: string;
  nvaoKaderBeschrijving: string;
  oordeel: NVAOOordeel;
  kernargumentatie: string;
  onderbouwingOnderdelen: NVAOStandaardOnderdeel[];
  sterkePunten: string[];
  ontwikkelpunten: string[];
  bewijsstukkenLijst: string[];
}

export interface NVAOAccreditatieDossier {
  versie: string;
  datumVaststelling: string;
  opleidingsnaam: string;
  graadEnNiveau: string;
  crohoCode?: string;
  instellingsnaam: string;
  eindoordeel: NVAOEindoordeel;
  inleidingEnContext: string;
  visieOpOnderwijsEnKwaliteit: string;
  standaarden: {
    standaard1: NVAOStandaardOnderbouwing;
    standaard2: NVAOStandaardOnderbouwing;
    standaard3: NVAOStandaardOnderbouwing;
    standaard4: NVAOStandaardOnderbouwing;
  };
  examencommissieBorging: {
    samenstellingEnDeskundigheid: string;
    borgingToetsingEnEindniveau: string;
    steekproefsgewijzeControle: string;
    fraudeEnOnregelmatigheden: string;
  };
  werkveldBetrokkenheid: {
    beroepenveldcommissie: string;
    frequentieEnInbreng: string;
    actualiteitEnInnovatie: string;
  };
  syntheseEnToekomstvisie: string;
}

export interface StepValidationStatus {
  isControlled: boolean;
  controlledAt?: string;
  isApproved: boolean;
  dekkingScore: number; // 0 - 100
  bevindingen: string[];
  waarschuwingen: string[];
  sterkePunten: string[];
  advies?: string;
}

export interface LeerjaarCurriculum {
  jaar: number;
  titel: string;
  niveau: CurriculumLevel;
  millerFocus: string;
  totaalEC: number; // Must be 60 EC
  modules: ModuleDetail[];
}

export interface OpgeslagenMateriaal {
  id: string;
  moduleId: string;
  moduleTitel: string;
  type: "leeractiviteit" | "toets" | "lesmateriaal" | "rubric" | "weekplanning";
  timestamp: string;
  titel: string;
  inhoud: any;
}

export interface LinkedDriveFolder {
  folderId: string;
  folderName: string;
  folderUrl: string;
  rootFolderId?: string;
  rootFolderUrl?: string;
  ownerEmail?: string;
  sharedViaLink?: boolean;
  shareRole?: "reader" | "writer";
  updatedAt: string;
}

export interface CurriculumDossier {
  id: string;
  titel: string;
  createdAt: string;
  updatedAt: string;
  beroepsprofiel: Beroepsprofiel;
  leerjaren: LeerjaarCurriculum[];
  stappenStatus?: {
    huidigeStap: CurriculumStep;
    laatsteWerkStap?: CurriculumStep;
    stappen: Record<CurriculumStep, StepValidationStatus>;
  };
  kwaliteitskader: {
    totaalEC: number; // Standaard 240 EC (bachelor), 120 EC (Ad), etc.
    programmaType?: ProgrammaType;
    aantalJaren?: number;
    jaar3InterdisciplinairEC: number; // 30 EC (bij 240 EC)
    millerBalans: Record<MillerLevel, number>;
    plompStatus: Record<OKTPhase, boolean>;
    constructiveAlignmentOpmerkingen: string[];
  };
  aanvullendeDocumenten?: UploadedDocumentItem[];
  strategischeThemas?: StrategischThema[];
  opgeslagenMaterialenArchief: OpgeslagenMateriaal[];
  accreditatieDossier?: NVAOAccreditatieDossier;
  brondocumentenDriveFolderId?: string;
  brondocumentenDriveFolderUrl?: string;
  driveRootFolderUrl?: string;
  driveFolderSharedViaLink?: boolean;
  driveFolders?: LinkedDriveFolder[];
  brondocumentenGewijzigdNaVms?: boolean;
  vmsLastGeneratedAt?: string;
}

export interface CurriculumProjectSummary {
  id: string;
  title: string;
  opleiding: string;
  institution?: string;
  domain?: string;
  createdAt: string;
  updatedAt: string;
  huidigeStap: CurriculumStep;
  kerntakenCount: number;
  deeltakenCount: number;
  modulesCount: number;
  totalEC: number;
  isShared?: boolean;
  driveFolderId?: string;
  driveFolderUrl?: string;
  driveFolderShared?: boolean;
  driveFolders?: LinkedDriveFolder[];
}
