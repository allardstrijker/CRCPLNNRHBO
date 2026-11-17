import {
  CurriculumDossier as Dossier,
  Kerntaak,
  Deeltaak,
  Eindprestatie,
  ModuleDetail,
  WeekPlanningItem,
  LesActiviteit,
  Leerprestatie,
} from "../types";

/**
 * Centraal systeem voor consistente naamgeving, afkortingen en doornummering:
 * - Kerntaak: KT<k> (bijv. KT3)
 * - Deeltaak: DT<k>.<d> (bijv. DT3.2)
 * - Prestatie: P<k>.<d>.<p> (bijv. P3.2.4)
 * - Prestatie-indicator: PI<k>.<d>.<p>.<i> (bijv. PI3.2.4.1)
 * - Cursus: C<c> (bijv. C6)
 * - Week: W<c>.<w> (bijv. W6.3)
 * - Leeractiviteit: LA<c>.<w>.<a> (bijv. LA6.3.1)
 * - Toets: T<c>.<w>.<t> (bijv. T6.3.4)
 */

export function formatKerntaakCode(kIndex: number): string {
  return `KT${Math.max(1, Math.round(kIndex))}`;
}

export function formatDeeltaakCode(kIndex: number, dIndex: number): string {
  return `DT${Math.max(1, Math.round(kIndex))}.${Math.max(1, Math.round(dIndex))}`;
}

export function formatPrestatieCode(kIndex: number, dIndex: number, pIndex: number): string {
  return `P${Math.max(1, Math.round(kIndex))}.${Math.max(1, Math.round(dIndex))}.${Math.max(1, Math.round(pIndex))}`;
}

export function formatPrestatieIndicatorCode(
  kIndex: number,
  dIndex: number,
  pIndex: number,
  piIndex: number
): string {
  return `PI${Math.max(1, Math.round(kIndex))}.${Math.max(1, Math.round(dIndex))}.${Math.max(1, Math.round(pIndex))}.${Math.max(1, Math.round(piIndex))}`;
}

export function formatCursusCode(cIndex: number): string {
  return `C${Math.max(1, Math.round(cIndex))}`;
}

export function formatWeekCode(cIndex: number, wIndex: number): string {
  return `W${Math.max(1, Math.round(cIndex))}.${Math.max(1, Math.round(wIndex))}`;
}

export function formatLeeractiviteitCode(cIndex: number, wIndex: number, aIndex: number): string {
  return `LA${Math.max(1, Math.round(cIndex))}.${Math.max(1, Math.round(wIndex))}.${Math.max(1, Math.round(aIndex))}`;
}

export function formatToetsCode(cIndex: number, wIndex: number, tIndex: number): string {
  return `T${Math.max(1, Math.round(cIndex))}.${Math.max(1, Math.round(wIndex))}.${Math.max(1, Math.round(tIndex))}`;
}

/**
 * Bepaalt het cursusnummer voor een module:
 * 1. Expliciet cursusNummer (bijv. 6)
 * 2. C-prefix in code (bijv. "C6" -> 6)
 * 3. Index in alle modules van het dossier (+ 1)
 */
export function getCourseNumber(
  module: Partial<ModuleDetail> | null | undefined,
  allModules?: ModuleDetail[]
): number {
  if (!module) return 1;

  if (typeof module.cursusNummer === "number" && module.cursusNummer > 0) {
    return module.cursusNummer;
  }

  const code = (module.code || "").trim();
  const cMatch = code.match(/^C(\d+)\b/i);
  if (cMatch) {
    const n = parseInt(cMatch[1], 10);
    if (!isNaN(n) && n > 0) return n;
  }

  if (allModules && allModules.length > 0) {
    const idx = allModules.findIndex(
      (m) => (module.id && m.id === module.id) || (code && m.code === code)
    );
    if (idx >= 0) return idx + 1;
  }

  return 1;
}

/**
 * Parseert kerntaak code naar het nummer k (bijv. "KT3" -> 3)
 */
export function parseKerntaakNumber(code: string, fallbackK: number = 1): number {
  if (!code) return fallbackK;
  const match = code.match(/(?:KT)?\s*(\d+)/i);
  if (match) {
    return parseInt(match[1], 10) || fallbackK;
  }
  return fallbackK;
}

/**
 * Parseert deeltaak code naar componenten { k, d, ktNum, dtNum }
 */
export function parseDeeltaakNumbers(
  code: string,
  fallbackK: number = 1,
  fallbackD: number = 1
): { k: number; d: number; ktNum: number; dtNum: number } {
  if (!code) return { k: fallbackK, d: fallbackD, ktNum: fallbackK, dtNum: fallbackD };
  const match = code.match(/(?:KT|DT)?\s*(\d+)\.(\d+)/i);
  if (match) {
    const k = parseInt(match[1], 10) || fallbackK;
    const d = parseInt(match[2], 10) || fallbackD;
    return {
      k,
      d,
      ktNum: k,
      dtNum: d,
    };
  }
  return { k: fallbackK, d: fallbackD, ktNum: fallbackK, dtNum: fallbackD };
}

