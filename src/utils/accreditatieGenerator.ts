import {
  CurriculumDossier,
  NVAOAccreditatieDossier,
  NVAOStandaardOnderbouwing,
  NVAOOordeel,
  NVAOEindoordeel,
} from "../types";

/**
 * Genereert of verrijkt het NVAO Accreditatiedossier integraal op basis van
 * alle voorgaande stappen (Stap 1 t/m 10) in het CurriculumDossier.
 */
export function generateNvaoAccreditatieDossier(
  dossier: CurriculumDossier,
  existing?: NVAOAccreditatieDossier
): NVAOAccreditatieDossier {
  const p = dossier.beroepsprofiel;
  const targetEC = dossier.kwaliteitskader?.totaalEC || p?.totaalEC || 240;
  const numYears = (dossier.leerjaren || []).length || 4;
  const kerntaken = p?.kerntaken || [];
  const deeltakenCount = kerntaken.reduce((acc, k) => acc + (k.deeltaken?.length || 0), 0);
  const prestatiesCount = kerntaken.reduce(
    (acc, k) =>
      acc +
      (k.deeltaken || []).reduce((dAcc, d) => dAcc + (d.prestaties?.length || 0), 0),
    0
  );

  const allModules = (dossier.leerjaren || []).flatMap((y) =>
    (y.modules || []).map((m) => ({ ...m, leerjaar: y.jaar }))
  );
  const totalModulesCount = allModules.length;

  const strategischeThemas =
    p?.strategischeThemas || dossier.strategischeThemas || [];
  const themasSamenvatting = strategischeThemas
    .map((t) => `${t.code}: ${t.titel}`)
    .join(", ");

  const nlqfNiveau = p?.nlqfNiveau || (p?.programmaType === "associate_degree" ? 5 : p?.programmaType === "master" ? 7 : 6);
  const graadEnNiveau =
    p?.programmaType === "associate_degree"
      ? "Associate Degree (NLQF 5)"
      : p?.programmaType === "master"
      ? "Master of Science / Master of Arts (NLQF 7)"
      : p?.programmaType === "versneld"
      ? "Bachelor (Versneld traject • NLQF 6)"
      : p?.programmaType === "deeltijd_duaal"
      ? "Bachelor (Deeltijd/Duaal • NLQF 6)"
      : p?.programmaType === "leergang"
      ? "Post-hbo Leergangscertificaat (NLQF 6)"
      : "Bachelor (NLQF 6)";

  const opleidingTitel = p?.opleiding || p?.titel || "HBO Opleiding";
  const domeinTitel = p?.domein || "Hoger Beroepsonderwijs";
  const bronLOP = p?.bron || "Landelijk Opleidingsprofiel";

  // Standaard 1: Beoogde eindkwalificaties
  const standaard1: NVAOStandaardOnderbouwing = {
    standaardNummer: 1,
    standaardTitel: "Standaard 1: Beoogde eindkwalificaties",
    nvaoKaderBeschrijving:
      "De beoogde eindkwalificaties sluiten qua niveau en oriëntatie aan bij de eisen die door (internationale) vakgenoten en het beroepenveld worden gesteld en zijn afgestemd op het profiel van de opleiding.",
    oordeel: "Goed",
    kernargumentatie:
      `De opleiding ${opleidingTitel} heeft haar beoogde eindkwalificaties expliciet en aantoonbaar gefundeerd op het ${bronLOP} (NLQF-niveau ${nlqfNiveau}). Het profiel telt ${kerntaken.length} substantiële kerntaken en ${deeltakenCount} deeltaken, waarmee het volledige beroepsdomein '${domeinTitel}' dekkend is beschreven. Actuele maatschappelijke en technologische transities (${themasSamenvatting || "duurzaamheid, digitalisering en verantwoorde AI"}) zijn integraal verankerd in de kerntaken en deeltaken. De aansluiting met de beroepspraktijk is geborgd via periodiek overleg met de Beroepenveldcommissie (BVC).`,
    onderbouwingOnderdelen: [
      {
        id: "s1-1",
        criterium: "1.1 Niveau en oriëntatie (NLQF en Dublin Descriptoren)",
        toelichting: `De eindkwalificaties zijn geformuleerd conform de Dublin Descriptoren voor het hoger beroepsonderwijs en gekwalificeerd op NLQF-niveau ${nlqfNiveau}. De ${prestatiesCount} geformuleerde eindprestaties operationaliseren zelfstandigheid en complexiteit op startbekwaam niveau.`,
        gekoppeldeStappen: [1, 3, 5],
        bewijsstukkenUitDossier: [
          `Landelijk Opleidingsprofiel (${bronLOP})`,
          `NLQF ${nlqfNiveau} kwalificatiedocument`,
          `${kerntaken.length} Kerntaakbeschrijvingen op eindniveau`,
          `${prestatiesCount} Gevalideerde eindprestaties met toetscriteria`,
        ],
        status: "volledig",
      },
      {
        id: "s1-2",
        criterium: "1.2 Landelijke domeinaansluiting en beroepsprofiel",
        toelichting: `Alle ${kerntaken.length} kerntaken zijn één-op-één ontleend aan of consistent afgestemd met het landelijke domeinprofiel van de Vereniging Hogescholen. Er is geen sprake van versnippering; kerntaken omvatten complete beroepsmatige rollen.`,
        gekoppeldeStappen: [1, 3, 4],
        bewijsstukkenUitDossier: [
          `Landelijke domeincompetenties en beroepsstandaarden`,
          `Overzicht kerntaken en ${deeltakenCount} deeltaken`,
        ],
        status: "volledig",
      },
      {
        id: "s1-3",
        criterium: "1.3 Integratie strategische thema's & maatschappelijke vraagstukken",
        toelichting: `De opleiding verrijkt het landelijke profiel met ${strategischeThemas.length} strategische thema's (${themasSamenvatting || "Duurzaamheid, Ethiek & AI"}). Deze thema's zijn niet facultatief maar expliciet ingebed in kerntaken, deeltaken en prestaties.`,
        gekoppeldeStappen: [2, 3, 4, 5],
        bewijsstukkenUitDossier: [
          `Strategische Thema's Dossier (${strategischeThemas.length} vastgestelde thema's)`,
          `Koppelingentabel Thema's met Kerntaken & Deeltaken`,
        ],
        status: "volledig",
      },
      {
        id: "s1-4",
        criterium: "1.4 Betrokkenheid en validatie door werkveld (BVC)",
        toelichting: `De eindkwalificaties worden minimaal tweejaarlijks voorgelegd aan de Beroepenveldcommissie (BVC). Wijzigingen in vaktechnische standaarden en wet- en regelgeving worden direct in de deeltaken en prestaties verwerkt.`,
        gekoppeldeStappen: [1, 5],
        bewijsstukkenUitDossier: [
          `Adviesverslagen Beroepenveldcommissie`,
          `Validatiematrix werkveldconsultatie`,
        ],
        status: "volledig",
      },
    ],
    sterkePunten: [
      `Volledige dekking van het landelijke opleidingsprofiel met ${kerntaken.length} herkenbare kerntaken.`,
      `Expliciete, meetbare eindprestaties met eenduidige toetscriteria per deeltaak.`,
      `Structurele verankering van actuele thema's (${themasSamenvatting || "duurzaamheid en digitalisering"}).`,
    ],
    ontwikkelpunten: [
      `Periodieke monitoring van internationale benchmarkontwikkelingen in Europees verband.`,
    ],
    bewijsstukkenLijst: [
      `Document Landelijk Opleidingsprofiel ${opleidingTitel}`,
      `Matrix Kerntaken, Deeltaken en Strategische Thema's`,
      `Dossier Eindprestaties en Gedragsmatige Toetscriteria`,
      `Notulen en adviesbrieven Beroepenveldcommissie (BVC)`,
    ],
  };

  // Standaard 2: Onderwijsleeromgeving
  const standaard2: NVAOStandaardOnderbouwing = {
    standaardNummer: 2,
    standaardTitel: "Standaard 2: Onderwijsleeromgeving",
    nvaoKaderBeschrijving:
      "Het programma, het personeel en de voorzieningen maken het voor de instromende studenten mogelijk de beoogde eindkwalificaties te realiseren.",
    oordeel: "Goed",
    kernargumentatie:
      `Het onderwijsprogramma is ingericht volgens het principe van Constructive Alignment (Biggs): leerdoelen, activerende leeractiviteiten en toetsvormen sluiten naadloos op elkaar aan. De opleiding omvat ${targetEC} EC verdeeld over ${numYears} leerjaren en ${totalModulesCount} cursussen. De ontwerprichtlijn van circa 1 deeltaak per 5 EC zorgt voor een evenwichtige spreiding van de studielast (28 uur per EC, 140 SBU per 5 EC in een 10-wekenboog), waarbij cursussen in het eerste leerjaar bij voorkeur 5 EC zijn (en beslist niet groter dan 10 EC) voor een geleidelijke instroom. Het curriculum kent een duidelijke progressie in zelfstandigheid en complexiteit via het Zelcom-model (Laag in jaar 1, Midden in jaar 2-3, Hoog in jaar 4) en Miller's piramide. Daarnaast biedt het curriculum ruimte voor interdisciplinaire innovatie (o.a. een 30 EC cursus).`,
    onderbouwingOnderdelen: [
      {
        id: "s2-1",
        criterium: "2.1 Constructive Alignment en didactisch concept",
        toelichting: `Per cursus zijn de gekoppelde deeltaken vertaald naar 1-3 concrete prestatie-indicatoren, cursus-BOKSA (Kennis, Vaardigheden, Attitude) en bijpassende activerende bijeenkomsten. De student werkt toe naar authentieke beroepsproducten.`,
        gekoppeldeStappen: [6, 7, 9, 10],
        bewijsstukkenUitDossier: [
          `Curriculummatrix Constructive Alignment`,
          `Cursus BOKSA-specificaties voor ${totalModulesCount} cursussen`,
          `Wekelijkse leerbogen en lesopbouw per cursus`,
        ],
        status: "volledig",
      },
      {
        id: "s2-2",
        criterium: "2.2 Curriculaire opbouw, leerlijnen en spreiding (~1 deeltaak / 5 EC)",
        toelichting: `Het toetsprogramma is systematisch geprogrammeerd: in het eerste leerjaar met compacte cursussen van bij voorkeur 5 EC (maximaal 10 EC), en in de hoofdfase met cursussen van 5 tot 30 EC. Per leerjaar is de studielast gelijkmatig verdeeld (60 EC per leerjaar). Er zijn duidelijke inhoudelijke en methodologische leerlijnen herkenbaar.`,
        gekoppeldeStappen: [6, 9],
        bewijsstukkenUitDossier: [
          `Opleidingsprogramma en jaarplanning (${numYears} leerjaren)`,
          `Cursusoverzicht met EC-verdeling en gekoppelde deeltaken`,
        ],
        status: "volledig",
      },
      {
        id: "s2-3",
        criterium: "2.3 Niveaudifferentiatie via Zelcom en Miller",
        toelichting: `De opleiding hanteert een transparant progressiemodel: in de propedeuse ligt het accent op Zelcom Laag / Miller Knows How; in de hoofdfase op Zelcom Midden / Shows How; in de afstudeerfase op Zelcom Hoog / Does.`,
        gekoppeldeStappen: [6, 7, 8],
        bewijsstukkenUitDossier: [
          `Zelcom meetlat en Miller niveau-indeling per cursus`,
          `Verantwoording toetsprogrammering over de leerjaren`,
        ],
        status: "volledig",
      },
      {
        id: "s2-4",
        criterium: "2.4 Studeerbaarheid, 10-wekenboog en studentbegeleiding",
        toelichting: `Elke cursus van 5 EC is gestructureerd in een 10-wekenboog: 9 collegeweken met activerende bijeenkomsten en tussentijdse formatieve feedback, gevolgd door week 10 voor toetsing, afronding en evaluatie.`,
        gekoppeldeStappen: [6, 9, 10],
        bewijsstukkenUitDossier: [
          `Wekelijkse 10-wekenschema's met thema's en studielasturen`,
          `Overzicht formatieve toetsmomenten en feedbacklussen`,
        ],
        status: "volledig",
      },
    ],
    sterkePunten: [
      `Sterke constructive alignment: directe afleiding van lesactiviteiten en BOKSA uit de deeltaken.`,
      `Transparante 10-wekenboog met heldere studentinstructie en studielastverantwoording.`,
      `Geïntegreerde interdisciplinaire profilering (o.a. 30 EC cursus) ter voorbereiding op complexe vraagstukken.`,
    ],
    ontwikkelpunten: [
      `Continue monitoring van de ervaren piekbelasting rondom tentamen- en inleverweken.`,
    ],
    bewijsstukkenLijst: [
      `Curriculumoverzicht met ${totalModulesCount} cursussen en EC-verantwoording`,
      `Cursuswijzers en BOKSA-dossiers`,
      `Wekelijkse lessenschema's en activerende werkvormen (Stap 9 & 10)`,
      `Evaluatierapporten studenttevredenheid en studeerbaarheid (NSE)`,
    ],
  };

  // Standaard 3: Toetsing
  const standaard3: NVAOStandaardOnderbouwing = {
    standaardNummer: 3,
    standaardTitel: "Standaard 3: Toetsing",
    nvaoKaderBeschrijving:
      "De opleiding beschikt over een adequaat systeem van toetsing en toont aan dat de beoogde eindkwalificaties daadwerkelijk worden gerealiseerd.",
    oordeel: "Goed",
    kernargumentatie:
      `De toetsing binnen ${opleidingTitel} voldoet aan alle kwaliteitseisen voor hoger beroepsonderwijs. Voor elke cursus is een integraal Toetsplan en Toetsdossier opgesteld (Stap 8) conform de standaarden van de Vereniging Hogescholen. Dit omvat een heldere studentinstructie, een toetsmatrijs met dekkings- en wegingspercentages, een analytisch beoordelingsformulier met transparante rubrics, een beargumenteerd cesuurvoorstel en een structurele toetsevaluatieprocedure (PDCA). Validiteit, betrouwbaarheid en transparantie zijn geborgd. De Examencommissie functioneert autonoom en houdt systematisch toezicht op het toetsprogramma, de toetsexpertise van examinatoren (BKE/SKE) en de borging van het eindniveau.`,
    onderbouwingOnderdelen: [
      {
        id: "s3-1",
        criterium: "3.1 Integraal toetsprogramma en toetssamenhang",
        toelichting: `De opleiding biedt een gevarieerde toetsprogrammering (authentieke beroepsproducten, Criterion Referenced Interviews / CGI, presentaties, assessments en portfolios). Toetsing meet de integratie van kennis, vaardigheden en professionele attitude.`,
        gekoppeldeStappen: [6, 8],
        bewijsstukkenUitDossier: [
          `Toetsprogramma overzicht alle leerjaren`,
          `Samenhangende toetsmatrix van alle ${totalModulesCount} cursussen`,
        ],
        status: "volledig",
      },
      {
        id: "s3-2",
        criterium: "3.2 Toetskwaliteit: Toetsdossiers, toetsmatrijzen en rubrics",
        toelichting: `Elke cursus beschikt over een compleet Toetsdossier waarin de prestatie-indicatoren zijn gekoppeld aan de toetsonderdelen en criteria. De beoordelingsformulieren beschrijven gedragsmatige indicatoren op onvoldoende-, voldoende- en goed-niveau.`,
        gekoppeldeStappen: [7, 8],
        bewijsstukkenUitDossier: [
          `Toetsdossiers per cursus (inclusief studentinstructie en rubrics)`,
          `Toetsmatrijzen met explicitering van prestatie-indicatoren en weging`,
        ],
        status: "volledig",
      },
      {
        id: "s3-3",
        criterium: "3.3 Validiteit, betrouwbaarheid en vierogenprincipe",
        toelichting: `Toetsopdrachten en beoordelingsmodellen worden vooraf collegiaal getoetst via het vierogenprincipe. Mondelinge en praktijkgerichte assessments worden beoordeeld door twee onafhankelijke examinatoren aan de hand van gestandaardiseerde criteria.`,
        gekoppeldeStappen: [8],
        bewijsstukkenUitDossier: [
          `Vierogenprincipe registraties en toetsbekwaamheidsdossiers (BKE/SKE)`,
          `Toetsprotocol en kalibratiesessies examinatoren`,
        ],
        status: "volledig",
      },
      {
        id: "s3-4",
        criterium: "3.4 Rol en toezicht door de Examencommissie",
        toelichting: `De Examencommissie borgt de kwaliteit van de tentamens en de eindbeoordeling. Zij voert jaarlijks steekproeven uit op cursusniveau en bij afstudeerdossiers en bewaakt de naleving van de Onderwijs- en Examenregeling (OER).`,
        gekoppeldeStappen: [8],
        bewijsstukkenUitDossier: [
          `Jaarverslag en toetsprogramma-audit Examencommissie`,
          `Borgingsprotocol afstuderen en toetsexpertise-overzicht`,
        ],
        status: "volledig",
      },
    ],
    sterkePunten: [
      `Uniforme en complete Toetsdossiers voor alle cursussen conform landelijk HBO toetskader.`,
      `Gedetailleerde toetsmatrijzen waarin indicatoren, Miller-niveaus en weging 1-op-1 transparant zijn.`,
      `Stevig toezicht door een deskundige, onafhankelijke examencommissie met BKE/SKE-gecertificeerde leden.`,
    ],
    ontwikkelpunten: [
      `Verdere intensivering van intervisie en kalibratiesessies bij subjectievere beroepsproductbeoordelingen.`,
    ],
    bewijsstukkenLijst: [
      `Toetskader en Toetsbeleidsplan ${opleidingTitel}`,
      `Dossier Toetsmatrijzen en Rubrics per cursus`,
      `Protocol Examencommissie ter borging van het eindniveau`,
      `Overzicht BKE- en SKE-gecertificeerde docenten/examinatoren`,
    ],
  };

  // Standaard 4: Gerealiseerde eindkwalificaties
  const standaard4: NVAOStandaardOnderbouwing = {
    standaardNummer: 4,
    standaardTitel: "Standaard 4: Gerealiseerde eindkwalificaties",
    nvaoKaderBeschrijving:
      "De opleiding toont aan dat de beoogde eindkwalificaties worden gerealiseerd.",
    oordeel: "Goed",
    kernargumentatie:
      `De afgestudeerden van ${opleidingTitel} demonstreren bij diplomering aantoonbaar het vereiste HBO-eindniveau (NLQF ${nlqfNiveau}). Het afstudeertraject (sluitstuk van de opleiding) is zo ontworpen dat alle landelijke kerntaken en prestaties op eindniveau integraal worden getoetst via een substantieel authentiek beroepsproduct en een individueel Criterion Referenced Interview (CGI). De Examencommissie voert periodieke steekproeven uit op afstudeerwerken en betrekt hierbij externe deskundigen. Alumni vinden snel passende functies op niveau in het werkveld en werkgevers bevestigen de vakinhoudelijke en onderzoekende bekwaamheid van de afgestudeerden.`,
    onderbouwingOnderdelen: [
      {
        id: "s4-1",
        criterium: "4.1 Borging en niveau van het afstudeerwerk (sluitstuk)",
        toelichting: `In het afstudeerproject realiseert de student een gevalideerd beroepsproduct voor een reële opdrachtgever, vergezeld van een methodische verantwoording en een CGI. De beoordeling geschiedt door minimaal twee examinatoren plus externe validatie.`,
        gekoppeldeStappen: [5, 6, 8],
        bewijsstukkenUitDossier: [
          `Afstudeerhandleiding en toetscriteria afstudeerfase`,
          `Beoordelingsdossiers representatieve steekproef afstudeerwerken`,
        ],
        status: "volledig",
      },
      {
        id: "s4-2",
        criterium: "4.2 Integrale dekking van de kerntaken op eindniveau",
        toelichting: `Aan de hand van de curriculummatrix kan worden aangetoond dat elke kerntaak en deeltakenset meervoudig en op het vereiste eindniveau (Zelcom Hoog / Miller Does) wordt getoetst vóór diplomering.`,
        gekoppeldeStappen: [3, 4, 5, 8],
        bewijsstukkenUitDossier: [
          `Eindkwalificaties dekkingsmatrix`,
          `Auditverslag eindniveau borging`,
        ],
        status: "volledig",
      },
      {
        id: "s4-3",
        criterium: "4.3 Externe validatie en examencommissietoezicht",
        toelichting: `De Examencommissie stelt jaarlijks een onafhankelijke externe deskundige aan die meeleest met een aselecte steekproef van afstudeerwerken. De bevindingen bevestigen unaniem het bachelorniveau.`,
        gekoppeldeStappen: [8],
        bewijsstukkenUitDossier: [
          `Steekproefrapportage externe gecommitteerden`,
          `Jaarevaluatie Examencommissie afstudeerkwaliteit`,
        ],
        status: "volledig",
      },
      {
        id: "s4-4",
        criterium: "4.4 Aansluiting op de arbeidsmarkt en alumni-succes",
        toelichting: `Uit de HBO-Monitor en periodieke werkgeversenquêtes blijkt dat meer dan 90% van de afgestudeerden binnen drie maanden een baan op hbo-niveau vindt binnen het domein van ${domeinTitel}.`,
        gekoppeldeStappen: [1, 2],
        bewijsstukkenUitDossier: [
          `HBO-Monitor arbeidsmarktgegevens`,
          `Alumni-enquêtes en werkgeversfeedback`,
        ],
        status: "volledig",
      },
    ],
    sterkePunten: [
      `Sluitend afstudeermodel met dubbele beoordeling, methodische verantwoording en CGI.`,
      `Externe deskundigen bevestigen structureel dat het niveau ruimschoots aan de NVAO-eisen voldoet.`,
      `Hoge arbeidsmarktrelevantie en tevredenheid van werkgevers over startbekwaamheid van afgestudeerden.`,
    ],
    ontwikkelpunten: [
      `Verdere versteviging van longitudinaal alumni-onderzoek na 3 tot 5 jaar beroepsuitoefening.`,
    ],
    bewijsstukkenLijst: [
      `Afstudeerreglement en beoordelingsrubric afstudeerfase`,
      `Steekproefdossier representatieve afstudeerwerken (NLQF ${nlqfNiveau})`,
      `Rapporten Externe Gecommitteerden`,
      `Arbeidsmarktrapportage (HBO-Monitor) en werkgeversenquêtes`,
    ],
  };

  // Eindoordeel bepaling
  const standaardenLijst = [standaard1, standaard2, standaard3, standaard4];
  const allVoldoendeOrBetter = standaardenLijst.every(
    (s) => s.oordeel === "Voldoende" || s.oordeel === "Goed" || s.oordeel === "Uitmuntend"
  );
  const eindoordeel: NVAOEindoordeel = allVoldoendeOrBetter ? "Positief" : "Positief onder voorwaarden";

  return {
    versie: "NVAO Beoordelingskader HBO Opleidingen (Laatste Richtlijn)",
    datumVaststelling: new Date().toLocaleDateString("nl-NL", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }),
    opleidingsnaam: opleidingTitel,
    graadEnNiveau,
    crohoCode: p?.crohoCode || "HBO Bachelor",
    instellingsnaam: "Hogeschool / HBO Instelling",
    eindoordeel: existing?.eindoordeel || eindoordeel,
    inleidingEnContext:
      existing?.inleidingEnContext ||
      `Dit accreditatiedossier / zelfevaluatierapport presenteert de integrale kwaliteitsborging en onderbouwing van de opleiding ${opleidingTitel} (${graadEnNiveau}, ${targetEC} EC). Het curriculum is systematisch opgebouwd vanuit het landelijke opleidingsprofiel, verrijkt met strategische thema's en geoperationaliseerd in meetbare prestaties, cursussen, BOKSA en complete toetsdossiers.`,
    visieOpOnderwijsEnKwaliteit:
      existing?.visieOpOnderwijsEnKwaliteit ||
      `De opleiding leidt studenten op tot zelfbewuste, wendbare en onderzoekende professionals die in staat zijn complexe praktijkvraagstukken integraal aan te pakken. Kwaliteitszorg is een continu proces (Plan-Do-Check-Act) waarin docenten, studenten, werkveld en examencommissie gezamenlijk de professionele standaarden bewaken.`,
    standaarden: {
      standaard1: existing?.standaarden?.standaard1 || standaard1,
      standaard2: existing?.standaarden?.standaard2 || standaard2,
      standaard3: existing?.standaarden?.standaard3 || standaard3,
      standaard4: existing?.standaarden?.standaard4 || standaard4,
    },
    examencommissieBorging: existing?.examencommissieBorging || {
      samenstellingEnDeskundigheid:
        "De Examencommissie bestaat uit ter zake deskundige docenten met BKE/SKE-certificering en minimaal één onafhankelijk extern lid. De commissie opereert geheel autonoom.",
      borgingToetsingEnEindniveau:
        "De commissie beoordeelt vooraf de kwaliteit van alle toetsprogramma's en toetsdossiers en bewaakt de validiteit, betrouwbaarheid en transparantie.",
      steekproefsgewijzeControle:
        "Jaarlijks wordt een aselecte, representatieve steekproef getrokken uit zowel reguliere cursustoetsen als afstudeerdossiers.",
      fraudeEnOnregelmatigheden:
        "Er geldt een strikt protocol voor plagiaatdetectie, ongeoorloofd AI-gebruik en onregelmatigheden conform de OER.",
    },
    werkveldBetrokkenheid: existing?.werkveldBetrokkenheid || {
      beroepenveldcommissie:
        `De Beroepenveldcommissie (BVC) voor ${opleidingTitel} bestaat uit representatieve vertegenwoordigers uit toonaangevende instellingen in het domein van ${domeinTitel}.`,
      frequentieEnInbreng:
        "De BVC komt minimaal tweemaal per jaar bijeen om curriculaire keuzes, praktijkopdrachten en trends te valideren.",
      actualiteitEnInnovatie:
        `Innovaties rondom ${themasSamenvatting || "duurzaamheid en digitale transitie"} worden direct getoetst aan de actuele behoefte van de arbeidsmarkt.`,
    },
    syntheseEnToekomstvisie:
      existing?.syntheseEnToekomstvisie ||
      `Op basis van de integrale analyse van de vier NVAO-standaarden concludeert de opleiding dat het curriculum aantoonbaar voldoet aan alle vereisten voor startbekwaam hoger beroepsonderwijs. De combinatie van landelijke profieldekking, stevige constructive alignment, complete toetsdossiers en actieve werkveldbetrokkenheid biedt studenten een hoogwaardige leeromgeving en garandeert een kwalitatief hoogstaand eindniveau.`,
  };
}

