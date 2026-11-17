import { HbsToetsdossier, ModuleDetail, CurriculumDossier } from "../types";
import { getOrGenerateToetsdossier } from "./toetsdossierGenerator";

/**
 * Formatteert lokale datum als YYYY-MM-DD (bijv. 2026-11-14).
 */
export function formatExportDateStamp(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Schoont een bestandsnaamdeel op met behoud van leesbare spaties en tekens.
 */
export function sanitizeReadableFilenamePart(raw: string, maxLength: number = 90): string {
  return (raw || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength)
    .trim();
}

/**
 * Bouwt een duidelijke CRPLNNR-bestandsnaam met datum, bijv.:
 * "CRPLNNR 2026-11-14 Toetsdossier C1 Orientatie en beroepsbeeld.doc"
 */
export function buildCrplnnrFilename(
  onderdeel: string,
  suffix: string,
  ext: "doc" | "docx" | "json" | "html" = "doc",
  date: Date = new Date()
): string {
  const stamp = formatExportDateStamp(date);
  const parts = [
    "CRPLNNR",
    stamp,
    sanitizeReadableFilenamePart(onderdeel, 50),
    sanitizeReadableFilenamePart(suffix, 95),
  ].filter(Boolean);
  return `${parts.join(" ")}.${ext}`;
}

function escapeHtml(value: unknown): string {
  const str = String(value ?? "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function multilineHtml(value: unknown, emptyFallback: string = "-"): string {
  const raw = String(value ?? "").trim();
  if (!raw) return escapeHtml(emptyFallback);
  return escapeHtml(raw).replace(/\r?\n/g, "<br/>");
}

/**
 * Genereert een formele, leesbare bestandsnaam voor een toetsdossier-bestand,
 * bijv. "CRPLNNR 2026-11-14 Toetsdossier C1 Orientatie en beroepsbeeld.doc".
 */
export function getToetsdossierFileName(
  module: ModuleDetail,
  ext: "docx" | "doc" | "json" | "html"
): string {
  const code = (module.code || "Cursus").trim();
  const titel = (module.titel || "Toetsdossier").trim();
  return buildCrplnnrFilename("Toetsdossier", `${code} ${titel}`, ext);
}

/**
 * Genereert de bestandsnaam voor de gebundelde toetsdossiers van alle cursussen.
 */
export function getAllToetsdossiersFileName(
  dossier: CurriculumDossier,
  ext: "docx" | "doc" | "json" | "html" = "doc"
): string {
  const opleiding =
    dossier.beroepsprofiel?.opleiding || dossier.beroepsprofiel?.titel || "HBO Opleiding";
  return buildCrplnnrFilename("Toetsdossiers Alle Cursussen", opleiding, ext);
}

/**
 * Downloadt een Blob als bestand in de browser.
 */
function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 300);
}

/**
 * Exporteert het Toetsdossier als een gestructureerd JSON-bestand conform de accreditatie-eisen.
 */
export function exportToetsdossierAsJson(
  toetsdossier: HbsToetsdossier,
  module: ModuleDetail,
  opleidingNaam?: string
): void {
  const exportPayload = {
    metadata: {
      documentType: "Toetsdossier & Toetsplan",
      formatVersie: toetsdossier.versieDatum || "7 April 2026",
      auteur: toetsdossier.auteur || "Allard Strijker",
      exportDatum: new Date().toISOString(),
      opleiding: opleidingNaam || toetsdossier.algemeneGegevens?.opleiding,
      accreditatieKader: "Vereniging Hogescholen 9 Accreditatie-onderdelen",
      cursus: {
        id: module.id,
        code: module.code,
        titel: module.titel,
        ec: module.ec,
        leerjaar: module.leerjaar,
        periode: module.periode,
      },
    },
    toetsdossier,
  };

  const jsonString = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
  triggerDownload(blob, getToetsdossierFileName(module, "json"));
}

/**
 * Exporteert ALLE toetsdossiers van het curriculum in één gecombineerd JSON-bestand.
 */
export function exportAllToetsdossiersAsJson(
  allModules: (ModuleDetail & { leerjaar: number })[],
  dossier: CurriculumDossier
): void {
  const exportPayload = {
    metadata: {
      documentType: "Integraal Curriculum Toetsdossier & Toetsplannen",
      formatVersie: "7 April 2026",
      auteur: "Allard Strijker",
      exportDatum: new Date().toISOString(),
      opleiding: dossier.beroepsprofiel?.opleiding || "HBO Opleiding",
      domein: dossier.beroepsprofiel?.domein,
      totaalAantalCursussen: allModules.length,
      accreditatieKader: "Vereniging Hogescholen",
    },
    cursussen: allModules.map((m) => ({
      cursusId: m.id,
      code: m.code,
      titel: m.titel,
      ec: m.ec,
      leerjaar: m.leerjaar,
      toetsdossier: m.toetsdossier || getOrGenerateToetsdossier(m, dossier),
    })),
  };

  const jsonString = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
  triggerDownload(blob, getAllToetsdossiersFileName(dossier, "json"));
}

/**
 * Genereert semantische HTML-inhoud voor een toetsdossier met ALLE gegevens integraal opgenomen.
 */