/**
 * Parseert prestatie code naar componenten { k, d, p }
 */
export function parsePrestatieNumbers(
  code: string,
  fallbackK: number = 1,
  fallbackD: number = 1,
  fallbackP: number = 1
): { k: number; d: number; p: number } {
  if (!code) return { k: fallbackK, d: fallbackD, p: fallbackP };

  // Nieuwe standaard: P3.2.4
  const stdMatch = code.match(/^P\s*(\d+)\.(\d+)\.(\d+)/i);
  if (stdMatch) {
    return {
      k: parseInt(stdMatch[1], 10) || fallbackK,
      d: parseInt(stdMatch[2], 10) || fallbackD,
      p: parseInt(stdMatch[3], 10) || fallbackP,
    };
  }

  // Oude varianten: KT1.1.P1 of DT1.1.P1
  const legacyMatch = code.match(/(?:KT|DT)?\s*(\d+)\.(\d+)\.P(\d+)/i);
  if (legacyMatch) {
    return {
      k: parseInt(legacyMatch[1], 10) || fallbackK,
      d: parseInt(legacyMatch[2], 10) || fallbackD,
      p: parseInt(legacyMatch[3], 10) || fallbackP,
    };
  }

  // Prestatie indicator referentie zoals PI3.1a
  const piMatch = code.match(/PI\s*(\d+)\.(\d+)/i);
  if (piMatch) {
    return {
      k: parseInt(piMatch[1], 10) || fallbackK,
      d: parseInt(piMatch[2], 10) || fallbackD,
      p: fallbackP,
    };
  }

  return { k: fallbackK, d: fallbackD, p: fallbackP };
}

export function stripSequencePrefix(text: string): string {
  const cleaned = String(text || "")
    .replace(/^(?:(?:stap|fase|deelstap)\s*\d+(?:\.\d+)?\s*[:.-]\s*|(?:\d+\.)+\d*\s*[-–:]\s+|\d+\s*[.)]\s+)/i, "")
    .replace(/^(?:stap|fase|deelstap)\s*\d+(?:\.\d+)?\s+/i, "")
    .trim();
  if (!cleaned) return "";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export const stripDeeltaakSequencePrefix = stripSequencePrefix;

export function hasSequenceWording(title?: string, description?: string): boolean {
  const trimmedTitle = String(title || "").trim();
  if (/^(?:(?:stap|fase|deelstap)\s*\d+|(?:\d+\.)+\d*\s*[-–:]|\d+\s*[.)]\s)/i.test(trimmedTitle)) {
    return true;
  }
  const scrubbed = `${title || ""} ${description || ""}`.replace(
    /\b(?:zonder|geen|géén|niet|vermijd)\s+(?:onderlinge\s+)?(?:stappen|fase|fasen|volgordelijkheid|opeenvolgende\s+stappen|chronologische\s+volgorde)\b/gi,
    ""
  );
  if (
    /\b(?:stap\s*\d+|fase\s*\d+|deelstap\s*\d+|eerste\s+stap|volgende\s+stap|laatste\s+stap|in\s+stappen|stappenplan|opeenvolgende\s+(?:stappen|fasen)|chronologische\s+volgorde|onderlinge\s+volgorde|volgordelijkheid)\b/i.test(
      scrubbed
    )
  ) {
    return true;
  }
  return /\b(?:eerst\b[^.]{0,80}\b(?:daarna|vervolgens|tot\s+slot)|vervolgens\b[^.]{0,80}\btot\s+slot)\b/i.test(
    scrubbed
  );
}

/**
 * Normaliseert het volledige dossier zodat alle entiteiten consistent doorgenummerd zijn:
 * KT<k> -> DT<k>.<d> -> P<k>.<d>.<p> -> PI<k>.<d>.<p>.<i>
 * C<c> -> W<c>.<w> -> LA<c>.<w>.<a> & T<c>.<w>.<t>
 */