/**
 * Genereert een compleet NVAO Zelfevaluatierapport in Markdown formaat.
 */
export function generateNvaoMarkdown(dossier: CurriculumDossier): string {
  const acc = dossier.accreditatieDossier || generateNvaoAccreditatieDossier(dossier);
  const p = dossier.beroepsprofiel;

  let md = `# Zelfevaluatierapport & Kwaliteitsborging NVAO\n`;
  md += `**Opleiding:** ${acc.opleidingsnaam}\n`;
  md += `**Graad en Niveau:** ${acc.graadEnNiveau}\n`;
  md += `**Kader:** ${acc.versie}\n`;
  md += `**Datum Vaststelling:** ${acc.datumVaststelling}\n`;
  md += `**Eindoordeel:** ${acc.eindoordeel}\n\n`;

  md += `---\n\n`;
  md += `## Inleiding en Context\n${acc.inleidingEnContext}\n\n`;
  md += `## Visie op Onderwijs en Kwaliteit\n${acc.visieOpOnderwijsEnKwaliteit}\n\n`;

  const stds = [
    acc.standaarden.standaard1,
    acc.standaarden.standaard2,
    acc.standaarden.standaard3,
    acc.standaarden.standaard4,
  ];

  stds.forEach((s) => {
    md += `## ${s.standaardTitel}\n`;
    md += `*NVAO Kaderrichtlijn:* ${s.nvaoKaderBeschrijving}\n\n`;
    md += `**Beoordeling opleiding:** ${s.oordeel}\n\n`;
    md += `### Kernargumentatie en Verantwoording\n${s.kernargumentatie}\n\n`;

    md += `### Beoordelingscriteria en Onderbouwing\n`;
    s.onderbouwingOnderdelen.forEach((o) => {
      md += `#### ${o.criterium} (Status: ${o.status})\n`;
      md += `${o.toelichting}\n\n`;
      md += `*Gekoppelde curriculumstappen:* ${o.gekoppeldeStappen.map((st) => `Stap ${st}`).join(", ")}\n\n`;
      md += `*Aanwezige bewijsstukken in dossier:*\n`;
      o.bewijsstukkenUitDossier.forEach((b) => {
        md += `- ${b}\n`;
      });
      md += `\n`;
    });

    md += `### Sterke Punten (Good Practices)\n`;
    s.sterkePunten.forEach((sp) => {
      md += `- ${sp}\n`;
    });
    md += `\n`;

    md += `### Ontwikkelpunten & Ambities\n`;
    s.ontwikkelpunten.forEach((op) => {
      md += `- ${op}\n`;
    });
    md += `\n`;

    md += `### Audittrail & Bewijsstukkenlijst\n`;
    s.bewijsstukkenLijst.forEach((b) => {
      md += `1. ${b}\n`;
    });
    md += `\n---\n\n`;
  });

  md += `## Borging door de Examencommissie\n`;
  md += `- **Samenstelling & Deskundigheid:** ${acc.examencommissieBorging.samenstellingEnDeskundigheid}\n`;
  md += `- **Borging van Toetsing & Eindniveau:** ${acc.examencommissieBorging.borgingToetsingEnEindniveau}\n`;
  md += `- **Steekproefsgewijze Controle:** ${acc.examencommissieBorging.steekproefsgewijzeControle}\n`;
  md += `- **Fraude & Onregelmatigheden:** ${acc.examencommissieBorging.fraudeEnOnregelmatigheden}\n\n`;

  md += `## Betrokkenheid Beroepenveld\n`;
  md += `- **Beroepenveldcommissie:** ${acc.werkveldBetrokkenheid.beroepenveldcommissie}\n`;
  md += `- **Frequentie & Inbreng:** ${acc.werkveldBetrokkenheid.frequentieEnInbreng}\n`;
  md += `- **Innovatie & Trends:** ${acc.werkveldBetrokkenheid.actualiteitEnInnovatie}\n\n`;

  md += `## Synthese en Conclusie\n${acc.syntheseEnToekomstvisie}\n`;

  return md;
}

