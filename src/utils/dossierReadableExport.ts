import {
  CurriculumDossier,
  CurriculumStep,
  ModuleDetail,
  STEP_DEFINITIONS,
  WeekPlanningItem,
  createDefaultVisieMissieStrategie,
} from "../types";
import { getOrGenerateToetsdossier } from "./toetsdossierGenerator";
import { generateNvaoAccreditatieDossier } from "./accreditatieGenerator";
import {
  buildCrplnnrFilename,
  formatExportDateStamp,
  generateToetsdossierHtml,
  sanitizeReadableFilenamePart,
} from "./toetsdossierExport";
import {
  generateSmartLessonActivities,
  generateSmartLessonPlan,
  getWeeksForModule,
} from "./curriculumStep6and7";
import { normalizeTaskCode } from "./strategischeThemasUtil";

export { buildCrplnnrFilename, formatExportDateStamp, sanitizeReadableFilenamePart };

function escapeHtml(value: unknown): string {
  const str = String(value ?? "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function multilineHtml(value: unknown, fallback: string = "-"): string {
  const raw = String(value ?? "").trim();
  if (!raw) return escapeHtml(fallback);
  return escapeHtml(raw).replace(/\r?\n/g, "<br/>");
}

function inlineFormat(text: string): string {
  let s = escapeHtml(text);
  s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, "<em>$1</em>");
  return s;
}

export function formatRichTextToHtml(raw?: string): string {
  if (!raw || !raw.trim()) return "<p><em>Nog niet ingevuld.</em></p>";
  const lines = raw.split(/\r?\n/);
  const parts: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      parts.push("</ul>");
      inUl = false;
    }
    if (inOl) {
      parts.push("</ol>");
      inOl = false;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }
    if (trimmed.startsWith("### ")) {
      closeLists();
      parts.push(`<h4>${inlineFormat(trimmed.slice(4))}</h4>`);
    } else if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
      closeLists();
      const text = trimmed.replace(/^#+\s+/, "");
      parts.push(`<h3>${inlineFormat(text)}</h3>`);
    } else if (/^[-•*]\s+/.test(trimmed)) {
      if (inOl) {
        parts.push("</ol>");
        inOl = false;
      }
      if (!inUl) {
        parts.push("<ul>");
        inUl = true;
      }
      parts.push(`<li>${inlineFormat(trimmed.replace(/^[-•*]\s+/, ""))}</li>`);
    } else if (/^\d+[.)]\s+/.test(trimmed)) {
      if (inUl) {
        parts.push("</ul>");
        inUl = false;
      }
      if (!inOl) {
        parts.push("<ol>");
        inOl = true;
      }
      parts.push(`<li>${inlineFormat(trimmed.replace(/^\d+[.)]\s+/, ""))}</li>`);
    } else {
      closeLists();
      parts.push(`<p>${inlineFormat(trimmed)}</p>`);
    }
  }
  closeLists();
  return parts.join("\n");
}

const BASE_DOC_CSS = `
  @page {
    size: 21.0cm 29.7cm;
    margin: 2.2cm 1.8cm 2.2cm 1.8cm;
    mso-page-orientation: portrait;
  }
  body {
    font-family: "Calibri", "Segoe UI", Arial, sans-serif;
    color: #1c1917;
    line-height: 1.48;
    font-size: 10.5pt;
    max-width: 960px;
    margin: 20px auto;
    padding: 0 16px;
  }
  h1 {
    color: #065f46;
    font-size: 19pt;
    border-bottom: 2px solid #065f46;
    padding-bottom: 6px;
    margin-top: 24px;
    margin-bottom: 10px;
  }
  h2 {
    color: #0f172a;
    font-size: 13.5pt;
    margin-top: 18px;
    margin-bottom: 8px;
    border-left: 4px solid #059669;
    padding-left: 10px;
  }
  h3 {
    color: #1e293b;
    font-size: 11.5pt;
    margin-top: 12px;
    margin-bottom: 5px;
  }
  h4 {
    color: #334155;
    font-size: 10.5pt;
    margin-top: 8px;
    margin-bottom: 3px;
  }
  p {
    margin: 4px 0 7px 0;
  }
  ul, ol {
    margin: 4px 0 8px 20px;
    padding: 0;
  }
  li {
    margin: 2px 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 14px 0;
    font-size: 9.5pt;
  }
  th, td {
    border: 1px solid #cbd5e1;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background-color: #f5f5f4;
    color: #1c1917;
    font-weight: bold;
  }
  .meta-box {
    background-color: #f0fdf4;
    border: 1px solid #86efac;
    padding: 12px 16px;
    margin-bottom: 18px;
  }
  .card {
    border: 1px solid #d6d3d1;
    background-color: #fafaf9;
    padding: 10px 14px;
    margin: 10px 0;
  }
  .badge {
    display: inline-block;
    background-color: #ecfdf5;
    color: #065f46;
    border: 1px solid #a7f3d0;
    padding: 1px 6px;
    font-size: 8.5pt;
    font-weight: bold;
  }
  .muted {
    color: #57534e;
    font-size: 9pt;
  }
  .page-break-before {
    page-break-before: always;
    mso-break-type: page-break;
  }
  /* Embedded Toetsdossier classes */
  .header-card {
    border-bottom: 2pt solid #059669;
    padding-bottom: 10pt;
    margin-bottom: 14pt;
  }
  .kader-label {
    font-size: 9pt;
    font-weight: bold;
    color: #059669;
    text-transform: uppercase;
    letter-spacing: 1pt;
  }
  .main-title {
    font-size: 18pt;
    font-weight: bold;
    color: #0f172a;
    border-bottom: none;
    margin: 4pt 0;
  }
  .meta-line {
    font-size: 9.5pt;
    color: #64748b;
    margin-bottom: 6pt;
  }
  .course-badge {
    background-color: #f1f5f9;
    border: 1pt solid #cbd5e1;
    padding: 4pt 8pt;
    font-size: 9.5pt;
    margin: 6pt 0;
    display: inline-block;
  }
  .copyright-notice {
    font-size: 8pt;
    color: #94a3b8;
    font-style: italic;
    margin-top: 6pt;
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
    font-size: 10pt;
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
`;

function wrapHtmlDocument(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40"
      lang="nl">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>${BASE_DOC_CSS}</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function getAllModulesWithYear(dossier: CurriculumDossier): Array<ModuleDetail & { leerjaar: number }> {
  return (dossier.leerjaren || []).flatMap((lj) =>
    (lj.modules || []).map((m) => ({
      ...m,
      leerjaar: m.leerjaar || lj.jaar,
    }))
  );
}

function getAllDeeltakenLookup(dossier: CurriculumDossier) {
  const kerntaken = dossier.beroepsprofiel?.kerntaken || [];
  const themas = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];
  return { kerntaken, themas };
}

function resolveModuleLinkedThemas(module: ModuleDetail, dossier: CurriculumDossier) {
  const { themas } = getAllDeeltakenLookup(dossier);
  const directCodes = new Set(
    [...(module.gekoppeldeStrategischeThemas || []), ...(module.strategischeThemas || [])].map((c) =>
      normalizeTaskCode(c)
    )
  );
  return themas.filter(
    (st) =>
      directCodes.has(normalizeTaskCode(st.code)) ||
      directCodes.has(normalizeTaskCode(st.id)) ||
      (st.koppelingen?.cursussen || []).some(
        (c) => normalizeTaskCode(c) === normalizeTaskCode(module.code)
      )
  );
}

function resolveModuleLinkedDeeltakenAndPrestaties(module: ModuleDetail, dossier: CurriculumDossier) {
  const { kerntaken } = getAllDeeltakenLookup(dossier);
  const linkedDtCodes = new Set((module.gekoppeldeDeeltaken || []).map((c) => normalizeTaskCode(c)));
  const linkedKtCodes = new Set((module.gekoppeldeKerntaken || []).map((c) => normalizeTaskCode(c)));

  const matchedKerntaken = kerntaken.filter((kt) =>
    linkedKtCodes.has(normalizeTaskCode(kt.code)) ||
    (kt.deeltaken || []).some((dt) => linkedDtCodes.has(normalizeTaskCode(dt.code)))
  );

  const matchedDeeltaken: Array<{
    kerntaakCode: string;
    kerntaakTitel: string;
    code: string;
    titel: string;
    beschrijving: string;
    zelcomNiveau?: string;
    strategischeThemas?: string[];
    prestaties: any[];
  }> = [];

  for (const kt of kerntaken) {
    for (const dt of kt.deeltaken || []) {
      if (
        linkedDtCodes.has(normalizeTaskCode(dt.code)) ||
        linkedDtCodes.has(normalizeTaskCode(dt.id))
      ) {
        matchedDeeltaken.push({
          kerntaakCode: kt.code,
          kerntaakTitel: kt.titel,
          code: dt.code,
          titel: dt.titel,
          beschrijving: dt.beschrijving,
          zelcomNiveau: dt.zelcomNiveau,
          strategischeThemas: dt.strategischeThemas,
          prestaties: dt.prestaties || [],
        });
      }
    }
  }

  return { matchedKerntaken, matchedDeeltaken };
}

