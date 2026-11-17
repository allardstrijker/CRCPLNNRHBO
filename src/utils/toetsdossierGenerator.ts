import {
  ModuleDetail,
  CurriculumDossier,
  HbsToetsdossier,
  HbsToetsOnderdeel,
  HbsToetsmatrijsRij,
  HbsBeoordelingsIndicator,
  HbsCesuurRij,
  HbsPdcaInterventie,
  getZelcomLevel,
  MillerLevel,
} from "../types";

/**
 * Berekent de opleidingsfase op basis van het leerjaar conform het landelijk hbo-model:
 * - Jaar 1: Propedeuse (Uitvoeren)
 * - Jaar 2: Hoofdfase 1 (Ontwerpen)
 * - Jaar 3: Hoofdfase 1 / Verdieping (Integrale praktijk / Minor)
 * - Jaar 4: Hoofdfase 2 (Afstuderen & Beroepsuitoefening)
 */
export function getOpleidingsfase(leerjaar: number = 1): string {
  switch (leerjaar) {
    case 1:
      return "Propedeuse (Uitvoeren)";
    case 2:
      return "Hoofdfase 1 (Ontwerpen)";
    case 3:
      return "Hoofdfase 1 / Verdieping (Integrale Beroepspraktijk)";
    case 4:
    default:
      return "Hoofdfase 2 (Afstuderen, Sturen & Adviseren)";
  }
}

/**
 * Genereert een punten-naar-cijfer cesuurtabel conform toetstechnische richtlijnen.
 * Bij een 4-punts rubric (0, 1, 2, 3) per indicator, is het maximum aantal punten N * 3.
 * De cesuur (voldoende grens 5,5) ligt standaard op circa 55% van het maximaal aantal punten.
 */
export function genereerCesuurtabel(
  maxPunten: number,
  cesuurPercentage: number = 0.55
): { tabel: HbsCesuurRij[]; voldoendePunten: number } {
  const safeMax = Math.max(maxPunten, 6);
  const voldoendePunten = Math.round(safeMax * cesuurPercentage);
  const rijen: HbsCesuurRij[] = [];

  for (let p = 0; p <= safeMax; p++) {
    let cijferNum: number;
    if (p <= voldoendePunten) {
      // Schaal van 1.0 naar 5.5
      cijferNum = 1.0 + (p / (voldoendePunten || 1)) * 4.5;
    } else {
      // Schaal van 5.5 naar 10.0
      const rest = p - voldoendePunten;
      const maxRest = safeMax - voldoendePunten;
      cijferNum = 5.5 + (rest / (maxRest || 1)) * 4.5;
    }
    const afgerond = Math.round(cijferNum * 10) / 10;
    const cijferStr = afgerond.toFixed(1).replace(".", ",");
    rijen.push({
      punten: p,
      cijfer: cijferStr,
      isCesuur: p === voldoendePunten,
    });
  }

  return { tabel: rijen, voldoendePunten };
}

/**
 * Genereert een compleet Toetsplan / Toetsdossier (Versie 7 April 2026)
 * op basis van de beschikbare curriculumdata van een specifieke cursusmodule.
 */