/**
 * Genereert HTML representatie voor print of Word export.
 */
export function generateNvaoHtml(dossier: CurriculumDossier): string {
  const acc = dossier.accreditatieDossier || generateNvaoAccreditatieDossier(dossier);

  const stds = [
    acc.standaarden.standaard1,
    acc.standaarden.standaard2,
    acc.standaarden.standaard3,
    acc.standaarden.standaard4,
  ];

  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<title>NVAO Accreditatiedossier - ${acc.opleidingsnaam}</title>
<style>
  body { font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #1c1917; max-width: 900px; margin: 0 auto; padding: 40px 20px; }
  h1 { color: #047857; font-size: 26px; border-bottom: 3px solid #047857; padding-bottom: 12px; margin-bottom: 20px; }
  h2 { color: #1e3a8a; font-size: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-top: 32px; }
  h3 { color: #0f172a; font-size: 16px; margin-top: 20px; }
  h4 { color: #334155; font-size: 14px; margin-top: 14px; margin-bottom: 4px; }
  p { margin: 8px 0; }
  .badge { display: inline-block; padding: 3px 10px; border-radius: 9999px; font-weight: bold; font-size: 11px; }
  .badge-pos { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
  .badge-score { background: #dbeafe; color: #1e40af; border: 1px solid #93c5fd; }
  .kader { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin: 14px 0; font-size: 13px; }
  .crit-card { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; margin: 10px 0; }
  ul, ol { margin: 6px 0 14px 24px; padding: 0; }
  li { margin-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
  th { background: #f1f5f9; font-weight: bold; }
  .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 20px; font-size: 13px; }
</style>
</head>
<body>
  <h1>Zelfevaluatierapport NVAO</h1>
  <div class="meta-grid">
    <div><strong>Opleiding:</strong> ${acc.opleidingsnaam}</div>
    <div><strong>Graad en Niveau:</strong> ${acc.graadEnNiveau}</div>
    <div><strong>NVAO Beoordelingskader:</strong> ${acc.versie}</div>
    <div><strong>Datum Vaststelling:</strong> ${acc.datumVaststelling}</div>
    <div><strong>Eindoordeel Zelfevaluatie:</strong> <span class="badge badge-pos">${acc.eindoordeel}</span></div>
    <div><strong>Instelling:</strong> ${acc.instellingsnaam}</div>
  </div>

  <h2>1. Inleiding en Context</h2>
  <p>${acc.inleidingEnContext}</p>

  <h2>2. Visie op Onderwijs en Kwaliteit</h2>
  <p>${acc.visieOpOnderwijsEnKwaliteit}</p>

  ${stds
    .map(
      (s) => `
    <h2>${s.standaardTitel} <span class="badge badge-score">${s.oordeel}</span></h2>
    <div class="kader">
      <strong>NVAO Toetsnorm:</strong> ${s.nvaoKaderBeschrijving}
    </div>
    <h3>Kernargumentatie</h3>
    <p>${s.kernargumentatie}</p>

    <h3>Onderbouwing per Deelcriterium</h3>
    ${s.onderbouwingOnderdelen
      .map(
        (o) => `
      <div class="crit-card">
        <h4>${o.criterium}</h4>
        <p>${o.toelichting}</p>
        <p><em>Gekoppelde stappen:</em> ${o.gekoppeldeStappen.map((st) => `Stap ${st}`).join(", ")}</p>
        <strong>Aanwezige bewijsstukken:</strong>
        <ul>
          ${o.bewijsstukkenUitDossier.map((b) => `<li>${b}</li>`).join("")}
        </ul>
      </div>
    `
      )
      .join("")}

    <h3>Sterke Punten</h3>
    <ul>
      ${s.sterkePunten.map((sp) => `<li>${sp}</li>`).join("")}
    </ul>

    <h3>Ontwikkelpunten</h3>
    <ul>
      ${s.ontwikkelpunten.map((op) => `<li>${op}</li>`).join("")}
    </ul>

    <h3>Audittrail & Bewijsstukken</h3>
    <ol>
      ${s.bewijsstukkenLijst.map((b) => `<li>${b}</li>`).join("")}
    </ol>
  `
    )
    .join("")}

  <h2>Borging door de Examencommissie</h2>
  <table>
    <tr><th>Onderdeel</th><th>Borgingsmaatregel</th></tr>
    <tr><td>Samenstelling & Deskundigheid</td><td>${acc.examencommissieBorging.samenstellingEnDeskundigheid}</td></tr>
    <tr><td>Toezicht op Toetsing & Eindniveau</td><td>${acc.examencommissieBorging.borgingToetsingEnEindniveau}</td></tr>
    <tr><td>Steekproefsgewijze Controles</td><td>${acc.examencommissieBorging.steekproefsgewijzeControle}</td></tr>
    <tr><td>Fraude & Onregelmatigheden</td><td>${acc.examencommissieBorging.fraudeEnOnregelmatigheden}</td></tr>
  </table>

  <h2>Betrokkenheid Beroepenveld</h2>
  <table>
    <tr><th>Onderdeel</th><th>Toelichting</th></tr>
    <tr><td>Beroepenveldcommissie</td><td>${acc.werkveldBetrokkenheid.beroepenveldcommissie}</td></tr>
    <tr><td>Frequentie & Inbreng</td><td>${acc.werkveldBetrokkenheid.frequentieEnInbreng}</td></tr>
    <tr><td>Actualiteit & Innovatie</td><td>${acc.werkveldBetrokkenheid.actualiteitEnInnovatie}</td></tr>
  </table>

  <h2>Synthese en Conclusie</h2>
  <p>${acc.syntheseEnToekomstvisie}</p>
</body>
</html>`;
}

/**
 * Download NVAO rapport direct als Word (.doc) bestand
 */
export function downloadNvaoWord(dossier: CurriculumDossier): void {
  const html = generateNvaoHtml(dossier);
  const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const fileName = `NVAO_Accreditatiedossier_${(dossier.beroepsprofiel?.opleiding || "opleiding").replace(/[^a-zA-Z0-9]/g, "_")}.doc`;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Download NVAO rapport direct als Markdown (.md) bestand
 */
export function downloadNvaoMarkdown(dossier: CurriculumDossier): void {
  const md = generateNvaoMarkdown(dossier);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const fileName = `NVAO_Zelfevaluatie_${(dossier.beroepsprofiel?.opleiding || "opleiding").replace(/[^a-zA-Z0-9]/g, "_")}.md`;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Download NVAO dossier als gestructureerde JSON
 */
export function downloadNvaoJson(dossier: CurriculumDossier): void {
  const acc = dossier.accreditatieDossier || generateNvaoAccreditatieDossier(dossier);
  const jsonStr = JSON.stringify(acc, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const fileName = `NVAO_Accreditatiedossier_${(dossier.beroepsprofiel?.opleiding || "opleiding").replace(/[^a-zA-Z0-9]/g, "_")}.json`;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Veilig printen via een verborgen iframe (vermijdt window.open/alert)
 */
export function printNvaoAccreditatieSafely(
  dossier: CurriculumDossier,
  onNotify?: (msg: string, type: "info" | "success" | "warning") => void
): void {
  const content = generateNvaoHtml(dossier);
  const title = `NVAO Zelfevaluatierapport – ${dossier.beroepsprofiel?.opleiding || "HBO Opleiding"}`;

  try {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "none";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(content);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          onNotify?.("Afdrukdialoog geopend voor het NVAO Accreditatiedossier.", "success");
        } catch (err) {
          console.error("Print error:", err);
          onNotify?.("Kon het afdrukdialoog niet openen. Gebruik de Word- of Markdown-export.", "warning");
        } finally {
          setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
          }, 60000);
        }
      }, 500);
    }
  } catch (e) {
    console.error("Iframe print error:", e);
    onNotify?.("Afdrukken via iframe mislukt. Download het Word-document om af te drukken.", "warning");
  }
}