function renderDocumentHeaderBox(
  kicker: string,
  title: string,
  dossier: CurriculumDossier,
  extraMeta?: string
): string {
  const p = dossier.beroepsprofiel;
  const opleiding = p?.opleiding || p?.titel || "HBO Opleiding";
  const nowStr = new Date().toLocaleDateString("nl-NL", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  return `
    <div class="meta-box">
      <div style="font-size:10pt;color:#065f46;font-weight:bold;text-transform:uppercase;">${escapeHtml(kicker)}</div>
      <div style="font-size:19pt;font-weight:bold;color:#1c1917;margin:4px 0;">${escapeHtml(title)}</div>
      <div class="muted">
        Opleiding: <strong>${escapeHtml(opleiding)}</strong> •
        Domein: ${escapeHtml(p?.domein || "Hoger Beroepsonderwijs")} •
        Niveau: NLQF ${escapeHtml(p?.nlqfNiveau || 6)} •
        Omvang: ${escapeHtml(dossier.kwaliteitskader?.totaalEC || p?.totaalEC || 240)} EC •
        Exportdatum: ${escapeHtml(nowStr)} (${formatExportDateStamp()})
        ${extraMeta ? `<br/>${extraMeta}` : ""}
      </div>
    </div>`;
}

function renderStep1Html(dossier: CurriculumDossier): string {
  const p = dossier.beroepsprofiel;
  const vms =
    p.visieMissieStrategie ||
    createDefaultVisieMissieStrategie(
      p.opleiding || "HBO Opleiding",
      p.domein || "Hoger Beroepsonderwijs",
      p.beschrijving || ""
    );
  const docs = dossier.aanvullendeDocumenten || [];

  return `
  <h1>1. Kaders, Visie (4-luik), Missie &amp; Beroepsopdracht</h1>
  <table>
    <tr><th style="width:28%">Kenmerk</th><th>Waarde</th></tr>
    <tr><td>Opleiding</td><td><strong>${escapeHtml(p.opleiding || p.titel)}</strong></td></tr>
    <tr><td>Domein / Sector</td><td>${escapeHtml(p.domein)}</td></tr>
    <tr><td>Niveau &amp; Omvang</td><td>NLQF ${escapeHtml(p.nlqfNiveau || 6)} • ${escapeHtml(dossier.kwaliteitskader?.totaalEC || p.totaalEC || 240)} EC</td></tr>
    <tr><td>CROHO / Bron / Vaststellingsjaar</td><td>${escapeHtml(p.crohoCode || "N.v.t.")} • ${escapeHtml(p.bronDocumentTitel || p.bron)} • ${escapeHtml(p.vaststellingsjaar || "N.v.t.")}</td></tr>
    <tr><td>Landelijk Overleg</td><td>${escapeHtml(p.landelijkOverleg || "N.v.t.")}</td></tr>
    <tr><td>Omschrijving</td><td>${formatRichTextToHtml(p.beschrijving)}</td></tr>
  </table>

  <h2>1.1 Visie (Toekomstbeeld &amp; 4-luik)</h2>
  <div class="card">
    <h3>Visie-kern: Waar willen we naartoe?</h3>
    ${formatRichTextToHtml(vms.visie?.kern)}
  </div>
  <table>
    <tr><th style="width:25%">Onderdeel 4-luik</th><th>Uitwerking</th></tr>
    <tr><td><strong>Kernwaarden</strong><br/><span class="muted">Waarvoor staan we?</span></td><td>${formatRichTextToHtml(vms.visie?.vierluik?.kernwaarden)}</td></tr>
    <tr><td><strong>Hoger Doel</strong><br/><span class="muted">Waarom bestaan we?</span></td><td>${formatRichTextToHtml(vms.visie?.vierluik?.hogerDoel)}</td></tr>
    <tr><td><strong>Gewaagd Doel</strong><br/><span class="muted">Waar gaan we heen?</span></td><td>${formatRichTextToHtml(vms.visie?.vierluik?.gewaagdDoel)}</td></tr>
    <tr><td><strong>Kernkwaliteit</strong><br/><span class="muted">Waarin blinken we uit?</span></td><td>${formatRichTextToHtml(vms.visie?.vierluik?.kernkwaliteit)}</td></tr>
  </table>

  <h2>1.2 Missie, Strategie &amp; Centrale Beroepsopdracht</h2>
  <table>
    <tr><th style="width:25%">Onderdeel</th><th>Uitwerking</th></tr>
    <tr><td><strong>Missie</strong><br/><span class="muted">Waarom bestaan we &amp; wat doen we?</span></td><td>${formatRichTextToHtml(vms.missie)}</td></tr>
    <tr><td><strong>Strategie</strong><br/><span class="muted">Hoe komen we daar?</span></td><td>${formatRichTextToHtml(vms.strategie)}</td></tr>
    <tr><td><strong>Centrale Beroepsopdracht</strong><br/><span class="muted">NLQF 6 eindniveau</span></td><td>${formatRichTextToHtml(vms.beroepsopdracht)}</td></tr>
  </table>

  <h2>1.3 Samenhang &amp; Verbanden Tussen de Kaders</h2>
  <table>
    <tr><th style="width:28%">Kaderlaag</th><th>Verband &amp; Onderbouwing</th></tr>
    <tr><td>Landelijk Opleidingsprofiel (LOP)</td><td>${formatRichTextToHtml(vms.kaderSamenhang?.landelijkOpleidingsprofiel)}</td></tr>
    <tr><td>NVAO Standaarden (1 t/m 4)</td><td>${formatRichTextToHtml(vms.kaderSamenhang?.nvaoStandaarden)}</td></tr>
    <tr><td>Instellingsagenda &amp; Onderwijsvisie</td><td>${formatRichTextToHtml(vms.kaderSamenhang?.instellingsagendaEnVisie)}</td></tr>
    <tr><td>Visie op Toetsing &amp; Verantwoorde AI</td><td>${formatRichTextToHtml(vms.kaderSamenhang?.toetsEnAiKaders)}</td></tr>
    <tr><td><strong>Integrale Verbandensynthese</strong></td><td>${formatRichTextToHtml(vms.kaderSamenhang?.syntheseVerbanden)}</td></tr>
  </table>

  <h2>1.4 Gekoppelde Brondocumenten &amp; Duidingen (${docs.length + (p.uploadedProfileDoc ? 1 : 0)})</h2>
  ${
    docs.length === 0 && !p.uploadedProfileDoc
      ? "<p class='muted'>Nog geen brondocumenten geüpload.</p>"
      : `<table>
          <tr><th>Document</th><th>Categorie</th><th>Duiding &amp; Rol</th></tr>
          ${
            p.uploadedProfileDoc
              ? `<tr><td><strong>${escapeHtml(p.uploadedProfileDoc.name)}</strong></td><td>Primair LOP</td><td>Primair landelijk opleidingsdocument</td></tr>`
              : ""
          }
          ${docs
            .map(
              (d) =>
                `<tr><td><strong>${escapeHtml(d.name)}</strong></td><td>${escapeHtml(d.category)}</td><td>${formatRichTextToHtml(d.duiding || "Geen duiding opgegeven")}</td></tr>`
            )
            .join("")}
        </table>`
  }`;
}

function renderStep2Html(dossier: CurriculumDossier): string {
  const themas = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];
  return `
  <h1>2. Strategische Thema&apos;s &amp; Visiekaders (${themas.length})</h1>
  ${
    themas.length === 0
      ? "<p class='muted'>Nog geen strategische thema's gedefinieerd.</p>"
      : `<table>
          <tr><th style="width:12%">Code</th><th style="width:24%">Thema</th><th>Toelichting, Kernbegrippen &amp; HBO-Relevantie</th></tr>
          ${themas
            .map(
              (st) => `<tr>
                <td><span class="badge">${escapeHtml(st.code)}</span></td>
                <td><strong>${escapeHtml(st.titel)}</strong></td>
                <td>
                  ${formatRichTextToHtml(st.beschrijving)}
                  ${st.relevantieHBO ? `<p><strong>Relevantie HBO:</strong> ${multilineHtml(st.relevantieHBO)}</p>` : ""}
                  ${st.kernbegrippen?.length ? `<p class="muted"><strong>Kernbegrippen:</strong> ${escapeHtml(st.kernbegrippen.join(", "))}</p>` : ""}
                </td>
              </tr>`
            )
            .join("")}
        </table>`
  }`;
}

function renderStep3Html(dossier: CurriculumDossier): string {
  const kerntaken = dossier.beroepsprofiel?.kerntaken || [];
  return `
  <h1>3. Kerntaken (${kerntaken.length})</h1>
  ${
    kerntaken.length === 0
      ? "<p class='muted'>Nog geen kerntaken geformuleerd.</p>"
      : `<table>
          <tr><th style="width:10%">Code</th><th style="width:24%">Kerntaak</th><th>Beroepsbeschrijving (NLQF 6)</th><th style="width:20%">Niveau &amp; Strategische Thema&apos;s</th></tr>
          ${kerntaken
            .map(
              (kt) => `<tr>
                <td><span class="badge">${escapeHtml(kt.code)}</span></td>
                <td><strong>${escapeHtml(kt.titel)}</strong></td>
                <td>${formatRichTextToHtml(kt.beschrijving)}</td>
                <td>
                  Zelcom: <strong>${escapeHtml(kt.zelcomNiveau || "Hoog")}</strong><br/>
                  Miller: <strong>${escapeHtml(kt.millerNiveau || "Shows How")}</strong>
                  ${kt.strategischeThemas?.length ? `<br/><span class="muted"><strong>ST:</strong> ${escapeHtml(kt.strategischeThemas.join(", "))}</span>` : ""}
                </td>
              </tr>`
            )
            .join("")}
        </table>`
  }`;
}

function renderStep4Html(dossier: CurriculumDossier): string {
  const kerntaken = dossier.beroepsprofiel?.kerntaken || [];
  return `
  <h1>4. Deeltaken per Kerntaak</h1>
  ${
    kerntaken.length === 0
      ? "<p class='muted'>Nog geen kerntaken of deeltaken beschikbaar.</p>"
      : kerntaken
          .map(
            (kt) => `
        <h2>[${escapeHtml(kt.code)}] ${escapeHtml(kt.titel)}</h2>
        ${
          !kt.deeltaken?.length
            ? "<p class='muted'>Geen deeltaken ingevoerd.</p>"
            : `<table>
                <tr><th style="width:12%">Code</th><th style="width:24%">Deeltaak</th><th>Beroepssituatie &amp; Handelingen</th><th style="width:18%">Zelcom &amp; Thema&apos;s</th></tr>
                ${kt.deeltaken
                  .map(
                    (dt) => `<tr>
                      <td><strong>${escapeHtml(dt.code)}</strong></td>
                      <td><strong>${escapeHtml(dt.titel)}</strong></td>
                      <td>${formatRichTextToHtml(dt.beschrijving)}</td>
                      <td>
                        Zelcom: <strong>${escapeHtml(dt.zelcomNiveau || kt.zelcomNiveau || "Midden")}</strong>
                        ${dt.strategischeThemas?.length ? `<br/><span class="muted"><strong>ST:</strong> ${escapeHtml(dt.strategischeThemas.join(", "))}</span>` : ""}
                      </td>
                    </tr>`
                  )
                  .join("")}
              </table>`
        }`
          )
          .join("")
  }`;
}

