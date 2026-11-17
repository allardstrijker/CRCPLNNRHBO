export interface BegripItem {
  id: string;
  begrip: string;
  omschrijving: string;
  toelichting?: string;
  herkomst: string;
  vastgesteld: boolean;
  verwijzing?: string;
  portfolio: boolean;
  didactischeRol: string;
  curriculumStap?: number; // e.g. 1 voor Kerntaken, 2 voor Deeltaken, 3 voor Prestaties
}

export const OFFICIAL_BEGRIPPENLIJST: BegripItem[] = [
  {
    id: "begrip-kerntaak",
    begrip: "Kerntaak",
    omschrijving:
      "De kerntaken geven weer wat de beginnend beroepsbeoefenaar doet in de beroepspraktijk en wat de beroepspraktijk van de afgestudeerde mag verwachten. De kerntaken zijn toekomstbestendig en toekomstgericht en beschrijven de plaats van de beroepsbeoefenaar in de wereld, ongeacht hoe de wereld verandert. De kerntaken worden op eindniveau geformuleerd en representeren, samen met de deeltaken, de beoogde beroepsbekwaamheid van de professional. De kerntaken en deeltaken zijn binnen Saxion equivalent aan de term ‘beoogde leerresultaten’, zoals bedoeld door het Nederlands Vlaams Accreditatie Orgaan (NVAO) in het Beoordelingskader accreditatiestelsel hoger onderwijs Nederland (2018). Binnen de Course Catalogue zijn dit de Learning Outcomes.",
    toelichting:
      "Kerntaken worden ALTIJD op eindniveau (bachelor NLQF 6 / afstudeerniveau) geformuleerd. Ze vormen zelfstandige hoofdonderdelen van het beroep zonder onderlinge volgordelijkheid of opgenomen stappen.",
    herkomst: "Saxion 2021 Saxion Onderwijs Model",
    vastgesteld: true,
    verwijzing:
      "Eduxion: Het ontwerpen van een opleidingsprofiel Handreiking – De kern van het beroep ontleed (2021)",
    portfolio: true,
    didactischeRol:
      "Bovenste niveau van het opleidingsprofiel, zonder onderlinge volgordelijkheid. Equivalent aan NVAO beoogde leerresultaten / Course Catalogue Learning Outcomes.",
    curriculumStap: 1,
  },
  {
    id: "begrip-deeltaken",
    begrip: "Deeltaken",
    omschrijving:
      "Deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak in de beroepspraktijk, zonder onderlinge volgordelijkheid.",
    toelichting:
      "Deeltaken vormen samen de zelfstandig uitvoerbare deelactiviteiten of beroepsonderdelen binnen een kerntaak. Ze worden op zichzelf staand geformuleerd (vermijd stappen, fasen of volgordelijkheid zoals 'Stap 1:', 'Stap 2:', 'Eerst...' of 'Vervolgens...').",
    herkomst: "Saxion 2021 Saxion Onderwijs Model",
    vastgesteld: true,
    verwijzing: "Handreiking – De kern van het beroep ontleed (2021)",
    portfolio: true,
    didactischeRol:
      "Zelfstandig uitvoerbare beroepsonderdelen binnen een kerntaak zonder volgordelijkheid.",
    curriculumStap: 2,
  },
  {
    id: "begrip-beroepsopdrachten",
    begrip: "Beroepsopdrachten",
    omschrijving:
      "Beroepsopdrachten leiden tot Prestaties. Prestaties stellen eisen aan Beroepsopdrachten.",
    toelichting:
      "Authentieke opdrachten uit het beroepenveld die studenten aanzetten tot het leveren van op zichzelf staande, meetbare prestaties en beroepsproducten, zonder stappen of onderlinge volgordelijkheid.",
    herkomst:
      "Andriessen, D., Sluijsmans, D., Snel, M. & Jacobs, A. (2017). Protocol Verbeteren en Verantwoorden van Afstuderen in het hbo 2.0. Den Haag, Vereniging Hogescholen.",
    vastgesteld: true,
    verwijzing:
      "Protocol Verbeteren en Verantwoorden van Afstuderen in het hbo 2.0",
    portfolio: true,
    didactischeRol:
      "Verbindende schakel tussen de beroepspraktijk en de te leveren zelfstandige prestaties van de student (zonder volgordelijkheid).",
    curriculumStap: 3,
  },
  {
    id: "begrip-prestatie-indicator",
    begrip: "Prestatie-indicator",
    omschrijving:
      "Een prestatie-indicator zegt iets over met welke kwaliteit de student een prestatie heeft uitgevoerd. Prestatie-indicatoren (in een beperkt aantal) ondersteunen een holistisch oordeel over de prestaties.",
    toelichting:
      "Prestatie-indicatoren zijn afzonderlijke, meetbare kwaliteitsnormen die los van elkaar en zonder onderlinge volgordelijkheid of opgenomen stappen een holistische beoordeling ondersteunen.",
    herkomst: "Saxion 2021 Saxion Onderwijs Model",
    vastgesteld: true,
    verwijzing: "Handreiking – De opbouw van het curriculum (2021)",
    portfolio: true,
    didactischeRol:
      "Op zichzelf staande kwaliteitsnormen en criteria waarmee de kwaliteit van de geleverde prestatie holistisch beoordeeld wordt, zonder volgordelijkheid.",
    curriculumStap: 5,
  },
  {
    id: "begrip-leer-toetsplan",
    begrip: "Leer- en toetsplan",
    omschrijving:
      "Een leer- en toetsplan is een samenhangend geheel van doelstellingen, maatregelen, afspraken, voorzieningen en processen over leren, toetsen en beoordelen om je opleidingsprofiel te realiseren én de kwaliteit van onderwijs en toetsing te bewaken en bevorderen. Het geeft antwoord op de vragen: hoe vanuit visie op opleiden het opleidingsprofiel vorm wordt gegeven in het leer- en toetsprogramma van (de variant van) de opleiding; op welke manier daarbij rekening wordt gehouden met overkoepelende kaders, randvoorwaarden en kwaliteitseisen waaraan moet worden voldaan.",
    toelichting:
      "Het strategische en didactische raamwerk van de opleiding dat borgt dat onderwijs en toetsing in lijn zijn met het opleidingsprofiel.",
    herkomst: "Saxion 2021 Saxion Onderwijs Model",
    vastgesteld: true,
    verwijzing:
      "Eduxion: Het ontwerpen van een plan en programma voor leren en toetsen Handreiking – De opbouw van het curriculum (2021)",
    portfolio: true,
    didactischeRol:
      "Overkoepelend kwaliteits- en toetsingskader voor het totale curriculum.",
    curriculumStap: 0,
  },
  {
    id: "begrip-leer-toetsprogramma",
    begrip: "Leer- en toetsprogramma",
    omschrijving:
      "Een leer- en toetsprogramma is een concrete uitwerking van een leer- en toetsplan. In het leer- en toetsprogramma wordt vastgelegd: hoe beroepsopdrachten en prestaties zijn vertaald naar cursussen en hoe die zich verhouden tot andere cursussen binnen een leerperiode, een leerjaar en over leerjaren heen; hoe prestaties, toetsfuncties (evaluatief of beslissend), toetsvormen en toetsmomenten vorm zijn gegeven in relatie tot een of meer andere prestaties en binnen een leerperiode, leerjaar en over leerjaren heen.",
    toelichting:
      "De operationele programmering van cursussen, EC's, toetsing en leerlijnen over de leerjaren.",
    herkomst: "Landelijk Kwaliteitsmodel HBO",
    vastgesteld: true,
    verwijzing:
      "Handreiking: Het ontwerpen van een plan en programma voor leren en toetsen – De opbouw van het curriculum",
    portfolio: true,
    didactischeRol:
      "De concrete onderwijs- en toetsprogrammering in cursussen en leerjaren (Stap 4 en verder).",
    curriculumStap: 4,
  },
  {
    id: "begrip-leerresultaten",
    begrip: "Leerresultaten",
    omschrijving:
      "Leerresultaten beantwoorden de vraag “wat moeten studenten als resultaat van hun leerproces bereikt hebben?”. In deze OER wordt consequent de term leerresultaten gebruikt als equivalent voor de begrippen kwalificaties en competenties.",
    toelichting:
      "De officiële term conform NVAO en OER voor de bereikte bekwaamheid van de student.",
    herkomst: "Saxion 2023 Onderwijs Examen Regeling",
    vastgesteld: true,
    portfolio: true,
    didactischeRol:
      "Equivalent aan kwalificaties en competenties en geoperationaliseerd in kerntaken en deeltaken.",
    curriculumStap: 1,
  },
  {
    id: "begrip-leeruitkomsten",
    begrip: "Leeruitkomsten",
    omschrijving:
      "Leeruitkomsten zijn beschrijvingen van de kennis, vaardigheden en attitudes die studenten moeten hebben verworven als resultaat van een leerproces. Ze beschrijven wat studenten moeten weten, begrijpen en kunnen doen na afronding van een leerperiode, gebaseerd op competenties voor succesvolle participatie in de samenleving en de arbeidsmarkt.",
    toelichting:
      "De Vereniging Hogescholen (VH) onderscheidt drie soorten: Kennisleeruitkomsten (feiten, concepten, theorieën), Vaardighedenleeruitkomsten (iets doen, software, communiceren) en Attitudesleeruitkomsten (denken en handelen, verantwoordelijkheid, nieuwsgierigheid). Eisen: betrouwbaarheid, validiteit, betekenisvolheid.",
    herkomst:
      "Andriessen, D., Sluijsmans, D., Snel, M. & Jacobs, A. (2017). Protocol Verbeteren en Verantwoorden van Afstuderen in het hbo 2.0. Den Haag, Vereniging Hogescholen.",
    vastgesteld: true,
    portfolio: true,
    didactischeRol:
      "Grondslag voor het ontwerpen van cursussen, cursus-BOKSA en toetsing.",
    curriculumStap: 5,
  },
  {
    id: "begrip-prestatieindicatoren",
    begrip: "Prestatieindicatoren (Algemeen)",
    omschrijving:
      "Prestatie-indicatoren zijn meetbare gegevens die de prestaties van een instelling of individu weerspiegelen.",
    toelichting:
      "Binnen het onderwijs vertaald naar op zichzelf staande, observeerbare kwaliteitsmaatstaven voor studentprestaties zonder stappen of volgordelijkheid.",
    herkomst: "Algemeen onderwijskundig / Landelijk Toetskader HBO",
    vastgesteld: true,
    portfolio: true,
    didactischeRol:
      "Meetbaar maken van professionele standaarden en prestaties zonder onderlinge volgordelijkheid.",
    curriculumStap: 5,
  },
  {
    id: "begrip-studiepunten-ontwerprichtlijn",
    begrip: "Studiepunten & Ontwerprichtlijn Deeltaken per EC",
    omschrijving:
      "Een studiepunt (EC / European Credit) staat voor 28 uur studiebelasting. Als ontwerprichtlijn geldt circa 1 deeltaak per 5 EC (bijv. 5 EC ~ 1 deeltaak, 15 EC ~ 3 deeltaken, 30 EC ~ 6 deeltaken). In het eerste leerjaar zijn cursussen bij voorkeur 5 EC en beslist niet groter dan 10 EC. Dit ondersteunt toetslast, studeerbaarheid en een geleidelijke opbouw. Cursussen in hogere leerjaren kunnen variëren van 5 tot 60 EC.",
    toelichting:
      "Ontwerprichtlijn: Leerjaar 1 bij voorkeur 5 EC (max. 10 EC). Hogere leerjaren: 5 EC (~1 deeltaak), 10 EC (~2 deeltaken), 15 EC (~3 deeltaken / kwartiel), 30 EC (~6 deeltaken / semester, minor of stage) tot 60 EC (~12 deeltaken / volledig studiejaar).",
    herkomst: "Landelijk Kwaliteitsmodel HBO; Handreiking – De opbouw van het curriculum",
    vastgesteld: true,
    portfolio: true,
    didactischeRol:
      "Richtsnoer voor het koppelen van cursussen aan deeltaken en het bewaken van een haalbaar toetsprogramma.",
    curriculumStap: 4,
  },
  {
    id: "begrip-zelcom-model",
    begrip: "Zelcom-niveau (Zelfstandigheid & Complexiteit)",
    omschrijving:
      "Het Zelcom-model beschrijft de toenemende mate van zelfstandigheid, complexiteit en interdisciplinariteit door de leerjaren heen: Zelcom Laag (Propedeuse – Uitvoeren), Zelcom Midden (Hoofdfase 1 – Ontwerpen) en Zelcom Hoog (Hoofdfase 2 – Sturen en Adviseren).",
    toelichting:
      "Ontwerprichtlijn: In het eerste studiejaar ligt het niveau ongeveer op Zelcom Laag (bekend/afgebakend vraagstuk onder begeleiding). In het laatste studiejaar ligt het niveau op Zelcom Hoog (complex en nieuw vraagstuk, zelfstandig regie nemen op startbekwaam hbo-bachelorniveau). BOKSA-specificaties en leerprestaties moeten zich verhouden tot het toegekende Zelcom-niveau en de brondocumenten.",
    herkomst: "Landelijk Kwaliteitsmodel HBO; Handreiking – De kern van het beroep ontleed",
    vastgesteld: true,
    portfolio: true,
    didactischeRol:
      "Bepaalt de vereiste diepgang, autonomie en complexiteit van cursusdoelen, BOKSA-kennis en toetsing.",
    curriculumStap: 4,
  },
  {
    id: "begrip-miller-piramide",
    begrip: "Miller-niveau (Miller-piramide)",
    omschrijving:
      "Het model van Miller beschrijft de niveaus van professionele bekwaamheid: Knows (Weten), Knows How (Weten hoe / analyseren), Shows How (Laten zien / beroepsproduct demonstreren in gesimuleerde context) en Does (Doen / zelfstandig handelen in authentieke beroepspraktijk).",
    toelichting:
      "Richtlijn: Jaar 1 start bij Knows / Knows How; Jaar 2-3 focust op Shows How (beroepsproducten ontwerpen en onderbouwen); Jaar 4 toetst op Does (afstudeerprestaties en praktijkhandelen). Prestatie-indicatoren operationaliseren dit niveau.",
    herkomst: "Miller, G.E. (1990). The assessment of clinical skills/competence/performance. Academic Medicine; Landelijk Kwaliteitskader HBO",
    vastgesteld: true,
    portfolio: true,
    didactischeRol:
      "Operationalisering van toetscriteria en gedragsmatige prestatie-indicatoren per cursus.",
    curriculumStap: 5,
  },
];

export function getBegripByName(name: string): BegripItem | undefined {
  const normalized = name.toLowerCase().trim();
  return OFFICIAL_BEGRIPPENLIJST.find(
    (b) =>
      b.begrip.toLowerCase() === normalized ||
      b.id.toLowerCase().includes(normalized)
  );
}