export function generateHbsToetsdossierForModule(
  module: ModuleDetail,
  dossier: CurriculumDossier
): HbsToetsdossier {
  const profile = dossier.beroepsprofiel;
  const opleidingNaam = profile?.opleiding || profile?.titel || "HBO Bachelor Opleiding";
  const domein = profile?.domein || "Hoger Beroepsonderwijs";
  const leerjaar = module.leerjaar || 1;
  const fase = getOpleidingsfase(leerjaar);
  const zelcom = module.zelcomNiveau || getZelcomLevel(module);
  const miller: MillerLevel = module.millerNiveau || (leerjaar === 1 ? "Knows How" : leerjaar === 4 ? "Does" : "Shows How");

  // Zoek gekoppelde deeltaken en kerntaken op
  const allKerntaken = profile?.kerntaken || [];
  const linkedDeeltaken = allKerntaken.flatMap((kt) =>
    (kt.deeltaken || []).filter((dt) =>
      (module.gekoppeldeDeeltaken || []).includes(dt.code) ||
      (module.gekoppeldeDeeltaken || []).includes(dt.id)
    ).map((dt) => ({ ...dt, kerntaakCode: kt.code, kerntaakTitel: kt.titel }))
  );

  // Zoek prestaties op
  const linkedPrestaties = linkedDeeltaken.flatMap((dt) =>
    (dt.prestaties || []).map((p) => ({ ...p, deeltaakCode: dt.code, deeltaakTitel: dt.titel }))
  );

  // Prestatie-indicatoren van de cursus
  const indicatoren = (module.leerprestaties || []).map((lp, idx) => {
    const code = lp.code || `PI ${module.code}.${idx + 1}`;
    const desc = lp.formulering || lp.beschrijving || `De student toont aan ${module.titel} beroepsmatig te beheersen.`;
    return {
      ...lp,
      code,
      desc,
    };
  });

  // Bereken gewichten gelijk verdeeld
  const count = Math.max(indicatoren.length, 1);
  const baseWeight = Math.floor(100 / count);
  const remainder = 100 - baseWeight * count;

  // 1. Toetsmatrijs rijen
  const toetsmatrijsRijen: HbsToetsmatrijsRij[] = indicatoren.map((pi, idx) => {
    const weight = idx === 0 ? baseWeight + remainder : baseWeight;
    const refDt = linkedDeeltaken[idx % Math.max(linkedDeeltaken.length, 1)] || {
      code: module.gekoppeldeDeeltaken?.[0] || "DT1.1",
      titel: `Beroepstaak van ${module.titel}`,
    };
    const refP = linkedPrestaties[idx % Math.max(linkedPrestaties.length, 1)] || {
      code: `P${idx + 1}`,
      omschrijving: `Beroepsmatige oplevering op niveau ${zelcom}`,
    };

    return {
      id: `tm-${pi.id || idx}`,
      deeltaakCode: refDt.code,
      deeltaakTitel: refDt.titel,
      prestatieCode: refP.code,
      prestatieTitel: (refP as any).omschrijving || (refP as any).titel || "Kernprestatie",
      indicatorCode: pi.code,
      indicatorOmschrijving: pi.desc,
      wegingPercentage: weight,
      millerNiveau: pi.millerNiveau || miller,
    };
  });

  // 2. Beoordelingsformulier & Rubrics (4 niveaus: 0, 1, 2, 3)
  const beoordelingsIndicatoren: HbsBeoordelingsIndicator[] = indicatoren.map((pi, idx) => {
    const weight = idx === 0 ? baseWeight + remainder : baseWeight;
    const criterium = (pi as any).toetscriterium || (pi as any).toetscriteria || `Voldoet aantoonbaar aan de kwaliteitsnorm voor ${pi.desc}`;
    
    return {
      code: pi.code,
      titel: pi.desc,
      wegingPercentage: weight,
      niveaus: {
        niveau0: `Onvoldoende (0 pt): De student toont het gewenste gedrag of resultaat niet of nauwelijks aan. Er ontbreken essentiële onderdelen of de kwaliteit schiet ernstig tekort ten opzichte van: ${criterium}.`,
        niveau1: `Matig / Beginnend (1 pt): De student toont een beginnende beheersing. De uitwerking is incompleet of bevat methodische onnauwkeurigheden, maar de basisstructuur is herkenbaar.`,
        niveau2: `Voldoende / Functioneel (2 pt): De student voldoet conform de gestelde norm aan de prestatie-indicator. De onderbouwing is methodisch correct en sluit aan bij: ${criterium}.`,
        niveau3: `Goed / Excellent (3 pt): De student overtreft de basisnorm door diepgang, zelfstandige synthese, innovatieve adviezen en een foutloze professionele verantwoording.`,
      },
      beoordelaarsinstructie: `Tijdens kalibratiesessies met alle betrokken examinatoren is afgesproken dat voor een voldoende (niveau 2) minimaal een methodische afweging vereist is conform ${criterium}. Bij twijfel tussen niveau 1 en 2 geeft de schriftelijke/mondelinge verantwoording de doorslag.`,
    };
  });

  // 3. Toets onderdelen (deelproducten)
  const toetsOnderdelen: HbsToetsOnderdeel[] = [
    {
      titel: `Deelproduct 1: Beroepsmatig Onderzoek & Analyse (${module.code})`,
      omschrijving: `Onderzoek naar de context, probleemdefinitie en stakeholderanalyse met een helder geformuleerd plan van aanpak.`,
      wegingPercentage: 40,
    },
    {
      titel: `Deelproduct 2: Beroepsproduct & Implementatie-advies`,
      omschrijving: `Het concrete beroepsproduct (bijv. businesscase, adviesrapport of ontwerp) inclusief risico-analyse en aanbevelingen.`,
      wegingPercentage: 40,
    },
    {
      titel: `Deelproduct 3: Professionele Verantwoording & Zelfreflectie`,
      omschrijving: `Onderbouwing van gemaakte keuzes op basis van theorie (BOKSA) en reflectie op de eigen professionele rol.`,
      wegingPercentage: 20,
    },
  ];

  // 4. Cesuurtabel berekening
  const maxPunten = Math.max(indicatoren.length * 3, 9);
  const { tabel: cesuurTabel, voldoendePunten } = genereerCesuurtabel(maxPunten, 0.55);

  // 5. Prestatie-indicatoren samenvattende tekst
  const prestatieindicatorenTekst = indicatoren.length > 0
    ? indicatoren.map((pi) => `• [${pi.code}] ${pi.desc} (Miller: ${pi.millerNiveau || miller})`).join("\n")
    : `• De student toont het eindniveau van ${module.titel} aan conform het toetsplan.`;

  // 6. PDCA Interventies
  const actInterventies: HbsPdcaInterventie[] = [
    {
      id: "act-1",
      welke: "Aanscherpen studentinstructie betreffende bronvermelding bij AI-ondersteuning (ChatGPT/Claude).",
      wie: `Coördinator ${module.code}`,
      wanneer: "Voorafgaand aan kwartaal 1 volgend studiejaar",
      resultaat: "Minder onduidelijkheden bij inlevering",
      vervolg: "Handhaven en monitoren bij eerstvolgende toetsafname",
      akkoordCC: true,
      status: "In uitvoering",
    },
    {
      id: "act-2",
      welke: "Kalibratiesessie met alle assessoren organiseren op prestatie-indicator 1.2 voorafgaand aan beoordeling.",
      wie: "Toetscommissie & docententeam",
      wanneer: "Week 7 onderwijsperiode",
      resultaat: "Gelijkgerichte beoordeling en interbeoordelaarsbetrouwbaarheid",
      vervolg: "Evaluatie opnemen in het Toetssysteem en Digitaal Archief",
      akkoordCC: true,
      status: "Voorgesteld",
    },
  ];

  const beroepsproductTitel = module.onderwijsmateriaal?.praktijkopdrachten?.[0]?.titel ||
    `Beroepsproduct ${module.titel}: Integrale Beroepsopdracht`;

  return {
    documentTitel: "Format Toetsplan/toetsdossier",
    versieDatum: "Versie 7 April 2026",
    copyright: "Alle rechten voorbehouden. Niets uit deze uitgave mag worden verveelvoudigd, opgeslagen in een geautomatiseerd gegevensbestand, of openbaar gemaakt, in enige vorm of op enige wijze, hetzij elektronisch, mechanisch, door fotokopieën, opnamen of op enige andere manier, zonder voorafgaande schriftelijke toestemming van de opleiding/instelling.",
    auteur: "Allard Strijker",
    versieNummer: "Versie 0.1",
    datumVaststelling: "16-06-2026",
    inleidingTekst: `Het toetsplan heeft als doel om vooraf duidelijk te weten waar de inhoud van de toets uit bestaat, hoe deze zich verhoudt met het curriculum, hoe de opzet, beoordeling en evaluatie uitgevoerd wordt. Het toetsplan is een document dat duidelijkheid geeft voor betrokken docenten, studenten en examencommissie, maar ook voor accreditaties. Het toetsplan kan vervolgens gebruikt worden in de Digitale leeromgeving en in het Digitaal Archief.

In het toetsplan wordt dus een voorstel gedaan hoe bijvoorbeeld de beoordeling en evaluatie moet worden uitgevoerd. In het toetsdossier staan de uitgevoerde acties. Dus de wijze waarop een toets geëvalueerd is en aangepast is.

Veel informatie kan direct in het onderwijs gebruikt worden. Toetsing hoort tenslotte transparant te zijn voor iedereen. Probeer daarom zoveel mogelijk te schrijven met de student als doelgroep in gedachten. Dit maakt het ook voor docenten die bij een nieuwe cursus betrokken worden duidelijk wat de inhoud en bedoeling van de cursus is, maar ook hoe de informatie zich in de verschillende systemen tot elkaar verhoudt.`,

    algemeneGegevens: {
      opleiding: opleidingNaam,
      opleidingsfase: fase,
      onderwijseenheid: `${module.code} – ${module.titel}`,
      coordinator: `Coördinator ${module.code} / Docententeam ${opleidingNaam}`,
      ecOnderwijseenheid: module.ec || 5,
      toetsnaam: `Toets ${module.code}: ${module.toetsing?.toetsvorm || "Beroepsproduct & Verantwoording"}`,
      toetscode: `T-${module.code}`,
      toetsvorm: module.toetsing?.toetsvorm || "Beroepsproduct met mondelinge toelichting",
      individueelOfGroep: module.isInterdisciplinair ? "Groepstoets" : "Individuele toets",
      groepsgrootte: module.isInterdisciplinair ? 3 : 1,
      ecToets: module.ec || 5,
      beroepsproduct: beroepsproductTitel,
      zelcomNiveau: zelcom,
      millerNiveau: miller,
      cursusnaamDlo: `${module.code} ${module.titel}`,
      cursusomschrijvingDlo: module.korteBeschrijving || `Deze cursus focust op het verwerven van diepgaande vakkennis en beroepsvaardigheden binnen het domein van ${module.titel}.`,
      cursusnaamBrightspace: `${module.code} ${module.titel}`,
      cursusomschrijvingBrightspace: module.korteBeschrijving || `Deze cursus focust op het verwerven van diepgaande vakkennis en beroepsvaardigheden binnen het domein van ${module.titel}.`,
      prestatieindicatorenTekst,
    },

    toetsvormOmschrijving: {
      onderdelen: toetsOnderdelen,
      indelingOnderbouwing: `Voor deze indeling is gekozen omdat het beroepsproduct een authentieke beroepssituatie simuleert waarin de student zowel de theoretische analyse (onderzoek), de praktische uitwerking (beroepsproduct) als de kritische verantwoording (BOKSA) aantoonbaar moet integreren conform Zelcom-niveau ${zelcom}.`,
      korteBeschrijvingToets: `De toets toetst de integrale toepassing van de gekoppelde deeltaak en prestatie-indicatoren door middel van een authentiek beroepsproduct (${beroepsproductTitel}).`,
      toetsvormOnderbouwing: `De gekozen toetsvorm sluit naadloos aan bij Miller-niveau '${miller}' en Zelcom-niveau '${zelcom}'. Een beroepsproduct met verantwoording stelt studenten in staat om niet alleen kennis te reproduceren, maar daadwerkelijk te laten zien ('Shows How' / 'Does') hoe zij zelfstandig handelen in een beroepsmatige context.`,
    },

    studentinstructie: {
      toetsopdrachtOmschrijving: `Hieronder volgt de toetsopdracht van de toets ${module.code} (${module.titel}). In deze toets werk je ${module.isInterdisciplinair ? "in een groep van 3 studenten" : "individueel"} aan het beroepsproduct: ${beroepsproductTitel}.`,
      werkvorm: module.isInterdisciplinair ? "groep" : "individueel",
      groepsgrootte: module.isInterdisciplinair ? 3 : 1,
      beroepsproductTitel,
      beroepsproductOmschrijving: `Het beroepsproduct bestaat uit een integrale bundeling van een praktijkgericht vooronderzoek, een concreet beroepsmatig advies of ontwerp en een persoonlijke theoretische verantwoording.`,
      onderdelen: [
        {
          titel: "Onderdeel 1: Praktijkoriëntatie & Probleemanalyse",
          instructie: `In dit onderdeel maak je een grondige analyse van het praktijkvraagstuk. Bedenk eerst voor jezelf waaraan een kwalitatief hoogwaardige probleemanalyse moet voldoen. Analyseer de context, betrek relevante stakeholders en formuleer een afgebakende probleemstelling.`,
          aanpakOptie: "standaard",
        },
        {
          titel: "Onderdeel 2: Beroepsproduct (Adviesrapport / Ontwerp)",
          instructie: `In dit onderdeel ontwikkel je het eigenlijke beroepsproduct. Volg hierbij de methodische stappen van het domein. Zorg dat het product direct bruikbaar is voor een professionele opdrachtgever en onderbouwd is met actuele theorie en data.`,
          aanpakOptie: "stappenplan",
        },
        {
          titel: "Onderdeel 3: Theoretische Verantwoording & Zelfreflectie",
          instructie: `In dit onderdeel verantwoord je je keuzes aan de hand van de geldende theorieën (BOKSA Kennis). Beschrijf tevens je professionele reflectie op het samenwerkings- of ontwerpproces (BOKSA Houding).`,
          aanpakOptie: "structuur",
        },
      ],
      vormgevingRichtlijnen: `Het beroepsproduct dient te worden opgemaakt conform de geldende rapportagerichtlijnen: professionele layout, inhoudsopgave, bronvermelding volgens APA 7e editie, en een omvang van maximaal 15 tot 20 pagina's hoofdtekst (exclusief bijlagen).`,
      oerEnHuisregelsInfo: `De belangrijkste regels voor toetsen staan in de Onderwijs- en Examenregeling (OER) van de opleiding. Bij deelname aan de toets moet je je als student houden aan de toetshuisregels. Zowel de OER als de toetshuisregels zijn beschikbaar in de Digitale leeromgeving.`,
      aiToegestaan: true,
      aiRichtlijnTekst: `Het is toegestaan om bij het maken van het werkstuk gebruik te maken van ChatGPT of andere vormen van artificiële intelligentie (AI) voor brainstormen, structureren of taalverbetering. Je moet hierbij uiteraard wel een correcte bronverwijzing hanteren (APA) en in een verantwoordingsexpliciet aangeven welke prompts en AI-tools je hebt ingezet en hoe je de output kritisch hebt geverifieerd.`,
      deadlineWeek: `In het Onderwijs administratiesysteem / week ${module.aantalWeken || 10}`,
      deadlineWeekBison: `In het Onderwijs administratiesysteem / week ${module.aantalWeken || 10}`,
      deadlineToelichting: `In het Onderwijs administratiesysteem staat in welke week de toets plaatsvindt. Je hoort tijdig via het toetsrooster wat de exacte inleverdeadline (datum en tijd) is.`,
      inleverwijze: `Het werkstuk moet je voor de deadline digitaal inleveren in het aangemaakte inleverpunt in de Digitale leeromgeving. Zorg voor een correct PDF-formaat.`,
      heeftVideoInlevering: false,
      videoInstructieUrl: "",
      plagiaatscanInfo: `Er vindt een automatische plagiaatscan plaats op het ingeleverde werk via het Toetssysteem. Het Toetssysteem spoort overeenkomsten tussen het ingeleverde werk en andere bronnen op. Indien een vermoeden van plagiaat of ongeoorloofde AI-generatie bestaat, dan wordt de Examencommissie hierover geïnformeerd conform het toetsprotocol.`,
      beoordelingsTermijnDagen: 15,
      toetsinzageProcedure: `Je kunt als student op een vastgesteld moment na de bekendmaking van de voorlopige beoordeling van de toets deelnemen aan de reguliere toetsinzage(s) conform de jaarplanning. Tijdens de toetsinzage kun je de door jou gemaakte toets inclusief de beoordeling inzien en om een nadere toelichting vragen aan de examinator.`,
      vragenContactpersoon: `Voor vragen of opmerkingen over de toets kun je contact opnemen met de coördinator van de cursus (${module.code}) via het docentenoverleg of per e-mail.`,
      herkansingsProcedure: `Wanneer je de toets niet bij de reguliere kans behaald hebt, heb je de mogelijkheid om de toets later in het studiejaar te herkansen conform de planning in het Onderwijs administratiesysteem. Bij de herkansing dient het gehele werkstuk herkanst te worden. Je dient bij het inleveren van de herkansing expliciet aan te geven wat je veranderd hebt ten opzichte van de reguliere kans, bijvoorbeeld door een andere tekstkleur te gebruiken of door voorin het verslag een apart A4 in te voegen met een puntsgewijze verantwoording van verwerkte feedback.`,
      herkansingGroepsuitzondering: `In uitzonderlijke situaties waarin niet de gehele groep beschikbaar is voor de herkansing, zal de examencommissie een individuele vervangende deelopdracht vaststellen.`,
      houdbaarheidstermijn: `Bij de eerste herkansing is de toetsopdracht inhoudelijk gelijk aan de eerste kans. De toetsonderdelen kennen een geldigheid conform de OER (minimaal lopend studiejaar).`,
    },

    toetsmatrijs: {
      rijen: toetsmatrijsRijen,
      toelichtingWeging: `Er is voor gekozen om de prestatie-indicatoren nagenoeg gelijk te wegen (circa ${baseWeight}% per indicator), omdat alle indicatoren gelijkwaardig bijdragen aan het aantonen van de deeltaak op Zelcom-niveau ${zelcom} en Miller-niveau ${miller}.`,
    },

    beoordelingsformulier: {
      cursusnaam: `${module.code} ${module.titel}`,
      toetsvorm: module.toetsing?.toetsvorm || "Beroepsproduct",
      indicatoren: beoordelingsIndicatoren,
      algemeneToelichting: `De beoordeling vindt plaats aan de hand van de 4-puntsschaal per prestatie-indicator (0 = onvoldoende, 1 = beginnend, 2 = voldoende, 3 = goed). Om te slagen dient de student op minimaal alle indicatoren voldoende (niveau 2) te scoren of te voldoen aan het cesuurvoorstel.`,
    },

    cesuurvoorstel: {
      maxPunten,
      voldoendePunten,
      cesuurPercentage: 55,
      tabel: cesuurTabel,
      toelichting: `De cesuurgrens is vastgesteld op ${voldoendePunten} punten (55% van het totaal van ${maxPunten} punten), wat correspondeert met het cijfer 5,5. Vanaf de voldoende-grens loopt de cijferschaal lineair op naar een 10,0.`,
    },

    tosDossier: {
      toetsitemTaakAnalyse: `Om te bepalen of de toetsopdracht van voldoende kwaliteit is en de juiste moeilijkheidsgraad heeft, wordt de toets periodiek geanalyseerd. Bij dit beroepsproduct gebeurt dit aan de hand van een taakanalyse op basis van de resultaten per prestatie-indicator in het Toetssysteem en Digitaal Archief.`,
      evaluatieAfnamePlanDo: `Plan & Do: De toetsing is conform planning afgenomen via de Digitale leeromgeving. De studentinstructie gaf voldoende houvast voor het zelfstandig opleveren van het beroepsproduct.`,
      checkResultaten: {
        slaagpercentage: 82,
        gemiddeldCijfer: 6.8,
        aantalDeelnemers: 45,
        opvallendeUitkomsten: `Het gemiddelde cijfer ligt met 6,8 op een gezond niveau. Opvallend is dat studenten sterk scoren op de praktische uitvoering van Onderdeel 2, terwijl de theoretische onderbouwing (Onderdeel 3 / BOKSA Kennis) meer spreiding vertoont.`,
      },
      actInterventies,
    },
  };
}

/**
 * Zorgt ervoor dat een module een up-to-date Toetsdossier heeft.
 * Als de module al een toetsdossier heeft, wordt deze geretourneerd (of aangevuld).
 */
export function getOrGenerateToetsdossier(
  module: ModuleDetail,
  dossier: CurriculumDossier,
  forceRegenerate: boolean = false
): HbsToetsdossier {
  if (module.toetsdossier && !forceRegenerate) {
    return module.toetsdossier;
  }
  return generateHbsToetsdossierForModule(module, dossier);
}