function renderStep5Html(dossier: CurriculumDossier): string {
  const kerntaken = dossier.beroepsprofiel?.kerntaken || [];
  const rows: string[] = [];
  for (const kt of kerntaken) {
    for (const dt of kt.deeltaken || []) {
      for (const ep of dt.prestaties || []) {
        const criteriaList = ep.beoordelingscriteria?.length
          ? `<ul style="margin-top:4px;">${ep.beoordelingscriteria.map((c) => `<li>${escapeHtml(c)}</li>`).join("")}</ul>`
          : "";
        rows.push(`<tr>
          <td><strong>${escapeHtml(ep.code)}</strong><br/><span class="muted">KT: ${escapeHtml(kt.code)}<br/>DT: ${escapeHtml(dt.code)}</span></td>
          <td>
            <strong>${escapeHtml(ep.titel || "Eindprestatie")}</strong>
            ${formatRichTextToHtml(ep.omschrijving || ep.beschrijving)}
            ${ep.strategischeThemas?.length ? `<p class="muted"><strong>Strategische thema&apos;s:</strong> ${escapeHtml(ep.strategischeThemas.join(", "))}</p>` : ""}
          </td>
          <td>
            ${formatRichTextToHtml(ep.toetscriteria || ep.toetscriterium)}
            ${criteriaList}
          </td>
          <td>${escapeHtml(ep.zelcomNiveau || dt.zelcomNiveau || "Hoog")}</td>
        </tr>`);
      }
    }
  }
  return `
  <h1>5. Prestaties op Eindniveau (${rows.length})</h1>
  ${
    rows.length === 0
      ? "<p class='muted'>Nog geen eindprestaties geformuleerd.</p>"
      : `<table>
          <tr><th style="width:13%">Code</th><th style="width:37%">Authentieke Prestatie (NLQF 6)</th><th>Toetscriterium &amp; Beoordelingscriteria</th><th style="width:11%">Zelcom</th></tr>
          ${rows.join("")}
        </table>`
  }`;
}

/**
 * Integraal Opleidingsprogramma (alle leerjaren, alle cursussen met alle metadata,
 * gekoppelde kerntaken, deeltaken, eindprestaties, strategische thema's, vooronderzoek, toetsing en onderwijsmateriaal).
 */
function renderOpleidingsprogrammaCourseCard(
  m: ModuleDetail,
  dossier: CurriculumDossier
): string {
  const { matchedKerntaken, matchedDeeltaken } = resolveModuleLinkedDeeltakenAndPrestaties(m, dossier);
  const linkedThemas = resolveModuleLinkedThemas(m, dossier);
  const weken = m.aantalWeken || getWeeksForModule(m);
  const studielast = m.studiebelastingUur || (m.ec || 5) * 28;
  const toetsmatrijs = m.toetsing?.toetsmatrijs || [];
  const lit = m.onderwijsmateriaal?.literatuurEnBronnen || [];
  const opdrachten = m.onderwijsmateriaal?.praktijkopdrachten || [];
  const rubrics = m.onderwijsmateriaal?.rubrics || [];

  return `
    <div class="card" style="margin-bottom: 14px;">
      <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #d6d3d1;padding-bottom:4px;margin-bottom:8px;">
        <h3 style="margin:0;color:#065f46;">[${escapeHtml(m.code)}] ${escapeHtml(m.titel)}</h3>
        <span class="badge">${m.ec} EC (${studielast} uur) • ${escapeHtml(m.periode || "Blok 1")} (${weken} weken)</span>
      </div>

      <table>
        <tr><th style="width:24%">Kenmerk</th><th>Volledige Specificatie</th></tr>
        <tr><td><strong>Codes &amp; Omvang</strong></td><td>Cursuscode: <strong>${escapeHtml(m.code)}</strong>${m.institutioneleCode ? ` • Institutionele code: <strong>${escapeHtml(m.institutioneleCode)}</strong>` : ""} • Leerjaar ${m.leerjaar || 1} • ${m.ec} EC (${studielast} studie-uren) • ${weken} lesweken (${escapeHtml(m.periode || "-")}) • Interdisciplinair: ${m.isInterdisciplinair ? "Ja" : "Nee"}</td></tr>
        <tr><td><strong>Niveaus</strong></td><td>Curriculum-niveau: <strong>${escapeHtml(m.niveau || "-")}</strong> • ZelCom-niveau: <strong>${escapeHtml(m.zelcomNiveau || "-")}</strong> • Miller-niveau: <strong>${escapeHtml(m.millerNiveau || "-")}</strong></td></tr>
        <tr><td><strong>Korte Beschrijving</strong></td><td>${formatRichTextToHtml(m.korteBeschrijving)}</td></tr>
        <tr>
          <td><strong>Gekoppelde Strategische Thema&apos;s</strong></td>
          <td>${
            linkedThemas.length > 0
              ? `<ul>${linkedThemas.map((st) => `<li><strong>${escapeHtml(st.code)} — ${escapeHtml(st.titel)}:</strong> ${escapeHtml(st.beschrijving || "")}</li>`).join("")}</ul>`
              : escapeHtml((m.gekoppeldeStrategischeThemas || m.strategischeThemas || []).join(", ") || "Geen gekoppeld")
          }</td>
        </tr>
        <tr>
          <td><strong>Gekoppelde Kerntaken</strong></td>
          <td>${
            matchedKerntaken.length > 0
              ? `<ul>${matchedKerntaken.map((kt) => `<li><strong>${escapeHtml(kt.code)} — ${escapeHtml(kt.titel)}:</strong> ${escapeHtml(kt.beschrijving || "")}</li>`).join("")}</ul>`
              : escapeHtml((m.gekoppeldeKerntaken || []).join(", ") || "Geen gekoppeld")
          }</td>
        </tr>
        <tr>
          <td><strong>Gekoppelde Deeltaken &amp; Eindprestaties</strong></td>
          <td>${
            matchedDeeltaken.length > 0
              ? matchedDeeltaken
                  .map(
                    (dt) => `
                  <div style="margin-bottom:6px;">
                    <strong>[${escapeHtml(dt.code)}] ${escapeHtml(dt.titel)}</strong> (uit ${escapeHtml(dt.kerntaakCode)} • ZelCom: ${escapeHtml(dt.zelcomNiveau || "-")})<br/>
                    <span>${escapeHtml(dt.beschrijving || "")}</span>
                    ${
                      dt.prestaties.length > 0
                        ? `<ul style="margin-top:3px;">${dt.prestaties
                            .map(
                              (ep: any) =>
                                `<li><strong>${escapeHtml(ep.code)} (${escapeHtml(ep.titel || "Eindprestatie")}):</strong> ${escapeHtml(ep.omschrijving || ep.beschrijving || "")}${ep.toetscriterium || ep.toetscriteria ? ` — <em>Toetscriterium:</em> ${escapeHtml(ep.toetscriterium || ep.toetscriteria)}` : ""}</li>`
                            )
                            .join("")}</ul>`
                        : ""
                    }
                  </div>`
                  )
                  .join("")
              : escapeHtml((m.gekoppeldeDeeltaken || []).join(", ") || "Geen deeltaken gekoppeld")
          }</td>
        </tr>
        ${
          m.vooronderzoekAnalyse
            ? `<tr>
                <td><strong>Vooronderzoek &amp; Analyse</strong></td>
                <td>
                  <strong>Beroepsrelevantie:</strong> ${multilineHtml(m.vooronderzoekAnalyse.beroepsrelevantie)}<br/>
                  <strong>Kerntakenanalyse:</strong> ${multilineHtml(m.vooronderzoekAnalyse.kerntakenAnalyse)}<br/>
                  <strong>Ingangseisen:</strong> ${multilineHtml(m.vooronderzoekAnalyse.ingangseisen)}
                </td>
              </tr>`
            : ""
        }
        <tr>
          <td><strong>Toetsing &amp; Beoordeling</strong></td>
          <td>
            <strong>Toetsvorm:</strong> ${escapeHtml(m.toetsing?.toetsvorm || "-")} •
            <strong>Miller-niveau toetsing:</strong> ${escapeHtml(m.toetsing?.millerNiveau || m.millerNiveau || "-")} •
            <strong>Beoordelingsschaal:</strong> ${escapeHtml(m.toetsing?.beoordelingsschaal || "-")}
            ${
              toetsmatrijs.length > 0
                ? `<table style="margin-top:6px;">
                    <tr><th>Aspect</th><th style="width:12%">Weging</th><th style="width:16%">Miller</th><th>Criterium</th></tr>
                    ${toetsmatrijs
                      .map(
                        (tm) =>
                          `<tr><td>${escapeHtml(tm.aspect)}</td><td>${escapeHtml(tm.weging)}</td><td>${escapeHtml(tm.millerNiveau)}</td><td>${escapeHtml(tm.criterium)}</td></tr>`
                      )
                      .join("")}
                  </table>`
                : ""
            }
          </td>
        </tr>
        ${
          m.oktModelFasering
            ? `<tr>
                <td><strong>OKT-Model Fasering</strong></td>
                <td>
                  <strong>Ontwerp:</strong> ${multilineHtml(m.oktModelFasering.ontwerp)}<br/>
                  <strong>Ontwikkeling:</strong> ${multilineHtml(m.oktModelFasering.ontwikkeling)}<br/>
                  <strong>Implementatie:</strong> ${multilineHtml(m.oktModelFasering.implementatie)}<br/>
                  <strong>Evaluatie:</strong> ${multilineHtml(m.oktModelFasering.evaluatie)}
                </td>
              </tr>`
            : ""
        }
        ${
          lit.length > 0 || opdrachten.length > 0 || rubrics.length > 0
            ? `<tr>
                <td><strong>Onderwijsmateriaal</strong></td>
                <td>
                  ${lit.length > 0 ? `<strong>Literatuur &amp; Bronnen:</strong><ul>${lit.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>` : ""}
                  ${
                    opdrachten.length > 0
                      ? `<strong>Praktijkopdrachten:</strong><ul>${opdrachten
                          .map(
                            (op) =>
                              `<li><strong>${escapeHtml(op.titel)}:</strong> ${escapeHtml(op.doel)} — Stappen/onderdelen: ${escapeHtml((op.stappen || []).join("; "))} — Eindresultaat: ${escapeHtml(op.eindresultaat)}</li>`
                          )
                          .join("")}</ul>`
                      : ""
                  }
                  ${
                    rubrics.length > 0
                      ? `<strong>Rubrics:</strong><ul>${rubrics
                          .map(
                            (r) =>
                              `<li><strong>${escapeHtml(r.criterium)}:</strong> Onvoldoende: ${escapeHtml(r.onvoldoende)} | Voldoende: ${escapeHtml(r.voldoende)} | Goed: ${escapeHtml(r.goed)}</li>`
                          )
                          .join("")}</ul>`
                      : ""
                  }
                </td>
              </tr>`
            : ""
        }
      </table>
    </div>`;
}

