import { CurriculumStep, CurriculumDossier } from "../types";

export interface StepPromptItem {
  id: string;
  titel: string;
  categorie: string;
  beschrijving: string;
  doel: string;
  promptText: string;
  tips?: string[];
}

export function getStepPrompts(step: CurriculumStep, dossier: CurriculumDossier): StepPromptItem[] {
  const profile = dossier.beroepsprofiel;
  const opleiding = profile.opleiding || profile.titel || "HBO Bachelor Opleiding";
  const domein = profile.domein || "Hoger Beroepsonderwijs";
  const targetEC = dossier.kwaliteitskader?.totaalEC || profile.totaalEC || 240;
  const kerntaken = profile.kerntaken || [];
  const themas = profile.strategischeThemas || dossier.strategischeThemas || [];
  const allModules = dossier.leerjaren?.flatMap((y) => y.modules) || [];

  const ktSamenvatting = kerntaken.length > 0
    ? kerntaken.map((kt) => `- [${kt.code}] ${kt.titel} (Zelcom: ${kt.zelcomNiveau || "Niet gespecificeerd"})\n  Beschrijving: ${kt.beschrijving || "Geen toelichting"}`).join("\n")
    : "- Nog geen kerntaken ingevoerd";

  const dtSamenvatting = kerntaken.length > 0
    ? kerntaken.flatMap((kt) =>
        (kt.deeltaken || []).map((dt) => {
          const dtThemes = themas
            .filter(
              (st) =>
                (dt.strategischeThemas || []).includes(st.code) ||
                (dt.strategischeThemas || []).includes(st.id) ||
                (st.koppelingen?.deeltaken || []).some(
                  (c) => c.replace(/\s+/g, "").toUpperCase() === dt.code.replace(/\s+/g, "").toUpperCase()
                )
            )
            .map((st) => st.code);
          return `- [${dt.code}] ${dt.titel} (onder ${kt.code}, Zelcom: ${dt.zelcomNiveau || "Midden"}, Thema's: ${dtThemes.join(", ") || "nog te koppelen"})\n  Beroepssituatie: ${dt.beschrijving || "Geen toelichting"}`;
        })
      ).join("\n")
    : "- Nog geen deeltaken ingevoerd";

  const epSamenvatting = kerntaken.length > 0
    ? kerntaken.flatMap((kt) =>
        (kt.deeltaken || []).flatMap((dt) =>
          (dt.prestaties || []).map(
            (ep) => `- [${ep.code}] ${ep.titel || ep.omschrijving} (Deeltaak: ${dt.code}, Zelcom: ${ep.zelcomNiveau || "Midden"})\n  Toetscriterium: ${ep.toetscriteria || ep.toetscriterium || "Voldoet aan hbo-eindniveau"}`
          )
        )
      ).join("\n")
    : "- Nog geen eindprestaties ingevoerd";

  const stSamenvatting = themas.length > 0
    ? themas.map((st) => `- [${st.code}] ${st.titel} (Kernbegrippen: ${st.kernbegrippen?.join(", ") || "geen"})\n  Relevantie: ${st.relevantieHBO || st.beschrijving || "Borging instellingsvisie"}`).join("\n")
    : "- Nog geen strategische thema's gedefinieerd";

  const modulesSamenvatting = allModules.length > 0
    ? allModules.slice(0, 8).map((m) => `- [${m.code || "CURS"}] ${m.titel} (${m.ec} EC, Leerjaar ${m.leerjaar || 1}, Zelcom: ${m.zelcomNiveau || "Midden"}, Miller: ${m.millerNiveau || "Shows How"})\n  Gekoppelde deeltaak: ${m.gekoppeldeDeeltaken?.join(", ") || "DT1.1"}`).join("\n")
    : "- Nog geen cursusmodules aangemaakt";

  const boksaSamenvatting = allModules.length > 0
    ? allModules.slice(0, 4).map((m) => {
        const k = m.cursusBoksa?.knowledge || m.boksa?.knowledge || [];
        const s = m.cursusBoksa?.skills || m.boksa?.skills || [];
        const a = m.cursusBoksa?.attitude || m.boksa?.attitudes || [];
        return `- Cursus [${m.code || "CURS"}] ${m.titel}:\n  * Kennis (BOK): ${k.slice(0, 3).join(", ") || "Vakkennis en theoretische modellen"}\n  * Vaardigheden (Skills): ${s.slice(0, 3).join(", ") || "Beroepsmatige ontwerpmethoden en analyse"}\n  * Houding (Attitude): ${a.slice(0, 2).join(", ") || "Kritische en onderzoekende beroepshouding"}`;
      }).join("\n")
    : "- BOKSA: Kennis, Vaardigheden en Beroepshouding conform HBO NLQF 6";

  const piSamenvatting = allModules.length > 0
    ? allModules.slice(0, 4).flatMap((m) =>
        (m.leerprestaties || []).slice(0, 3).map(
          (pi) => `- [${pi.code || m.code + ".PI"}] ${pi.formulering || pi.beschrijving || "De student toont vakbekwaamheid..."} (Miller: ${pi.millerNiveau}, prestatie: ${pi.gekoppeldePrestatieCode || "Eindprestatie"})`
        )
      ).join("\n")
    : "- Prestatie-indicatoren geformuleerd op Miller-niveaus (Knows How / Shows How / Does)";

  const integraleConstructiveAlignmentContext = `
INTEGRALE CONSTRUCTIVE ALIGNMENT KETEN:
1. LANDELIJK OPLEIDINGSPROFIEL (NLQF 6):
   - Opleiding: ${opleiding} (${domein})
   - Kwalificatieniveau: HBO Bachelor (NLQF 6, ${targetEC} EC)
   - Beroepscontext & Doelstelling: ${profile.beschrijving || profile.titel || "HBO Bachelor Opleidingsprofiel"}
   - Landelijke, instellings- en opleidingskaders: ${profile.bronDocumentTitel || profile.bron || "Landelijk Opleidingsprofiel"}

2. STRATEGISCHE THEMA'S & VISIEKADERS:
${stSamenvatting}

3. KERNTAKEN (STARTBEKWAAM OPLEIDINGSPROFIEL):
${ktSamenvatting}

4. DEELTAKEN (BEROEPSSITUATIES PER KERNTAAK):
${dtSamenvatting}

5. PRESTATIES OP EINDNIVEAU (MAX. 3 PER DEELTAAK):
${epSamenvatting}

6. OPLEIDINGSPROGRAMMA & CURSUSSEN:
${modulesSamenvatting}

7. CURSUS-BOKSA (BODY OF KNOWLEDGE, SKILLS & ATTITUDE):
${boksaSamenvatting}

8. PRESTATIE-INDICATOREN (OP MILLER-NIVEAU):
${piSamenvatting}
`;

  switch (step) {
    case 0:
      return [
        {
          id: "p0-1",
          titel: "Curriculum Architectuur & Startkeuze (Nieuw vs. Bestaand)",
          categorie: "Curriculaoverzicht & Portfolio",
          beschrijving: "Bepaal het juiste vertrekpunt: een nieuw HBO-curriculum opzetten vanaf nul of een bestaand opleidingsdossier herzien.",
          doel: "Een helder projectplan en bronnenlijst opstellen voordat u in 1. Kaders & Visie start.",
          tips: [
            "Verzamel vooraf LOP, NVAO-kader, instellingsvisie, toetsbeleid, AI-beleid en OER.",
            "Sla brondocumenten direct op in Google Drive zodat het team vanuit elke locatie kan werken.",
          ],
          promptText: `Rol: Je bent een senior HBO Onderwijskundig Architect en curriculumprojectleider.

Opdracht: Help de opleidingscoördinator bij het opstellen van een startplan voor een (nieuw of bestaand) HBO-curriculumtraject voor '${opleiding}' (${domein}).

Context:
- Beoogd niveau: NLQF 6 (${targetEC} EC)
- Huidige fase: 0. Start & Curricula Overzicht (selectie nieuw vs. bestaand dossier en inventarisatie van brondocumenten)
- Beschikbare documenten: ${(dossier.aanvullendeDocumenten || []).length + (profile.uploadedProfileDoc ? 1 : 0)} gekoppelde kaders.

Kaders:
1. Geef aan welke landelijke, instellings- en opleidingskaders minimaal nodig zijn voor een volledige start in Stap 1 (zonder alvast kerntaken te formuleren; die volgen in Stap 3).
2. Structureer het antwoord in concrete voorbereidende acties voor het curriculumteam en aandachtspunten voor samenwerking via Google Drive.`,
        },
      ];

    case 1:
      return [
        {
          id: "p1-1",
          titel: "Visie (4-luik), Missie & Strategie Formuleren",
          categorie: "Visievorming & Beleidskaders",
          beschrijving: "Werk de visie uit aan de hand van het 4-luik (kernwaarden, hoger doel, gewaagd doel, kernkwaliteit) plus de missie en strategie van de opleiding.",
          doel: "Bouw een inspirerend en inhoudelijk gedragen fundament voor de opleiding conform de instellings- en landelijke kaders.",
          tips: ["Gebruik het 4-luik model voor de visie.", "Ga in deze stap uitdrukkelijk nog NIET in op de kerntaken; die volgen in stap 3."],
          promptText: `Rol: Je bent een toonaangevend HBO Onderwijskundig Ontwerper en strategisch adviseur hoger onderwijs.

Opdracht: Formuleer een samenhangende en gedragen Visie, Missie en Strategie voor de hbo-opleiding '${opleiding}' (${domein}).
Werk de visie uit conform het 4-luik:
1. Waarvoor je instelling staat ('kernwaarden')
2. Waarom een instelling bestaat ('hoger doel')
3. Waar een instelling heengaat ('gewaagd doel' / toekomstbeeld over 5 jaar)
4. Waarin je instelling uitblinkt ('kernkwaliteit')
Formuleer daarnaast:
- De Visie-kern: Waar willen we naartoe? (beknopt inspirerend toekomstbeeld)
- De Missie: Waarom bestaan we en wat doen we? (doel en bestaansreden)
- De Strategie: Hoe komen we daar? (plan en didactische aanpak, Zelcom opbouw, formatief handelen, partnerschappen)

Context:
- Opleiding: ${opleiding}
- Domein: ${domein}
- Opleidingsniveau: HBO Bachelor (NLQF 6, ${targetEC} EC)
- Relevante instellings- en beleidskaders:\n${stSamenvatting}

Kaders:
- Formuleer in professioneel, inspirerend en foutloos Nederlands.
- Ga in deze eerste stap UITDRUKKELIJK NIET in op de kerntaken! (Kerntaken horen pas in Stap 3 thuis).
- Sluit naadloos aan bij de actuele maatschappelijke en technologische ontwikkelingen in het domein.`,
        },
        {
          id: "p1-2",
          titel: "Centrale Beroepsopdracht van de HBO-Professional Definiëren",
          categorie: "Beroepsprofiel & Kwalificatie",
          beschrijving: "Beschrijf de centrale beroepsopdracht die de startbekwame bachelor typeert in de beroepspraktijk op NLQF 6 eindniveau.",
          doel: "Definieer het centrale vraagstuk en de hoofdverantwoordelijkheid van de afgestudeerde.",
          promptText: `Rol: Je bent een senior onderwijskundige gespecialiseerd in beroepsauthenticiteit en hbo-kwalificatiestructuren (Andriessen et al., 2017).

Opdracht: Beschrijf de centrale Beroepsopdracht van de hbo-professional voor de opleiding '${opleiding}' (${domein}).
Wat is het centrale beroepsvraagstuk dat de startbekwame professional zelfstandig en methodisch oplost in de beroepspraktijk? Beschrijf de context, de complexiteit, de verantwoordelijkheid en de professionele standaarden op bachelor eindniveau (NLQF 6).

Context:
- Opleiding: ${opleiding}
- Domein/Sector: ${domein}
- Kwalificatieniveau: HBO Bachelor (NLQF 6)
- Opleidingsprofiel:\n${profile.beschrijving || profile.titel || opleiding}

Kaders:
- Formuleer een krachtige en substantiële beschrijving van 80 tot 150 woorden.
- Formuleer op afstudeerniveau (zelfstandig, methodisch, complex vraagstuk).
- Werk nog GEEN kerntaken of deeltaken uit; focus puur op de overkoepelende beroepsopdracht die in latere stappen als richtsnoer dient.`,
        },
        {
          id: "p1-3",
          titel: "Kadersamenhang: Verbanden tussen LOP, NVAO, Instelling en Toets/AI",
          categorie: "Kadersamenhang & Accreditatie",
          beschrijving: "Onderbouw en expliciteer de verbanden tussen het Landelijk Opleidingsprofiel, NVAO accreditatiestandaarden, instellingsagenda en visie op toetsing en AI.",
          doel: "Toon de integrale samenhang en traceerbaarheid aan tussen de verschillende landelijke, instellings- en opleidingskaders.",
          promptText: `Rol: Je bent een NVAO-accreditatiedeskundige en onderwijskundig curriculumarchitect.

Opdracht: Geef een expliciete onderbouwing van de onderlinge verbanden en samenhang tussen:
1. De landelijke kaders: Landelijk Opleidingsprofiel (LOP) en NVAO beoordelingskader (Standaard 1 t/m 4).
2. De instellingskaders: Strategische agenda van de hogeschool, visie op onderwijs, visie op toetsing en verantwoorde visie op AI.
3. De opleidingskaders: Opleidingskader en de Onderwijs- en Examenregeling (OER).
Laat zien hoe de landelijke kaders bepalen 'wat' de afgestudeerde moet kunnen (NLQF 6), de instellingskaders bepalen 'vanuit welke waarden en strategische context' we opleiden, en het opleidingskader structureert 'hoe' dit programma-inhoudelijk en toetstechnisch is uitgewerkt.

Context:
- Opleiding: ${opleiding} (${domein})
- Landelijke kaders & opleidingsprofiel: ${profile.bronDocumentTitel || profile.bron || "Landelijk Opleidingsprofiel"}
- Strategische thema's van de instelling:\n${stSamenvatting}

Kaders:
- Lever een gestructureerde synthese per kaderlaag (Landelijk, Instelling, Opleiding) en een integrale samenvattende paragraaf.
- Beperk je strikt tot de kadersamenhang en visie; formuleer GEEN kerntaken in deze stap.`,
        },
      ];

    case 2:
      return [
        {
          id: "p2-1",
          titel: "Strategische Thema's Destilleren uit Beleids- & Visiedocumenten",
          categorie: "Beleidsanalyse",
          beschrijving: "Destilleer 2 tot 5 herkenbare strategische thema's (ST 1, ST 2, ...) uit geüploade visiedocumenten en toetskaders.",
          doel: "Structurering van speerpunten (duurzaamheid, digitalisering/AI, interdisciplinariteit, onderzoekend vermogen).",
          promptText: `Als HBO Onderwijskundig Ontwerper analyseer ik de aanvullende visie-, toetskaders en strategische beleidsdocumenten voor '${opleiding}'.

DOEL VAN STAP 2:
Destilleer 2 tot 4 scherpe, op zichzelf staande Strategische Thema's (ST 1, ST 2, ...) die het curriculum gaan doordringen, zonder stappen, fasen of onderlinge volgordelijkheid.

RICHTLIJNEN VOOR ELK THEMA:
1. Nummering: ST 1, ST 2, etc. (gelijkwaardige pijlers zonder chronologische of opeenvolgende volgorde; vermijd 'Stap 1:', 'Fase 1:', 'Eerst...' of 'Vervolgens...').
2. Titel en beknopte beschrijving (maatschappelijke context en urgentie).
3. 3-5 kernbegrippen / sleutelwoorden.
4. Relevantie voor de startbekwame bachelor op NLQF 6-niveau.
5. Curriculaire suggesties:
   - Hoe landt dit in Kerntaken (Stap 3)?
   - Hoe landt dit in Deeltaken (Stap 4)?
   - Hoe wordt dit getoetst in Prestaties op Eindniveau (Stap 5)?
   - Welke BOKSA (Kennis, Vaardigheden, Houding) hoort hierbij in de cursussen (Stap 7)?`,
        },
        {
          id: "p2-2",
          titel: "Intelligente Inbedding & Koppeling met Kerntaken & Deeltaken",
          categorie: "Koppelingsanalyse",
          beschrijving: "Analyseer de semantische verbinding tussen de strategische thema's en de bestaande beroepstaken in het curriculum.",
          doel: "Voorkom dat strategische thema's losse add-ons blijven; maak ze integraal onderdeel van het beroepshandelen.",
          promptText: `Analyseer de koppeling tussen de Strategische Thema's en de Kerntaken/Deeltaken van '${opleiding}'.

STRATEGISCHE THEMA'S:\n${stSamenvatting}

BESTAANDE KERNTAKEN:\n${ktSamenvatting}

OPDRACHT:
1. Onderzoek per Strategisch Thema welke Kerntaken (KT) en Deeltaken (DT) primair verantwoordelijk zijn voor de realisatie ervan.
2. Geef per thema een beargumenteerde koppelingsmatrix:
   - Welke Kerntaak draagt de hoofdverantwoordelijkheid?
   - Welke concrete Deeltaken operationaliseren het thema in authentieke werksituaties?
   - Welke toetscriteria (Eindprestaties) maken het meetbaar op startbekwaam bachelorniveau (NLQF 6)?`,
        },
        {
          id: "p2-3",
          titel: "Duurzaamheid, Verantwoorde AI & Interdisciplinariteit Verankeren",
          categorie: "Thematische Verdieping",
          beschrijving: "Scherp de didactische vertaalslag aan voor ESG/duurzaamheid, data-gedreven handelen en multidisciplinaire samenwerking.",
          doel: "Gegarandeerde aansluiting op actuele HBO-accreditatie-eisen en de 30 EC Jaar 3 eis.",
          promptText: `Bied een verdiepende analyse voor de curriculaire verankering van:
1. Duurzaamheid & Circulaire Economie (ESG / CSRD)
2. Digitalisering, Data-gedreven werken & Verantwoorde AI (EU AI Act, ethiek)
3. Interdisciplinair samenwerken (sluit aan bij de 30 EC cursus in Jaar 3)

Binnen de opleiding '${opleiding}' (${domein}).
Formuleer per thema de concrete HBO-leeropbrengst en koppel deze aan mogelijke kerntaken en authentieke beroepsproducten.`,
        },
      ];

    case 3:
      return [
        {
          id: "p3-1",
          titel: "Kerntaken Uitwerken o.b.v. Landelijke Kaders & Beroepsopdracht (Stap 1)",
          categorie: "Kerntaakontwerp",
          beschrijving: "Werk 1 tot 4 representatieve kerntaken uit op bachelor eindniveau (NLQF 6) op basis van de kaders, visie, missie en de centrale beroepsopdracht uit Stap 1.",
          doel: "Bouw de beoogde startbekwaamheid van de professional traceerbaar op vanuit de vastgestelde kaders.",
          promptText: `Rol: Je bent een toonaangevend HBO Onderwijskundig Ontwerper conform de officiële begrippenlijst (Saxion Onderwijs Model 2021, Andriessen et al. 2017 Protocol Afstuderen in het hbo 2.0, NVAO 2018).

Opdracht: Werk 1 tot 4 representatieve Kerntaken uit op EINDNIVEAU (bachelor NLQF 6) die rechtstreeks voortvloeien uit de Landelijke Kaders (LOP, NVAO), de instellingsvisie en de centrale Beroepsopdracht uit Stap 1, verrijkt met de Strategische Thema's uit Stap 2.
Geef per kerntaak:
- Code (KT1, KT2, ...)
- Krachtige, actieve titel van de kerntaak op eindniveau
- Zelcom-niveau: "Hoog" (aangezien kerntaken conform de begrippenlijst op eindniveau/NLQF 6 worden geformuleerd)
- Miller-niveau: "Shows How" of "Does"
- Substantiële beroepsbeschrijving van minimaal 30 woorden met context, beroepssituatie en professionele verantwoordelijkheid
- Minimaal 2 en maximaal 8 op zichzelf uit te voeren deeltaken (codering DT1.1, DT1.2, ... passend bij het kerntaaknummer) die zelfstandige onderdelen van de kerntaak in de beroepspraktijk vormen, zonder onderlinge volgordelijkheid.

Context:
- Opleiding: ${opleiding} (${domein})
- Kwalificatieniveau: HBO Bachelor (NLQF 6, ${targetEC} EC)
- Centrale Beroepsopdracht (Stap 1):\n${profile.visieMissieStrategie?.beroepsopdracht || profile.beschrijving || "Centrale beroepsopdracht"}
- Visie & Missie (Stap 1):\n${profile.visieMissieStrategie?.visie?.kern || "Opleidingsvisie"} • ${profile.visieMissieStrategie?.missie || "Missie"}
- Strategische Thema's (Stap 2):\n${stSamenvatting}
- Huidige kerntaken:\n${ktSamenvatting}

Kaders:
- Voldoe strikt aan de richtlijn van 1 tot 4 kerntaken en minimaal 2 tot maximaal 8 deeltaken per kerntaak.
- Gebruik als codering voor de deeltaken DT<k>.<d> waarbij <k> het nummer van de kerntaak volgt (bijv. DT1.1, DT1.2 bij KT1).
- Vermijd in zowel de kerntaken als de deeltaken stappen, fasen of volgordelijkheid (geen "Stap 1:", "Stap 2:", "Fase 1:", "Eerst..." of "Vervolgens..."); elke kerntaak en elke deeltaak moet op zichzelf uit te voeren zijn.
- Formuleer alle taken op EINDNIVEAU (bachelor NLQF 6, Zelcom Hoog).
- Vermijd zuivere theorie/BOKSA in de kerntaaktitels; BOKSA hoort thuis in de cursussen (Stap 7).`,
        },
        {
          id: "p3-2",
          titel: "Verankering van Strategische Thema's in Kerntaken & Deeltaken",
          categorie: "Koppeling & Borging",
          beschrijving: "Zorg dat de Strategische Thema's uit Stap 2 (duurzaamheid, verantwoorde AI, digitalisering) herkenbaar en authentiek zijn verweven in de kerntaken.",
          doel: "Toon constructive alignment tussen beleidsthema's en beroepstaken aan.",
          promptText: `Rol: Je bent een NVAO-accreditatiedeskundige en onderwijskundig curriculumexpert.

Opdracht: Herschrijf en verrijk de beschrijvingen van de kerntaken zodat de Strategische Thema's uit Stap 2 integraal en herkenbaar geborgd zijn in het beroepshandelen van de student.
Laat zien hoe thema's als Duurzaamheid, Digitalisering/AI of Interdisciplinariteit geen losse toevoegingen zijn, maar integraal onderdeel vormen van de beroepsactiviteiten en kwaliteitsnormen.

Context:
- Opleiding: ${opleiding} (${domein})
- Strategische Thema's (Stap 2):\n${stSamenvatting}
- Bestaande kerntaken:\n${ktSamenvatting}

Kaders:
- Behoud de formulering op bachelor eindniveau (NLQF 6).
- Zorg dat per thema duidelijk is welke kerntaken en deeltaken verantwoordelijk zijn voor de uitvoering.`,
        },
        {
          id: "p3-3",
          titel: "Validatie & Review tegen NVAO Standaard 1 (Beoogde Leerresultaten)",
          categorie: "Accreditatievalidatie",
          beschrijving: "Toets de geformuleerde kerntaken en deeltaken integraal tegen NVAO Standaard 1 en het Landelijk Opleidingsprofiel.",
          doel: "Garandeer 100% accreditatiewaardigheid van het beroepsprofiel vóór doorontwikkeling naar prestaties en cursussen.",
          promptText: `Rol: Je bent panellid voor NVAO accreditatie van hbo-bacheloropleidingen.

Opdracht: Voer een collegiale review uit op de Kerntaken en Deeltaken van '${opleiding}' conform NVAO Standaard 1 (Beoogde Leerresultaten) en de Dublin descriptoren (kennis, toepassing, oordeelsvorming, communicatie, leervaardigheden).
Beoordeel:
1. Dekken de kerntaken het volledige landelijke opleidingsprofiel en de centrale beroepsopdracht?
2. Zijn de taken eenduidig op bachelor eindniveau (NLQF 6) geformuleerd?
3. Zijn de deeltaken geformuleerd als op zichzelf uit te voeren onderdelen van de kerntaak, zonder onderlinge volgordelijkheid of opgenomen stappen?
4. Welke concrete suggesties zijn er om de kwaliteitsborging te perfectioneren?

Context:
- Opleiding: ${opleiding}
- Centrale Beroepsopdracht:\n${profile.visieMissieStrategie?.beroepsopdracht || profile.beschrijving}
- Kerntaken en deeltaken:\n${ktSamenvatting}

Kaders:
- Geef een helder, gefundeerd oordeel (Voldoet / Aandachtspunten / Verbetertips) in professioneel Nederlands.`,
        },
      ];

    case 4:
      return [
        {
          id: "p4-1",
          titel: "Kerntaken Decomponeren in 2 tot 8 Zelfstandige Deeltaken (met 1–3 Thema's)",
          categorie: "Deeltaakontwerp",
          beschrijving: "Splits elke kerntaak op in minimaal 2 en maximaal 8 op zichzelf uit te voeren deeltaken zonder volgordelijkheid (codering DT1.1, DT1.2, ...) en koppel per deeltaak 1 tot 3 strategische thema's.",
          doel: "Elke deeltaak vormt een afzonderlijk uitvoerbaar onderdeel (~5 EC) en verankert 1 tot 3 strategische thema's uit Stap 2.",
          promptText: `Als HBO Onderwijskundig Ontwerper vraag ik je om de deeltaken uit te werken voor de opleiding '${opleiding}'.

ONTWERP-REGELS VOOR DEELTAKEN (Stap 4):
- Richtlijn: minimaal 2 en maximaal 8 deeltaken per kerntaak.
- Zelfstandige onderdelen zonder volgordelijkheid: Elke deeltaak is een op zichzelf uit te voeren onderdeel van de kerntaak. Neem in de deeltaken géén stappen of volgordelijkheid op (vermijd 'Stap 1:', 'Stap 2:', 'Eerst...', 'Vervolgens...', 'Daarna...').
- Codering: gebruik DT<k>.<d> waarbij <k> de nummering van de Kerntaak volgt (bijv. DT1.1, DT1.2 bij KT1; DT2.1, DT2.2 bij KT2).
- Strategische Thema's: koppel aan elke deeltaak minimaal 1 en maximaal 3 strategische thema's uit Stap 2 (bijv. ["ST 1", "ST 2"]).
- Elke deeltaak beslaat straks ca. 5 EC in het opleidingsprogramma (Stap 6).
- Formuleer met een actief werkwoord ('Stakeholder- en contextanalyse uitvoeren', 'Interventieontwerp ontwikkelen', 'Kwaliteitsborging en risicoanalyse inrichten').
- Beschrijf de concrete beroepsactiviteit en het beoogde beroepsresultaat zonder onderlinge volgorde.

KERNTAKEN OM UIT TE WERKEN:\n${ktSamenvatting}
STRATEGISCHE THEMA'S:\n${stSamenvatting}

LEVER PER DEELTAAK:
- Code (bijv. DT1.1, DT1.2, DT2.1...)
- Titel (zonder stap- of fase-aanduiding)
- Zelcom-complexiteit (Laag / Midden / Hoog)
- Uitgebreide beroepsbeschrijving (min. 150 woorden, op zichzelf uitvoerbaar en zonder stappenplan)
- Gekoppelde Strategische Thema's (minimaal 1 en maximaal 3 codes uit Stap 2).`,
        },
        {
          id: "p4-2",
          titel: "Authentieke Beroepssituaties & Thematische Verankering (1–3 Thema's)",
          categorie: "Authenticiteit",
          beschrijving: "Beschrijf voor elke deeltaak een realistische handelingssituatie en veranker expliciet 1 tot 3 strategische thema's.",
          doel: "Verhoog de transfer naar de beroepspraktijk en borg de instellingsvisie per deeltaak.",
          promptText: `Werk voor de deeltaken van '${opleiding}' authentieke beroepssituaties uit en borg per deeltaak 1 tot 3 strategische thema's.

STRATEGISCHE THEMA'S:\n${stSamenvatting}

Kies 3 cruciale deeltaken en beschrijf per deeltaak:
1. De concrete praktijkcontext (type instelling, belanghebbenden, complexiteit van het vraagstuk).
2. Welke 1 tot 3 strategische thema's (ST-codes) in deze deeltaak terugkomen en hoe de student hiermee in de praktijk handelt.
3. Het methodisch handelingsrepertoire dat de student moet hanteren om tot een professioneel resultaat te komen.`,
        },
      ];

    case 5:
      return [
        {
          id: "p5-1",
          titel: "Authentieke Prestaties op Eindniveau (NLQF 6) Formuleren",
          categorie: "Prestaties & Producten",
          beschrijving: "Formuleer 1 tot 3 meetbare prestaties op eindniveau per deeltaak, gericht op tastbare beroepsproducten.",
          doel: "Sluit aan bij Miller-niveau 'Shows How' of 'Does' voor de startbekwame bachelor.",
          promptText: `Als HBO Toetsexpert vraag ik je om de Prestaties op Eindniveau (NLQF 6) te formuleren voor '${opleiding}'.

RICHTLIJNEN VOOR PRESTATIES (Stap 5):
- Maximaal 1 tot 3 prestaties per deeltaak.
- Zelfstandig & zonder volgordelijkheid: Formuleer elke prestatie als een op zichzelf staand beroepsproduct of -resultaat. Neem in de prestaties géén stappen, fasen of onderlinge volgordelijkheid op (vermijd 'Stap 1:', 'Stap 2:', 'Fase 1:', 'Eerst...', 'Vervolgens...').
- Beschrijf een tastbaar beroepsproduct of authentieke beroepshandeling (bijv. 'Een gevalideerd adviesrapport inclusief risicoanalyse en implementatieplan').
- Miller-niveau: 'Shows How' (gesimuleerde/complexe beroepssituatie) of 'Does' (in de echte beroepspraktijk/stage/afstuderen).
- Voeg per prestatie 3 tot 5 scherpe beoordelingscriteria toe die 'voldoende' van 'onvoldoende' onderscheiden.

KERNDATA:\n${ktSamenvatting}
STRATEGISCHE THEMA'S OM TE TOETSEN:\n${stSamenvatting}

Lever per prestatie:
- Code (bijv. P1.1.1)
- Titel en omschrijving van het authentieke beroepsproduct (zonder stap-aanduiding of volgordelijkheid)
- Toetscriteria / rubric-aspecten
- Miller-niveau.`,
        },
        {
          id: "p5-2",
          titel: "Rubrics & Transparante Beoordelingscriteria Opstellen",
          categorie: "Beoordelingscriteria",
          beschrijving: "Werk gedetailleerde beoordelingscriteria uit met duidelijke descriptoren voor Voldoende en Goed.",
          doel: "Garandeer interbeoordelaarsbetrouwbaarheid en transparantie voor studenten.",
          promptText: `Ontwerp een transparant beoordelingskader (rubric) voor de eindprestaties van '${opleiding}'.

Geef voor 3 representatieve eindprestaties:
1. De prestatieomschrijving en het Miller-niveau (Shows How / Does).
2. 4 analytische beoordelingscriteria (bijv. Methodische verantwoording, Praktische toepasbaarheid, Stakeholderafstemming, Ethische reflectie).
3. Precieze gedrags- en kwaliteitsdescriptoren voor het niveau 'Onvoldoende', 'Voldoende' en 'Goed/Excellent' conform HBO NLQF 6.`,
        },
      ];

    case 6:
      return [
        {
          id: "p6-1",
          titel: "Curriculumarchitectuur Opzetten (60 EC per Jaar, Jaar 1 voorkeur 5 EC / max 10 EC)",
          categorie: "Programma-opbouw",
          beschrijving: `Verdeel de ${targetEC} EC over de leerjaren met cursussen van bij voorkeur 5 EC (beslist max. 10 EC) in Leerjaar 1 en 5 t/m 30 EC in hogere leerjaren.`,
          doel: "Voldoe aan de HBO-ontwerprichtlijnen (~1 deeltaak per 5 EC; Leerjaar 1 bij voorkeur 5 EC en maximaal 10 EC) en een evenwichtige leerlijn.",
          promptText: `Als HBO Curriculum Architect vraag ik je om het opleidingsprogramma (${targetEC} EC) voor '${opleiding}' te ontwerpen.

HARDE CURRICULUMEISEN (Stap 6):
- Totaal exact ${targetEC} EC, verdeeld over de leerjaren (norm 60 EC per voltijdjaar).
- Ontwerprichtlijn Leerjaar 1: maak in het eerste leerjaar de cursussen bij voorkeur 5 EC, maar beslist niet groter dan 10 EC (max. 10 EC).
- In hogere leerjaren hebben cursussen een omvang van 5, 10, 15, 20 of 30 EC.
- Koppelregel: ca. 1 deeltaak per 5 EC cursusomvang.
- Bij een voltijdse 240 EC bachelor bevat Jaar 3 een 30 EC interdisciplinaire cursus / semester.
- Evenwichtige toetssamestelling (mix van beroepsproducten, assessments en presentaties).

HUIDIGE CURSUSSEN (indien aanwezig):
${modulesSamenvatting}
KERNTAKEN & DEELTAKEN:
${ktSamenvatting}

Lever een compleet cursusschema met per cursus: Code, Titel, Jaar, Periode, EC, en gekoppelde deeltaken.`,
        },
        {
          id: "p6-2",
          titel: "Ontwerp van de 30 EC Interdisciplinaire Cursus in Jaar 3",
          categorie: "Interdisciplinariteit",
          beschrijving: "Werk de 30 EC interdisciplinaire cursus inhoudelijk en toetstechnisch uit.",
          doel: "Voldoe aan de specifieke HBO-eis voor multidisciplinair en maatschappelijk innoveren.",
          promptText: `Ontwerp de 30 EC Interdisciplinaire Cursus voor '${opleiding}'.

INSTRUCTIE:
1. Geef de cursus een krachtige titel en beschrijving die studenten uitdaagt over de grenzen van het eigen vakgebied heen te kijken.
2. Formuleer de multidisciplinaire vraagstukken waaraan gewerkt wordt (bijv. gekoppeld aan de strategische thema's: duurzaamheid, AI, maatschappelijke transitie).
3. Bepaal hoe de deeltaken van verschillende kerntaken hier samenkomen.
4. Beschrijf de toetsvorm (bijv. interdisciplinair innovatie-assessment of co-creatie portfolio op Miller-niveau 'Does').`,
        },
      ];

    case 7:
      return [
        {
          id: "p7-1",
          titel: "Constructive Alignment: Cursus BOKSA & Prestatie-indicatoren Ontwikkelen",
          categorie: "BOKSA & Prestatie-indicatoren",
          beschrijving: "Vertaal de keten van Landelijk Opleidingsprofiel, Strategische Thema's, Kerntaken, Deeltaken en Eindprestaties naar cursus-specifieke BOKSA en Prestatie-indicatoren.",
          doel: "Sluitende constructive alignment: elke cursus toetst circa 1 deeltaak met 1 tot 3 prestatie-indicatoren per gekoppelde eindprestatie en verankert BOKSA.",
          tips: [
            "BOKSA (Kennis, Vaardigheden, Houding) hoort pas in de cursus thuis, niet in de eerdere beroepsprofielstappen.",
            "Formuleer per gekoppelde prestatie minimaal 1 en maximaal 3 prestatie-indicatoren.",
            "Stem het niveau af op de fase: Jaar 1 (Zelcom Laag, Miller Knows/Knows How), Jaar 2-3 (Zelcom Midden, Miller Shows How), Jaar 4 (Zelcom Hoog, Miller Does).",
          ],
          promptText: `Als toonaangevend HBO Onderwijskundig Ontwerper vraag ik je om de Cursus-BOKSA en Prestatie-indicatoren (Stap 7) uit te werken voor een cursus binnen de opleiding '${opleiding}' (${domein}).

${integraleConstructiveAlignmentContext}

OPDRACHT VOOR STAP 7 (Cursus BOKSA & Prestatie-indicatoren):
Ontwerp voor een cursusmodule (bijv. 5 EC of 10 EC):
1. RELATIE MET DE CURRICULUMKETEN:
   - Toon aan hoe deze cursus direct voortbouwt op het Landelijk Opleidingsprofiel (NLQF 6) en de Strategische Thema's.
   - Benoem de gekoppelde Kerntaak (KT) en de specifieke Deeltaak (DT) die in deze cursus centraal staat (~1 deeltaak per 5 EC).
   - Neem de gekoppelde Prestaties op Eindniveau (EP) van die deeltaak als formeel ijkpunt.

2. CURSUS-BOKSA (Body of Knowledge, Skills & Attitude):
   - KENNIS (Body of Knowledge): Welke actuele theorieën, methoden, standaarden en wet- en regelgeving uit het brondocument bestudeert de student?
   - VAARDIGHEDEN (Skills): Welke operationele vaardigheden op het bijpassende Zelcom-niveau worden getraind?
   - HOUDING (Attitude): Welke ethische beroepshouding, kritische reflectie en maatschappelijke sensitiviteit staat centraal?

3. PRESTATIE-INDICATOREN (1 TOT 3 PER EINDPRESTATIE):
   - Formuleer voor elke gekoppelde eindprestatie minimaal 1 en maximaal 3 concrete, op zichzelf staande prestatie-indicatoren (PI's) op het Miller-niveau van deze cursus (Knows How / Shows How / Does).
   - Zonder stappen of volgordelijkheid: Prestatie-indicatoren zijn afzonderlijke kwaliteitsmaatstaven zonder onderlinge volgordelijkheid of opgenomen stappen (géén 'Stap 1:', 'Fase 1:', 'Eerst...' of 'Vervolgens...').
   - Vaste syntax: 'De student [Bloom handelingswerkwoord] [vakinhoud BOKSA] in [Zelcom context: Laag/Midden/Hoog] conform [kwaliteitsnorm].'
   - Voeg per prestatie-indicator een toetscriterium toe voor de beoordeling.`,
        },
        {
          id: "p7-2",
          titel: "Prestatie-indicatoren Toetsbaar Maken met Miller, Bloom & Rubrics",
          categorie: "Toetsmatrijs & Meetlat",
          beschrijving: "Operationaliseer prestatie-indicatoren naar toetsbare criteria op de Miller-piramide, gekoppeld aan de BOKSA en strategische thema's.",
          doel: "Valide toetscriteria en rubrics die 'voldoende' van 'onvoldoende' scherp onderscheiden.",
          promptText: `Help mij als HBO Toetsdeskundige om de Prestatie-indicatoren en toetscriteria voor een cursus binnen '${opleiding}' te verfijnen conform Constructive Alignment.

${integraleConstructiveAlignmentContext}

VRAAGSTUK:
1. Kies 2 tot 3 representatieve prestatie-indicatoren van de cursus.
2. Laat zien hoe deze indicatoren logisch afstammen van:
   - Het Landelijk Opleidingsprofiel & de Strategische Thema's (ST);
   - De desbetreffende Kerntaak en Deeltaak;
   - De Prestatie op Eindniveau.
3. Koppel aan elke prestatie-indicator:
   - Het juiste Miller-niveau (Knows, Knows How, Shows How, Does);
   - Een krachtig Bloom-actiewerkwoord;
   - De BOKSA-aansluiting (Kennis, Vaardigheid, Houding);
   - Een analytisch toetscriterium met descriptoren voor 'Onvoldoende', 'Voldoende' en 'Goed'.
4. Beschrijf hoe deze prestatie-indicator formatief wordt gevolgd en summatief wordt beoordeeld.`,
        },
        {
          id: "p7-3",
          titel: "Constructive Alignment Matrix: Profiel tot Cursus-BOKSA",
          categorie: "Integrale Alignment",
          beschrijving: "Breng de volledige keten van Landelijk Profiel -> Thema's -> Kerntaken -> Deeltaken -> Prestaties -> Prestatie-indicatoren -> BOKSA in kaart.",
          doel: "Transparante verantwoording voor accreditatie en toetsprogramma.",
          promptText: `Genereer een complete Constructive Alignment Matrix voor de hbo-opleiding '${opleiding}' (${domein}, NLQF 6).

${integraleConstructiveAlignmentContext}

OPDRACHT:
Stel een heldere matrix of tabel op met 5 kolommen die de keten aaneensluit:
1. Landelijk Opleidingsprofiel & Strategisch Thema (ST)
2. Kerntaak (KT) & Deeltaak (DT)
3. Eindprestatie op Bachelor Eindniveau (EP)
4. Cursus Prestatie-indicatoren (PI) op Miller-niveau
5. Cursus BOKSA (Kennis, Vaardigheden, Houding)`,
        },
      ];

    case 8:
      return [
        {
          id: "p8-1",
          titel: "Toetsplan & Toetsmatrijs Opstellen conform Landelijke Kaders",
          categorie: "Toetsdossier & Matrijs",
          beschrijving: "Stel een formeel Toetsplan en Toetsmatrijs op conform het landelijk Format Toetsplan/toetsdossier (versie 7 april 2026, Allard Strijker) en de 9 accreditatie-eisen van de Vereniging Hogescholen.",
          doel: "Volledige transparantie en verantwoording van toetsonderdelen, deeltaken, prestaties, prestatie-indicatoren en Miller-niveaus.",
          tips: [
            "Koppel aan elke prestatie-indicator een gewicht (%) en een Miller-niveau (Knows / Knows How / Shows How / Does).",
            "Motiveer waarom de gekozen toetsvorm past bij het Zelcom-niveau van de cursus.",
            "Zorg dat alle 9 VH-onderdelen een duidelijke opslaglocatie hebben (Digitale leeromgeving, Toetssysteem, Onderwijs administratiesysteem, Digitaal Archief).",
          ],
          promptText: `Als HBO Toetsdeskundige vraag ik je om het officiële Toetsplan en de Toetsmatrijs uit te werken voor een cursus binnen '${opleiding}' (${domein}).

${integraleConstructiveAlignmentContext}

OPDRACHT VOOR STAP 8 (Toetsplan & Toetsdossier):
1. ALGEMENE TOETSGEGEVENS (DIGITALE LEEROMGEVING & ONDERWIJS ADMINISTRATIESYSTEEM):
   - Opleidingsfase (Propedeuse / Hoofdfase 1 / Hoofdfase 2), EC, Toetsnaam, Toetscode en Toetsvorm.
   - Beroepsproduct en Zelcom-niveau met motivering.
2. TOETSONDERDELEN & DEELPRODUCTEN:
   - Splits het beroepsproduct op in 2 tot 3 logische deelproducten met weging (samen 100%).
   - Onderbouw de gekozen indeling en toetsvorm.
3. TOETSMATRIJS (TOETSSYSTEEM / DIGITAAL ARCHIEF):
   - Tabel met kolommen: Deeltaak, Prestatie, Prestatie-indicator, Weging (%), Miller (Knows / Knows How / Shows How / Does).
   - Verantwoording van de weging.`,
        },
        {
          id: "p8-2",
          titel: "Studentinstructie met AI-Richtlijn, Plagiaatcontrole & Herkansing",
          categorie: "Studentinstructie",
          beschrijving: "Formuleer een complete en transparante studentinstructie voor de Digitale leeromgeving conform het landelijk toetsmodel.",
          doel: "Heldere kaders voor studenten over het beroepsproduct, AI-gebruik (ChatGPT), deadlines, plagiaatcontrole en herkansingsregels.",
          promptText: `Stel een professionele Studentinstructie op voor de cursus binnen '${opleiding}'.

${integraleConstructiveAlignmentContext}

EISEN VOOR DE STUDENTINSTRUCTIE (DIGITALE LEEROMGEVING):
1. TOETSOPDRACHT & OPBOUW:
   - Beschrijf het beroepsproduct en de instructies per onderdeel (Onderdeel 1, Onderdeel 2, Onderdeel 3).
   - Vormgeving en omvang conform de formele rapportagerichtlijnen.
2. TOETSHUISREGELS & AI-BELEID:
   - Duidelijke richtlijn inzake het gebruik van artificiële intelligentie (ChatGPT): toegestaan voor brainstorm/structuur mits verantwoording en correcte bronvermelding (APA).
   - Plagiaatscan procedure via het Toetssysteem en melding bij examencommissie conform het toetsprotocol.
3. DEADLINE, BEOORDELING & HERKANSING:
   - Inleveren in de Digitale leeromgeving, deadline raadpleegbaar via het Onderwijs administratiesysteem, beoordelingstermijn binnen 15 werkdagen, inzageprocedure.
   - Herkansingsregeling: wat moet worden herkanst en hoe feedbackverwerking moet worden aangetoond (bijv. toelichtend A4 / kleurmarkering).`,
        },
        {
          id: "p8-3",
          titel: "4-Punts Beoordelingsrubric, Cesuurvoorstel & PDCA Evaluatie",
          categorie: "Beoordeling & Kwaliteitsborging",
          beschrijving: "Werk het beoordelingsformulier uit op een 4-puntsschaal (0, 1, 2, 3), inclusief kalibratieafspraken, cesuurberekening (5,5 grens) en PDCA-interventietabel.",
          doel: "Betrouwbare en valide beoordeling met sluitende PDCA-kwaliteitsborging in het Toetssysteem en Digitaal Archief.",
          promptText: `Ontwerp het Beoordelingsformulier, Cesuurvoorstel en de Toetsevaluatie conform de landelijke kwaliteitskaders voor '${opleiding}'.

${integraleConstructiveAlignmentContext}

ONDERDELEN:
1. BEOORDELINGSFORMULIER (TOETSSYSTEEM - 4-PUNTSSCHAAL 0, 1, 2, 3):
   - Werk per prestatie-indicator analytische descriptoren uit voor Niveau 0 (Onvoldoende), 1 (Beginnend), 2 (Voldoende / Norm) en 3 (Goed / Excellent).
   - Voeg beoordelaarsinstructies toe voor de kalibratiesessie tussen examinatoren.
2. CESUURVOORSTEL (TOETSSYSTEEM):
   - Bepaal het maximaal aantal punten en de cesuurgrens (standaard circa 55% = cijfer 5,5).
   - Geef de punten-naar-cijfer conversie.
3. TOETSEVALUATIE & PDCA (DIGITAAL ARCHIEF / TOETSSYSTEEM):
   - Plan & Do (afname evaluatie via Digitale leeromgeving), Check (resultaten en analyse van slaagpercentage), Act (interventietabel met wie, wanneer en akkoord CC).`,
        },
      ];

    case 9:
      return [
        {
          id: "p9-1",
          titel: "10-Weken Cursusboog Ontwerpen conform Volledige Alignment Keten",
          categorie: "Leerbogen & Weken",
          beschrijving: "Ontwerp een didactische weekplanning (10 weken per 5 EC) waarin alle onderwijsweken direct aansluiten op het Opleidingsprofiel, thema's, kerntaken, deeltaken, prestatie-indicatoren en BOKSA.",
          doel: "Wekelijkse leerboog met gedoseerde studiebelasting (140 SBU per 5 EC), contacttijd, zelfstudie en verplichte formatieve feedbackmomenten.",
          tips: [
            "Formatieve leeractiviteiten moeten deel uitmaken van elke bijeenkomst!",
            "Koppel per week expliciet de relevante prestatie-indicator(en) en specifieke lesdoelen.",
            "Bouw de weken logisch op: oriëntatie -> theorieverdieping -> beroepstoepassing -> formatieve check -> synthese/toets.",
          ],
          promptText: `Als HBO Didactisch Ontwerper vraag ik je om een 10-weken cursusprogramma (leergang van 5 EC / 140 studiebelastingsuren) uit te werken voor de opleiding '${opleiding}'.

${integraleConstructiveAlignmentContext}

ONTWERPEISEN VOOR HET CURSUSPROGRAMMA (Stap 9):
1. VERANKERING IN DE CURRICULUMKETEN:
   - Bouw de 10 weken op vanuit de gekoppelde kerntaak, deeltaak en de prestatie-indicatoren op Miller-niveau.
   - Laat de vakkennis, vaardigheden en beroepshouding uit de Cursus-BOKSA cyclisch terugkomen.
   - Integreer de relevante Strategische Thema's in de weekopdrachten.

2. FORMATIEVE FEEDBACK PER BIJEENKOMST:
   - ELKE bijeenkomst/week MOET minimaal één expliciete formatieve leeractiviteit of feedbackmoment bevatten.
   - Geef per week aan:
     * Weeknummer en thema
     * Contactonderwijs werkvorm en activerend didactisch principe
     * Zelfstudie en voorbereiding (uren + concrete taak)
     * Gekoppelde Prestatie-indicator(en)
     * Gekoppelde specifieke lesdoelen voor die week
     * De formatieve meetlat / feedforward methodiek
     * Oplevering / voortgangsproduct

Lever een compleet uitgewerkte tabel of overzicht voor alle 10 onderwijsweken.`,
        },
        {
          id: "p9-2",
          titel: "Formatieve Mijlpalen & Feedbacklussen in de Cursusboog Verankeren",
          categorie: "Formatief Handelen",
          beschrijving: "Ontwerp een doorlopende feedbackcultuur met formatieve checkpoints, peer-review en docentconsultatie gekoppeld aan de prestatie-indicatoren.",
          doel: "Voorkom toetsschok; studenten sturen hun eigen leerproces tijdig bij op basis van succescriteria.",
          promptText: `Ontwerp een plan voor Formatief Handelen binnen het 10-weken cursusprogramma van '${opleiding}'.

${integraleConstructiveAlignmentContext}

VRAAG:
1. Hoe richt je in week 1 t/m 10 een doorlopende cyclus van formatief toetsen in?
2. Zorg dat in ELKE week een formatief feedbackmoment plaatsvindt dat studenten inzicht geeft in hun voortgang t.o.v. de prestatie-indicatoren.
3. Specificeer per checkpoint de gehanteerde formatieve werkvorm, rollen en verwerking.`,
        },
      ];

    case 10:
      return [
        {
          id: "p10-1",
          titel: "Activerende 5-Fasen Lesplanning per Bijeenkomst met Verplichte Formatieve Leeractiviteit",
          categorie: "Lesdidactiek & Formatief Handelen",
          beschrijving: "Werk een wekelijkse bijeenkomst uit conform het 5-fasenmodel, waarbij elke bijeenkomst een verplichte formatieve leeractiviteit bevat, gekoppeld aan een prestatie-indicator en specifieke lesdoelen.",
          doel: "Sluitende constructive alignment in de klas: van landelijk opleidingsprofiel naar de actieve student en formatieve meetlat.",
          tips: [
            "HARDE EIS: Formatieve leeractiviteiten moeten deel uitmaken van elke bijeenkomst!",
            "HARDE EIS: Geef bij elke leeractiviteit aan om welke prestatie-indicator het gaat en of je er specifieke lesdoelen aan hebt gekoppeld.",
            "5 Fasen: 1. Activatie (15 min), 2. Instructie (30 min), 3. Verwerking (90 min), 4. Formatieve Toetsing & Synthese (25 min), 5. Transfer (15 min).",
          ],
          promptText: `Als ervaren HBO Didacticus en Onderwijskundige vraag ik je om een gedetailleerde lesbijeenkomst (180 minuten contacttijd) uit te werken volgens het Activerende 5-Fasen Didactische Model voor de opleiding '${opleiding}' (${domein}).

${integraleConstructiveAlignmentContext}

HARDE DIDACTISCHE VOORSCHRIFTEN (Stap 10):
1. FORMATIEVE LEERACTIVITEITEN MAKEN DEEL UIT VAN ELKE BIJEENKOMST:
   - De les MOET minimaal één expliciete formatieve leeractiviteit bevatten (met name in Fase 4 'Formatieve Toetsing & Synthese', maar desgewenst ook in Fase 2 of 3).
   - Beschrijf de formatieve aanpak (bijv. single-point rubric, peer-review, diagnostische peiling, succescriteria-check).

2. KOPPELING AAN PRESTATIE-INDICATOREN & SPECIFIEKE LESDOELEN:
   - Geef bij ELKE leeractiviteit expliciet aan om welke prestatie-indicator (PI-code en toetscriterium) het gaat.
   - Geef expliciet aan of er specifieke lesdoelen aan gekoppeld zijn ('Gekoppelde specifieke lesdoelen: Ja/Nee').
   - Formuleer per activiteit 1 tot 3 concrete operationele lesdoelen ('De student kan...').

3. DE 5 DIDACTISCHE FASEN:
   - Fase 1: Activatie & Contextualisering (15 min)
   - Fase 2: Doelgerichte Instructie & BOKSA Kennis (30 min)
   - Fase 3: Beroepsgerichte Verwerking & BOKSA Vaardigheid (90 min)
   - Fase 4: Formatieve Leeractiviteit & Synthese (25 min)
   - Fase 5: Transfer & Beroepshouding (15 min)

Kies een representatieve lesweek en werk alle 5 fasen compleet uit.`,
        },
        {
          id: "p10-2",
          titel: "Didactische Werkvormen & Differentiatiestrategieën voor HBO",
          categorie: "Werkvormen & Differentiatie",
          beschrijving: "Ontwerp een repertoire van activerende werkvormen die formatieve evaluatie integreren en afgestemd zijn op diverse leerstijlen.",
          doel: "Maximaal leerrendement, actieve studentbetrokkenheid en directe formatieve inzichten.",
          promptText: `Stel voor de opleiding '${opleiding}' een gids op met 5 activerende didactische werkvormen die rechtstreeks bijdragen aan formatief handelen.

${integraleConstructiveAlignmentContext}

VOORWAARDEN VOOR ELKE WERKVORM:
1. Naam van de werkvorm (bijv. Placemat, Think-Pair-Share, Jigsaw, Reviewcarrousel, Fishbowl).
2. Geschikte didactische fase (Fase 1 t/m 5).
3. Hoe deze werkvorm formatief inzicht geeft in de beheersing van de prestatie-indicator.
4. Hoe specifieke operationele lesdoelen hieraan worden verbonden.
5. Concrete instructie voor de docent en actierol voor de student.`,
        },
      ];

    case 11:
      return [
        {
          id: "p11-1",
          titel: "Integraal NVAO Zelfevaluatierapport & Standaarden-Onderbouwing (HBO)",
          categorie: "NVAO Accreditatie & Kwaliteitsborging",
          beschrijving: "Schrijf een overtuigende, bewijskrachtige onderbouwing voor de 4 NVAO-standaarden op basis van de 10 voorgaande stappen in het curriculum.",
          doel: "Een compleet zelfevaluatierapport gereed voor het visitatiepanel van de NVAO.",
          tips: [
            "Hanteer de 4 NVAO standaarden: 1. Beoogde eindkwalificaties, 2. Onderwijsleeromgeving, 3. Toetsing, 4. Gerealiseerde eindkwalificaties.",
            "Koppel elk oordeel aan concrete audittrails: LOP-kerntaken, strategische thema's, BOKSA en de toetsdossiers.",
            "Formuleer realistische good practices én ambitieuze ontwikkelpunten.",
          ],
          promptText: `Als NVAO Accreditatie-expert en HBO Onderwijskundige vraag ik je om de integrale verantwoording op te stellen voor de opleiding '${opleiding}' (${domein}) conform het NVAO Beoordelingskader HBO Opleidingen.

${integraleConstructiveAlignmentContext}

OPDRACHT VOOR DE NVAO ONDERBOUWING (Stap 11):
1. STANDAARD 1: BEOOGDE EINDKWALIFICATIES
   - Hoe sluiten de kerntaken en deeltaken aan op het Landelijk Opleidingsprofiel (NLQF ${profile?.nlqfNiveau || 6})?
   - Hoe zijn de Strategische Thema's (${themas.map((t) => t.code).join(", ") || "duurzaamheid en digitalisering"}) integraal verweven?
   - Hoe borgt de Beroepenveldcommissie (BVC) de arbeidsmarktrelevantie?

2. STANDAARD 2: ONDERWIJSLEEROMGEVING
   - Onderbouw de Constructive Alignment (Biggs): afstemming tussen leerdoelen, lesactiviteiten en toetsing.
   - Beargumenteer de studielastopbouw: ${targetEC} EC, circa 1 deeltaak per 5 EC, compacte cursussen in leerjaar 1 (bij voorkeur 5 EC, max. 10 EC) en 140 SBU per 5 EC in een 10-wekenboog.
   - Verklaar de niveaudifferentiatie conform het Zelcom-model en Miller's piramide.

3. STANDAARD 3: TOETSING
   - Hoe borgen de uniforme Toetsdossiers (toetsmatrijzen, rubrics, cesuur en PDCA) de validiteit en betrouwbaarheid?
   - Hoe functioneert de onafhankelijke Examencommissie (toezicht op toetsprogramma, steekproeven en BKE/SKE)?

4. STANDAARD 4: GEREALISEERDE EINDKWALIFICATIES
   - Hoe toont het afstudeertraject (authentiek beroepsproduct + CGI) aan dat alle studenten het HBO-bachelorniveau realiseren?
   - Welke indicatoren bewijzen het alumni- en werkveldsucces?

Genereer een gestructureerd zelfevaluatiehoofdstuk met concrete argumenten, bewijsstukken en een beargumenteerd eindoordeel ('Positief').`,
        },
        {
          id: "p11-2",
          titel: "Toetskwaliteit & Examencommissie Borgingsprotocol (Standaard 3)",
          categorie: "Toetsbeleid & Examencommissie",
          beschrijving: "Werk het formele toezichts- en borgingsprotocol van de Examencommissie uit, inclusief steekproefmethodiek, AI-beleid en BKE/SKE-borging.",
          doel: "Aantonen dat het toetssysteem voldoet aan de strengste accreditatie-eisen voor hoger beroepsonderwijs.",
          promptText: `Stel voor de opleiding '${opleiding}' het Borgingsprotocol van de Examencommissie op voor NVAO Standaard 3 (Toetsing).

${integraleConstructiveAlignmentContext}

WERK DE VOLGENDE ONDERDELEN UIT:
1. Toezicht op Toetsprogramma & Toetsdossiers (voorafgaande toetsing via vierogenprincipe).
2. Steekproefprotocol: jaarlijkse aselecte steekproef op modulaire toetsen en afstudeerdossiers.
3. Borging van examinatorenkwaliteit: beleid omtrent BKE (Basiskwalificatie Examinering) en SKE (Seniorkwalificatie Examinering).
4. Richtlijnen voor fraude, plagiaat en verantwoord gebruik van Generatieve AI.`,
        },
        {
          id: "p11-3",
          titel: "Afstudeerborging & Gerealiseerd Eindniveau (Standaard 4)",
          categorie: "Eindniveau & Afstuderen",
          beschrijving: "Onderbouw hoe het sluitstuk van de opleiding garandeert dat afgestudeerden startbekwaam zijn op NLQF 6 niveau.",
          doel: "Sluitend bewijs leveren voor Standaard 4 aan het visitatiepanel.",
          promptText: `Beargumenteer voor het NVAO visitatiepanel hoe de opleiding '${opleiding}' aantoont dat studenten bij afstuderen daadwerkelijk de beoogde eindkwalificaties hebben gerealiseerd (Standaard 4).

${integraleConstructiveAlignmentContext}

FOCUSPUNTEN:
1. De opzet van het afstudeerwerk als integraal meesterproef/beroepsproduct.
2. De rol van het Criterion Referenced Interview (CGI) ter toetsing van diepgang en verantwoording.
3. De inzet van een onafhankelijke tweede beoordelaar en externe gecommitteerden.
4. Arbeidsmarktgegevens en feedback van werkgevers uit de BVC.`,
        },
      ];

    default:
      return [];
  }
}