export function generateToetsdossierHtml(
  toetsdossier: HbsToetsdossier,
  module: ModuleDetail,
  opleidingNaam?: string
): string {
  const alg = toetsdossier.algemeneGegevens;
  const tv = toetsdossier.toetsvormOmschrijving;
  const st = toetsdossier.studentinstructie;
  const tm = toetsdossier.toetsmatrijs;
  const bf = toetsdossier.beoordelingsformulier;
  const cs = toetsdossier.cesuurvoorstel;
  const tos = toetsdossier.tosDossier;

  return `
    <div class="document-container">
      <!-- HEADER / VOORBLAD -->
      <div class="header-card">
        <div class="kader-label">Hoger Beroepsonderwijs • Toetsbeleid &amp; Kwaliteitsborging</div>
        <h1 class="main-title">${escapeHtml(toetsdossier.documentTitel || "Format Toetsplan / Toetsdossier")}</h1>
        <div class="meta-line">
          <strong>${escapeHtml(toetsdossier.versieDatum || "Versie 7 April 2026")}</strong> •
          ${escapeHtml(toetsdossier.versieNummer || "Versie 0.1")} •
          Auteur: ${escapeHtml(toetsdossier.auteur || "Allard Strijker")} (Vaststelling: ${escapeHtml(toetsdossier.datumVaststelling || "16-06-2026")})
        </div>
        <div class="course-badge">
          Cursus: <strong>${escapeHtml(module.code)} – ${escapeHtml(module.titel)}</strong> (${module.ec || 5} EC • Leerjaar ${module.leerjaar || 1}${module.periode ? ` • ${escapeHtml(module.periode)}` : ""}${module.institutioneleCode ? ` • Inst. code: ${escapeHtml(module.institutioneleCode)}` : ""})
        </div>
        <div class="copyright-notice">
          ${escapeHtml(toetsdossier.copyright || "Alle rechten voorbehouden. Niets uit deze uitgave mag worden verveelvoudigd zonder voorafgaande schriftelijke toestemming.")}
        </div>
      </div>

      <!-- INLEIDING & SYSTEEMMATRIX -->
      <div class="section-block">
        <h2>Inleiding &amp; Doelgroepen Toetsdossier</h2>
        <p class="intro-p">${multilineHtml(toetsdossier.inleidingTekst, "Integraal toetsplan en toetsdossier conform het accreditatiekader van de Vereniging Hogescholen.")}</p>

        <h3>Systeemtypen, Doelgroepen en Opslaglocaties</h3>
        <table class="styled-table">
          <thead>
            <tr>
              <th style="width: 35%;">Type Systeem</th>
              <th>Doelgroep</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Onderwijs administratiesysteem</strong></td>
              <td>Kwaliteitszorg, toetscommissie, opleidingsmanager, examencommissie, docenten</td>
            </tr>
            <tr>
              <td><strong>Digitale leeromgeving</strong></td>
              <td>Kwaliteitszorg, toetscommissie, opleidingsmanager, examencommissie, docenten, studenten</td>
            </tr>
            <tr>
              <td><strong>Digitaal Archief</strong></td>
              <td>Kwaliteitszorg, toetscommissie, opleidingsmanager, examencommissie, docenten</td>
            </tr>
            <tr>
              <td><strong>Toetssysteem</strong></td>
              <td>Kwaliteitszorg, toetscommissie, opleidingsmanager, examencommissie, docenten</td>
            </tr>
          </tbody>
        </table>

        <h3>Vereniging Hogescholen: 9 Accreditatie-onderdelen</h3>
        <table class="styled-table">
          <thead>
            <tr>
              <th>Onderdeel</th>
              <th>Type Systeem / Opslaglocatie</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Onderwerp, achtergrond en leerdoelen (Prestatie-indicatoren)</td><td>Digitale leeromgeving / Onderwijs administratiesysteem</td></tr>
            <tr><td>Toetsvorm-/opdrachtomschrijving</td><td>Digitale leeromgeving / Onderwijs administratiesysteem</td></tr>
            <tr><td>Studentinstructie</td><td>Digitale leeromgeving</td></tr>
            <tr><td>Toetsmatrijs</td><td>Toetssysteem</td></tr>
            <tr><td>Beoordelingsformulier &amp; Rubric</td><td>Toetssysteem</td></tr>
            <tr><td>Cesuurvoorstel</td><td>Toetssysteem</td></tr>
            <tr><td>Resultaten (Kerntaken, deeltaken, prestaties)</td><td>Toetssysteem</td></tr>
            <tr><td>Toetsitem-/taak analyse</td><td>Digitaal Archief</td></tr>
            <tr><td>Toetsevaluatie en verbetervoorstellen (PDCA)</td><td>Digitaal Archief</td></tr>
          </tbody>
        </table>
      </div>

      <!-- 1. ALGEMENE GEGEVENS -->
      <div class="section-block page-break-before">
        <h2>1. Algemene Gegevens (Digitale leeromgeving &amp; Onderwijs administratiesysteem)</h2>
        <table class="styled-table">
          <tbody>
            <tr><td style="width: 30%;"><strong>Opleiding:</strong></td><td>${escapeHtml(alg?.opleiding || opleidingNaam || "")}</td></tr>
            <tr><td><strong>Opleidingsfase:</strong></td><td>${escapeHtml(alg?.opleidingsfase || "")}</td></tr>
            <tr><td><strong>Onderwijseenheid:</strong></td><td>${escapeHtml(alg?.onderwijseenheid || "")}</td></tr>
            <tr><td><strong>Coördinator:</strong></td><td>${escapeHtml(alg?.coordinator || "")}</td></tr>
            <tr><td><strong>EC onderwijseenheid &amp; Toets:</strong></td><td>Onderwijseenheid: ${alg?.ecOnderwijseenheid ?? module.ec ?? 5} EC • Toets: ${alg?.ecToets ?? alg?.ecOnderwijseenheid ?? module.ec ?? 5} EC</td></tr>
            <tr><td><strong>Toetsnaam &amp; Code:</strong></td><td>${escapeHtml(alg?.toetsnaam || "")} (${escapeHtml(alg?.toetscode || "")})</td></tr>
            <tr><td><strong>Toetsvorm &amp; Groepsindeling:</strong></td><td>${escapeHtml(alg?.toetsvorm || "")} (${escapeHtml(alg?.individueelOfGroep || "Individuele toets")}${alg?.groepsgrootte ? ` • Groepsgrootte: ${alg.groepsgrootte} studenten` : ""})</td></tr>
            <tr><td><strong>Beroepsproduct:</strong></td><td><strong>${escapeHtml(alg?.beroepsproduct || "")}</strong></td></tr>
            <tr><td><strong>ZelCom-niveau:</strong></td><td>${escapeHtml(alg?.zelcomNiveau || "Midden")}</td></tr>
            <tr><td><strong>Miller-niveau:</strong></td><td>${escapeHtml(alg?.millerNiveau || "Shows How")}</td></tr>
            <tr><td><strong>Cursusnaam (Digitale leeromgeving):</strong></td><td>${escapeHtml(alg?.cursusnaamDlo || alg?.cursusnaamBrightspace || "")}</td></tr>
            <tr><td><strong>Cursusomschrijving:</strong></td><td>${multilineHtml(alg?.cursusomschrijvingDlo || alg?.cursusomschrijvingBrightspace || "")}</td></tr>
            <tr><td><strong>Prestatie-indicatoren:</strong></td><td>${multilineHtml(alg?.prestatieindicatorenTekst || "")}</td></tr>
          </tbody>
        </table>
      </div>

      <!-- 2. TOETSVORM & OPDRACHTOMSCHRIJVING -->
      <div class="section-block">
        <h2>2. Toetsvorm- en Opdrachtomschrijving (Digitale leeromgeving &amp; Onderwijs administratiesysteem)</h2>
        ${
          tv?.korteBeschrijvingToets
            ? `<div class="callout-box"><p><strong>Korte beschrijving toets:</strong> ${multilineHtml(tv.korteBeschrijvingToets)}</p></div>`
            : ""
        }
        <h3>Toetsonderdelen &amp; Deelproducten</h3>
        <table class="styled-table">
          <thead>
            <tr>
              <th>Deelproduct</th>
              <th style="width: 20%;">Weging</th>
              <th>Omschrijving</th>
            </tr>
          </thead>
          <tbody>
            ${(tv?.onderdelen || [])
              .map(
                (ond) => `
              <tr>
                <td><strong>${escapeHtml(ond.titel)}</strong></td>
                <td><strong>${ond.wegingPercentage}%</strong></td>
                <td>${multilineHtml(ond.omschrijving)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
        <div class="callout-box">
          <p><strong>Onderbouwing voor indeling:</strong> ${multilineHtml(tv?.indelingOnderbouwing || "")}</p>
          <p><strong>Onderbouwing voor toetsvorm:</strong> ${multilineHtml(tv?.toetsvormOnderbouwing || "")}</p>
        </div>
      </div>

      <!-- 3. STUDENTINSTRUCTIE -->
      <div class="section-block page-break-before">
        <h2>3. Studentinstructie (Digitale leeromgeving)</h2>
        <div class="callout-box">
          <p><strong>Toetsopdracht:</strong> ${multilineHtml(st?.toetsopdrachtOmschrijving || "")}</p>
          <p><strong>Werkvorm:</strong> ${escapeHtml(st?.werkvorm || "individueel")}${st?.groepsgrootte ? ` (groepsgrootte: ${st.groepsgrootte})` : ""}</p>
          ${st?.beroepsproductTitel ? `<p><strong>Beroepsproduct (${escapeHtml(st.beroepsproductTitel)}):</strong> ${multilineHtml(st.beroepsproductOmschrijving || "")}</p>` : ""}
        </div>

        <h3>Instructies per onderdeel</h3>
        ${(st?.onderdelen || [])
          .map(
            (o) => `
          <div class="instruction-item">
            <h4>${escapeHtml(o.titel)} ${o.aanpakOptie ? `<span style="font-weight:normal;color:#64748b;">(${escapeHtml(o.aanpakOptie)})</span>` : ""}</h4>
            <p>${multilineHtml(o.instructie)}</p>
          </div>
        `
          )
          .join("")}

        <table class="styled-table">
          <tbody>
            <tr><td style="width: 30%;"><strong>Vormgeving &amp; Omvang:</strong></td><td>${multilineHtml(st?.vormgevingRichtlijnen || "")}</td></tr>
            <tr><td><strong>OER &amp; Toetshuisregels:</strong></td><td>${multilineHtml(st?.oerEnHuisregelsInfo || "")}</td></tr>
            <tr><td><strong>Gebruik van AI (ChatGPT e.a.):</strong></td><td><strong>AI toegestaan:</strong> ${st?.aiToegestaan ? "Ja (onder voorwaarden)" : "Nee"}<br/>${multilineHtml(st?.aiRichtlijnTekst || "")}</td></tr>
            <tr><td><strong>Deadline &amp; Planning:</strong></td><td><strong>Deadline week:</strong> ${escapeHtml(st?.deadlineWeek || "-")}${st?.deadlineWeekBison ? ` (Osiris/BISON: ${escapeHtml(st.deadlineWeekBison)})` : ""}<br/>${multilineHtml(st?.deadlineToelichting || "")}</td></tr>
            <tr><td><strong>Inleverwijze &amp; Video:</strong></td><td>${multilineHtml(st?.inleverwijze || "")}${st?.heeftVideoInlevering ? `<br/><strong>Video-inlevering vereist:</strong> Ja${st.videoInstructieUrl ? ` (${escapeHtml(st.videoInstructieUrl)})` : ""}` : ""}</td></tr>
            <tr><td><strong>Plagiaatcontrole:</strong></td><td>${multilineHtml(st?.plagiaatscanInfo || "")}</td></tr>
            <tr><td><strong>Beoordeling, Inzage &amp; Contact:</strong></td><td>Binnen ${st?.beoordelingsTermijnDagen || 15} werkdagen. ${multilineHtml(st?.toetsinzageProcedure || "")}${st?.vragenContactpersoon ? `<br/><strong>Contactpersoon voor vragen:</strong> ${escapeHtml(st.vragenContactpersoon)}` : ""}</td></tr>
            <tr><td><strong>Herkansingsprocedure &amp; Houdbaarheid:</strong></td><td>${multilineHtml(st?.herkansingsProcedure || "")}${st?.herkansingGroepsuitzondering ? `<br/><strong>Uitzondering groepswerk:</strong> ${multilineHtml(st.herkansingGroepsuitzondering)}` : ""}${st?.houdbaarheidstermijn ? `<br/><strong>Houdbaarheidstermijn:</strong> ${escapeHtml(st.houdbaarheidstermijn)}` : ""}</td></tr>
          </tbody>
        </table>
      </div>

      <!-- 4. TOETSMATRIJS -->
      <div class="section-block page-break-before">
        <h2>4. Toetsmatrijs (Toetssysteem)</h2>
        <table class="styled-table">
          <thead>
            <tr>
              <th style="width: 25%;">Deeltaak &amp; Prestatie</th>
              <th style="width: 35%;">Prestatie-indicator</th>
              <th style="width: 10%; text-align: center;">Weging</th>
              <th style="width: 7%; text-align: center;">Knows</th>
              <th style="width: 8%; text-align: center;">Knows How</th>
              <th style="width: 8%; text-align: center;">Shows How</th>
              <th style="width: 7%; text-align: center;">Does</th>
            </tr>
          </thead>
          <tbody>
            ${(tm?.rijen || [])
              .map(
                (row) => `
              <tr>
                <td><strong>${escapeHtml(row.deeltaakCode)}</strong> ${escapeHtml(row.deeltaakTitel)}<br/><small><em>${escapeHtml(row.prestatieCode)}: ${escapeHtml(row.prestatieTitel)}</em></small></td>
                <td><strong>[${escapeHtml(row.indicatorCode)}]</strong> ${multilineHtml(row.indicatorOmschrijving)}</td>
                <td style="text-align: center;"><strong>${row.wegingPercentage}%</strong></td>
                <td style="text-align: center;">${row.millerNiveau === "Knows" ? "✓" : "-"}</td>
                <td style="text-align: center;">${row.millerNiveau === "Knows How" ? "✓" : "-"}</td>
                <td style="text-align: center;">${row.millerNiveau === "Shows How" ? "✓" : "-"}</td>
                <td style="text-align: center;">${row.millerNiveau === "Does" ? "✓" : "-"}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
        <div class="callout-box">
          <p><strong>Toelichting weging:</strong> ${multilineHtml(tm?.toelichtingWeging || "")}</p>
        </div>
      </div>

      <!-- 5. BEOORDELINGSFORMULIER & RUBRICS -->
      <div class="section-block page-break-before">
        <h2>5. Beoordelingsformulier &amp; Rubric (Toetssysteem)</h2>
        <p><strong>Cursus:</strong> ${escapeHtml(bf?.cursusnaam || "")} • <strong>Toetsvorm:</strong> ${escapeHtml(bf?.toetsvorm || "")}</p>

        ${(bf?.indicatoren || [])
          .map(
            (bi) => `
          <div class="rubric-block">
            <div class="rubric-header">
              <strong>${escapeHtml(bi.code)} – ${escapeHtml(bi.titel)}</strong> (Weging: ${bi.wegingPercentage}%)
            </div>
            <table class="styled-table" style="margin-top: 4pt;">
              <thead>
                <tr>
                  <th style="width: 25%;">Niveau 0 (Onvoldoende)</th>
                  <th style="width: 25%;">Niveau 1 (Beginnend)</th>
                  <th style="width: 25%;">Niveau 2 (Voldoende / Norm)</th>
                  <th style="width: 25%;">Niveau 3 (Goed / Excellent)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>${multilineHtml(bi.niveaus?.niveau0 || "")}</td>
                  <td>${multilineHtml(bi.niveaus?.niveau1 || "")}</td>
                  <td>${multilineHtml(bi.niveaus?.niveau2 || "")}</td>
                  <td>${multilineHtml(bi.niveaus?.niveau3 || "")}</td>
                </tr>
              </tbody>
            </table>
            <div class="rubric-instructie">
              <strong>Beoordelaarsinstructie (Kalibratie):</strong> ${multilineHtml(bi.beoordelaarsinstructie || "")}
            </div>
          </div>
        `
          )
          .join("")}

        <div class="callout-box" style="margin-top: 8pt;">
          <p><strong>Algemene toelichting:</strong> ${multilineHtml(bf?.algemeneToelichting || "")}</p>
        </div>
      </div>

      <!-- 6. CESUURVOORSTEL -->
      <div class="section-block page-break-before">
        <h2>6. Cesuurvoorstel (Toetssysteem)</h2>
        <table class="styled-table" style="max-width: 600px;">
          <tbody>
            <tr><td><strong>Maximaal aantal punten:</strong></td><td>${cs?.maxPunten || 12} punten</td></tr>
            <tr><td><strong>Cesuurpercentage:</strong></td><td>${cs?.cesuurPercentage || 55}%</td></tr>
            <tr><td><strong>Voldoende grens (Cijfer 5,5):</strong></td><td><strong>${cs?.voldoendePunten || 7} punten</strong></td></tr>
          </tbody>
        </table>
        <p><em>${multilineHtml(cs?.toelichting || "")}</em></p>

        <h3>Cesuurtabel (Punten-naar-cijfer conversie)</h3>
        <table class="styled-table" style="max-width: 500px;">
          <thead>
            <tr>
              <th>Punten</th>
              <th>Cijfer</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${(cs?.tabel || [])
              .map(
                (r) => `
              <tr style="${r.isCesuur ? "background-color: #ecfdf5; font-weight: bold;" : ""}">
                <td>${r.punten} pt</td>
                <td><strong>${escapeHtml(r.cijfer)}</strong></td>
                <td>${r.isCesuur ? "★ Cesuurgrens (5,5)" : parseFloat(r.cijfer.replace(",", ".")) >= 5.5 ? "Voldoende" : "Onvoldoende"}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <!-- 7. TOETSDOSSIER & EVALUATIE (DIGITAAL ARCHIEF) -->
      <div class="section-block page-break-before">
        <h2>7. Toetsdossier &amp; Toetsevaluatie (Digitaal Archief / PDCA-cyclus)</h2>
        <div class="callout-box">
          <p><strong>Toetsitem- en taakanalyse:</strong> ${multilineHtml(tos?.toetsitemTaakAnalyse || "")}</p>
        </div>

        <div class="callout-box" style="margin-top: 6pt;">
          <p><strong>Plan &amp; Do (Toetsafname):</strong> ${multilineHtml(tos?.evaluatieAfnamePlanDo || "")}</p>
          <p><strong>Check (Resultaten):</strong> Slaagpercentage: <strong>${tos?.checkResultaten?.slaagpercentage ?? 82}%</strong> • Gemiddeld cijfer: <strong>${tos?.checkResultaten?.gemiddeldCijfer ?? 6.8}</strong>${tos?.checkResultaten?.aantalDeelnemers !== undefined ? ` • Deelnemers: <strong>${tos.checkResultaten.aantalDeelnemers}</strong>` : ""}</p>
          <p><em>${multilineHtml(tos?.checkResultaten?.opvallendeUitkomsten || "")}</em></p>
        </div>

        <h3>Act: Verbetervoorstellen &amp; Interventies (PDCA)</h3>
        <table class="styled-table">
          <thead>
            <tr>
              <th>Interventie / Aanpassing</th>
              <th style="width: 18%;">Wie</th>
              <th style="width: 14%;">Wanneer</th>
              <th style="width: 14%;">Akkoord CC</th>
              <th style="width: 14%;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${(tos?.actInterventies || [])
              .map(
                (act) => `
              <tr>
                <td>
                  <strong>${escapeHtml(act.welke)}</strong>
                  ${act.resultaat ? `<br/><small>Doel/Resultaat: ${escapeHtml(act.resultaat)}</small>` : ""}
                  ${act.vervolg ? `<br/><small>Vervolg: ${escapeHtml(act.vervolg)}</small>` : ""}
                </td>
                <td>${escapeHtml(act.wie)}</td>
                <td>${escapeHtml(act.wanneer)}</td>
                <td>${act.akkoordCC ? "✓ Akkoord" : "In beraad"}</td>
                <td>${escapeHtml(act.status || "-")}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/**
 * Exporteert het Toetsdossier als een Microsoft Word (.doc) document.
 */
export function exportToetsdossierAsDocx(
  toetsdossier: HbsToetsdossier,
  module: ModuleDetail,
  opleidingNaam?: string
): void {
  const innerHtml = generateToetsdossierHtml(toetsdossier, module, opleidingNaam);

  const wordDocumentHtml = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office'
          xmlns:w='urn:schemas-microsoft-com:office:word'
          xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset='utf-8'>
      <title>${escapeHtml(toetsdossier.documentTitel || `Toetsdossier ${module.code}`)}</title>
      <!--[if gte mso 9]>
      <xml>
        <w:WordDocument>
          <w:View>Print</w:View>
          <w:Zoom>100</w:Zoom>
          <w:DoNotOptimizeForBrowser/>
        </w:WordDocument>
      </xml>
      <![endif]-->
      <style>
        @page {
          size: 21.0cm 29.7cm; /* A4 */
          margin: 2.5cm 2.0cm 2.5cm 2.0cm;
          mso-page-orientation: portrait;
        }
        body {
          font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
          font-size: 11pt;
          line-height: 1.4;
          color: #1e293b;
        }
        .header-card {
          border-bottom: 2pt solid #059669;
          padding-bottom: 12pt;
          margin-bottom: 18pt;
        }
        .kader-label {
          font-size: 9pt;
          font-weight: bold;
          color: #059669;
          text-transform: uppercase;
          letter-spacing: 1pt;
        }
        .main-title {
          font-size: 20pt;
          font-weight: bold;
          color: #0f172a;
          margin: 4pt 0;
        }
        .meta-line {
          font-size: 10pt;
          color: #64748b;
          margin-bottom: 6pt;
        }
        .course-badge {
          background-color: #f1f5f9;
          border: 1pt solid #cbd5e1;
          padding: 4pt 8pt;
          font-size: 10pt;
          margin: 6pt 0;
          display: inline-block;
        }
        .copyright-notice {
          font-size: 8pt;
          color: #94a3b8;
          font-style: italic;
          margin-top: 6pt;
        }
        h2 {
          font-size: 14pt;
          color: #065f46;
          border-bottom: 1pt solid #cbd5e1;
          padding-bottom: 3pt;
          margin-top: 18pt;
          margin-bottom: 8pt;
        }
        h3 {
          font-size: 12pt;
          color: #1e293b;
          margin-top: 12pt;
          margin-bottom: 6pt;
        }
        h4 {
          font-size: 11pt;
          color: #334155;
          margin: 4pt 0;
        }
        p {
          margin: 4pt 0 8pt 0;
        }
        .styled-table {
          width: 100%;
          border-collapse: collapse;
          margin: 8pt 0 12pt 0;
          font-size: 9.5pt;
        }
        .styled-table th {
          background-color: #f8fafc;
          border: 1pt solid #cbd5e1;
          padding: 6pt 8pt;
          font-weight: bold;
          text-align: left;
          color: #0f172a;
        }
        .styled-table td {
          border: 1pt solid #cbd5e1;
          padding: 5pt 8pt;
          vertical-align: top;
        }
        .callout-box {
          background-color: #f8fafc;
          border-left: 3pt solid #059669;
          padding: 8pt 10pt;
          margin: 8pt 0;
          font-size: 9.5pt;
        }
        .instruction-item {
          border: 1pt solid #e2e8f0;
          background-color: #fafafa;
          padding: 6pt 9pt;
          margin: 6pt 0;
        }
        .rubric-block {
          border: 1pt solid #cbd5e1;
          margin: 8pt 0;
          padding: 6pt 8pt;
          background-color: #ffffff;
        }
        .rubric-header {
          font-size: 10.5pt;
          font-weight: bold;
          color: #0f172a;
          margin-bottom: 4pt;
        }
        .rubric-instructie {
          font-size: 9pt;
          color: #475569;
          font-style: italic;
          margin-top: 4pt;
        }
        .page-break-before {
          page-break-before: always;
          mso-break-type: page-break;
        }
      </style>
    </head>
    <body>
      ${innerHtml}
    </body>
    </html>
  `;

  const blob = new Blob(["\ufeff", wordDocumentHtml], {
    type: "application/msword;charset=utf-8",
  });
  triggerDownload(blob, getToetsdossierFileName(module, "doc"));
}

/**
 * Exporteert ALLE toetsdossiers van het curriculum in één gecombineerd Microsoft Word document.
 */
export function exportAllToetsdossiersAsDocx(
  allModules: (ModuleDetail & { leerjaar: number })[],
  dossier: CurriculumDossier
): void {
  const opleidingNaam = dossier.beroepsprofiel?.opleiding || "HBO Opleiding";

  const coursesHtml = allModules
    .map((m, idx) => {
      const td = m.toetsdossier || getOrGenerateToetsdossier(m, dossier);
      return `
        <div class="${idx > 0 ? "page-break-before" : ""}">
          ${generateToetsdossierHtml(td, m, opleidingNaam)}
        </div>
      `;
    })
    .join("");

  const combinedHtml = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office'
          xmlns:w='urn:schemas-microsoft-com:office:word'
          xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset='utf-8'>
      <title>Integraal Toetsdossier ${escapeHtml(opleidingNaam)}</title>
      <!--[if gte mso 9]>
      <xml>
        <w:WordDocument>
          <w:View>Print</w:View>
          <w:Zoom>100</w:Zoom>
          <w:DoNotOptimizeForBrowser/>
        </w:WordDocument>
      </xml>
      <![endif]-->
      <style>
        @page { size: 21.0cm 29.7cm; margin: 2.5cm 2.0cm 2.5cm 2.0cm; mso-page-orientation: portrait; }
        body { font-family: 'Calibri', 'Segoe UI', Arial, sans-serif; font-size: 11pt; line-height: 1.4; color: #1e293b; }
        .header-card { border-bottom: 2pt solid #059669; padding-bottom: 12pt; margin-bottom: 18pt; }
        .kader-label { font-size: 9pt; font-weight: bold; color: #059669; text-transform: uppercase; letter-spacing: 1pt; }
        .main-title { font-size: 20pt; font-weight: bold; color: #0f172a; margin: 4pt 0; }
        .meta-line { font-size: 10pt; color: #64748b; margin-bottom: 6pt; }
        .course-badge { background-color: #f1f5f9; border: 1pt solid #cbd5e1; padding: 4pt 8pt; font-size: 10pt; margin: 6pt 0; display: inline-block; }
        .copyright-notice { font-size: 8pt; color: #94a3b8; font-style: italic; margin-top: 6pt; }
        h2 { font-size: 14pt; color: #065f46; border-bottom: 1pt solid #cbd5e1; padding-bottom: 3pt; margin-top: 18pt; margin-bottom: 8pt; }
        h3 { font-size: 12pt; color: #1e293b; margin-top: 12pt; margin-bottom: 6pt; }
        h4 { font-size: 11pt; color: #334155; margin: 4pt 0; }
        p { margin: 4pt 0 8pt 0; }
        .styled-table { width: 100%; border-collapse: collapse; margin: 8pt 0 12pt 0; font-size: 9.5pt; }
        .styled-table th { background-color: #f8fafc; border: 1pt solid #cbd5e1; padding: 6pt 8pt; font-weight: bold; text-align: left; color: #0f172a; }
        .styled-table td { border: 1pt solid #cbd5e1; padding: 5pt 8pt; vertical-align: top; }
        .callout-box { background-color: #f8fafc; border-left: 3pt solid #059669; padding: 8pt 10pt; margin: 8pt 0; font-size: 9.5pt; }
        .instruction-item { border: 1pt solid #e2e8f0; background-color: #fafafa; padding: 6pt 9pt; margin: 6pt 0; }
        .rubric-block { border: 1pt solid #cbd5e1; margin: 8pt 0; padding: 6pt 8pt; background-color: #ffffff; }
        .rubric-header { font-size: 10.5pt; font-weight: bold; color: #0f172a; margin-bottom: 4pt; }
        .rubric-instructie { font-size: 9pt; color: #475569; font-style: italic; margin-top: 4pt; }
        .page-break-before { page-break-before: always; mso-break-type: page-break; }
      </style>
    </head>
    <body>
      <div style="text-align: center; padding: 40pt 20pt 60pt 20pt; border-bottom: 3pt solid #059669; margin-bottom: 30pt;">
        <div style="font-size: 12pt; font-weight: bold; color: #059669; text-transform: uppercase; letter-spacing: 2pt;">
          Integraal Toetsdossier &amp; Toetsplannen
        </div>
        <h1 style="font-size: 26pt; color: #0f172a; margin: 12pt 0 6pt 0;">${escapeHtml(opleidingNaam)}</h1>
        <div style="font-size: 12pt; color: #64748b; margin-bottom: 20pt;">
          Conform accreditatiekader Vereniging Hogescholen • Versie 7 April 2026
        </div>
        <div style="font-size: 10pt; color: #334155;">
          Totaal aantal cursussen: <strong>${allModules.length}</strong> • Exporteerdatum: ${escapeHtml(new Date().toLocaleDateString("nl-NL"))}
        </div>
      </div>
      ${coursesHtml}
    </body>
    </html>
  `;

  const blob = new Blob(["\ufeff", combinedHtml], {
    type: "application/msword;charset=utf-8",
  });
  triggerDownload(blob, getAllToetsdossiersFileName(dossier, "doc"));
}

/**
 * Handige en veilige print-helper:
 * Probeert eerst printen via een schone verborgen iframe;
 * Als de browser / sandbox window.print() blokkeert, downloadt hij een printklaar standalone HTML document.
 */
export function printToetsdossierSafely(
  toetsdossier: HbsToetsdossier,
  module: ModuleDetail,
  opleidingNaam?: string,
  onNotify?: (msg: string, type: "info" | "success" | "warning") => void
): void {
  const content = generateToetsdossierHtml(toetsdossier, module, opleidingNaam);
  const title = `Toetsdossier ${module.code} – ${module.titel}`;

  const printableHtml = `
    <!DOCTYPE html>
    <html lang="nl">
    <head>
      <meta charset="utf-8">
      <title>${title}</title>
      <style>
        @page {
          size: A4 portrait;
          margin: 18mm 15mm;
        }
        * {
          box-sizing: border-box;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
          font-size: 10pt;
          line-height: 1.45;
          color: #1c1917;
          background: #ffffff;
          margin: 0;
          padding: 10px;
        }
        .header-card {
          border-bottom: 2px solid #059669;
          padding-bottom: 12px;
          margin-bottom: 16px;
        }
        .kader-label {
          font-size: 8pt;
          font-weight: 700;
          color: #059669;
          text-transform: uppercase;
          letter-spacing: 0.8px;
        }
        .main-title {
          font-size: 18pt;
          font-weight: 800;
          color: #0f172a;
          margin: 4px 0 2px 0;
        }
        .meta-line {
          font-size: 9pt;
          color: #64748b;
          margin-bottom: 6px;
        }
        .course-badge {
          background-color: #f1f5f9;
          border: 1px solid #cbd5e1;
          padding: 3px 8px;
          border-radius: 4px;
          font-size: 9pt;
          display: inline-block;
          margin: 4px 0;
        }
        .copyright-notice {
          font-size: 7.5pt;
          color: #94a3b8;
          font-style: italic;
          margin-top: 4px;
        }
        h2 {
          font-size: 12.5pt;
          font-weight: 700;
          color: #065f46;
          border-bottom: 1px solid #cbd5e1;
          padding-bottom: 2px;
          margin-top: 14px;
          margin-bottom: 6px;
        }
        h3 {
          font-size: 10.5pt;
          font-weight: 700;
          color: #1e293b;
          margin-top: 10px;
          margin-bottom: 4px;
        }
        h4 {
          font-size: 9.5pt;
          font-weight: 700;
          color: #334155;
          margin: 3px 0;
        }
        p {
          margin: 3px 0 6px 0;
        }
        .styled-table {
          width: 100%;
          border-collapse: collapse;
          margin: 6px 0 10px 0;
          font-size: 8.5pt;
          page-break-inside: avoid;
        }
        .styled-table th {
          background-color: #f8fafc;
          border: 1px solid #cbd5e1;
          padding: 4px 6px;
          font-weight: 700;
          text-align: left;
          color: #0f172a;
        }
        .styled-table td {
          border: 1px solid #cbd5e1;
          padding: 4px 6px;
          vertical-align: top;
        }
        .callout-box {
          background-color: #f8fafc;
          border-left: 3px solid #059669;
          padding: 6px 8px;
          margin: 6px 0;
          font-size: 8.5pt;
          border-radius: 2px;
        }
        .rubric-block {
          border: 1px solid #cbd5e1;
          margin: 6px 0;
          padding: 6px 8px;
          border-radius: 4px;
          page-break-inside: avoid;
        }
        .rubric-header {
          font-size: 9.5pt;
          font-weight: 700;
          color: #0f172a;
        }
        .rubric-instructie {
          font-size: 8pt;
          color: #475569;
          font-style: italic;
          margin-top: 3px;
        }
        .page-break-before {
          page-break-before: always;
        }
        @media print {
          body {
            padding: 0;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
        }
        .print-btn-bar {
          padding: 8px 12px;
          background: #f1f5f9;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          margin-bottom: 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .print-btn-bar button {
          padding: 6px 14px;
          font-size: 12px;
          font-weight: 700;
          background: #059669;
          color: #ffffff;
          border: none;
          border-radius: 4px;
          cursor: pointer;
        }
      </style>
    </head>
    <body>
      <div class="print-btn-bar no-print">
        <span><strong>Afdrukvoorbeeld:</strong> ${title}</span>
        <button onclick="window.print()">Direct Afdrukken (of opslaan als PDF)</button>
      </div>
      ${content}
    </body>
    </html>
  `;

  // Probeert het eerst via een verborgen iframe voor directe gebruikerservaring
  try {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(printableHtml);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          if (onNotify) {
            onNotify("Afdrukdialoog geopend!", "info");
          }
        } catch (err) {
          console.warn("Iframe print blocked by sandbox, downloading printable HTML", err);
          // Fallback: download standalone printable HTML
          const blob = new Blob([printableHtml], { type: "text/html;charset=utf-8" });
          triggerDownload(blob, getToetsdossierFileName(module, "html"));
          if (onNotify) {
            onNotify(
              "Iframe-afdrukken geblokkeerd door sandbox; printklaar HTML-document gedownload om direct af te drukken.",
              "warning"
            );
          }
        } finally {
          setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
          }, 2000);
        }
      }, 400);
      return;
    }
  } catch (err) {
    console.warn("Error creating print iframe:", err);
  }

  // Fallback: trigger standard window.print() or download standalone file
  try {
    window.print();
  } catch {
    const blob = new Blob([printableHtml], { type: "text/html;charset=utf-8" });
    triggerDownload(blob, getToetsdossierFileName(module, "html"));
    if (onNotify) {
      onNotify("Printklaar document gedownload!", "info");
    }
  }
}