function renderStep6Html(dossier: CurriculumDossier): string {
  const leerjaren = dossier.leerjaren || [];
  const totaalGeplandEC = leerjaren.reduce(
    (acc, lj) => acc + (lj.modules || []).reduce((s, m) => s + (m.ec || 0), 0),
    0
  );
  const totaalCursussen = leerjaren.reduce((acc, lj) => acc + (lj.modules?.length || 0), 0);

  return `
  <h1>6. Opleidingsprogramma &amp; Toetsprogramma (${totaalGeplandEC} / ${dossier.kwaliteitskader?.totaalEC || 240} EC)</h1>
  <div class="card">
    <strong>Programma-overzicht:</strong> ${leerjaren.length} leerjaren • ${totaalCursussen} cursussen • Totaal geprogrammeerde studielast: <strong>${totaalGeplandEC} EC</strong> (${totaalGeplandEC * 28} uur) • Streefomvang: ${dossier.kwaliteitskader?.totaalEC || 240} EC
  </div>
  ${
    leerjaren.length === 0
      ? "<p class='muted'>Nog geen leerjaren of cursussen ingericht.</p>"
      : leerjaren
          .map((lj) => {
            const yearEc = (lj.modules || []).reduce((s, m) => s + (m.ec || 0), 0);
            return `
            <h2>Leerjaar ${lj.jaar}: ${escapeHtml(lj.titel)} (${yearEc} / ${lj.totaalEC || 60} EC • Niveau: ${escapeHtml(lj.niveau)} • Miller-focus: ${escapeHtml(lj.millerFocus)})</h2>
            ${
              !lj.modules?.length
                ? "<p class='muted'>Geen cursussen in dit leerjaar.</p>"
                : lj.modules
                    .map((m) => renderOpleidingsprogrammaCourseCard({ ...m, leerjaar: lj.jaar }, dossier))
                    .join("")
            }`;
          })
          .join("")
  }`;
}