export function normalizeCurriculumCodes(dossier: Dossier): Dossier {
  if (!dossier || !dossier.beroepsprofiel) return dossier;

  const dtCodeMap: Record<string, string> = {};
  const pCodeMap: Record<string, string> = {};

  // 1. Kerntaken, Deeltaken en Prestaties
  const updatedKerntaken: Kerntaak[] = (dossier.beroepsprofiel?.kerntaken || []).map((kt, kIdx) => {
    const k = kIdx + 1;
    const newKtCode = formatKerntaakCode(k);

    const updatedDeeltaken: Deeltaak[] = (kt.deeltaken || []).map((dt, dIdx) => {
      const d = dIdx + 1;
      const newDtCode = formatDeeltaakCode(k, d);

      if (dt.code) dtCodeMap[dt.code] = newDtCode;
      if (dt.id) dtCodeMap[dt.id] = newDtCode;

      const updatedPrestaties: Eindprestatie[] = (dt.prestaties || []).map((p, pIdx) => {
        const pNum = pIdx + 1;
        const newPCode = formatPrestatieCode(k, d, pNum);

        if (p.code) pCodeMap[p.code] = newPCode;
        if (p.id) pCodeMap[p.id] = newPCode;

        return {
          ...p,
          code: newPCode,
          titel: p.titel ? stripSequencePrefix(p.titel) || p.titel : p.titel,
          omschrijving: p.omschrijving ? stripSequencePrefix(p.omschrijving) || p.omschrijving : p.omschrijving,
        };
      });

      return {
        ...dt,
        code: newDtCode,
        titel: stripSequencePrefix(dt.titel) || dt.titel,
        prestaties: updatedPrestaties,
      };
    });

    return {
      ...kt,
      code: newKtCode,
      titel: stripSequencePrefix(kt.titel) || kt.titel,
      deeltaken: updatedDeeltaken,
    };
  });

  // 2. Cursussen, Weken, Leeractiviteiten en Toetsen
  let courseCounter = 0;
  const updatedLeerjaren = (dossier.leerjaren || []).map((leerjaar) => {
    const updatedModules: ModuleDetail[] = (leerjaar.modules || []).map((mod) => {
      courseCounter++;
      const c = courseCounter;
      const newCourseCode = formatCursusCode(c);

      // Bewaar eventuele institutionele code (zoals 55506) als referentie
      const institutional =
        mod.institutioneleCode ||
        (!mod.code.startsWith("C") || mod.code.length > 4 ? mod.code : undefined);

      // Normaliseer gekoppelde deeltaken
      const updatedGekoppeldeDTs = (mod.gekoppeldeDeeltaken || []).map((dt) => {
        return dtCodeMap[dt] || dt.replace(/^KT(\d+\.\d+)/i, "DT$1");
      });

      // Normaliseer prestatie-indicatoren
      const piCounterPerP: Record<string, number> = {};
      const updatedPIs: Leerprestatie[] = (mod.leerprestaties || []).map((pi, piIdx) => {
        let pCode =
          (pi.gekoppeldePrestatieCode && pCodeMap[pi.gekoppeldePrestatieCode]) ||
          pi.gekoppeldePrestatieCode;

        if (!pCode || !pCode.startsWith("P")) {
          // Zoek afleiding uit gekoppelde deeltaak
          const dtRef = updatedGekoppeldeDTs[0] || "DT1.1";
          const { k, d } = parseDeeltaakNumbers(dtRef, 1, 1);
          pCode = formatPrestatieCode(k, d, 1);
        }

        const { k, d, p } = parsePrestatieNumbers(pCode, 1, 1, 1);
        const canonicalPCode = formatPrestatieCode(k, d, p);

        piCounterPerP[canonicalPCode] = (piCounterPerP[canonicalPCode] || 0) + 1;
        const piNum = piCounterPerP[canonicalPCode];
        const newPiCode = formatPrestatieIndicatorCode(k, d, p, piNum);

        return {
          ...pi,
          code: newPiCode,
          formulering: pi.formulering ? stripSequencePrefix(pi.formulering) || pi.formulering : pi.formulering,
          beschrijving: pi.beschrijving ? stripSequencePrefix(pi.beschrijving) || pi.beschrijving : pi.beschrijving,
          gekoppeldeDeeltaakCode: formatDeeltaakCode(k, d),
          gekoppeldePrestatieCode: canonicalPCode,
        };
      });

      // Normaliseer weekplanning en bijeenkomststructuur (garandeer consistentie tussen cursussen!)
      const rawWeeks = mod.weekplanning10Weken || [];
      const totalWeeks = rawWeeks.length > 0 ? rawWeeks.length : 10;

      const updatedWeeks: WeekPlanningItem[] = rawWeeks.map((w, wIdx) => {
        const weekNr = w.week || wIdx + 1;
        const weekCode = formatWeekCode(c, weekNr);

        // Bepaal de kwaliteitsnorm voor toetsing per week in de leergang
        let standardToetsType: "Geen" | "Formatief" | "Summatief" = "Geen";
        let standardToetsOms = w.toetsOmschrijving || "";

        if (totalWeeks === 20) {
          if (weekNr === 5 || weekNr === 10 || weekNr === 15 || weekNr === 19) {
            standardToetsType = "Formatief";
            if (!standardToetsOms) {
              standardToetsOms = `Formatieve tussenpeiling & feedbackronde (Week ${weekNr})`;
            }
          } else if (weekNr === 20) {
            standardToetsType = "Summatief";
            if (!standardToetsOms) {
              standardToetsOms = `Summatieve eindbeoordeling & Criteriumgericht Interview (CGI)`;
            }
          }
        } else {
          // Standaard 10-weekse cyclus (of cyclus binnen blok)
          const cycleWeek = ((weekNr - 1) % 10) + 1;
          if (cycleWeek === 5) {
            standardToetsType = "Formatief";
            if (!standardToetsOms) {
              standardToetsOms = `Formatieve tussenbeoordeling: Peer- en docentfeedback conform rubric`;
            }
          } else if (cycleWeek === 9) {
            standardToetsType = "Formatief";
            if (!standardToetsOms) {
              standardToetsOms = `Formatieve afronding & portfolio-toelatingscheck`;
            }
          } else if (cycleWeek === 10) {
            standardToetsType = "Summatief";
            if (!standardToetsOms) {
              standardToetsOms = `Summatief assessment: Criteriumgericht Interview (CGI) & rubricbeoordeling`;
            }
          }
        }

        // Bewaar bestaande expliciete toetsType mits geldig, anders standaardnorm
        const finalToetsType =
          w.toetsType === "Formatief" || w.toetsType === "Summatief"
            ? w.toetsType
            : standardToetsType;

        // Normaliseer lesopbouw en didactische activiteiten
        let updatedLesopbouw = w.lesopbouw;
        if (updatedLesopbouw) {
          const updatedActivities: LesActiviteit[] = (updatedLesopbouw.activiteiten || []).map(
            (act, aIdx) => {
              const actNum = aIdx + 1;
              const actCode = formatLeeractiviteitCode(c, weekNr, actNum);
              const isToets =
                act.toetsType === "Summatief" ||
                act.toetsType === "Formatief" ||
                act.fase === "Toetsing" ||
                (finalToetsType !== "Geen" && actNum >= 3);

              const toetsCode = isToets ? formatToetsCode(c, weekNr, actNum) : undefined;

              return {
                ...act,
                code: actCode,
                toetsCode,
                toetsType:
                  act.toetsType || (isToets ? (finalToetsType !== "Geen" ? finalToetsType : "Formatief") : "Geen"),
              };
            }
          );

          updatedLesopbouw = {
            ...updatedLesopbouw,
            toetsType: finalToetsType,
            toetsOmschrijving: standardToetsOms,
            activiteiten: updatedActivities,
          };
        }

        // Bouw geharmoniseerde tekstweergave voor leeractiviteiten
        const updatedLeeractiviteitenStrings =
          updatedLesopbouw?.activiteiten && updatedLesopbouw.activiteiten.length > 0
            ? updatedLesopbouw.activiteiten.map((act) => {
                const typeBadge =
                  act.toetsType === "Summatief"
                    ? `[${act.toetsCode || formatToetsCode(c, weekNr, 4)} • Summatief]`
                    : act.toetsType === "Formatief"
                    ? `[${act.toetsCode || formatToetsCode(c, weekNr, 4)} • Formatief]`
                    : `[${act.code || "LA"} • ${act.fase}]`;
                const boksaBadge = act.gekoppeldeBoksaType ? `(BOKSA ${act.gekoppeldeBoksaType})` : "";
                return `${typeBadge} ${act.werkvorm}: ${act.titel} ${boksaBadge}`.trim();
              })
            : w.leeractiviteiten || [];

        return {
          ...w,
          week: weekNr,
          weekCode,
          cursusCode: newCourseCode,
          toetsType: finalToetsType,
          toetsOmschrijving: standardToetsOms,
          lesopbouw: updatedLesopbouw,
          leeractiviteiten: updatedLeeractiviteitenStrings,
        };
      });

      return {
        ...mod,
        code: newCourseCode,
        cursusCode: newCourseCode,
        cursusNummer: c,
        institutioneleCode: institutional,
        gekoppeldeDeeltaken: updatedGekoppeldeDTs,
        leerprestaties: updatedPIs,
        weekplanning10Weken: updatedWeeks,
      };
    });

    return {
      ...leerjaar,
      modules: updatedModules,
    };
  });

  const cleanThemes = (dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || []).map(
    (st) => ({
      ...st,
      titel: stripSequencePrefix(st.titel) || st.titel,
    })
  );

  return {
    ...dossier,
    ...(dossier.strategischeThemas ? { strategischeThemas: cleanThemes } : {}),
    beroepsprofiel: {
      ...dossier.beroepsprofiel,
      ...(dossier.beroepsprofiel?.strategischeThemas ? { strategischeThemas: cleanThemes } : {}),
      kerntaken: updatedKerntaken,
    },
    leerjaren: updatedLeerjaren,
  };
}