export function renderSingleCursusBoksaHtml(
  module: ModuleDetail,
  dossier: CurriculumDossier
): string {
  const k = module.cursusBoksa?.knowledge || module.boksa?.knowledge || [];
  const s = module.cursusBoksa?.skills || module.boksa?.skills || [];
  const a = module.cursusBoksa?.attitude || module.boksa?.attitudes || [];
  const pis = module.leerprestaties || [];
  const { matchedKerntaken, matchedDeeltaken } = resolveModuleLinkedDeeltakenAndPrestaties(
    module,
    dossier
  );
  const linkedThemas = resolveModuleLinkedThemas(module, dossier);
  const weken = module.aantalWeken || getWeeksForModule(module);
  const studielast = module.studiebelastingUur || (module.ec || 5) * 28;
  const lit = module.onderwijsmateriaal?.literatuurEnBronnen || [];
  const opdrachten = module.onderwijsmateriaal?.praktijkopdrachten || [];
  const rubrics = module.onderwijsmateriaal?.rubrics || [];
  const toetsmatrijs = module.toetsing?.toetsmatrijs || [];

  return `
  <h2>[${escapeHtml(module.code)}] ${escapeHtml(module.titel)} (${module.ec} EC • Leerjaar ${module.leerjaar || 1})</h2>
  <table>
    <tr><th style="width:26%">Cursuskenmerk</th><th>Volledige Specificatie</th></tr>
    <tr><td><strong>Identificatie &amp; Omvang</strong></td><td>Code: <strong>${escapeHtml(module.code)}</strong>${module.institutioneleCode ? ` • Institutionele code: ${escapeHtml(module.institutioneleCode)}` : ""} • ${module.ec} EC (${studielast} uur) • ${escapeHtml(module.periode || "Blok 1")} (${weken} lesweken) • Interdisciplinair: ${module.isInterdisciplinair ? "Ja" : "Nee"}</td></tr>
    <tr><td><strong>Niveaus</strong></td><td>Niveau: <strong>${escapeHtml(module.niveau || "-")}</strong> • ZelCom: <strong>${escapeHtml(module.zelcomNiveau || "-")}</strong> • Miller: <strong>${escapeHtml(module.millerNiveau || "-")}</strong></td></tr>
    <tr><td><strong>Cursusomschrijving</strong></td><td>${formatRichTextToHtml(module.korteBeschrijving)}</td></tr>
    <tr><td><strong>Gekoppelde Strategische Thema&apos;s</strong></td><td>${
      linkedThemas.length > 0
        ? linkedThemas.map((st) => `<strong>${escapeHtml(st.code)}</strong> (${escapeHtml(st.titel)})`).join(" • ")
        : escapeHtml((module.gekoppeldeStrategischeThemas || module.strategischeThemas || []).join(", ") || "-")
    }</td></tr>
    <tr><td><strong>Gekoppelde Kerntaken &amp; Deeltaken</strong></td><td>
      ${matchedKerntaken.length ? `<strong>Kerntaken:</strong> ${matchedKerntaken.map((kt) => `${escapeHtml(kt.code)} (${escapeHtml(kt.titel)})`).join("; ")}<br/>` : ""}
      ${
        matchedDeeltaken.length > 0
          ? matchedDeeltaken
              .map(
                (dt) =>
                  `<strong>[${escapeHtml(dt.code)}] ${escapeHtml(dt.titel)}:</strong> ${escapeHtml(dt.beschrijving || "")}` +
                  (dt.prestaties.length
                    ? `<ul>${dt.prestaties
                        .map(
                          (ep: any) =>
                            `<li><strong>${escapeHtml(ep.code)} (${escapeHtml(ep.titel || "Prestatie")}):</strong> ${escapeHtml(ep.omschrijving || ep.beschrijving || "")}${ep.toetscriterium || ep.toetscriteria ? ` <em>(Toetscriterium: ${escapeHtml(ep.toetscriterium || ep.toetscriteria)})</em>` : ""}</li>`
                        )
                        .join("")}</ul>`
                    : "")
              )
              .join("")
          : escapeHtml((module.gekoppeldeDeeltaken || []).join(", ") || "-")
      }
    </td></tr>
    ${
      module.vooronderzoekAnalyse
        ? `<tr><td><strong>Vooronderzoek &amp; Ingangseisen</strong></td><td><strong>Beroepsrelevantie:</strong> ${multilineHtml(module.vooronderzoekAnalyse.beroepsrelevantie)}<br/><strong>Kerntakenanalyse:</strong> ${multilineHtml(module.vooronderzoekAnalyse.kerntakenAnalyse)}<br/><strong>Ingangseisen:</strong> ${multilineHtml(module.vooronderzoekAnalyse.ingangseisen)}</td></tr>`
        : ""
    }
    ${
      module.oktModelFasering
        ? `<tr><td><strong>OKT-Model Fasering</strong></td><td><strong>Ontwerp:</strong> ${multilineHtml(module.oktModelFasering.ontwerp)}<br/><strong>Ontwikkeling:</strong> ${multilineHtml(module.oktModelFasering.ontwikkeling)}<br/><strong>Implementatie:</strong> ${multilineHtml(module.oktModelFasering.implementatie)}<br/><strong>Evaluatie:</strong> ${multilineHtml(module.oktModelFasering.evaluatie)}</td></tr>`
        : ""
    }
  </table>

  <h3>Cursus-BOKSA (Body of Knowledge, Skills &amp; Attitude)</h3>
  <table>
    <tr>
      <th style="width:33%">Kennis (Knowledge — ${k.length})</th>
      <th style="width:33%">Vaardigheden (Skills — ${s.length})</th>
      <th style="width:34%">Houding (Attitude — ${a.length})</th>
    </tr>
    <tr>
      <td>${k.length ? `<ul>${k.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>` : "<p class='muted'>Geen kennisitems ingevuld.</p>"}</td>
      <td>${s.length ? `<ul>${s.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>` : "<p class='muted'>Geen vaardigheidsitems ingevuld.</p>"}</td>
      <td>${a.length ? `<ul>${a.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>` : "<p class='muted'>Geen houdingsitems ingevuld.</p>"}</td>
    </tr>
  </table>

  <h3>Prestatie-indicatoren (${pis.length}) — Integraal</h3>
  ${
    pis.length === 0
      ? "<p class='muted'>Nog geen prestatie-indicatoren opgesteld.</p>"
      : `<table>
          <tr>
            <th style="width:12%">PI Code &amp; Koppelingen</th>
            <th style="width:32%">Formulering &amp; Toelichting</th>
            <th style="width:14%">Miller &amp; Bloom</th>
            <th style="width:22%">Toetsing &amp; Criteria</th>
            <th style="width:20%">BOKSA-Aansluiting</th>
          </tr>
          ${pis
            .map((pi) => {
              const criteria = pi.beoordelingscriteria || [];
              return `<tr>
                <td>
                  <strong>${escapeHtml(pi.code)}</strong><br/>
                  ${pi.gekoppeldeDeeltaakCode ? `<span class="muted">Deeltaak: ${escapeHtml(pi.gekoppeldeDeeltaakCode)}</span><br/>` : ""}
                  ${pi.gekoppeldePrestatieCode ? `<span class="muted">Prestatie: ${escapeHtml(pi.gekoppeldePrestatieCode)}</span><br/>` : ""}
                  ${pi.strategischeThemas?.length ? `<span class="muted">ST: ${escapeHtml(pi.strategischeThemas.join(", "))}</span>` : ""}
                </td>
                <td>
                  <p><strong>${multilineHtml(pi.formulering || pi.beschrijving || "-")}</strong></p>
                  ${pi.beschrijving && pi.formulering && pi.beschrijving !== pi.formulering ? `<p>${multilineHtml(pi.beschrijving)}</p>` : ""}
                  ${pi.prestatieReferentie ? `<p class="muted"><strong>Bronprestatie:</strong> ${escapeHtml(pi.prestatieReferentie)}</p>` : ""}
                </td>
                <td>
                  <strong>${escapeHtml(pi.millerNiveau)}</strong><br/>
                  <span class="muted">Werkwoord: ${escapeHtml(pi.bloomWerkwoord || "-")}</span>
                </td>
                <td>
                  ${pi.toetsing ? `<p><strong>Toetsing:</strong> ${multilineHtml(pi.toetsing)}</p>` : ""}
                  ${pi.toetscriterium ? `<p><strong>Toetscriterium:</strong> ${multilineHtml(pi.toetscriterium)}</p>` : ""}
                  ${criteria.length ? `<strong>Beoordelingscriteria:</strong><ul>${criteria.map((c) => `<li>${escapeHtml(c)}</li>`).join("")}</ul>` : ""}
                </td>
                <td>
                  ${
                    pi.boksaAansluiting
                      ? `<strong>Kennis:</strong> ${multilineHtml(pi.boksaAansluiting.kennis)}<br/>
                         <strong>Vaardigheid:</strong> ${multilineHtml(pi.boksaAansluiting.vaardigheid)}<br/>
                         <strong>Houding:</strong> ${multilineHtml(pi.boksaAansluiting.houding)}`
                      : "<span class='muted'>-</span>"
                  }
                </td>
              </tr>`;
            })
            .join("")}
        </table>`
  }

  ${
    mToetsingHtml(module.toetsing, toetsmatrijs) +
    mMaterialHtml(lit, opdrachten, rubrics)
  }`;
}

function mToetsingHtml(toetsing: ModuleDetail["toetsing"] | undefined, toetsmatrijs: any[]): string {
  if (!toetsing && !toetsmatrijs.length) return "";
  return `
    <h3>Cursustoetsing &amp; Toetsmatrijs-overzicht</h3>
    <table>
      <tr><th style="width:24%">Onderdeel</th><th>Specificatie</th></tr>
      <tr><td><strong>Toetsvorm</strong></td><td>${escapeHtml(toetsing?.toetsvorm || "-")}</td></tr>
      <tr><td><strong>Miller-niveau</strong></td><td>${escapeHtml(toetsing?.millerNiveau || "-")}</td></tr>
      <tr><td><strong>Beoordelingsschaal</strong></td><td>${escapeHtml(toetsing?.beoordelingsschaal || "-")}</td></tr>
    </table>
    ${
      toetsmatrijs.length > 0
        ? `<table>
            <tr><th>Aspect</th><th style="width:12%">Weging</th><th style="width:16%">Miller</th><th>Criterium</th></tr>
            ${toetsmatrijs
              .map(
                (tm) =>
                  `<tr><td>${escapeHtml(tm.aspect)}</td><td>${escapeHtml(tm.weging)}</td><td>${escapeHtml(tm.millerNiveau)}</td><td>${escapeHtml(tm.criterium)}</td></tr>`
              )
              .join("")}
          </table>`
        : ""
    }`;
}

function mMaterialHtml(lit: string[], opdrachten: any[], rubrics: any[]): string {
  if (!lit.length && !opdrachten.length && !rubrics.length) return "";
  return `
    <h3>Onderwijsmateriaal, Literatuur &amp; Rubrics</h3>
    ${lit.length ? `<h4>Literatuur &amp; Bronnen</h4><ul>${lit.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>` : ""}
    ${
      opdrachten.length
        ? `<h4>Praktijkopdrachten</h4>
           <table>
             <tr><th>Titel</th><th>Doel</th><th>Stappen / Onderdelen</th><th>Eindresultaat</th></tr>
             ${opdrachten
               .map(
                 (op) =>
                   `<tr><td><strong>${escapeHtml(op.titel)}</strong></td><td>${multilineHtml(op.doel)}</td><td><ul>${(op.stappen || []).map((s: string) => `<li>${escapeHtml(s)}</li>`).join("")}</ul></td><td>${multilineHtml(op.eindresultaat)}</td></tr>`
               )
               .join("")}
           </table>`
        : ""
    }
    ${
      rubrics.length
        ? `<h4>Cursus Rubrics</h4>
           <table>
             <tr><th>Criterium</th><th>Onvoldoende</th><th>Voldoende</th><th>Goed</th></tr>
             ${rubrics
               .map(
                 (r) =>
                   `<tr><td><strong>${escapeHtml(r.criterium)}</strong></td><td>${multilineHtml(r.onvoldoende)}</td><td>${multilineHtml(r.voldoende)}</td><td>${multilineHtml(r.goed)}</td></tr>`
               )
               .join("")}
           </table>`
        : ""
    }`;
}

function renderStep7Html(dossier: CurriculumDossier): string {
  const modules = getAllModulesWithYear(dossier);
  return `
  <h1>7. Cursus BOKSA &amp; Prestatie-indicatoren (${modules.length} cursussen)</h1>
  ${
    modules.length === 0
      ? "<p class='muted'>Nog geen cursussen om BOKSA en prestatie-indicatoren weer te geven.</p>"
      : modules
          .map(
            (m, idx) =>
              `<div class="${idx > 0 ? "page-break-before" : ""}">${renderSingleCursusBoksaHtml(m, dossier)}</div>`
          )
          .join("")
  }`;
}

function renderStep8Html(dossier: CurriculumDossier): string {
  const modules = getAllModulesWithYear(dossier);
  const opleiding = dossier.beroepsprofiel?.opleiding || dossier.beroepsprofiel?.titel || "HBO Opleiding";
  return `
  <h1>8. Toetsdossier &amp; Toetsplan (HBS Format — Integraal, ${modules.length} cursussen)</h1>
  ${
    modules.length === 0
      ? "<p class='muted'>Nog geen cursussen voor toetsdossiers.</p>"
      : modules
          .map((m, idx) => {
            const td = m.toetsdossier || getOrGenerateToetsdossier(m, dossier);
            return `<div class="${idx > 0 ? "page-break-before" : ""}">${generateToetsdossierHtml(td, m, opleiding)}</div>`;
          })
          .join("")
  }`;
}

function formatPiReferencesList(codes: string[] | undefined, module: ModuleDetail): string {
  const list = codes || [];
  if (list.length === 0) return "<span class='muted'>Geen</span>";
  const pis = module.leerprestaties || [];
  return `<ul>${list
    .map((code) => {
      const match = pis.find(
        (pi) => normalizeTaskCode(pi.code) === normalizeTaskCode(code) || pi.id === code
      );
      if (match) {
        return `<li><strong>${escapeHtml(match.code)}:</strong> ${escapeHtml(match.formulering || match.beschrijving || match.prestatieReferentie || "")}</li>`;
      }
      return `<li><strong>${escapeHtml(code)}</strong></li>`;
    })
    .join("")}</ul>`;
}

function formatBoksaBlockHtml(boksa?: { kennis?: string[]; vaardigheden?: string[]; houding?: string[] }): string {
  if (!boksa) return "<span class='muted'>Geen BOKSA-koppeling</span>";
  const k = boksa.kennis || [];
  const v = boksa.vaardigheden || [];
  const h = boksa.houding || [];
  if (!k.length && !v.length && !h.length) return "<span class='muted'>Geen BOKSA-koppeling</span>";
  return `
    ${k.length ? `<div><strong>Kennis:</strong><ul>${k.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul></div>` : ""}
    ${v.length ? `<div><strong>Vaardigheden:</strong><ul>${v.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul></div>` : ""}
    ${h.length ? `<div><strong>Houding:</strong><ul>${h.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul></div>` : ""}
  `;
}

export function renderSingleLeerboogHtml(
  module: ModuleDetail,
  _dossier: CurriculumDossier
): string {
  const weeks = [...(module.weekplanning10Weken || [])].sort((a, b) => a.week - b.week);
  const requiredWeeks = getWeeksForModule(module);
  const totalBogen = Math.max(1, Math.ceil(Math.max(weeks.length, requiredWeeks) / 10));

  const pis = module.leerprestaties || [];
  const k = module.cursusBoksa?.knowledge || module.boksa?.knowledge || [];
  const s = module.cursusBoksa?.skills || module.boksa?.skills || [];
  const a = module.cursusBoksa?.attitude || module.boksa?.attitudes || [];

  let bogenHtml = "";
  if (weeks.length === 0) {
    bogenHtml = "<p class='muted'>Nog geen weekplanning / leerboog uitgewerkt voor deze cursus.</p>";
  } else {
    for (let boog = 1; boog <= totalBogen; boog++) {
      const startW = (boog - 1) * 10 + 1;
      const endW = boog * 10;
      const boogWeeks = weeks.filter((w) => w.week >= startW && w.week <= endW);
      if (boogWeeks.length === 0) continue;

      bogenHtml += `
        <h3>Leerboog ${boog} (Weken ${startW} t/m ${Math.min(endW, weeks[weeks.length - 1]?.week || endW)})</h3>
        ${boogWeeks
          .map(
            (w) => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #d6d3d1;padding-bottom:4px;margin-bottom:6px;">
              <strong>Week ${w.week}${w.weekCode ? ` (${escapeHtml(w.weekCode)})` : ""}: ${escapeHtml(w.thema || "Weekthema")}</strong>
              <span class="badge">Miller: ${escapeHtml(w.millerFocus || module.millerNiveau || "Shows How")} • Toetsing: ${escapeHtml(w.toetsType || "Geen")}</span>
            </div>
            <table>
              <tr><th style="width:24%">Onderdeel</th><th>Volledige Inhoud</th></tr>
              <tr><td><strong>Studiebelasting &amp; Begeleiding</strong></td><td>Zelfstudie: <strong>${w.zelfstudieUren ?? "-"} uur</strong> • Begeleiding / Contact: <strong>${w.begeleidingUren ?? "-"} uur</strong></td></tr>
              <tr><td><strong>Leerdoelen</strong></td><td>${w.leerdoelen?.length ? `<ul>${w.leerdoelen.map((ld) => `<li>${escapeHtml(ld)}</li>`).join("")}</ul>` : "<span class='muted'>-</span>"}</td></tr>
              <tr><td><strong>Werkvormen</strong></td><td>${w.werkvormen?.length ? `<ul>${w.werkvormen.map((wv) => `<li>${escapeHtml(wv)}</li>`).join("")}</ul>` : "<span class='muted'>-</span>"}</td></tr>
              <tr><td><strong>Leeractiviteiten</strong></td><td>${w.leeractiviteiten?.length ? `<ul>${w.leeractiviteiten.map((la) => `<li>${escapeHtml(la)}</li>`).join("")}</ul>` : "<span class='muted'>-</span>"}</td></tr>
              <tr><td><strong>Voorbereiding (Student)</strong></td><td>${multilineHtml(w.voorbereiding)}</td></tr>
              <tr><td><strong>Opleveren / Beroepsproduct</strong></td><td>${multilineHtml(w.opleveren)}</td></tr>
              <tr><td><strong>Toetsing &amp; Formatieve Feedback</strong></td><td><strong>Type:</strong> ${escapeHtml(w.toetsType || "Geen")}<br/><strong>Toetsomschrijving:</strong> ${multilineHtml(w.toetsOmschrijving)}<br/><strong>Formatieve feedback:</strong> ${multilineHtml(w.formatieveFeedback)}</td></tr>
              <tr><td><strong>Gekoppelde Prestatie-indicatoren</strong></td><td>${formatPiReferencesList(w.gekoppeldePrestatieIndicatoren, module)}</td></tr>
              <tr><td><strong>Gekoppelde BOKSA-elementen</strong></td><td>${formatBoksaBlockHtml(w.gekoppeldeBoksa)}</td></tr>
            </table>
          </div>`
          )
          .join("")}`;
    }
  }

  return `
    <h2>[${escapeHtml(module.code)}] ${escapeHtml(module.titel)} (${module.ec} EC • ${escapeHtml(module.periode || "Blok 1")} • ${weeks.length}/${requiredWeeks} weken)</h2>
    <div class="card">
      <p><strong>Cursusomschrijving:</strong> ${multilineHtml(module.korteBeschrijving)}</p>
      <p><strong>ZelCom:</strong> ${escapeHtml(module.zelcomNiveau || "-")} • <strong>Miller:</strong> ${escapeHtml(module.millerNiveau || "-")} • <strong>Gekoppelde Deeltaken:</strong> ${escapeHtml((module.gekoppeldeDeeltaken || []).join(", ") || "-")}</p>
      ${
        pis.length > 0
          ? `<p><strong>Prestatie-indicatoren van deze cursus (${pis.length}):</strong></p><ul>${pis
              .map((pi) => `<li><strong>${escapeHtml(pi.code)} (${escapeHtml(pi.millerNiveau)}):</strong> ${escapeHtml(pi.formulering || pi.beschrijving || "")}</li>`)
              .join("")}</ul>`
          : ""
      }
      ${
        k.length || s.length || a.length
          ? `<p><strong>Cursus-BOKSA Referentie:</strong> Kennis (${k.length}), Vaardigheden (${s.length}), Houding (${a.length})</p>`
          : ""
      }
    </div>
    ${bogenHtml}
  `;
}

function renderStep9Html(dossier: CurriculumDossier): string {
  const modules = getAllModulesWithYear(dossier);
  return `
  <h1>9. Cursusprogramma &amp; Leerbogen (${modules.length} cursussen)</h1>
  ${
    modules.length === 0
      ? "<p class='muted'>Nog geen cursussen voor leerbogen beschikbaar.</p>"
      : modules
          .map(
            (m, idx) =>
              `<div class="${idx > 0 ? "page-break-before" : ""}">${renderSingleLeerboogHtml(m, dossier)}</div>`
          )
          .join("")
  }`;
}

export function renderSingleLesactiviteitenHtml(
  module: ModuleDetail,
  _dossier: CurriculumDossier
): string {
  const weeks = [...(module.weekplanning10Weken || [])].sort((a, b) => a.week - b.week);

  if (weeks.length === 0) {
    return `
      <h2>[${escapeHtml(module.code)}] ${escapeHtml(module.titel)}</h2>
      <p class="muted">Nog geen bijeenkomsten/leerbogen beschikbaar voor deze cursus om lesactiviteiten uit af te leiden.</p>
    `;
  }

  return `
    <h2>[${escapeHtml(module.code)}] ${escapeHtml(module.titel)} (${module.ec} EC • ${weeks.length} bijeenkomsten)</h2>
    <div class="card">
      <strong>Cursuscontext:</strong> Leerjaar ${module.leerjaar || 1} • ${escapeHtml(module.periode || "Blok 1")} • ZelCom: ${escapeHtml(module.zelcomNiveau || "-")} • Miller: ${escapeHtml(module.millerNiveau || "-")} • Toetsing: ${escapeHtml(module.toetsing?.toetsvorm || "-")}
    </div>
    ${weeks
      .map((w: WeekPlanningItem) => {
        const lesopbouw = w.lesopbouw || generateSmartLessonPlan(w, module);
        const activiteiten =
          lesopbouw.activiteiten && lesopbouw.activiteiten.length > 0
            ? lesopbouw.activiteiten
            : generateSmartLessonActivities(w, module);

        const piCodes =
          (lesopbouw.gekoppeldePrestatieIndicatoren &&
          lesopbouw.gekoppeldePrestatieIndicatoren.length > 0
            ? lesopbouw.gekoppeldePrestatieIndicatoren
            : w.gekoppeldePrestatieIndicatoren) || [];

        const boksaMerged = {
          kennis: lesopbouw.gekoppeldeBoksa?.kennis || w.gekoppeldeBoksa?.kennis || [],
          vaardigheden:
            lesopbouw.gekoppeldeBoksa?.vaardigheden || w.gekoppeldeBoksa?.vaardigheden || [],
          houding: lesopbouw.gekoppeldeBoksa?.houding || w.gekoppeldeBoksa?.houding || [],
        };

        return `
          <div class="card" style="margin-bottom: 16px;">
            <h3 style="margin-top:0;color:#065f46;border-bottom:1px solid #d6d3d1;padding-bottom:4px;">
              Week ${w.week}${w.weekCode ? ` (${escapeHtml(w.weekCode)})` : ""}: ${escapeHtml(lesopbouw.titel || w.thema)}
            </h3>

            <table>
              <tr><th style="width:24%">Lesontwerp-kenmerk</th><th>Volledige Specificatie</th></tr>
              <tr><td><strong>Weekthema &amp; Duur</strong></td><td>${escapeHtml(w.thema || "-")} • Contactduur: <strong>${lesopbouw.duurMinuten || 180} minuten</strong> • Zelfstudie: ${w.zelfstudieUren ?? "-"} uur • Begeleiding: ${w.begeleidingUren ?? "-"} uur</td></tr>
              <tr><td><strong>Werkvorm &amp; Activerend Principe</strong></td><td><strong>Werkvormtitel:</strong> ${escapeHtml(lesopbouw.werkvormTitel || "-")}<br/><strong>Activerend principe:</strong> ${escapeHtml(lesopbouw.activerendPrincipe || "-")}</td></tr>
              <tr><td><strong>Toetsing &amp; Formatieve Meetlat</strong></td><td><strong>Toetstype:</strong> ${escapeHtml(lesopbouw.toetsType || w.toetsType || "Geen")}<br/><strong>Toetsomschrijving:</strong> ${multilineHtml(lesopbouw.toetsOmschrijving || w.toetsOmschrijving)}<br/><strong>Formatieve meetlat:</strong> ${multilineHtml(lesopbouw.formatieveMeetlat)}</td></tr>
              <tr><td><strong>Docentrol &amp; Studentrol</strong></td><td><strong>Docentrol:</strong> ${multilineHtml(lesopbouw.docentRol)}<br/><strong>Studentrol:</strong> ${multilineHtml(lesopbouw.studentRol)}</td></tr>
              <tr><td><strong>Week-leerdoelen &amp; Voorbereiding</strong></td><td>
                ${w.leerdoelen?.length ? `<strong>Leerdoelen:</strong><ul>${w.leerdoelen.map((ld) => `<li>${escapeHtml(ld)}</li>`).join("")}</ul>` : ""}
                ${w.voorbereiding ? `<p><strong>Voorbereiding:</strong> ${multilineHtml(w.voorbereiding)}</p>` : ""}
                ${w.opleveren ? `<p><strong>Opleveren:</strong> ${multilineHtml(w.opleveren)}</p>` : ""}
              </td></tr>
              <tr><td><strong>Benodigde Materialen</strong></td><td>${lesopbouw.benodigdeMaterialen?.length ? `<ul>${lesopbouw.benodigdeMaterialen.map((mat) => `<li>${escapeHtml(mat)}</li>`).join("")}</ul>` : "<span class='muted'>-</span>"}</td></tr>
              <tr><td><strong>Gekoppelde Prestatie-indicatoren</strong></td><td>${formatPiReferencesList(piCodes, module)}</td></tr>
              <tr><td><strong>Gekoppelde BOKSA</strong></td><td>${formatBoksaBlockHtml(boksaMerged)}</td></tr>
            </table>

            <h4>5-Fasen Didactische Opbouw (Integraal)</h4>
            <table>
              <tr><th style="width:22%">Lesfase</th><th>Uitwerking</th></tr>
              <tr><td><strong>Fase 1: Activatie</strong></td><td>${multilineHtml(lesopbouw.fasen?.fase1Activatie)}</td></tr>
              <tr><td><strong>Fase 2: Instructie</strong></td><td>${multilineHtml(lesopbouw.fasen?.fase2Instructie)}</td></tr>
              <tr><td><strong>Fase 3: Beroepsverwerking</strong></td><td>${multilineHtml(lesopbouw.fasen?.fase3Verwerking)}</td></tr>
              <tr><td><strong>Fase 4: Formatieve Check</strong></td><td>${multilineHtml(lesopbouw.fasen?.fase4Formatief)}</td></tr>
              <tr><td><strong>Fase 5: Transfer &amp; Vooruitblik</strong></td><td>${multilineHtml(lesopbouw.fasen?.fase5Vooruitblik)}</td></tr>
            </table>

            <h4>Gedetailleerde Lesactiviteiten (${activiteiten.length})</h4>
            <table>
              <tr>
                <th style="width:14%">Code &amp; Fase</th>
                <th style="width:22%">Activiteit &amp; Werkvorm</th>
                <th style="width:32%">Beschrijving &amp; Specifieke Lesdoelen</th>
                <th style="width:16%">PI, BOKSA &amp; Toetsing</th>
                <th style="width:16%">Docent- &amp; Studentrol</th>
              </tr>
              ${activiteiten
                .map(
                  (act) => `<tr>
                    <td>
                      <strong>${escapeHtml(act.code || "-")}</strong><br/>
                      <span class="badge">${escapeHtml(act.fase)}</span><br/>
                      <span class="muted">${act.duurMinuten} min</span>
                      ${act.toetsCode ? `<br/><span class="muted">Toetscode: ${escapeHtml(act.toetsCode)}</span>` : ""}
                    </td>
                    <td>
                      <strong>${escapeHtml(act.titel)}</strong><br/>
                      <span class="muted">Werkvorm: ${escapeHtml(act.werkvorm)}</span>
                    </td>
                    <td>
                      <p>${multilineHtml(act.beschrijving)}</p>
                      ${
                        act.specifiekeLesdoelen?.length
                          ? `<strong>Specifieke lesdoelen:</strong><ul>${act.specifiekeLesdoelen.map((ld) => `<li>${escapeHtml(ld)}</li>`).join("")}</ul>`
                          : ""
                      }
                    </td>
                    <td>
                      <strong>Toets:</strong> ${escapeHtml(act.toetsType)}${act.isFormatief ? " (Formatief)" : ""}<br/>
                      ${act.formatieveAanpak ? `<span class="muted">${escapeHtml(act.formatieveAanpak)}</span><br/>` : ""}
                      ${act.gekoppeldePrestatieIndicator ? `<strong>PI:</strong> ${escapeHtml(act.gekoppeldePrestatieIndicator)}<br/>` : ""}
                      ${act.gekoppeldeBoksaType || act.gekoppeldBoksaItem ? `<strong>BOKSA (${escapeHtml(act.gekoppeldeBoksaType || "Algemeen")}):</strong> ${escapeHtml(act.gekoppeldBoksaItem || "-")}` : ""}
                    </td>
                    <td>
                      <strong>Docent:</strong> ${multilineHtml(act.docentRol)}<br/>
                      <strong>Student:</strong> ${multilineHtml(act.studentRol)}
                    </td>
                  </tr>`
                )
                .join("")}
            </table>
          </div>`;
      })
      .join("")}
  `;
}

function renderStep10Html(dossier: CurriculumDossier): string {
  const modules = getAllModulesWithYear(dossier);
  return `
  <h1>10. Lesactiviteiten, Didactiek &amp; Toetsing (${modules.length} cursussen)</h1>
  ${
    modules.length === 0
      ? "<p class='muted'>Nog geen cursussen beschikbaar.</p>"
      : modules
          .map(
            (m, idx) =>
              `<div class="${idx > 0 ? "page-break-before" : ""}">${renderSingleLesactiviteitenHtml(m, dossier)}</div>`
          )
          .join("")
  }`;
}

function renderStep11Html(dossier: CurriculumDossier): string {
  const acc = dossier.accreditatieDossier || generateNvaoAccreditatieDossier(dossier);
  const standaarden = [
    acc.standaarden.standaard1,
    acc.standaarden.standaard2,
    acc.standaarden.standaard3,
    acc.standaarden.standaard4,
  ];
  return `
  <h1>11. NVAO Accreditatie &amp; Kwaliteitsborging</h1>
  <div class="meta-box">
    <strong>Eindoordeel Zelfevaluatie:</strong> ${escapeHtml(acc.eindoordeel)} •
    <strong>Instelling:</strong> ${escapeHtml(acc.instellingsnaam)} •
    <strong>Graad:</strong> ${escapeHtml(acc.graadEnNiveau)} •
    <strong>Versie:</strong> ${escapeHtml(acc.versie)} (${escapeHtml(acc.datumVaststelling)})
  </div>
  <h2>Inleiding &amp; Kwaliteitsvisie</h2>
  ${formatRichTextToHtml(acc.inleidingEnContext)}
  ${formatRichTextToHtml(acc.visieOpOnderwijsEnKwaliteit)}
  ${standaarden
    .map(
      (st) => `
    <h2>Standaard ${st.standaardNummer}: ${escapeHtml(st.standaardTitel)} — Oordeel: ${escapeHtml(st.oordeel)}</h2>
    <p class="muted"><strong>NVAO-kader:</strong> ${multilineHtml(st.nvaoKaderBeschrijving)}</p>
    ${formatRichTextToHtml(st.kernargumentatie)}
    <table>
      <tr><th>Criterium</th><th>Toelichting &amp; Bewijsstukken</th><th>Status</th></tr>
      ${st.onderbouwingOnderdelen
        .map(
          (o) => `<tr>
            <td><strong>${escapeHtml(o.criterium)}</strong></td>
            <td>${multilineHtml(o.toelichting)}<br/><span class="muted">Bewijs: ${escapeHtml(o.bewijsstukkenUitDossier.join(", "))}</span></td>
            <td>${escapeHtml(o.status)}</td>
          </tr>`
        )
        .join("")}
    </table>
    ${st.sterkePunten?.length ? `<p><strong>Sterke punten:</strong></p><ul>${st.sterkePunten.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>` : ""}
    ${st.ontwikkelpunten?.length ? `<p><strong>Ontwikkelpunten:</strong></p><ul>${st.ontwikkelpunten.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>` : ""}
    ${st.bewijsstukkenLijst?.length ? `<p class="muted"><strong>Overzicht bewijsstukken:</strong> ${escapeHtml(st.bewijsstukkenLijst.join(", "))}</p>` : ""}`
    )
    .join("")}
  <h2>Examencommissie &amp; Beroepenveldcommissie</h2>
  <table>
    <tr><th style="width:28%">Governance-onderdeel</th><th>Borging</th></tr>
    <tr><td>Examencommissie (samenstelling &amp; toezicht)</td><td>${multilineHtml(acc.examencommissieBorging.samenstellingEnDeskundigheid)}<br/>${multilineHtml(acc.examencommissieBorging.borgingToetsingEnEindniveau)}</td></tr>
    <tr><td>Steekproef &amp; AI/Fraudeprotocol</td><td>${multilineHtml(acc.examencommissieBorging.steekproefsgewijzeControle)}<br/>${multilineHtml(acc.examencommissieBorging.fraudeEnOnregelmatigheden)}</td></tr>
    <tr><td>Beroepenveldcommissie (BVC)</td><td>${multilineHtml(acc.werkveldBetrokkenheid.beroepenveldcommissie)}<br/><strong>Frequentie &amp; inbreng:</strong> ${multilineHtml(acc.werkveldBetrokkenheid.frequentieEnInbreng)}<br/><strong>Actualiteit &amp; innovatie:</strong> ${multilineHtml(acc.werkveldBetrokkenheid.actualiteitEnInnovatie)}</td></tr>
  </table>
  <h2>Synthese &amp; Toekomstvisie</h2>
  ${formatRichTextToHtml(acc.syntheseEnToekomstvisie)}`;
}

// =====================================================================
// PUBLIEKE HTML GENERATOREN (VOLLEDIG DOSSIER & INDIVIDUELE ONDERDELEN)
// =====================================================================

export function generateFullDossierHtml(dossier: CurriculumDossier): string {
  const p = dossier.beroepsprofiel;
  const opleiding = p.opleiding || p.titel || "HBO Opleiding";

  const body = `
    ${renderDocumentHeaderBox("Integraal HBO Curriculumdossier", opleiding, dossier)}
    ${renderStep1Html(dossier)}
    <div class="page-break-before">${renderStep2Html(dossier)}</div>
    <div class="page-break-before">${renderStep3Html(dossier)}</div>
    <div class="page-break-before">${renderStep4Html(dossier)}</div>
    <div class="page-break-before">${renderStep5Html(dossier)}</div>
    <div class="page-break-before">${renderStep6Html(dossier)}</div>
    <div class="page-break-before">${renderStep7Html(dossier)}</div>
    <div class="page-break-before">${renderStep8Html(dossier)}</div>
    <div class="page-break-before">${renderStep9Html(dossier)}</div>
    <div class="page-break-before">${renderStep10Html(dossier)}</div>
    <div class="page-break-before">${renderStep11Html(dossier)}</div>
  `;

  return wrapHtmlDocument(`${opleiding} — Integraal Curriculumdossier`, body);
}

export function generateOpleidingsprogrammaHtml(dossier: CurriculumDossier): string {
  const p = dossier.beroepsprofiel;
  const opleiding = p.opleiding || p.titel || "HBO Opleiding";
  const header = renderDocumentHeaderBox(
    "Opleidingsprogramma & Toetsprogramma",
    `Opleidingsprogramma — ${opleiding}`,
    dossier
  );
  return wrapHtmlDocument(`Opleidingsprogramma ${opleiding}`, header + renderStep6Html(dossier));
}

export function generateCursusBoksaHtml(
  module: ModuleDetail,
  dossier: CurriculumDossier
): string {
  const header = renderDocumentHeaderBox(
    "Cursus, BOKSA & Prestatie-indicatoren",
    `${module.code} ${module.titel}`,
    dossier,
    `Cursusomvang: ${module.ec} EC (${module.studiebelastingUur || module.ec * 28} uur) • Leerjaar ${module.leerjaar || 1} • ${escapeHtml(module.periode || "")}`
  );
  return wrapHtmlDocument(
    `Cursus en BOKSA ${module.code} ${module.titel}`,
    header + renderSingleCursusBoksaHtml(module, dossier)
  );
}

export function generateAllCursusBoksaHtml(dossier: CurriculumDossier): string {
  const opleiding = dossier.beroepsprofiel?.opleiding || dossier.beroepsprofiel?.titel || "HBO Opleiding";
  const header = renderDocumentHeaderBox(
    "Cursussen, BOKSA & Prestatie-indicatoren (Alle Cursussen)",
    opleiding,
    dossier
  );
  return wrapHtmlDocument(`Cursus en BOKSA ${opleiding}`, header + renderStep7Html(dossier));
}

export function generateLeerboogHtml(
  module: ModuleDetail,
  dossier: CurriculumDossier
): string {
  const header = renderDocumentHeaderBox(
    "Cursusprogramma & Leerbogen",
    `Leerbogen ${module.code} ${module.titel}`,
    dossier,
    `Cursusomvang: ${module.ec} EC • Leerjaar ${module.leerjaar || 1} • ${escapeHtml(module.periode || "")}`
  );
  return wrapHtmlDocument(
    `Leerbogen ${module.code} ${module.titel}`,
    header + renderSingleLeerboogHtml(module, dossier)
  );
}

export function generateAllLeerbogenHtml(dossier: CurriculumDossier): string {
  const opleiding = dossier.beroepsprofiel?.opleiding || dossier.beroepsprofiel?.titel || "HBO Opleiding";
  const header = renderDocumentHeaderBox(
    "Cursusprogramma & Leerbogen (Alle Cursussen)",
    opleiding,
    dossier
  );
  return wrapHtmlDocument(`Leerbogen ${opleiding}`, header + renderStep9Html(dossier));
}

export function generateLesactiviteitenHtml(
  module: ModuleDetail,
  dossier: CurriculumDossier
): string {
  const header = renderDocumentHeaderBox(
    "Lesactiviteiten & 5-Fasen Didactische Opbouw",
    `Lesactiviteiten ${module.code} ${module.titel}`,
    dossier,
    `Cursusomvang: ${module.ec} EC • Leerjaar ${module.leerjaar || 1} • ${escapeHtml(module.periode || "")}`
  );
  return wrapHtmlDocument(
    `Lesactiviteiten ${module.code} ${module.titel}`,
    header + renderSingleLesactiviteitenHtml(module, dossier)
  );
}

export function generateAllLesactiviteitenHtml(dossier: CurriculumDossier): string {
  const opleiding = dossier.beroepsprofiel?.opleiding || dossier.beroepsprofiel?.titel || "HBO Opleiding";
  const header = renderDocumentHeaderBox(
    "Lesactiviteiten & 5-Fasen Didactische Opbouw (Alle Cursussen)",
    opleiding,
    dossier
  );
  return wrapHtmlDocument(`Lesactiviteiten ${opleiding}`, header + renderStep10Html(dossier));
}

export function generateStepReadableHtml(
  step: CurriculumStep | "master",
  dossier: CurriculumDossier
): string {
  const p = dossier.beroepsprofiel;
  const opleiding = p.opleiding || p.titel || "HBO Opleiding";

  if (step === "master") {
    return generateFullDossierHtml(dossier);
  }

  const def = STEP_DEFINITIONS.find((d) => d.step === step);
  const header = renderDocumentHeaderBox(
    def?.titel || `Onderdeel ${step}`,
    opleiding,
    dossier
  );

  let section = "";
  switch (step) {
    case 0:
    case 1:
      section = renderStep1Html(dossier);
      break;
    case 2:
      section = renderStep2Html(dossier);
      break;
    case 3:
      section = renderStep3Html(dossier);
      break;
    case 4:
      section = renderStep4Html(dossier);
      break;
    case 5:
      section = renderStep5Html(dossier);
      break;
    case 6:
      section = renderStep6Html(dossier);
      break;
    case 7:
      section = renderStep7Html(dossier);
      break;
    case 8:
      section = renderStep8Html(dossier);
      break;
    case 9:
      section = renderStep9Html(dossier);
      break;
    case 10:
      section = renderStep10Html(dossier);
      break;
    case 11:
      section = renderStep11Html(dossier);
      break;
  }

  return wrapHtmlDocument(`${opleiding} — ${def?.korteNaam || `Stap ${step}`}`, header + section);
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadWordHtml(html: string, fileName: string) {
  const blob = new Blob(["\ufeff", html], {
    type: "application/msword;charset=utf-8",
  });
  triggerBlobDownload(blob, fileName);
}

export function sanitizeExportBaseName(raw: string): string {
  return (raw || "curriculum_dossier")
    .trim()
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, "_");
}

function getOpleidingTitle(dossier: CurriculumDossier): string {
  return dossier.beroepsprofiel?.opleiding || dossier.beroepsprofiel?.titel || "HBO Opleiding";
}

function getStepExportLabel(step: CurriculumStep): string {
  switch (step) {
    case 1:
      return "Kaders Visie en Missie";
    case 2:
      return "Strategische Themas";
    case 3:
      return "Kerntaken";
    case 4:
      return "Deeltaken";
    case 5:
      return "Prestaties op Eindniveau";
    case 6:
      return "Opleidingsprogramma";
    case 7:
      return "Cursus en BOKSA Alle Cursussen";
    case 8:
      return "Toetsdossiers Alle Cursussen";
    case 9:
      return "Leerbogen Alle Cursussen";
    case 10:
      return "Lesactiviteiten Alle Cursussen";
    case 11:
      return "NVAO Accreditatiedossier";
    default:
      return STEP_DEFINITIONS.find((d) => d.step === step)?.korteNaam || `Onderdeel ${step}`;
  }
}

export function getCurriculumdossierWordFileName(dossier: CurriculumDossier): string {
  return buildCrplnnrFilename("Curriculumdossier", getOpleidingTitle(dossier), "doc");
}

export function getOpleidingsprogrammaWordFileName(dossier: CurriculumDossier): string {
  return buildCrplnnrFilename("Opleidingsprogramma", getOpleidingTitle(dossier), "doc");
}

export function getCursusBoksaWordFileName(module: ModuleDetail): string {
  return buildCrplnnrFilename("Cursus en BOKSA", `${module.code} ${module.titel}`, "doc");
}

export function getAllCursusBoksaWordFileName(dossier: CurriculumDossier): string {
  return buildCrplnnrFilename("Cursus en BOKSA Alle Cursussen", getOpleidingTitle(dossier), "doc");
}

export function getLeerboogWordFileName(module: ModuleDetail): string {
  return buildCrplnnrFilename("Leerbogen", `${module.code} ${module.titel}`, "doc");
}

export function getAllLeerbogenWordFileName(dossier: CurriculumDossier): string {
  return buildCrplnnrFilename("Leerbogen Alle Cursussen", getOpleidingTitle(dossier), "doc");
}

export function getLesactiviteitenWordFileName(module: ModuleDetail): string {
  return buildCrplnnrFilename("Lesactiviteiten", `${module.code} ${module.titel}`, "doc");
}

export function getAllLesactiviteitenWordFileName(dossier: CurriculumDossier): string {
  return buildCrplnnrFilename("Lesactiviteiten Alle Cursussen", getOpleidingTitle(dossier), "doc");
}

export function downloadReadableDossierWord(dossier: CurriculumDossier): string {
  const html = generateFullDossierHtml(dossier);
  const fileName = getCurriculumdossierWordFileName(dossier);
  downloadWordHtml(html, fileName);
  return fileName;
}

export function downloadOpleidingsprogrammaWord(dossier: CurriculumDossier): string {
  const html = generateOpleidingsprogrammaHtml(dossier);
  const fileName = getOpleidingsprogrammaWordFileName(dossier);
  downloadWordHtml(html, fileName);
  return fileName;
}

export function downloadCursusBoksaWord(
  module: ModuleDetail,
  dossier: CurriculumDossier
): string {
  const html = generateCursusBoksaHtml(module, dossier);
  const fileName = getCursusBoksaWordFileName(module);
  downloadWordHtml(html, fileName);
  return fileName;
}

export function downloadAllCursusBoksaWord(dossier: CurriculumDossier): string {
  const html = generateAllCursusBoksaHtml(dossier);
  const fileName = getAllCursusBoksaWordFileName(dossier);
  downloadWordHtml(html, fileName);
  return fileName;
}

export function downloadLeerboogWord(
  module: ModuleDetail,
  dossier: CurriculumDossier
): string {
  const html = generateLeerboogHtml(module, dossier);
  const fileName = getLeerboogWordFileName(module);
  downloadWordHtml(html, fileName);
  return fileName;
}

export function downloadAllLeerbogenWord(dossier: CurriculumDossier): string {
  const html = generateAllLeerbogenHtml(dossier);
  const fileName = getAllLeerbogenWordFileName(dossier);
  downloadWordHtml(html, fileName);
  return fileName;
}

export function downloadLesactiviteitenWord(
  module: ModuleDetail,
  dossier: CurriculumDossier
): string {
  const html = generateLesactiviteitenHtml(module, dossier);
  const fileName = getLesactiviteitenWordFileName(module);
  downloadWordHtml(html, fileName);
  return fileName;
}

export function downloadAllLesactiviteitenWord(dossier: CurriculumDossier): string {
  const html = generateAllLesactiviteitenHtml(dossier);
  const fileName = getAllLesactiviteitenWordFileName(dossier);
  downloadWordHtml(html, fileName);
  return fileName;
}

export function downloadJsonFile(jsonContent: string, fileName: string): void {
  const blob = new Blob([jsonContent], {
    type: "application/json;charset=utf-8",
  });
  triggerBlobDownload(blob, fileName.endsWith(".json") ? fileName : `${fileName}.json`);
}

export function downloadReadableAndJsonDossier(
  dossier: CurriculumDossier,
  jsonString?: string
): void {
  const baseName = sanitizeExportBaseName(getOpleidingTitle(dossier));
  downloadReadableDossierWord(dossier);
  const payload = jsonString || JSON.stringify(dossier, null, 2);
  setTimeout(() => {
    downloadJsonFile(payload, `${baseName}_Curriculumdossier.json`);
  }, 220);
}

export function downloadReadableStepWord(
  step: CurriculumStep,
  dossier: CurriculumDossier
): string {
  const html = generateStepReadableHtml(step, dossier);
  const fileName = buildCrplnnrFilename(
    getStepExportLabel(step),
    getOpleidingTitle(dossier),
    "doc"
  );
  downloadWordHtml(html, fileName);
  return fileName;
}

export function downloadReadableAndJsonStep(
  step: CurriculumStep,
  dossier: CurriculumDossier,
  exportedJsonString: string
): void {
  const def = STEP_DEFINITIONS.find((d) => d.step === step);
  const baseName = sanitizeExportBaseName(
    `${dossier.beroepsprofiel?.opleiding || "curriculum"}_${def?.korteNaam || `stap_${step}`}`
  );
  downloadReadableStepWord(step, dossier);
  setTimeout(() => {
    downloadJsonFile(exportedJsonString, `${baseName}.json`);
  }, 220);
}
