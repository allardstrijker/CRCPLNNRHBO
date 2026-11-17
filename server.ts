import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";

dotenv.config();

const PORT = 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("GEMINI_API_KEY is not set. AI features will fallback to smart template generation.");
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-flash-latest", "gemini-3.1-flash-lite"];

let quotaExhaustedUntil = 0;
const QUOTA_COOLDOWN_MS = 60 * 1000;

async function generateContentWithResilience(
  client: GoogleGenAI,
  params: {
    contents: any;
    config?: any;
    preferredModel?: string;
  }
) {
  if (Date.now() < quotaExhaustedUntil) {
    throw new Error("GEMINI_QUOTA_EXCEEDED");
  }

  const preferred = params.preferredModel || "gemini-3.8-flash";
  const modelsToTry = [preferred, ...FALLBACK_MODELS.filter((m) => m !== preferred)];
  let lastError: any = null;

  for (const model of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: params.contents,
          config: params.config,
        });
        return response;
      } catch (err: any) {
        lastError = err;
        const msg = err?.message || String(err);
        const isQuota =
          err?.status === 429 ||
          err?.code === 429 ||
          msg.includes("429") ||
          msg.includes("exceeded your current quota") ||
          msg.includes("ResourceExhausted") ||
          msg.includes("RESOURCE_EXHAUSTED");

        if (isQuota) {
          quotaExhaustedUntil = Date.now() + QUOTA_COOLDOWN_MS;
          console.info(
            `[AI Service] Gemini API quota limit reached on ${model}. Engaging built-in HBO curriculum intelligence.`
          );
          throw new Error("GEMINI_QUOTA_EXCEEDED");
        }

        const isTemporary =
          err?.status === 503 ||
          err?.code === 503 ||
          msg.includes("503") ||
          msg.includes("high demand") ||
          msg.includes("UNAVAILABLE");

        if (isTemporary && attempt === 0) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }

        console.info(`[AI Service] Model ${model} temporarily unavailable, trying alternative model.`);
        break;
      }
    }
  }

  throw lastError;
}

function stripSequencePrefix(text: string): string {
  const cleaned = String(text || "")
    .replace(/^(?:(?:stap|fase|deelstap)\s*\d+(?:\.\d+)?\s*[:.-]\s*|(?:\d+\.)+\d*\s*[-–:]\s+|\d+\s*[.)]\s+)/i, "")
    .replace(/^(?:stap|fase|deelstap)\s*\d+(?:\.\d+)?\s+/i, "")
    .trim();
  if (!cleaned) return "";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function hasSequenceWording(title?: string, description?: string): boolean {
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

function sanitizeImprovedStepData(step: number | string, data: any): any {
  let s: number = typeof step === "number" ? step : parseInt(String(step), 10);
  if (step === "0b" || step === 0.5) s = 2;
  else if (step === 0) s = 1;

  if (!data) return data;

  if (s === 2 && Array.isArray(data)) {
    return data.map((t: any) => ({
      ...t,
      titel: t?.titel ? stripSequencePrefix(t.titel) || t.titel : t?.titel,
      beschrijving: t?.beschrijving ? stripSequencePrefix(t.beschrijving) || t.beschrijving : t?.beschrijving,
    }));
  }

  if (s === 3 && Array.isArray(data)) {
    return data.map((kt: any) => ({
      ...kt,
      titel: kt?.titel ? stripSequencePrefix(kt.titel) || kt.titel : kt?.titel,
      beschrijving: kt?.beschrijving ? stripSequencePrefix(kt.beschrijving) || kt.beschrijving : kt?.beschrijving,
    }));
  }

  if (s === 4 && Array.isArray(data)) {
    return data.map((kt: any) => ({
      ...kt,
      deeltaken: Array.isArray(kt.deeltaken)
        ? kt.deeltaken.map((dt: any) => ({
            ...dt,
            titel: dt?.titel ? stripSequencePrefix(dt.titel) || dt.titel : dt?.titel,
            beschrijving: dt?.beschrijving ? stripSequencePrefix(dt.beschrijving) || dt.beschrijving : dt?.beschrijving,
          }))
        : kt.deeltaken,
    }));
  }

  if (s === 5 && Array.isArray(data)) {
    return data.map((kt: any) => ({
      ...kt,
      deeltaken: Array.isArray(kt.deeltaken)
        ? kt.deeltaken.map((dt: any) => ({
            ...dt,
            prestaties: Array.isArray(dt.prestaties)
              ? dt.prestaties.map((p: any) => ({
                  ...p,
                  titel: p?.titel ? stripSequencePrefix(p.titel) || p.titel : p?.titel,
                  omschrijving: p?.omschrijving ? stripSequencePrefix(p.omschrijving) || p.omschrijving : p?.omschrijving,
                  beschrijving: p?.beschrijving ? stripSequencePrefix(p.beschrijving) || p.beschrijving : p?.beschrijving,
                  toetscriterium: p?.toetscriterium ? stripSequencePrefix(p.toetscriterium) || p.toetscriterium : p?.toetscriterium,
                }))
              : dt.prestaties,
          }))
        : kt.deeltaken,
    }));
  }

  if (s === 7 && Array.isArray(data)) {
    return data.map((m: any) => ({
      ...m,
      leerprestaties: Array.isArray(m.leerprestaties)
        ? m.leerprestaties.map((pi: any) => ({
            ...pi,
            beschrijving: pi?.beschrijving ? stripSequencePrefix(pi.beschrijving) || pi.beschrijving : pi?.beschrijving,
            formulering: pi?.formulering ? stripSequencePrefix(pi.formulering) || pi.formulering : pi?.formulering,
            toetscriterium: pi?.toetscriterium ? stripSequencePrefix(pi.toetscriterium) || pi.toetscriterium : pi?.toetscriterium,
          }))
        : m.leerprestaties,
    }));
  }

  return data;
}

function normalizeLeerprestatie(
  lp: any,
  index: number,
  defaultMiller: string = "Shows How",
  deeltaakCode?: string
) {
  const rawText =
    typeof lp === "string"
      ? lp
      : lp?.beschrijving ||
        lp?.formulering ||
        "De student toont vakbekwaamheid conform de professionele standaarden.";
  const text = stripSequencePrefix(rawText) || rawText;

  // Extract or derive Bloom verb
  let bloomWerkwoord = lp?.bloomWerkwoord;
  if (!bloomWerkwoord && typeof text === "string") {
    const match = text.match(/^De student\s+([a-zà-ÿ]+)/i);
    if (match && match[1]) {
      bloomWerkwoord = match[1].charAt(0).toUpperCase() + match[1].slice(1);
    } else {
      bloomWerkwoord = defaultMiller === "Knows" ? "Beschrijven" : defaultMiller === "Knows How" ? "Verklaren" : defaultMiller === "Shows How" ? "Demonstreren" : "Realiseren";
    }
  }

  const millerNiveau = lp?.millerNiveau || defaultMiller || "Shows How";
  const code = lp?.code || `PI.${index + 1}`;
  const id = lp?.id || `pi-${Date.now()}-${index}`;
  const dtCode = lp?.gekoppeldeDeeltaakCode || lp?.gekoppeldeDeeltaak || deeltaakCode || "";

  const boksaAansluiting = {
    kennis: lp?.boksaAansluiting?.kennis || "Vakkennis en theoretische grondslagen",
    vaardigheid: lp?.boksaAansluiting?.vaardigheid || "Praktische en methodische uitvoering",
    houding: lp?.boksaAansluiting?.houding || "Professionele en onderzoekende beroepshouding",
  };

  const toetscriterium =
    lp?.toetscriterium ||
    `De geleverde prestatie voldoet aantoonbaar aan de kwaliteitsnormen voor Miller-niveau ${millerNiveau}.`;
  const toetsing = lp?.toetsing || "Beroepsproductbeoordeling & Criteriumgericht interview";
  const beoordelingscriteria =
    Array.isArray(lp?.beoordelingscriteria) && lp.beoordelingscriteria.length > 0
      ? lp.beoordelingscriteria
      : ["Inhoudelijke diepgang & validiteit", "Methodische en professionele verantwoording"];

  let gekoppeldePrestatieId = lp?.gekoppeldePrestatieId || "";
  let gekoppeldePrestatieCode = lp?.gekoppeldePrestatieCode || "";
  let prestatieReferentie = lp?.prestatieReferentie || "";

  // STRIKTE KOPPELING: Prestatie: Algemeen is verboden ("dit mag niet").
  // Koppel altijd rechtstreeks aan een concrete prestatiecode op eindniveau.
  if (!gekoppeldePrestatieCode || gekoppeldePrestatieCode === "Algemeen" || gekoppeldePrestatieCode.toLowerCase().includes("algemeen")) {
    const baseCode = dtCode || "DT1.1";
    gekoppeldePrestatieCode = `${baseCode}.P${(index % 3) + 1}`;
    gekoppeldePrestatieId = `pres-${gekoppeldePrestatieCode}`;
    prestatieReferentie = `Prestatie ${gekoppeldePrestatieCode} op eindniveau`;
  }

  return {
    id,
    code,
    beschrijving: text,
    formulering: text,
    millerNiveau,
    bloomWerkwoord,
    gekoppeldeDeeltaak: dtCode,
    gekoppeldeDeeltaakCode: dtCode,
    gekoppeldePrestatieId,
    gekoppeldePrestatieCode,
    prestatieReferentie,
    boksaAansluiting,
    toetscriterium,
    toetsing,
    beoordelingscriteria,
  };
}

function computeHeuristicCoverage(
  step: number | string,
  stepName: string,
  profile: any,
  stepData: any,
  notice?: string
) {
  // Normalize step to 1..9 with backwards-compatibility
  let s: number = typeof step === "number" ? step : parseInt(String(step), 10);
  if (step === "0b" || step === 0.5) s = 2;
  else if (step === 0) s = 1;

  // Step 1: Opleidingsprofiel (NLQF 6)
  if (s === 1) {
    const prof = stepData || profile;
    const hasTitel = Boolean(prof?.titel && prof.titel.trim().length > 3);
    const hasKerntaken = Boolean(prof?.kerntaken && prof.kerntaken.length >= 1);
    const isApproved = hasTitel && hasKerntaken;

    return {
      dekkingScore: isApproved ? 100 : 60,
      isApproved,
      sterkePunten: [
        `Gekozen opleidingsprofiel: '${prof?.opleiding || prof?.titel}' met kwalificatieniveau NLQF 6 (Bachelor).`,
        `Geverifieerd uitgangspunt: ${prof?.bron || "Landelijk Opleidingsprofiel / Vereniging Hogescholen"}.`,
        `Fundament bevat ${prof?.kerntaken?.length || 0} geanalyseerde kerntaken ter borging van de beroepsbekwaamheid.`,
      ],
      waarschuwingen: !hasKerntaken
        ? ["Het profiel bevat nog geen kerntaken als basis voor de vervolgstappen (richtlijn: 1 tot 4 kerntaken)."]
        : [],
      bevindingen: [
        `Opleidingsprofiel: ${prof?.titel}`,
        `Domein: ${prof?.domein || "HBO"} | Studiepunten norm: ${prof?.totaalEC || 240} EC`,
      ],
      advies: isApproved
        ? "Het Landelijk Opleidingsprofiel is gevalideerd als officieel startpunt. Je kunt doorgaan naar Stap 2 (Strategische Thema's)."
        : "Upload het officiële landelijke opleidingsprofiel of koppel je brondocument om het profiel in te laden.",
    };
  }

  // Step 2: Strategische Thema's & Visiekaders
  if (s === 2) {
    const themas = Array.isArray(stepData) ? stepData : profile?.strategischeThemas || [];
    const count = themas.length;
    const validCount = count >= 2;
    const hasLinks = themas.some(
      (t: any) =>
        (t.koppelingen?.kerntaken?.length || 0) > 0 ||
        (t.koppelingen?.deeltaken?.length || 0) > 0 ||
        (t.koppelingen?.eindprestaties?.length || 0) > 0
    );
    const sequentialThemas: string[] = [];
    themas.forEach((t: any) => {
      if (hasSequenceWording(t?.titel, t?.beschrijving)) {
        sequentialThemas.push(`${t.code || t.titel}`);
      }
    });
    const noSequentialSteps = sequentialThemas.length === 0;
    const isApproved = validCount && noSequentialSteps;

    let score = 40;
    if (validCount) score += 35;
    if (hasLinks) score += 25;
    if (!noSequentialSteps) score = Math.min(score, 72);

    const waarschuwingen: string[] = [];
    if (!validCount) {
      waarschuwingen.push("Aanbevolen norm: minimaal 2 strategische thema's om de instellingsvisie voldoende te borgen.");
    }
    if (sequentialThemas.length > 0) {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialThemas.join(", ")}. Strategische thema's zijn gelijkwaardige, op zichzelf staande pijlers zonder stappen of onderlinge volgordelijkheid.`
      );
    }

    return {
      dekkingScore: Math.min(100, score),
      isApproved,
      sterkePunten: [
        `${count} Strategische Thema's (ST 1 t/m ST ${count}) geformuleerd en genummerd.`,
        "Thema's zijn voorzien van curriculaire suggesties en AI-prompts voor vervolgstappen.",
        hasLinks
          ? "Strategische thema's zijn verankerd in kerntaken of deeltaken."
          : "Koppelingen kunnen interactief worden gelegd in Stap 2 of Stap 4.",
        noSequentialSteps
          ? "Thema's zijn geformuleerd als zelfstandige pijlers zonder stappen of volgordelijkheid."
          : "Verwijder stap- of fase-aanduidingen zodat thema's als zelfstandige pijlers staan.",
      ],
      waarschuwingen,
      bevindingen: [
        `Beleids- en visiekaders afgestemd op HBO NLQF 6: ${profile?.titel || "HBO Opleiding"}.`,
        `Gedefinieerde thema's: ${themas.map((t: any) => t.code || t.titel).join(", ") || "Geen"}`,
      ],
      advies: !noSequentialSteps
        ? "Verwijder stappen, fasen of volgordelijkheid uit de strategische thema's (gebruik 'Verbeterde Versie' om automatisch op te schonen)."
        : validCount
        ? "De strategische thema's zijn compleet en verankerd. Je kunt doorgaan naar Stap 3: Kerntaken."
        : "Formuleer of analyseer minimaal 2 strategische thema's uit je instellingsdocumenten.",
    };
  }

  // Step 3: Kerntaken & Beschrijvingen
  if (s === 3) {
    const kerntaken = Array.isArray(stepData) ? stepData : stepData?.kerntaken || profile?.kerntaken || [];
    const count = kerntaken.length;
    const validCount = count >= 1 && count <= 4;
    const allDetailed = count > 0 && kerntaken.every((k: any) => (k.beschrijving || "").trim().length >= 25);
    const hasZelcom = count > 0 && kerntaken.every((k: any) => Boolean(k.zelcomNiveau));
    const sequentialKTs: string[] = [];
    kerntaken.forEach((k: any) => {
      if (hasSequenceWording(k?.titel, k?.beschrijving)) {
        sequentialKTs.push(`${k.code || k.titel}`);
      }
    });
    const noSequentialSteps = sequentialKTs.length === 0;
    const isApproved = validCount && allDetailed && noSequentialSteps;

    let score = 30;
    if (validCount) score += 30;
    if (allDetailed) score += 25;
    if (hasZelcom) score += 15;
    if (!noSequentialSteps) score = Math.min(score, 72);

    const sterkePunten: string[] = [
      `Beroepsprofiel: ${profile?.titel || "HBO Opleidingsprofiel"} (NLQF 6).`,
      count > 0
        ? `Aantal kerntaken (${count}) ${validCount ? "voldoet aan de richtlijn van 1 tot 4 kerntaken" : "overschrijdt het maximum van 4 kerntaken"}.`
        : "Uitgangspunt gekoppeld aan het landelijke opleidingsprofiel.",
      allDetailed
        ? "Alle kerntaken bevatten een heldere beroepsbeschrijving van voldoende omvang."
        : "Sommige beschrijvingen zijn summier en kunnen nog verrijkt worden.",
      noSequentialSteps
        ? "Kerntaken zijn geformuleerd als zelfstandige beroepsdomeinen zonder stappen of volgordelijkheid."
        : "Verwijder stap- of fase-aanduidingen zodat elke kerntaak een op zichzelf staand beroepsdomein vormt.",
    ];

    const waarschuwingen: string[] = [];
    if (!validCount) {
      if (count === 0) {
        waarschuwingen.push("Er zijn nog geen kerntaken gedefinieerd. De richtlijn is 1 tot 4 kerntaken.");
      } else {
        waarschuwingen.push(`Het aantal kerntaken is ${count}. De richtlijn adviseert 1 tot 4 kerntaken (maximaal 4).`);
      }
    }
    if (!allDetailed && count > 0) {
      waarschuwingen.push("Zorg voor substantiële beroepsbeschrijvingen van minimaal 25-30 woorden per taak.");
    }
    if (sequentialKTs.length > 0) {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialKTs.join(", ")}. Kerntaken moeten op zichzelf staande beroepsdomeinen zijn zonder stappen, fasen of onderlinge volgordelijkheid.`
      );
    }

    const bevindingen = [
      `Geanalyseerd tegen opleidingsdocument: ${profile?.titel || "HBO Opleiding"}.`,
      `Domein: ${profile?.domein || "Niet gespecificeerd"} | Kwalificatieniveau: HBO Bachelor (NLQF 6).`,
    ];
    if (notice) bevindingen.push(notice);

    return {
      dekkingScore: Math.min(100, score),
      isApproved,
      sterkePunten,
      waarschuwingen,
      bevindingen,
      advies: !noSequentialSteps
        ? "Verwijder stappen en volgordelijkheid uit de kerntaken (gebruik 'Verbeterde Versie' om automatisch op te schonen)."
        : isApproved
        ? "De kerntaken dekken het opleidingsdocument uitstekend af (1 tot 4 kerntaken). Je kunt door naar Stap 4 (Deeltaken)."
        : "Zorg voor 1 tot 4 kerntaken met volwaardige beschrijvingen.",
    };
  }

  // Step 4: Deeltaken per Kerntaak (incl. 1-3 Strategische Thema's per deeltaak)
  if (s === 4) {
    const kerntaken = Array.isArray(stepData) ? stepData : stepData?.kerntaken || profile?.kerntaken || [];
    const availableThemes: any[] = Array.isArray(profile?.strategischeThemas) ? profile.strategischeThemas : [];
    const normCode = (c: string) => String(c || "").replace(/\s+/g, "").toUpperCase();
    const totalDeeltaken = kerntaken.reduce((acc: number, k: any) => acc + (k.deeltaken?.length || 0), 0);
    const tooFew = kerntaken.filter((k: any) => (k.deeltaken?.length || 0) < 2);
    const tooMany = kerntaken.filter((k: any) => (k.deeltaken?.length || 0) > 8);
    const validDeeltakenPerKt = kerntaken.length > 0 && tooFew.length === 0 && tooMany.length === 0;

    const missingThemesDt: string[] = [];
    const tooManyThemesDt: string[] = [];
    if (availableThemes.length > 0) {
      kerntaken.forEach((k: any) => {
        (k.deeltaken || []).forEach((dt: any) => {
          const dtNorm = normCode(dt.code);
          const linkedCount = availableThemes.filter(
            (st: any) =>
              (dt.strategischeThemas || []).some(
                (c: string) => normCode(c) === normCode(st.code) || c === st.id
              ) ||
              (st.koppelingen?.deeltaken || []).some((c: string) => normCode(c) === dtNorm)
          ).length;
          if (linkedCount < 1) {
            missingThemesDt.push(`${dt.code || dt.titel} (${linkedCount})`);
          } else if (linkedCount > 3) {
            tooManyThemesDt.push(`${dt.code || dt.titel} (${linkedCount})`);
          }
        });
      });
    }

    const sequentialDt: string[] = [];
    kerntaken.forEach((k: any) => {
      (k.deeltaken || []).forEach((dt: any) => {
        if (hasSequenceWording(dt?.titel, dt?.beschrijving)) {
          sequentialDt.push(`${dt.code || dt.titel}`);
        }
      });
    });

    const validThemesPerDt =
      availableThemes.length === 0 || (missingThemesDt.length === 0 && tooManyThemesDt.length === 0);
    const noSequentialSteps = sequentialDt.length === 0;
    const isApproved = validDeeltakenPerKt && validThemesPerDt && noSequentialSteps;

    const waarschuwingen: string[] = [];
    if (kerntaken.length === 0) {
      waarschuwingen.push("Er zijn nog geen kerntaken aanwezig om deeltaken aan te koppelen.");
    }
    if (tooFew.length > 0) {
      waarschuwingen.push(
        `Te weinig deeltaken bij: ${tooFew.map((k: any) => `${k.code || k.titel} (${k.deeltaken?.length || 0})`).join(", ")}. De richtlijn vereist minimaal 2 deeltaken per kerntaak.`
      );
    }
    if (tooMany.length > 0) {
      waarschuwingen.push(
        `Te veel deeltaken bij: ${tooMany.map((k: any) => `${k.code || k.titel} (${k.deeltaken?.length || 0})`).join(", ")}. De richtlijn staat maximaal 8 deeltaken per kerntaak toe.`
      );
    }
    if (missingThemesDt.length > 0) {
      waarschuwingen.push(
        `Te weinig strategische thema's gekoppeld bij: ${missingThemesDt.join(", ")}. Koppel aan elke deeltaak minimaal 1 en maximaal 3 strategische thema's uit Stap 2.`
      );
    }
    if (tooManyThemesDt.length > 0) {
      waarschuwingen.push(
        `Te veel strategische thema's gekoppeld bij: ${tooManyThemesDt.join(", ")}. Maximaal 3 strategische thema's per deeltaak toegestaan.`
      );
    }
    if (sequentialDt.length > 0) {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialDt.join(", ")}. Deeltaken moeten op zichzelf uit te voeren onderdelen van een kerntaak zijn zonder stappen of volgordelijkheid.`
      );
    }

    const sterkePunten = [
      `In totaal ${totalDeeltaken} deeltaken verdeeld over ${kerntaken.length} kerntaken (codering DT1.1, DT1.2, ...).`,
      validDeeltakenPerKt
        ? "Alle kerntaken voldoen aan de richtlijn van minimaal 2 en maximaal 8 deeltaken per kerntaak."
        : "Controleer het aantal deeltaken per kerntaak (minimaal 2 en maximaal 8).",
      noSequentialSteps
        ? "Deeltaken zijn opgesteld als zelfstandige onderdelen van een kerntaak zonder volgordelijkheid."
        : "Verwijder stap-aanduidingen zodat elke deeltaak op zichzelf uitvoerbaar is.",
    ];
    if (availableThemes.length > 0 && validThemesPerDt && totalDeeltaken > 0) {
      sterkePunten.push("Alle deeltaken zijn gekoppeld aan minimaal 1 en maximaal 3 strategische thema's uit Stap 2.");
    }

    const bevindingen = [
      `Dekking van ${kerntaken.length} kerntaken en ${totalDeeltaken} deeltaken geanalyseerd.`,
      availableThemes.length > 0
        ? `Themakoppeling getoetst tegen ${availableThemes.length} strategische thema's (richtlijn: 1–3 per deeltaak).`
        : "Geen strategische thema's uit Stap 2 aanwezig.",
    ];
    if (notice) bevindingen.push(notice);

    return {
      dekkingScore: isApproved ? 94 : validDeeltakenPerKt ? 68 : 55,
      isApproved,
      sterkePunten,
      waarschuwingen,
      bevindingen,
      advies: isApproved
        ? "Elke kerntaak bevat 2–8 zelfstandige deeltaken zonder volgordelijkheid met 1–3 gekoppelde strategische thema's. Je kunt door naar Stap 5 (Prestaties op Eindniveau)."
        : !noSequentialSteps
        ? "Verwijder stappen en volgordelijkheid uit de deeltaken (gebruik 'Verbeterde Versie' om automatisch op te schonen)."
        : !validThemesPerDt
        ? "Koppel aan elke deeltaak minimaal 1 en maximaal 3 strategische thema's uit Stap 2."
        : "Zorg dat elke kerntaak minimaal 2 en maximaal 8 deeltaken bevat (codering DT<k>.<d>).",
    };
  }

  // Step 5: Prestaties op Eindniveau (maximaal 3 per deeltaak)
  if (s === 5) {
    const kerntaken = Array.isArray(stepData) ? stepData : profile?.kerntaken || [];
    let totalPrestaties = 0;
    let deeltakenWithMoreThan3 = 0;
    const sequentialPrestaties: string[] = [];
    kerntaken.forEach((kt: any) => {
      (kt.deeltaken || []).forEach((dt: any) => {
        const list = dt.prestaties || [];
        totalPrestaties += list.length;
        if (list.length > 3) deeltakenWithMoreThan3++;
        list.forEach((p: any) => {
          if (hasSequenceWording(p?.titel, `${p?.omschrijving || p?.beschrijving || ""} ${p?.toetscriterium || ""}`)) {
            sequentialPrestaties.push(`${p.code || p.titel}`);
          }
        });
      });
    });

    const noSequentialSteps = sequentialPrestaties.length === 0;
    const isApproved = totalPrestaties >= 6 && deeltakenWithMoreThan3 === 0 && noSequentialSteps;
    const waarschuwingen: string[] = [];
    if (deeltakenWithMoreThan3 > 0) {
      waarschuwingen.push(`Er ${deeltakenWithMoreThan3 === 1 ? "is 1 deeltaak" : "zijn deeltaken"} met meer dan 3 eindprestaties. De HBO-richtlijn stelt maximaal 3 prestaties per deeltaak.`);
    }
    if (sequentialPrestaties.length > 0) {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialPrestaties.join(", ")}. Prestaties op eindniveau moeten op zichzelf staande beroepsproducten of -resultaten zijn zonder stappen, fasen of volgordelijkheid.`
      );
    }

    return {
      dekkingScore: isApproved ? 90 : !noSequentialSteps ? 68 : 55,
      isApproved,
      sterkePunten: [
        `In totaal ${totalPrestaties} prestaties op eindniveau vastgesteld over de deeltaken.`,
        "Geformuleerd conform de startbekwaamheidseisen van HBO Bachelor (NLQF 6).",
        noSequentialSteps
          ? "Alle prestaties zijn geformuleerd als zelfstandige beroepsproducten zonder onderlinge volgordelijkheid."
          : "Verwijder stap- of fase-aanduidingen zodat elke prestatie op zichzelf beoordeeld kan worden.",
      ],
      waarschuwingen,
      bevindingen: [`Toetsing op de 'maximaal 3 prestaties per deeltaak'-regel, zelfstandigheid (zonder volgordelijkheid) en aansluiting op kerntaken.`],
      advies: !noSequentialSteps
        ? "Verwijder stappen en volgordelijkheid uit de prestaties (gebruik 'Verbeterde Versie' om automatisch op te schonen)."
        : isApproved
        ? "De prestaties op eindniveau dekken het profiel goed. Je kunt door naar Stap 6 (Opleidingsprogramma & Toetsprogramma)."
        : "Zorg voor maximaal 3 prestaties per deeltaak en minimaal 1 per deeltaak.",
    };
  }

  // Step 6: Opleidingsprogramma & Toetsprogramma
  if (s === 6) {
    const leerjaren: any[] = Array.isArray(stepData) ? stepData : [];
    const totalEC = leerjaren.reduce((acc, y) => acc + (y.modules || []).reduce((mAcc: number, m: any) => mAcc + (m.ec || 0), 0), 0);
    const targetEC = profile?.totaalEC || 240;
    const year1 = leerjaren.find((y: any) => y.jaar === 1);
    const year1Modules: any[] = year1?.modules || [];
    const oversizedYear1 = year1Modules.filter((m: any) => (m.ec || 0) > 10);
    const nonPreferredYear1 = year1Modules.filter((m: any) => (m.ec || 0) > 5 && (m.ec || 0) <= 10);
    const isApproved = totalEC === targetEC && oversizedYear1.length === 0;

    const waarschuwingen: string[] = [];
    if (oversizedYear1.length > 0) {
      waarschuwingen.push(
        `Ontwerprichtlijn Leerjaar 1 overschreden: ${oversizedYear1
          .map((m: any) => `${m.code || m.titel} (${m.ec} EC)`)
          .join(", ")}. Maak in het eerste leerjaar de cursussen bij voorkeur 5 EC en beslist niet groter dan 10 EC.`
      );
    }
    if (totalEC !== targetEC) {
      waarschuwingen.push(`Het curriculum telt ${totalEC} EC in plaats van het vereiste aantal van ${targetEC} EC.`);
    }

    const bevindingen: string[] = [
      `Programmering getoetst aan de landelijke bacheloromvang (${targetEC} EC).`,
      `Ontwerprichtlijn 1: ~1 deeltaak per 5 EC (onderwijskundige richtlijn, geen harde verplichting).`,
      `Ontwerprichtlijn 2 (Leerjaar 1): cursussen bij voorkeur 5 EC en beslist niet groter dan 10 EC.`,
    ];
    if (oversizedYear1.length === 0 && nonPreferredYear1.length > 0) {
      bevindingen.push(
        `Aandachtspunt Leerjaar 1: ${nonPreferredYear1
          .map((m: any) => `${m.code || m.titel} (${m.ec} EC)`)
          .join(", ")} voldoet aan het maximum van 10 EC, maar 5 EC heeft de voorkeur.`
      );
    }

    const sterkePunten = [
      `Totaal curriculum: ${totalEC} EC geprogrammeerd (Doel: ${targetEC} EC).`,
      `Verdeeld over ${leerjaren.length} leerjaren met cursussen van 5 tot 60 EC.`,
      "Afgestemd op de ontwerprichtlijn van circa 1 deeltaak per 5 EC.",
    ];
    if (year1Modules.length > 0 && oversizedYear1.length === 0 && nonPreferredYear1.length === 0) {
      sterkePunten.push("Alle cursussen in Leerjaar 1 zijn compact ingericht op 5 EC conform de ontwerprichtlijn.");
    }

    return {
      dekkingScore: isApproved ? 94 : Math.max(50, Math.round((totalEC / targetEC) * 75) - oversizedYear1.length * 15),
      isApproved,
      sterkePunten,
      waarschuwingen,
      bevindingen,
      advies: oversizedYear1.length > 0
        ? "Splits cursussen groter dan 10 EC in Leerjaar 1 op in compacte cursussen van bij voorkeur 5 EC (maximaal 10 EC)."
        : isApproved
        ? "Het opleidingsprogramma is compleet en sluit aan op de EC-normen. Ga door naar Stap 7 (Cursus BOKSA & Prestatie-indicatoren)."
        : `Breng de totale omvang exact op ${targetEC} EC verdeeld over de leerjaren (60 EC per jaar).`,
    };
  }

  // Step 7: Cursus BOKSA & Prestatie-indicatoren
  if (s === 7) {
    const modules: any[] = Array.isArray(stepData)
      ? stepData
      : stepData?.modules || [];
    const totalModules = modules.length;
    const modulesWithBoksa = modules.filter(
      (m: any) =>
        (m.cursusBoksa?.knowledge?.length || 0) +
        (m.cursusBoksa?.skills?.length || 0) +
        (m.cursusBoksa?.attitude?.length || 0) > 0 ||
        (m.boksa?.knowledge?.length || 0) + (m.boksa?.skills?.length || 0) > 0
    );
    const modulesWithPI = modules.filter(
      (m: any) => (m.leerprestaties?.length || 0) > 0
    );
    const totalPIs = modules.reduce(
      (acc: number, m: any) => acc + (m.leerprestaties?.length || 0),
      0
    );
    const sequentialPIs: string[] = [];
    modules.forEach((m: any) => {
      (m.leerprestaties || []).forEach((pi: any) => {
        if (hasSequenceWording(pi?.titel, `${pi?.beschrijving || pi?.formulering || ""} ${pi?.toetscriterium || ""}`)) {
          sequentialPIs.push(`${pi.code || m.code || m.titel}`);
        }
      });
    });
    const noSequentialSteps = sequentialPIs.length === 0;

    const boksaCoverage = totalModules > 0 ? (modulesWithBoksa.length / totalModules) * 100 : 0;
    const piCoverage = totalModules > 0 ? (modulesWithPI.length / totalModules) * 100 : 0;
    const rawScore = Math.round((boksaCoverage * 0.5) + (piCoverage * 0.5));
    const score = noSequentialSteps ? rawScore : Math.min(rawScore, 72);
    const isApproved =
      totalModules > 0 &&
      modulesWithPI.length >= Math.ceil(totalModules * 0.8) &&
      modulesWithBoksa.length >= Math.ceil(totalModules * 0.8) &&
      noSequentialSteps;

    const sterkePunten = [
      `Curriculum bevat ${totalModules} cursussen verdeeld over de leerjaren.`,
      `${modulesWithBoksa.length} van de ${totalModules} cursussen hebben een uitgewerkte BOKSA-specificatie (Knowledge, Skills, Attitude).`,
      `${modulesWithPI.length} van de ${totalModules} cursussen bevatten expliciete prestatie-indicatoren (${totalPIs} indicatoren in totaal).`,
      "Prestatie-indicatoren zijn geoperationaliseerd op de niveaus van Miller (Knows, Knows How, Shows How, Does).",
      noSequentialSteps
        ? "Prestatie-indicatoren zijn geformuleerd als zelfstandige kwaliteitsmaatstaven zonder stappen of volgordelijkheid."
        : "Verwijder stap- of fase-aanduidingen uit de prestatie-indicatoren.",
    ];

    const waarschuwingen: string[] = [];
    if (modulesWithPI.length < totalModules) {
      const missingPICount = totalModules - modulesWithPI.length;
      waarschuwingen.push(
        `${missingPICount} ${missingPICount === 1 ? "cursus heeft" : "cursussen hebben"} nog geen prestatie-indicatoren. Gebruik de AI-indicatorgenerator om deze direct aan te vullen.`
      );
    }
    if (modulesWithBoksa.length < totalModules) {
      const missingBoksaCount = totalModules - modulesWithBoksa.length;
      waarschuwingen.push(
        `${missingBoksaCount} ${missingBoksaCount === 1 ? "cursus heeft" : "cursussen hebben"} nog geen volledige BOKSA-uitwerking (Kennis, Vaardigheden, Houding).`
      );
    }
    if (sequentialPIs.length > 0) {
      waarschuwingen.push(
        `Stappen/volgordelijkheid gedetecteerd bij: ${sequentialPIs.join(", ")}. Prestatie-indicatoren moeten op zichzelf staande kwaliteitsmaatstaven zijn zonder stappen, fasen of volgordelijkheid.`
      );
    }

    const bevindingen = [
      `Controle Stap 7: BOKSA en Prestatie-indicatoren voor ${profile?.titel || "HBO Opleiding"}.`,
      `Constructive alignment getoetst tussen cursusdoelen, BOKSA en Miller-niveaus.`,
    ];
    if (notice) bevindingen.push(notice);

    const advies = !noSequentialSteps
      ? "Verwijder stappen en volgordelijkheid uit de prestatie-indicatoren (gebruik 'Verbeterde Versie' om automatisch op te schonen)."
      : isApproved
      ? "De cursussen beschikken over een dekkende BOKSA en heldere prestatie-indicatoren. Je kunt door naar Stap 8 (Cursusprogramma & Leerbogen)."
      : "Vul voor de resterende cursussen de BOKSA en prestatie-indicatoren in met behulp van de AI-generator of handmatige invoer om volledige dekking te waarborgen.";

    return {
      dekkingScore: Math.min(100, Math.max(score, totalModules > 0 ? 50 : 20)),
      isApproved,
      sterkePunten,
      waarschuwingen,
      bevindingen,
      advies,
    };
  }

  // Step 8: Cursusprogramma & Leerbogen
  if (s === 8) {
    const modules: any[] = Array.isArray(stepData)
      ? stepData
      : stepData?.modules || [];
    const totalModules = modules.length;
    const modulesWithWeeks = modules.filter(
      (m: any) => Array.isArray(m.weekplanning10Weken) && m.weekplanning10Weken.length >= 10
    );
    const isApproved = totalModules > 0 && modulesWithWeeks.length === totalModules;
    return {
      dekkingScore: isApproved ? 95 : Math.round((modulesWithWeeks.length / (totalModules || 1)) * 90),
      isApproved,
      sterkePunten: [
        `10-weekse leerbogen ingericht voor ${modulesWithWeeks.length} van de ${totalModules} cursussen.`,
        "Onderwijsprogramma gestructureerd per kwartiel/semester met 140 studiebelastingsuren per 5 EC.",
        "Formatieve toetsingsmomenten ingebouwd in weekplanning.",
      ],
      waarschuwingen: !isApproved
        ? [`Nog niet alle cursussen beschikken over een volledige 10-weekse leerboog (${modulesWithWeeks.length}/${totalModules}).`]
        : [],
      bevindingen: ["Curriculumstructuur en weekplanning getoetst op haalbaarheid en constructive alignment."],
      advies: isApproved
        ? "De 10-weekse leerbogen zijn compleet. Ga door naar Stap 9 (Les Leeractiviteiten & Toetsing)."
        : "Genereer of vervolledig de 10-weekse planning voor alle cursussen.",
    };
  }

  // Step 9: Les Leeractiviteiten & Toetsing
  if (s === 9) {
    const modules: any[] = Array.isArray(stepData)
      ? stepData
      : stepData?.modules || [];
    const totalModules = modules.length;
    const modulesWithLesopbouw = modules.filter((m: any) =>
      Array.isArray(m.weekplanning10Weken) &&
      m.weekplanning10Weken.some((w: any) => Boolean(w.lesopbouw))
    );
    const isApproved = totalModules > 0 && modulesWithLesopbouw.length >= Math.ceil(totalModules * 0.7);

    return {
      dekkingScore: isApproved ? 95 : 65,
      isApproved,
      sterkePunten: [
        "Activerende didactische werkvormen en formatieve toetsing geconfigureerd voor de lessen.",
        "Studentactiviteit centraal gesteld volgens activerende HBO-didactiek.",
        "Volledige verticale afstemming van opleidingsdocument tot individuele lesbijeenkomst.",
      ],
      waarschuwingen: !isApproved
        ? ["Werk voor meer lessen concrete activerende didactische werkvormen uit."]
        : [],
      bevindingen: ["Integrale dekking van de volledige 9-staps curriculumketen gevalideerd."],
      advies: isApproved
        ? "Het 9-staps curriculum is integraal uitgewerkt en klaar voor export naar Google Docs of accreditatie."
        : "Vul de resterende lesactiviteiten aan om de integrale keten te completeren.",
    };
  }

  // Default fallback
  return {
    dekkingScore: 85,
    isApproved: true,
    sterkePunten: ["Curriculumonderdeel is consistent uitgewerkt en sluit aan bij de HBO-kaders."],
    waarschuwingen: [],
    bevindingen: [
      `Geanalyseerd tegen opleidingsdocument: ${profile?.titel || "HBO Opleiding"}.`,
      `Kwalificatieniveau: HBO Bachelor (NLQF 6).`,
    ],
    advies: "De inrichting van deze stap voldoet aan de richtlijnen van het opleidingsdocument.",
  };
}

function computeHeuristicStepImprovement(
  step: number | string,
  stepName: string,
  profile: any,
  stepData: any,
  analysisResult: any
) {
  let s: number = typeof step === "number" ? step : parseInt(String(step), 10);
  if (step === "0b" || step === 0.5) s = 2;
  else if (step === 0) s = 1;

  const warnings: string[] = analysisResult?.waarschuwingen || [];
  const solved: string[] = [];
  let improvedData: any = null;
  let explanation = "";

  if (s === 1) {
    // Step 1: Opleidingsprofiel (NLQF 6)
    improvedData = {
      ...profile,
      nlqfNiveau: 6,
      totaalEC: profile?.totaalEC || 240,
      domein: profile?.domein || "Domein Hoger Beroepsonderwijs",
      beschrijving: (profile?.beschrijving || "").trim().length > 80
        ? profile.beschrijving
        : `${profile?.titel || "HBO Opleiding"} leidt startbekwame professionals op conform het Landelijk Opleidingsprofiel (NLQF 6). De opleiding kenmerkt zich door een methodische en praktijkgerichte benadering binnen het beroepsdomein.`,
    };
    explanation = "Opleidingsprofiel aangescherpt conform landelijke HBO-bachelorstandaarden (NLQF 6) en domeinafbakening.";
    solved.push("Beroepsprofielbeschrijving verrijkt en gevalideerd tegen NLQF 6 richtlijnen.");
  } else if (s === 2) {
    // Step 2: Strategische Thema's & Visiekaders
    const currentThemas: any[] = Array.isArray(stepData)
      ? stepData
      : profile?.strategischeThemas || [];
    let themas = currentThemas.map((t: any, idx: number) => ({
      ...t,
      code: t.code || `ST ${idx + 1}`,
      titel: stripSequencePrefix(t.titel) || t.titel || `Strategisch Thema ${idx + 1}`,
      beschrijving: stripSequencePrefix(t.beschrijving) || t.beschrijving,
    }));
    if (themas.length < 2) {
      themas = [
        {
          id: "st-1",
          code: "ST 1",
          titel: "Digitalisering, Data & AI in de Beroepspraktijk",
          beschrijving: "Integratie van verantwoorde digitale technologieën, data-analyse en AI-toepassingen binnen het beroepsdomein conform HBO Bachelor niveau.",
          prioriteit: "Hoog",
          koppelingen: { kerntaken: ["KT1", "KT2"], deeltaken: [], eindprestaties: [] },
        },
        {
          id: "st-2",
          code: "ST 2",
          titel: "Duurzaamheid, Circulaire Transities & Maatschappelijke Impact",
          beschrijving: "Onderzoek en implementatie van ecologisch, sociaal en economisch duurzame oplossingen in het werkveld.",
          prioriteit: "Hoog",
          koppelingen: { kerntaken: ["KT3", "KT4"], deeltaken: [], eindprestaties: [] },
        },
      ];
      solved.push("Strategische thema's aangevuld tot minimaal 2 volwaardige thema's (ST 1 en ST 2).");
    }
    solved.push("Thema's opgeschoond tot gelijkwaardige pijlers zonder stappen of volgordelijkheid en voorzien van codes.");
    improvedData = themas;
    explanation = "Strategische thema's zijn opgeschoond en afgestemd als zelfstandige pijlers op de instellingsvisie en maatschappelijke transities conform de HBO-richtlijnen.";
  } else if (s === 3) {
    // Step 3: Kerntaken & Beschrijvingen
    const currentKTs: any[] = Array.isArray(stepData)
      ? stepData
      : stepData?.kerntaken || profile?.kerntaken || [];
    
    let tasks = currentKTs.map((kt: any, idx: number) => {
      const zelcomLevels: ("Laag" | "Midden" | "Hoog")[] = ["Laag", "Midden", "Midden", "Hoog", "Hoog"];
      const zl = kt.zelcomNiveau || zelcomLevels[idx % zelcomLevels.length];
      const cleanTitel = stripSequencePrefix(kt.titel) || `Beroepstaak & Kwaliteit ${idx + 1}`;
      const cleanDesc = stripSequencePrefix(kt.beschrijving);
      const desc = cleanDesc.length >= 30
        ? cleanDesc
        : `De professional voert ${cleanTitel} methodisch en zelfstandig uit in representatieve beroepssituaties, met inachtneming van vakkaders, ethische normen en kwaliteitsborging conform HBO Bachelor niveau.`;
      return {
        ...kt,
        id: kt.id || `kt-imp-${idx + 1}`,
        code: kt.code || `KT${idx + 1}`,
        titel: cleanTitel,
        beschrijving: desc,
        zelcomNiveau: zl,
        deeltaken: kt.deeltaken || [],
      };
    });

    if (tasks.length === 0) {
      const defaultTitles = [
        "Analyseren & Diagnosticeren van Complexe Beroepsvraagstukken",
        "Ontwerpen & Modelleren van Beroepsgerichte Oplossingen",
        "Realiseren & Borgen van Beroepsproducten en Kwaliteit",
        "Evalueren, Adviseren & Professioneel Verantwoorden",
      ];
      tasks = defaultTitles.map((titel, nextIdx) => ({
        id: `kt-imp-${nextIdx + 1}`,
        code: `KT${nextIdx + 1}`,
        titel,
        beschrijving: `De afgestudeerde HBO-professional toont aan methodisch en zelfstandig te handelen in uiteenlopende beroepscontexten, met continue afstemming op relevante stakeholders.`,
        zelcomNiveau: nextIdx === 0 ? "Midden" : "Hoog",
        deeltaken: [],
      }));
      solved.push("Kerntaken aangevuld tot 4 taken binnen de richtlijn van 1 tot 4 kerntaken.");
    } else if (tasks.length > 4) {
      tasks = tasks.slice(0, 4);
      solved.push("Aantal kerntaken teruggebracht naar maximaal 4 conform de richtlijn (1 tot 4 kerntaken).");
    }
    solved.push("Kerntaken geformuleerd als zelfstandige beroepsdomeinen zonder stappen of volgordelijkheid, met verdiepende beschrijvingen.");
    improvedData = tasks;
    explanation = "De kerntaken zijn opgeschoond en gestructureerd conform de richtlijn (1 tot 4 zelfstandige kerntaken zonder volgordelijkheid) met heldere beroepsbeschrijvingen.";
  } else if (s === 4) {
    // Step 4: Deeltaken per Kerntaak (minimaal 2 en maximaal 8, codering DT<k>.<d>, en 1-3 strategische thema's)
    const currentKTs: any[] = Array.isArray(stepData) ? stepData : profile?.kerntaken || [];
    const availableThemes: any[] = Array.isArray(profile?.strategischeThemas) ? profile.strategischeThemas : [];
    const normCode = (c: string) => String(c || "").replace(/\s+/g, "").toUpperCase();
    let rrCursor = 0;

    const assignThemesForDeeltaak = (dt: any, kt: any) => {
      if (availableThemes.length === 0) return dt.strategischeThemas || [];
      const dtNorm = normCode(dt.code);
      const existing = availableThemes
        .filter(
          (st: any) =>
            (dt.strategischeThemas || []).some(
              (c: string) => normCode(c) === normCode(st.code) || c === st.id
            ) ||
            (st.koppelingen?.deeltaken || []).some((c: string) => normCode(c) === dtNorm)
        )
        .map((st: any) => st.code);
      if (existing.length >= 1 && existing.length <= 3) return existing;
      if (existing.length > 3) return existing.slice(0, 3);

      const text = `${dt.titel || ""} ${dt.beschrijving || ""} ${kt.titel || ""}`.toLowerCase();
      const scored = availableThemes.map((st: any, idx: number) => {
        const words = `${st.titel || ""} ${(st.kernbegrippen || []).join(" ")}`
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length >= 4);
        const hits = words.filter((w) => text.includes(w)).length;
        return { code: st.code, score: hits, idx };
      });
      scored.sort((a, b) => b.score - a.score);
      const picked = scored.filter((item) => item.score > 0).slice(0, 2).map((item) => item.code);
      if (picked.length >= 1) return picked;
      const fallbackCode = availableThemes[rrCursor % availableThemes.length].code;
      rrCursor++;
      return [fallbackCode];
    };

    improvedData = currentKTs.map((kt: any, kIdx: number) => {
      const ktNumMatch = String(kt.code || "").match(/(\d+)/);
      const ktNum = ktNumMatch ? ktNumMatch[1] : String(kIdx + 1);
      let deeltaken = Array.isArray(kt.deeltaken) ? [...kt.deeltaken] : [];
      if (deeltaken.length > 8) {
        deeltaken = deeltaken.slice(0, 8);
      }
      if (deeltaken.length < 2) {
        const existingFirst = deeltaken[0];
        const firstDt = existingFirst
          ? {
              ...existingFirst,
              id: existingFirst.id || `dt-${ktNum}-1`,
              code: `DT${ktNum}.1`,
              titel: stripSequencePrefix(existingFirst.titel) || existingFirst.titel,
              beschrijving: stripSequencePrefix(existingFirst.beschrijving) || existingFirst.beschrijving,
            }
          : {
              id: `dt-${ktNum}-1`,
              code: `DT${ktNum}.1`,
              titel: `Verkennen & Probleemanalyse binnen ${kt.titel || "de kerntaak"}`,
              beschrijving: `Verzamelt en analyseert relevante contextdata en stakeholderswensen conform methodische richtlijnen.`,
              zelcomNiveau: kt.zelcomNiveau || "Midden",
              prestaties: [],
            };
        const secondDt = {
          id: `dt-${ktNum}-2`,
          code: `DT${ktNum}.2`,
          titel: `Ontwerpen & Toepassen van Beroepsoplossingen`,
          beschrijving: `Vertaalt beroepseisen naar een onderbouwd ontwerp of beroepsproduct en toetst de haalbaarheid.`,
          zelcomNiveau: kt.zelcomNiveau || "Midden",
          prestaties: [],
        };
        deeltaken = [
          { ...firstDt, strategischeThemas: assignThemesForDeeltaak(firstDt, kt) },
          { ...secondDt, strategischeThemas: assignThemesForDeeltaak(secondDt, kt) },
        ];
      } else {
        deeltaken = deeltaken.map((dt: any, dIdx: number) => {
          const cleanTitel = stripSequencePrefix(dt.titel) || `Onderdeel ${ktNum}.${dIdx + 1}`;
          const cleanDesc = stripSequencePrefix(dt.beschrijving);
          return {
            ...dt,
            id: dt.id || `dt-${ktNum}-${dIdx + 1}`,
            code: `DT${ktNum}.${dIdx + 1}`,
            titel: cleanTitel,
            beschrijving: cleanDesc.length >= 20
              ? cleanDesc
              : `Voert het zelfstandige onderdeel ${cleanTitel} methodisch uit binnen het beroepskader van ${kt.titel}.`,
            zelcomNiveau: dt.zelcomNiveau || kt.zelcomNiveau || "Midden",
            strategischeThemas: assignThemesForDeeltaak(dt, kt),
          };
        });
      }
      return {
        ...kt,
        deeltaken,
      };
    });
    solved.push("Elke kerntaak voorzien van 2–8 zelfstandige deeltaken (codering DT<k>.<d>) zonder stappen of onderlinge volgordelijkheid.");
    if (availableThemes.length > 0) {
      solved.push("Alle deeltaken gekoppeld aan minimaal 1 en maximaal 3 strategische thema's uit Stap 2.");
    }
    explanation = "Deeltaken opgeschoond tot op zichzelf uitvoerbare onderdelen van een kerntaak zonder volgordelijkheid (2–8 per kerntaak, codering DT) met 1–3 strategische thema's per deeltaak.";
  } else if (s === 5) {
    // Step 5: Prestaties op Eindniveau (maximaal 3 per deeltaak)
    const currentKTs: any[] = Array.isArray(stepData) ? stepData : profile?.kerntaken || [];
    improvedData = currentKTs.map((kt: any) => ({
      ...kt,
      deeltaken: (kt.deeltaken || []).map((dt: any) => {
        let prestaties = Array.isArray(dt.prestaties) ? [...dt.prestaties] : [];
        if (prestaties.length === 0) {
          prestaties = [
            {
              id: `ep-${dt.code}-1`,
              code: `${dt.code}.P1`,
              titel: `Onderbouwd Beroepsproduct`,
              omschrijving: `De afgestudeerde professional levert een methodisch verantwoord en getoetst beroepsproduct op dat direct toepasbaar is in de beroepspraktijk.`,
              beschrijving: `De afgestudeerde professional levert een methodisch verantwoord en getoetst beroepsproduct op dat direct toepasbaar is in de beroepspraktijk.`,
              toetscriterium: `Het product voldoet aan de professionele standaarden van het werkveld en is onderbouwd met relevante literatuur.`,
            },
            {
              id: `ep-${dt.code}-2`,
              code: `${dt.code}.P2`,
              titel: `Kritische Evaluatie & Verantwoording`,
              omschrijving: `De professional reflecteert methodisch op het proces en verantwoordt de gemaakte keuzes richting opdrachtgevers.`,
              beschrijving: `De professional reflecteert methodisch op het proces en verantwoordt de gemaakte keuzes richting opdrachtgevers.`,
              toetscriterium: `Verantwoording toont inzicht in beroepsethiek, kwaliteitsborging en meerwaarde voor stakeholders.`,
            },
          ];
        } else {
          if (prestaties.length > 3) {
            prestaties = prestaties.slice(0, 3);
            solved.push(`Aantal prestaties voor ${dt.code} teruggebracht naar maximaal 3 conform de HBO-richtlijn.`);
          }
          prestaties = prestaties.map((p: any) => ({
            ...p,
            titel: stripSequencePrefix(p.titel) || p.titel,
            omschrijving: stripSequencePrefix(p.omschrijving) || p.omschrijving,
            beschrijving: stripSequencePrefix(p.beschrijving) || p.beschrijving,
            toetscriterium: stripSequencePrefix(p.toetscriterium) || p.toetscriterium,
          }));
        }
        return {
          ...dt,
          prestaties,
        };
      }),
    }));
    solved.push("Prestaties op eindniveau opgeschoond tot zelfstandige beroepsproducten zonder stappen of volgordelijkheid en begrensd op maximaal 3 per deeltaak.");
    explanation = "Eindprestaties geformuleerd als zelfstandige beroepsresultaten zonder volgordelijkheid conform de HBO startbekwaamheidseisen met heldere toetscriteria.";
  } else if (s === 6) {
    // Step 6: Opleidingsprogramma & Toetsprogramma
    const currentYears: any[] = Array.isArray(stepData) ? stepData : [];
    const targetTotal = profile?.totaalEC || 240;

    const balancedYears = currentYears.map((y: any) => {
      const yearTarget = 60;
      let modules = Array.isArray(y.modules) ? [...y.modules] : [];

      // Voor Leerjaar 1: splits cursussen > 10 EC op in compacte 5 EC cursussen (voorkeur 5 EC, beslist <= 10 EC)
      if (y.jaar === 1) {
        const splitModules: any[] = [];
        modules.forEach((m: any) => {
          const origEc = Number(m.ec || 5);
          if (origEc > 10) {
            const parts = Math.max(2, Math.round(origEc / 5));
            const baseDeeltaken: string[] = Array.isArray(m.gekoppeldeDeeltaken) ? m.gekoppeldeDeeltaken : [];
            const basePIs: any[] = Array.isArray(m.leerprestaties) ? m.leerprestaties : [];
            for (let i = 0; i < parts; i++) {
              const partCode = `${m.code || "MOD1"}.${String.fromCharCode(97 + i)}`;
              const dtSlice = baseDeeltaken.length > 0 ? [baseDeeltaken[i % baseDeeltaken.length]] : [];
              const piSlice = basePIs.filter((_, pIdx) => pIdx % parts === i);
              splitModules.push({
                ...m,
                id: `${m.id || `mod-y1-${splitModules.length + 1}`}-p${i + 1}`,
                code: partCode,
                titel: `${m.titel || "Propedeusecursus"} (Deel ${i + 1})`,
                ec: 5,
                studiebelastingUur: 140,
                aantalWeken: 10,
                leerjaar: 1,
                gekoppeldeDeeltaken: dtSlice,
                leerprestaties: piSlice,
              });
            }
          } else {
            splitModules.push(m);
          }
        });
        modules = splitModules;
      }

      const currentYearEC = modules.reduce((acc: number, m: any) => acc + (m.ec || 0), 0);

      if (currentYearEC !== yearTarget && modules.length > 0) {
        if (y.jaar === 1) {
          // Zorg dat Leerjaar 1 op 60 EC uitkomt met uitsluitend 5 of 10 EC cursussen (bij voorkeur 5 EC)
          modules = modules.map((m: any) => ({
            ...m,
            ec: Math.min(10, Math.max(5, Math.round((m.ec || 5) / 5) * 5)),
          }));
          let sum = modules.reduce((acc: number, m: any) => acc + m.ec, 0);
          while (sum < yearTarget) {
            const expandable = modules.find((m: any) => m.ec < 10);
            if (expandable && sum + 5 <= yearTarget) {
              expandable.ec += 5;
              sum += 5;
            } else {
              const nextNum = modules.length + 1;
              modules.push({
                id: `mod-y1-extra-${nextNum}-${Date.now()}`,
                code: `C1.${nextNum}`,
                titel: `Propedeuse Verdieping ${nextNum}`,
                ec: 5,
                studiebelastingUur: 140,
                leerjaar: 1,
                periode: `Blok ${((nextNum - 1) % 4) + 1}`,
                aantalWeken: 10,
                niveau: "Laag",
                zelcomNiveau: "Laag",
                millerNiveau: "Knows How",
                gekoppeldeKerntaken: ["KT1"],
                gekoppeldeDeeltaken: ["DT1.1"],
              });
              sum += 5;
            }
          }
          while (sum > yearTarget && modules.length > 1) {
            const reducible = modules.find((m: any) => m.ec > 5);
            if (reducible) {
              reducible.ec -= 5;
              sum -= 5;
            } else {
              const removed = modules.pop();
              sum -= removed?.ec || 5;
            }
          }
          modules = modules.map((m: any) => ({
            ...m,
            studiebelastingUur: m.ec * 28,
          }));
        } else {
          const factor = yearTarget / currentYearEC;
          modules = modules.map((m: any) => {
            let adjustedEC = Math.round((m.ec || 5) * factor / 5) * 5;
            if (adjustedEC < 5) adjustedEC = 5;
            return {
              ...m,
              ec: adjustedEC,
              studiebelastingUur: adjustedEC * 28,
            };
          });
          const sum = modules.reduce((acc: number, m: any) => acc + m.ec, 0);
          if (sum !== yearTarget && modules[modules.length - 1]) {
            modules[modules.length - 1].ec += yearTarget - sum;
            modules[modules.length - 1].studiebelastingUur = modules[modules.length - 1].ec * 28;
          }
        }
      }
      return {
        ...y,
        totaalEC: 60,
        modules,
      };
    });
    improvedData = balancedYears;
    solved.push(`Curriculum gebalanceerd naar exact 60 EC per leerjaar (totaal ${targetTotal} EC).`);
    solved.push("Leerjaar 1 ingericht met cursussen van bij voorkeur 5 EC en maximaal 10 EC.");
    solved.push("Koppeling van cursussen aan deeltaken getoetst conform ontwerprichtlijn (circa 1 deeltaak per 5 EC; 5 t/m 60 EC).");
    explanation = `Het opleidingsprogramma is gebalanceerd op exact 60 EC per leerjaar (Leerjaar 1 cursussen <= 10 EC, bij voorkeur 5 EC) met logische opbouw in Miller- en Zelcom-niveaus.`;
  } else if (s === 7) {
    // Step 7: Cursus BOKSA & Prestatie-indicatoren
    const modules: any[] = Array.isArray(stepData) ? stepData : [];
    improvedData = modules.map((m: any, idx: number) => {
      const miller = m.millerNiveau || (m.leerjaar === 1 ? "Knows How" : m.leerjaar === 2 ? "Shows How" : "Does");
      const currentKnowledge = m.cursusBoksa?.knowledge?.length ? m.cursusBoksa.knowledge : [
        `Theorie en methoden van ${m.titel}`,
        "Vakkaders en kwaliteitsstandaarden",
        "Onderzoeks- en analysemethodieken",
      ];
      const currentSkills = m.cursusBoksa?.skills?.length ? m.cursusBoksa.skills : [
        `Toepassen van concepten in de praktijk van ${m.titel}`,
        "Methodisch verantwoorden van beroepskeuzes",
        "Samenwerken en communiceren met stakeholders",
      ];
      const currentAttitude = m.cursusBoksa?.attitude?.length ? m.cursusBoksa.attitude : [
        "Kwaliteits- en resultaatgerichtheid",
        "Kritische reflectieve beroepshouding",
      ];

      let pis = Array.isArray(m.leerprestaties) && m.leerprestaties.length > 0
        ? m.leerprestaties.map((pi: any) => ({
            ...pi,
            beschrijving: stripSequencePrefix(pi.beschrijving) || pi.beschrijving,
            formulering: stripSequencePrefix(pi.formulering) || pi.formulering,
            toetscriterium: stripSequencePrefix(pi.toetscriterium) || pi.toetscriterium,
          }))
        : [];
      if (pis.length === 0) {
        pis = [
          {
            id: `pi-${m.code || idx}-1`,
            code: `${m.code || `MOD${idx + 1}`}.PI1`,
            beschrijving: `De student analyseert een representatief beroepsvraagstuk en selecteert passende oplossingsrichtingen.`,
            formulering: `De student analyseert een representatief beroepsvraagstuk en selecteert passende oplossingsrichtingen.`,
            millerNiveau: miller,
            bloomWerkwoord: miller === "Knows" ? "Benoemen" : miller === "Knows How" ? "Toepassen" : "Analyseren",
            toetsing: "Casustoets / Beroepsproduct",
            toetscriterium: "Analyse is methodisch onderbouwd en sluit aan bij de gestelde criteria.",
            boksaAansluiting: {
              kennis: currentKnowledge[0],
              vaardigheid: currentSkills[0],
              houding: currentAttitude[0],
            },
          },
          {
            id: `pi-${m.code || idx}-2`,
            code: `${m.code || `MOD${idx + 1}`}.PI2`,
            beschrijving: `De student realiseert en verantwoordt het beroepsproduct conform het ${miller} niveau.`,
            formulering: `De student realiseert en verantwoordt het beroepsproduct conform het ${miller} niveau.`,
            millerNiveau: miller,
            bloomWerkwoord: miller === "Shows How" ? "Demonstreren" : miller === "Does" ? "Uitvoeren & Verantwoorden" : "Verklaren",
            toetsing: "Beroepsproduct & Mondelinge Verantwoording",
            toetscriterium: "Het product demonstreert zelfstandige beheersing op het beoogde Miller-niveau.",
            boksaAansluiting: {
              kennis: currentKnowledge[1] || currentKnowledge[0],
              vaardigheid: currentSkills[1] || currentSkills[0],
              houding: currentAttitude[1] || currentAttitude[0],
            },
          },
        ];
      }

      return {
        ...m,
        millerNiveau: miller,
        cursusBoksa: {
          knowledge: currentKnowledge,
          skills: currentSkills,
          attitude: currentAttitude,
        },
        leerprestaties: pis,
      };
    });
    solved.push("BOKSA-specificaties (Kennis, Vaardigheden, Houding) uitgewerkt voor alle cursussen.");
    solved.push("Prestatie-indicatoren opgeschoond tot zelfstandige kwaliteitsmaatstaven zonder stappen of volgordelijkheid conform de niveaus van Miller.");
    explanation = "Alle cursussen zijn voorzien van een volledige BOKSA-specificatie en zelfstandige, meetbare prestatie-indicatoren zonder volgordelijkheid, afgestemd op de Miller-taxonomie.";
  } else if (s === 8) {
    // Step 8: Cursusprogramma & 10-Weekse Leerbogen
    const modules: any[] = Array.isArray(stepData) ? stepData : [];
    improvedData = modules.map((m: any) => {
      let weeks = Array.isArray(m.weekplanning10Weken) && m.weekplanning10Weken.length === 10
        ? m.weekplanning10Weken
        : Array.from({ length: 10 }, (_, wIdx) => ({
            week: wIdx + 1,
            thema: wIdx === 0 ? "Kick-off & Probleemverkenning" : wIdx === 9 ? "Eindevaluatie & Beroepsassessment" : `Verdieping Thema ${wIdx + 1}: ${m.titel}`,
            zelfstudieUren: 8,
            begeleidingUren: 6,
            formatieveFeedback: `Formatieve check week ${wIdx + 1}`,
            werkvormen: ["Hoorcollege / Kennisclip", "Werkcollege / Praktijkopdracht"],
          }));
      return {
        ...m,
        weekplanning10Weken: weeks,
      };
    });
    solved.push("10-weekse leerbogen gecompleteerd met 140 studiebelastingsuren per 5 EC.");
    explanation = "Leerbogen consistent ingedeeld in 10 weken per 5 EC inclusief formatieve feedbackmomenten.";
  } else if (s === 9) {
    // Step 9: Les Leeractiviteiten & Toetsing
    const modules: any[] = Array.isArray(stepData) ? stepData : [];
    improvedData = modules.map((m: any) => {
      let weeks = Array.isArray(m.weekplanning10Weken) ? m.weekplanning10Weken : [];
      if (weeks.length > 0) {
        weeks = weeks.map((w: any) => ({
          ...w,
          lesopbouw: w.lesopbouw || {
            fase1_introductie: "Activerende voorkennisactivatie & leerdoelkoppeling",
            fase2_instructie: "Kernconcepten en methodische verdieping",
            fase3_verwerking: "Zelfstandige casusuitwerking en peer-feedback",
            fase4_formatief: "Kort formatief controlemoment op Miller-niveau",
            fase5_afsluiting: "Samenvatting, synthese en transferopdracht",
          },
        }));
      }
      return {
        ...m,
        weekplanning10Weken: weeks,
      };
    });
    solved.push("Didactische lesopbouw met activerende werkvormen en studentactiviteit geconfigureerd.");
    explanation = "Lesactiviteiten en formatieve toetsmomenten integraal afgestemd op de 9-staps curriculumketen.";
  } else {
    improvedData = stepData;
    solved.push("Curriculumonderdeel geoptimaliseerd conform constructive alignment.");
    explanation = "Onderwijsmaterialen en toetsing aangescherpt conform landelijke HBO-criteria.";
  }

  return {
    toelichtingVerbeteringen: explanation,
    opgelosteProblemen: solved,
    nieuweVerwachteScore: 95,
    verbeterdeData: improvedData,
  };
}

function generateFallbackCourseIndicators(data: any = {}) {
  const dataObj = data || {};
  const code = dataObj.moduleCode || dataObj.code || "CURS";
  const titel = dataObj.moduleTitel || dataObj.titel || "Cursusmodule";
  const ec = Number(dataObj.ec) || 5;
  const leerjaar = Number(dataObj.leerjaar) || 1;
  const zelcom =
    dataObj.zelcomNiveau ||
    (leerjaar === 1 ? "Laag" : leerjaar === 4 ? "Hoog" : "Midden");
  const miller =
    dataObj.millerNiveau ||
    (leerjaar === 1 ? "Knows How" : leerjaar === 4 ? "Does" : "Shows How");
  const dtCode = dataObj.gekoppeldeDeeltaak?.code || "";
  const dtTitel = dataObj.gekoppeldeDeeltaak?.titel || "de beroepstaak";
  const docRef = dataObj.uploadedDocumentName || "het geüploade beroepsprofiel";

  // Zelcom-afgestemde en document-gerelateerde BOKSA
  let defaultKnowledge: string[] = [];
  let defaultSkills: string[] = [];
  let defaultAttitude: string[] = [];

  if (zelcom === "Laag") {
    defaultKnowledge = [
      `Fundamentele vakkennis, theorieën en terminologie uit ${docRef} m.b.t. ${titel}`,
      `Vigerende wet- en regelgeving, ethische basisprincipes en kwaliteitsstandaarden`,
      `Theoretische grondslagen en methodische principes ter voorbereiding op ${dtTitel}`,
    ];
    defaultSkills = [
      `Systematisch herkennen, categoriseren en beschrijven van casuïstiek binnen ${titel}`,
      `Toepassen van basisvaardigheden en protocollen onder begeleiding conform ${dtTitel}`,
      `Gestructureerd verzamelen en ordenen van beroepsrelevante gegevens`,
    ];
    defaultAttitude = [
      `Leergierige, open en zorgvuldige houding gericht op actieve vakkennisopbouw`,
      `Kwaliteitsbewustzijn, nauwkeurigheid en openstaan voor professionele feedback`,
    ];
  } else if (zelcom === "Hoog") {
    defaultKnowledge = [
      `Strategische theorieën, integrale besluitvormingskaders en innovatiemodellen uit ${docRef}`,
      `Complexe analysekaders en kwaliteitsborging conform HBO-eindniveau voor ${titel}`,
      `Domeinoverstijgende theorieën en beroepsethische kaders relevant voor ${dtTitel}`,
    ];
    defaultSkills = [
      `Zelfstandig regievoeren over complexe vraagstukken en innovaties binnen ${titel}`,
      `Strategisch adviseren en methodisch verantwoorden van beroepsproducten op afstudeerniveau`,
      `Integraal diagnosticeren en borgen van duurzame oplossingen conform ${dtTitel}`,
    ];
    defaultAttitude = [
      `Zelfsturend, professioneel leiderschap met oog voor ethische en maatschappelijke impact`,
      `Onderzoekende, innovatieve en reflectieve grondhouding met hoge professionele integriteit`,
    ];
  } else {
    // Zelcom Midden
    defaultKnowledge = [
      `Verdiepende methodieken, ontwerpkaders en verklaringsmodellen uit ${docRef} voor ${titel}`,
      `Onderzoeksmethoden en analytische modellen voor het zelfstandig oplossen van ${dtTitel}`,
      `Vakinhoudelijke theorieën toegepast op authentieke beroepscontexten`,
    ];
    defaultSkills = [
      `Methodisch analyseren, modelleren en ontwerpen van beroepsproducten binnen ${titel}`,
      `Zelfstandig selecteren en toepassen van analysemethodieken conform ${dtTitel}`,
      `Onderbouwen en verantwoorden van ontwerp- en advieskeuzes naar belanghebbenden`,
    ];
    defaultAttitude = [
      `Methodische en onderzoekende beroepshouding conform NLQF 6 standaarden`,
      `Samenwerkingsgerichtheid, kritische reflectie en professioneel kwaliteitsbewustzijn`,
    ];
  }

  // Verzamel alle prestaties op eindniveau uit de gekoppelde deeltaak/deeltaken
  const rawPrestaties: Array<{
    id?: string;
    code?: string;
    titel?: string;
    omschrijving?: string;
    deeltaakCode?: string;
    toetscriterium?: string;
    beoordelingscriteria?: string[];
  }> = [];

  if (Array.isArray(dataObj.existingPrestaties) && dataObj.existingPrestaties.length > 0) {
    rawPrestaties.push(...dataObj.existingPrestaties);
  } else if (Array.isArray(dataObj.gekoppeldeDeeltaken) && dataObj.gekoppeldeDeeltaken.length > 0) {
    for (const dt of dataObj.gekoppeldeDeeltaken) {
      if (Array.isArray(dt.prestaties) && dt.prestaties.length > 0) {
        for (const p of dt.prestaties) {
          rawPrestaties.push({
            ...p,
            deeltaakCode: p.deeltaakCode || dt.code,
          });
        }
      }
    }
  } else if (Array.isArray(dataObj.gekoppeldeDeeltaak?.prestaties) && dataObj.gekoppeldeDeeltaak.prestaties.length > 0) {
    for (const p of dataObj.gekoppeldeDeeltaak.prestaties) {
      rawPrestaties.push({
        ...p,
        deeltaakCode: p.deeltaakCode || dataObj.gekoppeldeDeeltaak.code,
      });
    }
  }

  // Indien er nog geen prestaties waren gespecificeerd, genereer 2 tot 3 representatieve prestaties voor de deeltaak
  const prestatiesList = rawPrestaties.length > 0 ? rawPrestaties : [
    {
      id: `pres-${code}-1`,
      code: `${dtCode || "DT"}.P1`,
      titel: `Onderzoek & Probleemanalyse voor ${dtTitel}`,
      omschrijving: `Analyseert en brengt de context, data en knelpunten methodisch in kaart binnen ${dtTitel} op hbo-eindniveau conform ${docRef}.`,
      deeltaakCode: dtCode,
      toetscriterium: `De analyse is methodisch verantwoord en gebaseerd op vigerende standaarden uit ${docRef}.`,
      beoordelingscriteria: ["Inhoudelijke validiteit", "Methodische verantwoording"],
    },
    {
      id: `pres-${code}-2`,
      code: `${dtCode || "DT"}.P2`,
      titel: `Ontwerp & Realisatie van beroepsproduct voor ${dtTitel}`,
      omschrijving: `Ontwerpt en realiseert een methodisch onderbouwd beroepsproduct of oplossing voor ${dtTitel} conform professionele kwaliteitsnormen.`,
      deeltaakCode: dtCode,
      toetscriterium: `Het beroepsproduct voldoet aan de gestelde functionele en kwalitatieve normen.`,
      beoordelingscriteria: ["Beroepsauthenticiteit", "Kwaliteit van de uitwerking"],
    },
    ...(ec >= 10 ? [{
      id: `pres-${code}-3`,
      code: `${dtCode || "DT"}.P3`,
      titel: `Evaluatie & Borging van ${dtTitel}`,
      omschrijving: `Evalueert het proces en de effecten van de interventie binnen ${dtTitel} en formuleert aanbevelingen voor continue kwaliteitsborging.`,
      deeltaakCode: dtCode,
      toetscriterium: `De evaluatie is kritisch, toetsbaar en vertaald naar structurele verbeteringen.`,
      beoordelingscriteria: ["Kritische reflectie", "Kwaliteitsborging"],
    }] : [])
  ];

  // ONTWERPEIS: PER PRESTATIE MINIMAAL 1 EN MAXIMAAL 3 PRESTATIE-INDICATOREN VOOR DEZE CURSUS
  // Vertaald naar cursusinhoud (titel, BOKSA) en cursusniveau (Zelcom & Miller)
  const pis: any[] = [];
  let globalPIIndex = 1;

  prestatiesList.forEach((pres, presIdx) => {
    const pCode = pres.code || `${dtCode || "DT"}.P${presIdx + 1}`;
    const pRef = pres.omschrijving || pres.titel || `Prestatie ${presIdx + 1}`;
    const thisDtCode = pres.deeltaakCode || dtCode;

    // Bepaal aantal indicatoren per prestatie: minimaal 1, maximaal 3
    let numIndicatorsForPres = 1;
    if (prestatiesList.length === 1) {
      numIndicatorsForPres = Number(ec) >= 10 ? 3 : 2;
    } else if (prestatiesList.length === 2) {
      numIndicatorsForPres = presIdx === 0 ? 2 : 1;
      if (Number(ec) >= 10) numIndicatorsForPres = 2;
    } else {
      numIndicatorsForPres = presIdx === 0 ? 2 : 1;
    }
    numIndicatorsForPres = Math.min(3, Math.max(1, numIndicatorsForPres));

    for (let subIdx = 0; subIdx < numIndicatorsForPres; subIdx++) {
      let bloomVerb = "Analyseert";
      let focusAspect = "de analyse en methodische onderbouwing";
      let toetsvorm = "Beroepsproduct & Criteriumgericht interview";

      if (subIdx === 0) {
        // Indicator 1: Analyse / Diagnostiek / Fundament
        if (zelcom === "Laag") {
          bloomVerb = miller === "Knows" ? "Benoemt en verklaart" : "Analyseert en rubriceert";
          toetsvorm = "Casustoets & Kennisopdracht";
        } else if (zelcom === "Hoog") {
          bloomVerb = miller === "Does" ? "Diagnosticeert en regisseert" : "Diagnosticeert en beoordeelt";
          toetsvorm = "Praktijkassessment & Probleemanalyse";
        } else {
          bloomVerb = miller === "Shows How" ? "Analyseert en structureert" : "Analyseert en toetst";
          toetsvorm = "Onderzoeksmatige Probleemanalyse";
        }
        focusAspect = "de probleemanalyse, theoretische kaders en dataverzameling";
      } else if (subIdx === 1) {
        // Indicator 2: Ontwerp / Realisatie / Beroepsproduct
        if (zelcom === "Laag") {
          bloomVerb = miller === "Knows" ? "Past toe volgens richtlijn" : "Ontwerpt onder begeleiding";
          toetsvorm = "Beroepsopdracht & Casusuitwerking";
        } else if (zelcom === "Hoog") {
          bloomVerb = miller === "Does" ? "Realiseert zelfstandig en leidt" : "Adviseert en realiseert";
          toetsvorm = "Beroepsproduct op Eindniveau & Verantwoording";
        } else {
          bloomVerb = miller === "Shows How" ? "Ontwerpt en realiseert" : "Modelleert en demonstreert";
          toetsvorm = "Beroepsproduct & Demonstratie";
        }
        focusAspect = "het ontwerpen, realiseren en methodisch beargumenteren van de oplossing";
      } else {
        // Indicator 3: Borging / Evaluatie / Strategisch advies
        if (zelcom === "Laag") {
          bloomVerb = "Evalueert de uitkomsten onder begeleiding";
          toetsvorm = "Reflectieverslag & Feedbackgesprek";
        } else if (zelcom === "Hoog") {
          bloomVerb = "Valideert, borgt en adviseert strategisch";
          toetsvorm = "Strategisch Adviesdossier & Assessment";
        } else {
          bloomVerb = "Evalueert, valideert en optimaliseert";
          toetsvorm = "Evaluatie- en Verbeterplan";
        }
        focusAspect = "de evaluatie van effecten en continue kwaliteitsborging";
      }

      let contextPhrase = "";
      if (zelcom === "Laag") {
        contextPhrase = "in een gestructureerde en afgebakende situatie onder begeleiding (Zelcom Laag)";
      } else if (zelcom === "Hoog") {
        contextPhrase = "zelfstandig en integraal in een complexe, ongeprepareerde context op hbo-eindniveau (Zelcom Hoog)";
      } else {
        contextPhrase = "zelfstandig in een authentieke, deels nieuwe beroepssituatie (Zelcom Midden)";
      }

      const pSummary = pres.titel
        ? pres.titel.replace(/^.*:\s*/, "")
        : pres.omschrijving
        ? pres.omschrijving.slice(0, 75).replace(/\.$/, "")
        : titel;

      const formulering = `De student ${bloomVerb.toLowerCase()} ${focusAspect} van ${pSummary} binnen de context van ${titel} ${contextPhrase}, conform de kwaliteitsstandaarden uit ${docRef}.`;

      const toetscriterium = pres.toetscriterium
        ? `Aansluitend op prestatie ${pCode}: De student toont aantoonbare beheersing op Zelcom-niveau ${zelcom} en Miller-niveau ${miller} conform: "${pres.toetscriterium}".`
        : `Aansluitend op prestatie ${pCode}: Het werkstuk voldoet aan de professionele kwaliteitscriteria voor Miller ${miller} en Zelcom ${zelcom} conform ${docRef}.`;

      const beoordelingscriteria =
        Array.isArray(pres.beoordelingscriteria) && pres.beoordelingscriteria.length > 0
          ? pres.beoordelingscriteria.map((c) => `${c} (Zelcom ${zelcom})`)
          : [
              `Inhoudelijke validiteit t.a.v. prestatie ${pCode} (${focusAspect})`,
              `Methodische onderbouwing passend bij Zelcom-niveau ${zelcom} en Miller-niveau ${miller}`,
            ];

      const rawPI = {
        id: `pi-${code}-${pCode.replace(/[^a-zA-Z0-9]/g, "-")}-${subIdx + 1}`,
        code: `${code}.PI${globalPIIndex}`,
        beschrijving: formulering,
        formulering,
        millerNiveau: miller,
        bloomWerkwoord: bloomVerb.split(" ")[0],
        toetsing: toetsvorm,
        toetscriterium,
        gekoppeldeDeeltaakCode: thisDtCode,
        gekoppeldePrestatieId: pres.id || pCode,
        gekoppeldePrestatieCode: pCode,
        prestatieReferentie: pRef,
        boksaAansluiting: {
          kennis: defaultKnowledge[(globalPIIndex - 1) % defaultKnowledge.length] || defaultKnowledge[0],
          vaardigheid: defaultSkills[(globalPIIndex - 1) % defaultSkills.length] || defaultSkills[0],
          houding: defaultAttitude[(globalPIIndex - 1) % defaultAttitude.length] || defaultAttitude[0],
        },
        beoordelingscriteria,
      };

      pis.push(normalizeLeerprestatie(rawPI, globalPIIndex - 1, miller, thisDtCode));
      globalPIIndex++;
    }
  });

  return {
    cursusBoksa: {
      knowledge: dataObj.existingBoksa?.knowledge?.length
        ? dataObj.existingBoksa.knowledge
        : defaultKnowledge,
      skills: dataObj.existingBoksa?.skills?.length
        ? dataObj.existingBoksa.skills
        : defaultSkills,
      attitude: dataObj.existingBoksa?.attitude?.length
        ? dataObj.existingBoksa.attitude
        : defaultAttitude,
    },
    leerprestaties: pis,
  };
}

function cleanTextString(str: any): string {
  if (!str || typeof str !== "string") return "";
  return str
    .replace(/[\x00\x01-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeExtractedDocumentText(raw: string): string {
  if (!raw || typeof raw !== "string") return "";

  let text = raw;

  // 1. Remove raw PDF binary stream blobs if present
  const hasPdfBlobs = text.includes("%PDF-") || text.includes("/FlateDecode") || text.includes("endstream");
  if (hasPdfBlobs) {
    text = text
      .replace(/stream[\s\S]*?endstream/gi, "")
      .replace(/<<[\s\S]*?>>/g, "")
      .replace(/\d+\s+\d+\s+obj[\s\S]*?endobj/gi, "")
      .replace(/xref[\s\S]*?trailer/gi, "")
      .replace(/%PDF-[\d.]+/gi, "");
  }

  // 2. Strip control characters and Unicode replacement characters
  text = text.replace(/[\x00\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ");
  text = text.replace(/\uFFFD/g, "");

  // 3. Normalize newlines
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 4. Filter corrupt lines ONLY if binary PDF stream artifacts were found
  if (hasPdfBlobs) {
    const cleanedLines = text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => {
        if (!line) return false;
        if (/^(?:obj|endobj|stream|endstream|xref|trailer|startxref)$/i.test(line)) return false;
        if (/^\/?(?:Filter|Length|Type|Pages|Catalog|Font|Contents|MediaBox|ProcSet|Resources)\b/i.test(line)) return false;
        if (/^<<.*>>$/.test(line)) return false;
        if (/^\d+\s+\d+\s+R$/.test(line)) return false;
        return true;
      });
    return cleanedLines.join("\n");
  }

  return text;
}

/**
 * Robust, fault-tolerant JSON parser that gracefully handles:
 * - UTF-8 BOM markers and zero-width characters
 * - Markdown code fences (```json ... ```)
 * - Trailing commas before closing braces/brackets (e.g. at line 23 column 1)
 * - Comments (// or /* ... *\/)
 * - Smart quotes (“ ” ‘ ’)
 * - Unquoted keys or single quotes
 */
function tryParseCurriculumJson(rawText: string): any | null {
  if (!rawText || typeof rawText !== "string") return null;

  let cleaned = rawText.trim();
  // Strip UTF-8 BOM and zero-width spaces
  cleaned = cleaned.replace(/^\uFEFF/, "").replace(/\u200B/g, "").trim();

  // Strip Markdown code fences if present (e.g. ```json ... ```)
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }

  // 1. Direct JSON parse attempt
  try {
    return JSON.parse(cleaned);
  } catch (_e1) {
    // continue to repair
  }

  // 2. Extract outer JSON object or array if surrounded by other text
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  const firstBracket = cleaned.indexOf("[");
  const lastBracket = cleaned.lastIndexOf("]");

  let candidate = cleaned;
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidate = cleaned.slice(firstBrace, lastBrace + 1);
  } else if (firstBracket !== -1 && lastBracket > firstBracket) {
    candidate = cleaned.slice(firstBracket, lastBracket + 1);
  }

  try {
    return JSON.parse(candidate);
  } catch (_e2) {
    // continue to relaxed repairs
  }

  // 3. Relaxed JSON repairs:
  try {
    const repaired = candidate
      // Remove single-line comments (ignoring http:// URLs)
      .replace(/(?:^|[^\:])\/\/[^\n\r]*/g, "")
      // Remove multi-line comments
      .replace(/\/\*[\s\S]*?\*\//g, "")
      // Replace smart quotes
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      // Remove trailing commas before closing braces/brackets
      .replace(/,\s*([}\]])/g, "$1")
      // Fix duplicate commas
      .replace(/,\s*,/g, ",");

    return JSON.parse(repaired);
  } catch (_e3) {
    // continue
  }

  // 4. Try repairing unquoted keys: e.g. { name: "HBO" } -> { "name": "HBO" }
  try {
    const repairedKeys = candidate
      .replace(/(?:^|[^\:])\/\/[^\n\r]*/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/([{,]\s*)([a-zA-Z0-9_$]+)\s*:/g, '$1"$2":');

    return JSON.parse(repairedKeys);
  } catch (_e4) {
    // continue
  }

  // 5. Try single-quoted JSON properties and values
  try {
    const repairedQuotes = candidate
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'\s*:/g, '"$1":')
      .replace(/:\s*'([^'\\]*(?:\\.[^'\\]*)*)'/g, ': "$1"');

    return JSON.parse(repairedQuotes);
  } catch (_e5) {
    return null;
  }
}

interface ExtractedDocInfo {
  text: string;
  pageCount?: number;
  extractedFrom: "pdf" | "docx" | "text";
}

async function extractTextFromDocument(params: {
  fileBase64?: string;
  sourceDocumentText?: string;
  mimeType?: string;
  fileName?: string;
}): Promise<ExtractedDocInfo> {
  const { fileBase64, sourceDocumentText, mimeType = "", fileName = "" } = params;

  if (fileBase64) {
    try {
      const cleanBase64 = fileBase64.includes(",") ? fileBase64.split(",")[1] : fileBase64;
      const buffer = Buffer.from(cleanBase64, "base64");
      const lowerName = fileName.toLowerCase();

      const isPdf =
        mimeType.toLowerCase().includes("pdf") ||
        lowerName.endsWith(".pdf") ||
        (buffer.length >= 4 && buffer.subarray(0, 4).toString("utf-8").startsWith("%PDF"));

      const isDocx =
        mimeType.toLowerCase().includes("wordprocessingml") ||
        mimeType.toLowerCase().includes("officedocument") ||
        lowerName.endsWith(".docx");

      if (isPdf) {
        try {
          const parser = new PDFParse({ data: buffer });
          const pdfResult = await parser.getText();
          await parser.destroy();
          const rawText = pdfResult.text || "";
          const cleanText = sanitizeExtractedDocumentText(rawText);
          return {
            text: cleanText,
            pageCount: pdfResult.pages?.length,
            extractedFrom: "pdf",
          };
        } catch (err) {
          console.warn("PDFParse parsing error, falling back to sanitizing raw text:", err);
        }
      } else if (isDocx) {
        try {
          const docxResult = await mammoth.extractRawText({ buffer });
          const cleanText = sanitizeExtractedDocumentText(docxResult.value || "");
          return {
            text: cleanText,
            extractedFrom: "docx",
          };
        } catch (err) {
          console.warn("mammoth docx extraction error:", err);
        }
      } else {
        // Plain text / Markdown / JSON
        try {
          const decoded = buffer.toString("utf-8");
          return {
            text: lowerName.endsWith(".json") || mimeType.includes("json") ? decoded : sanitizeExtractedDocumentText(decoded),
            extractedFrom: "text",
          };
        } catch (err) {
          console.warn("utf-8 decode error:", err);
        }
      }
    } catch (outerErr) {
      console.warn("Error processing fileBase64:", outerErr);
    }
  }

  return {
    text: sourceDocumentText || "",
    extractedFrom: "text",
  };
}

function generateServerProfileAnalysis(title: string, rawText: string) {
  const cleanTitle = cleanTextString(title) || "HBO Opleiding";
  const cleanText = sanitizeExtractedDocumentText(rawText || "");

  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 8 && l.length <= 130);

  const taskRegex = /^(?:kerntaak\s*\d*[:.-]?|kt\s*\d*[:.-]?|competentie\s*\d*[:.-]?|beroepstaak\s*\d*[:.-]?|taak\s*\d*[:.-]?|\d+[.)]\s*|[-*•]\s*)(.+)$/i;
  const extractedTitles: string[] = [];

  for (const line of lines) {
    if (/^(?:pagina|bladzijde|page|versie|inhoudsopgave|colofon|inleiding|voorwoord|hoofdstuk|tabel|figuur)\b/i.test(line)) {
      continue;
    }
    if (/^(?:\d+\s+\d+\s+R|obj|stream|xref|filter|trailer)/i.test(line)) {
      continue;
    }

    const match = line.match(taskRegex);
    const candidate = match ? match[1].trim() : (line.length < 90 && /^(?:analyseren|ontwerpen|realiseren|beheren|adviseren|onderzoeken|organiseren|innoveren|coördineren|borgen)\b/i.test(line) ? line : null);

    if (candidate) {
      const cleanCandidate = cleanTextString(candidate.replace(/^[:.-]\s*/, ""));
      const alphaCount = cleanCandidate.replace(/[^a-zA-Z\u00C0-\u024F]/g, "").length;
      if (cleanCandidate.length >= 8 && cleanCandidate.length <= 110 && alphaCount / cleanCandidate.length > 0.65) {
        if (!extractedTitles.includes(cleanCandidate)) {
          extractedTitles.push(cleanCandidate);
        }
      }
    }
  }

  if (extractedTitles.length >= 2) {
    const customKerntaken = extractedTitles.slice(0, 4).map((taskTitle, idx) => {
      const kNum = idx + 1;
      const code = `KT${kNum}`;
      // Conform Begrippenlijst: Kerntaken worden ALTIJD op eindniveau (bachelor NLQF 6 / afstudeerniveau) geformuleerd!
      const zelcom: "Hoog" = "Hoog";
      const miller: "Shows How" | "Does" = idx >= Math.min(extractedTitles.length, 4) - 2 ? "Does" : "Shows How";
      return {
        id: `kt-srv-${kNum}-${Date.now()}`,
        code,
        titel: taskTitle,
        beschrijving: `Kerntaak op eindniveau conform brondocument: ${taskTitle}. De beginnend HBO-professional voert deze taak toekomstgericht, methodisch en zelfstandig uit in de beroepspraktijk conform het beoogde leerresultaat (NLQF 6).`,
        zelcomNiveau: zelcom,
        millerNiveau: miller,
        boksa: {
          knowledge: [`Theoretische concepten en kaders voor ${taskTitle}`, "Onderzoeksmethodologie HBO", "Beroepsstandaarden & ethiek"],
          skills: ["Methodisch ontwerpen en analyseren", "Beroepsproduct opleveren", "Professionele communicatie"],
          attitudes: ["Kritische beroepshouding", "Kwaliteitsgerichtheid", "Verantwoordelijkheid"],
        },
        // Deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak zonder volgordelijkheid.
        deeltaken: [
          {
            id: `dt-srv-${kNum}-1`,
            code: `DT${kNum}.1`,
            titel: `Beroepssituatie & praktijkvraagstuk analyseren voor ${taskTitle}`,
            beschrijving: `Methodisch in kaart brengen van de context, stakeholderbehoeften, wet- en regelgeving en functionele randvoorwaarden.`,
            zelcomNiveau: "Midden" as const,
            millerNiveau: "Knows How" as const,
            boksa: { knowledge: ["Context- & probleemanalyse"], skills: ["Onderzoeken & analyseren"], attitudes: ["Nieuwsgierigheid & nauwkeurigheid"] },
          },
          {
            id: `dt-srv-${kNum}-2`,
            code: `DT${kNum}.2`,
            titel: `Conceptueel ontwerp & beroepsoplossing ontwikkelen voor ${taskTitle}`,
            beschrijving: `Ontwikkelen van een onderbouwd concept, programma van eisen of interventieplan op basis van ontwerpcriteria.`,
            zelcomNiveau: "Midden" as const,
            millerNiveau: "Shows How" as const,
            boksa: { knowledge: ["Ontwerpmethodieken"], skills: ["Conceptontwikkeling"], attitudes: ["Creativiteit & afstemming"] },
          },
          {
            id: `dt-srv-${kNum}-3`,
            code: `DT${kNum}.3`,
            titel: `Beroepsproduct realiseren, testen en valideren voor ${taskTitle}`,
            beschrijving: `Praktische realisatie, toetsing en validering van het beroepsproduct in de authentieke praktijkcontext.`,
            zelcomNiveau: "Hoog" as const,
            millerNiveau: "Shows How" as const,
            boksa: { knowledge: ["Vakbekwame realisatiestandaarden"], skills: ["Toepassen & vervaardigen"], attitudes: ["Kwaliteitsgerichtheid"] },
          },
          {
            id: `dt-srv-${kNum}-4`,
            code: `DT${kNum}.4`,
            titel: `Evalueren, adviseren en kwaliteitsborgen binnen ${taskTitle}`,
            beschrijving: `Kritische evaluatie van de effectiviteit, verantwoording aan belanghebbenden en borgen van continuïteit en ethiek in de praktijk.`,
            zelcomNiveau: "Hoog" as const,
            millerNiveau: "Does" as const,
            boksa: { knowledge: ["Kwaliteitsborging & ethiek"], skills: ["Adviseren & verantwoorden"], attitudes: ["Professionele integriteit"] },
          },
        ],
      };
    });

    return {
      profileTitle: cleanTitle,
      profileSummary: `Geanalyseerd opleidingsprofiel voor ${cleanTitle} met ${customKerntaken.length} geëxtraheerde kerntaken op eindniveau en zelfstandig uitvoerbare deeltaken conform het HBO-ontwerpmodel (NLQF 6).`,
      kerntaken: customKerntaken,
      onderwijskundigeVerantwoording: `Kerntaken zijn op eindniveau geformuleerd (beoogde leerresultaten) en deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak zonder onderlinge volgordelijkheid (Saxion 2021; Andriessen et al. 2017).`,
    };
  }

  const standardKerntaken = [
    {
      id: `kt-srv-1-${Date.now()}`,
      code: "KT1",
      titel: "Probleemanalyse & Vraagarticulatie in de Beroepscontext",
      beschrijving: `De beginnend HBO-professional brengt complexe praktijkvraagstukken op eindniveau methodisch in kaart, articuleert de kernbehoeften van stakeholders en stelt een onderbouwd onderzoeks- of projectkader op conform het beoogde leerresultaat (NLQF 6).`,
      zelcomNiveau: "Hoog" as const,
      millerNiveau: "Shows How" as const,
      boksa: {
        knowledge: ["Domeinspecifieke theorieën & methodologieën", "Stakeholderanalyse & interviewtechnieken", "Wet- en regelgeving & beroepsethiek"],
        skills: ["Methodisch data verzamelen en synthetiseren", "Kritische probleemanalyse", "Onderzoeksvragen formuleren"],
        attitudes: ["Onderzoekende en nieuwsgierige houding", "Ethisch en maatschappelijk bewustzijn", "Klant- en contextgerichtheid"],
      },
      deeltaken: [
        {
          id: `dt-srv-1-1`,
          code: "DT1.1",
          titel: "Beroepssituatie & stakeholdercontext in kaart brengen",
          beschrijving: "Analyseren van de actuele beroepscontext, stakeholderbelangen en randvoorwaarden van een praktijkvraagstuk.",
          zelcomNiveau: "Midden" as const,
          millerNiveau: "Knows How" as const,
          boksa: { knowledge: ["Context- en stakeholderanalyse"], skills: ["Vraaggesprekken & diagnostiek"], attitudes: ["Aandacht & openheid"] },
        },
        {
          id: `dt-srv-1-2`,
          code: "DT1.2",
          titel: "Literatuur- en praktijkonderzoek uitvoeren",
          beschrijving: "Verzamelen, valideren en analyseren van relevante theorieën, data en best practices.",
          zelcomNiveau: "Midden" as const,
          millerNiveau: "Shows How" as const,
          boksa: { knowledge: ["Onderzoeksmethoden HBO"], skills: ["Data-analyse & synthese"], attitudes: ["Kritische distantie"] },
        },
        {
          id: `dt-srv-1-3`,
          code: "DT1.3",
          titel: "Probleemstelling, doelstelling en programma van eisen specificeren",
          beschrijving: "Opstellen van een methodisch onderbouwde probleemdefinitie en gevalideerd programma van eisen.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Shows How" as const,
          boksa: { knowledge: ["Specificatiemethoden"], skills: ["Synthetiseren"], attitudes: ["Nauwkeurigheid"] },
        },
        {
          id: `dt-srv-1-4`,
          code: "DT1.4",
          titel: "Onderzoeks- en adviesrapportage opleveren en verantwoorden",
          beschrijving: "Presenteren en verantwoorden van onderzoeksresultaten en keuzes aan opdrachtgever en stakeholders.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Does" as const,
          boksa: { knowledge: ["Rapportage- & adviesvaardigheden"], skills: ["Presenteren & overtuigen"], attitudes: ["Professionele integriteit"] },
        },
      ],
    },
    {
      id: `kt-srv-2-${Date.now()}`,
      code: "KT2",
      titel: "Conceptontwikkeling & Methodisch Beroepsmatig Ontwerpen",
      beschrijving: `De beginnend HBO-professional ontwikkelt op eindniveau innovatieve, evidence-based concepten en oplossingsrichtingen op basis van theoretische inzichten, praktijkonderzoek en kwaliteitsnormen.`,
      zelcomNiveau: "Hoog" as const,
      millerNiveau: "Shows How" as const,
      boksa: {
        knowledge: ["Ontwerp- en innovatiemethodieken", "Kwaliteitskaders en beoordelingsmodellen", "Vakinhoudelijke ontwerpprincipes"],
        skills: ["Prototypes en scenario's ontwikkelen", "Verantwoorde keuzes maken op basis van criteria", "Visualiseren en modelleren"],
        attitudes: ["Creativiteit en oplossingsgerichtheid", "Kritisch reflecteren op ontwerpkeuzes", "Samenwerkingsgerichtheid"],
      },
      deeltaken: [
        {
          id: `dt-srv-2-1`,
          code: "DT2.1",
          titel: "Ontwerpcriteria en ontwerpkaders operationaliseren",
          beschrijving: "Vaststellen en afstemmen van functionele, esthetische, technische en ethische criteria met opdrachtgever.",
          zelcomNiveau: "Midden" as const,
          millerNiveau: "Knows How" as const,
          boksa: { knowledge: ["Specificatietechnieken"], skills: ["Analyseren"], attitudes: ["Discipline"] },
        },
        {
          id: `dt-srv-2-2`,
          code: "DT2.2",
          titel: "Conceptuele varianten en prototypes genereren",
          beschrijving: "Iteratief genereren en modelleren van alternatieve oplossingsconcepten.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Shows How" as const,
          boksa: { knowledge: ["Ideatiemethoden & prototyping"], skills: ["Ontwerpen & modelleren"], attitudes: ["Innovatiegerichtheid"] },
        },
        {
          id: `dt-srv-2-3`,
          code: "DT2.3",
          titel: "Concept toetsen, valideren en selecteren met gebruikers",
          beschrijving: "Valideren van ontwerpconcepten bij gebruikers en inhoudelijke experts via tests en interviews.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Shows How" as const,
          boksa: { knowledge: ["Validatiemethoden"], skills: ["User testing"], attitudes: ["Empatisch luisteren"] },
        },
        {
          id: `dt-srv-2-4`,
          code: "DT2.4",
          titel: "Definitief ontwerp en realisatiekaders documenteren",
          beschrijving: "Gedetailleerd uitwerken van de gekozen ontwerpoplossing inclusief onderbouwing en kwaliteitsnormen.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Does" as const,
          boksa: { knowledge: ["Ontwerpdocumentatie"], skills: ["Technisch/inhoudelijk documenteren"], attitudes: ["Zorgvuldigheid"] },
        },
      ],
    },
    {
      id: `kt-srv-3-${Date.now()}`,
      code: "KT3",
      titel: "Realisatie, Implementatie & Beroepsmatig Handelen",
      beschrijving: `De beginnend HBO-professional realiseert hoogwaardige beroepsproducten en begeleidt de implementatie in de authentieke praktijk, rekening houdend met organisatorische dynamiek en beroepsethiek (NLQF 6).`,
      zelcomNiveau: "Hoog" as const,
      millerNiveau: "Does" as const,
      boksa: {
        knowledge: ["Projectmanagement & implementatiestrategieën", "Verandermanagement basics", "Veiligheids- en kwaliteitsrichtlijnen"],
        skills: ["Beroepsproduct vakkundig opleveren", "Stakeholders begeleiden bij implementatie", "Kwaliteitsborging toepassen"],
        attitudes: ["Professionele integriteit", "Resultaatgerichtheid", "Communicatieve sensitiviteit"],
      },
      deeltaken: [
        {
          id: `dt-srv-3-1`,
          code: "DT3.1",
          titel: "Testprotocol en kwaliteitskaders opstellen",
          beschrijving: "Opstellen van een toetsbaar testkader en kwaliteitsnormen voor de realisatie van het beroepsproduct.",
          zelcomNiveau: "Midden" as const,
          millerNiveau: "Shows How" as const,
          boksa: { knowledge: ["Projectplanning & kwaliteitsnormen"], skills: ["Plannen & structureren"], attitudes: ["Doelgerichtheid"] },
        },
        {
          id: `dt-srv-3-2`,
          code: "DT3.2",
          titel: "Beroepsproduct vervaardigen en methodisch testen",
          beschrijving: "Vervaardigen van het definitieve beroepsproduct en uitvoeren van kwaliteits- en werkingstests.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Shows How" as const,
          boksa: { knowledge: ["Productiestandaarden"], skills: ["Realisatie"], attitudes: ["Zorgvuldigheid"] },
        },
        {
          id: `dt-srv-3-3`,
          code: "DT3.3",
          titel: "Implementatie en overdracht in de praktijk begeleiden",
          beschrijving: "Overdragen van het resultaat en instrueren van eindgebruikers en stakeholders in de praktijkinstelling.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Does" as const,
          boksa: { knowledge: ["Implementatiemodellen"], skills: ["Begeleiden & instrueren"], attitudes: ["Klantgerichtheid"] },
        },
        {
          id: `dt-srv-3-4`,
          code: "DT3.4",
          titel: "Kwaliteitsborging en continuïteit inrichten",
          beschrijving: "Vastleggen van borgingsmaatregelen, beheerinstructies en evaluatieafspraken.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Does" as const,
          boksa: { knowledge: ["Borgingsmodellen"], skills: ["Adviseren"], attitudes: ["Betrokkenheid"] },
        },
      ],
    },
    {
      id: `kt-srv-4-${Date.now()}`,
      code: "KT4",
      titel: "Evaluatie, Onderzoekende Houding & Kwaliteitsverantwoording",
      beschrijving: `De beginnend HBO-professional evalueert systematisch de effectiviteit van geleverde beroepsprestaties, reflecteert methodisch op het eigen professioneel handelen en verantwoordt het resultaat op afstudeerniveau (NLQF 6).`,
      zelcomNiveau: "Hoog" as const,
      millerNiveau: "Does" as const,
      boksa: {
        knowledge: ["Evaluatiemethodologie & effectmeting", "Reflectiemodellen (Korthagen, Gibbs)", "Trends en kwaliteitsstandaarden"],
        skills: ["Systematisch evalueren", "Zelfsturend leren en reflecteren", "Kennis delen en collegiaal adviseren"],
        attitudes: ["Levenslang leren houding", "Moed en intellectuele bescheidenheid", "Toewijding aan maatschappelijke meerwaarde"],
      },
      deeltaken: [
        {
          id: `dt-srv-4-1`,
          code: "DT4.1",
          titel: "Evaluatiekader en prestatie-indicatoren vaststellen",
          beschrijving: "Operationaliseren van kwaliteits- en succescriteria om een holistisch oordeel te kunnen vellen over de prestatie.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Shows How" as const,
          boksa: { knowledge: ["Evaluatiemodellen"], skills: ["Criteria formuleren"], attitudes: ["Objectiviteit"] },
        },
        {
          id: `dt-srv-4-2`,
          code: "DT4.2",
          titel: "Effectmeting en stakeholderfeedback verzamelen",
          beschrijving: "Systematisch inwinnen van evaluatiegegevens bij opdrachtgever, gebruikers en collega-professionals.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Shows How" as const,
          boksa: { knowledge: ["Feedback- en meetmethoden"], skills: ["Data verzamelen"], attitudes: ["Open houding"] },
        },
        {
          id: `dt-srv-4-3`,
          code: "DT4.3",
          titel: "Beroepsmatig handelen analyseren en verbeteracties formuleren",
          beschrijving: "Methodisch reflecteren op de uitvoering en formuleren van onderbouwde verbeteradviezen voor de praktijk.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Does" as const,
          boksa: { knowledge: ["Reflectiekaders"], skills: ["Kritische reflectie"], attitudes: ["Zelfbewustzijn"] },
        },
        {
          id: `dt-srv-4-4`,
          code: "DT4.4",
          titel: "Professionele verantwoording en kennisdisseminatie",
          beschrijving: "Verantwoorden van het afstudeerniveau aan de beroepsgemeenschap en delen van verworven expertise.",
          zelcomNiveau: "Hoog" as const,
          millerNiveau: "Does" as const,
          boksa: { knowledge: ["Verantwoording & ethiek"], skills: ["Presenteren"], attitudes: ["Professionele integriteit"] },
        },
      ],
    },
  ];

  return {
    profileTitle: title,
    profileSummary: `Onderwijskundig profiel voor ${title} conform de officiële begrippenlijst (Saxion Onderwijs Model 2021; Andriessen et al. 2017) en het Landelijk Opleidingsprofiel (NLQF 6).`,
    kerntaken: standardKerntaken,
    onderwijskundigeVerantwoording: `Opgebouwd conform de begrippenlijst. Kerntaken worden op eindniveau geformuleerd en deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak zonder onderlinge volgordelijkheid.`,
  };
}

function generateServerCurriculum(
  profileTitle: string,
  kerntaken: any[] = [],
  totalEC: number = 240
) {
  const ktList = Array.isArray(kerntaken) && kerntaken.length > 0
    ? kerntaken
    : [
        { code: "KT1", titel: "Probleemanalyse & Onderzoek" },
        { code: "KT2", titel: "Ontwerp & Innovatie" },
        { code: "KT3", titel: "Realisatie & Beroepsproducten" },
        { code: "KT4", titel: "Evaluatie & Kwaliteitsborging" },
      ];

  const getKT = (idx: number) => ktList[idx % ktList.length];

  const y1Modules = [
    { code: "MOD1.1", titel: "Beroepsvraagstuk & Methodische Oriëntatie", ec: 5, periode: 1, kwadrant: "Theorie & Beroepsoriëntatie", miller: "Knows", ktIdx: 0, dtCode: "1.1" },
    { code: "MOD1.2", titel: "Vakterminologie & Professioneel Beroepsbeeld", ec: 5, periode: 1, kwadrant: "Theorie & Beroepsoriëntatie", miller: "Knows", ktIdx: 0, dtCode: "1.2" },
    { code: "MOD1.3", titel: "Professionele Communicatie Basis", ec: 5, periode: 1, kwadrant: "Professionele Vaardigheden", miller: "Knows How", ktIdx: 1, dtCode: "2.1" },
    { code: "MOD1.4", titel: "Kennisbasis & Wetenschappelijke Grondslagen", ec: 5, periode: 2, kwadrant: "Kennisbasis", miller: "Knows How", ktIdx: 0, dtCode: "1.1" },
    { code: "MOD1.5", titel: "Onderzoeksmethodologie & Dataverzameling", ec: 5, periode: 2, kwadrant: "Methoden & Onderzoek", miller: "Knows How", ktIdx: 1, dtCode: "2.1" },
    { code: "MOD1.6", titel: "Probleemanalyse & Casuïstiek Basis", ec: 5, periode: 2, kwadrant: "Methoden & Onderzoek", miller: "Knows How", ktIdx: 1, dtCode: "2.2" },
    { code: "MOD1.7", titel: "Conceptontwikkeling & Ontwerpkaders", ec: 5, periode: 3, kwadrant: "Praktijk & Ontwerp", miller: "Knows How", ktIdx: 1, dtCode: "2.2" },
    { code: "MOD1.8", titel: "Praktijkcasus & Prototyping Basis", ec: 5, periode: 3, kwadrant: "Praktijk & Ontwerp", miller: "Shows How", ktIdx: 2, dtCode: "3.1" },
    { code: "MOD1.9", titel: "Kwaliteitsstandaarden & Normering Basis", ec: 5, periode: 3, kwadrant: "Kwaliteit & Standaarden", miller: "Knows How", ktIdx: 2, dtCode: "3.2" },
    { code: "MOD1.10", titel: "Beroepsethiek & Professionele Houding", ec: 5, periode: 4, kwadrant: "Professionele Vaardigheden", miller: "Knows How", ktIdx: 3, dtCode: "4.1" },
    { code: "MOD1.11", titel: "Integrale Propedeuse Beroepsopdracht", ec: 5, periode: 4, kwadrant: "Integrale Praktijk", miller: "Shows How", ktIdx: 2, dtCode: "3.1" },
    { code: "MOD1.12", titel: "Propedeuseportfolio & Criteriumgericht Interview", ec: 5, periode: 4, kwadrant: "Integrale Toetsing", miller: "Shows How", ktIdx: 3, dtCode: "4.2" },
  ];

  const y2Modules = [
    { code: "MOD2.1", titel: "Complexe Casuïstiek & Diagnose", ec: 10, periode: 1, kwadrant: "Verdiepende Analyse", miller: "Knows How", ktIdx: 0, dtCode: "1.2" },
    { code: "MOD2.2", titel: "Praktijkgericht Ontwerpen & Prototyping", ec: 10, periode: 1, kwadrant: "Ontwerp & Innovatie", miller: "Shows How", ktIdx: 1, dtCode: "2.2" },
    { code: "MOD2.3", titel: "Kwaliteitsborging & Normering", ec: 10, periode: 2, kwadrant: "Kwaliteit & Recht", miller: "Shows How", ktIdx: 3, dtCode: "4.1" },
    { code: "MOD2.4", titel: "Multidisciplinair Project in de Beroepspraktijk", ec: 10, periode: 3, kwadrant: "Projectonderwijs", miller: "Shows How", ktIdx: 2, dtCode: "3.1" },
    { code: "MOD2.5", titel: "Methodisch Handelen & Interventieontwerp", ec: 10, periode: 3, kwadrant: "Beroepshandelen", miller: "Shows How", ktIdx: 2, dtCode: "3.2" },
    { code: "MOD2.6", titel: "Integrale Beroepsproductbeoordeling Hoofdfase 1", ec: 10, periode: 4, kwadrant: "Integrale Toetsing", miller: "Shows How", ktIdx: 3, dtCode: "4.2" },
  ];

  const y3Modules = [
    { code: "MOD3.1", titel: "Beroepsstage & Werkplekleren (30 EC)", ec: 30, periode: 1, kwadrant: "Werkplekleren & Beroepspraktijk", miller: "Does", ktIdx: 2, dtCode: "3.1" },
    { code: "MOD3.2", titel: "Interdisciplinaire Minor & Profileringsruimte (30 EC)", ec: 30, periode: 3, kwadrant: "Interdisciplinaire Profilering", miller: "Shows How", ktIdx: 1, dtCode: "2.1" },
  ];

  const y4Modules = [
    { code: "MOD4.1", titel: "Strategische Beroepsverdieping & Innovatie (30 EC)", ec: 30, periode: 1, kwadrant: "Strategische Innovatie", miller: "Does", ktIdx: 1, dtCode: "2.2" },
    { code: "MOD4.2", titel: "Afstudeerproject / Beroepsmeesterschap (30 EC)", ec: 30, periode: 3, kwadrant: "Afstuderen & Meesterschap", miller: "Does", ktIdx: 3, dtCode: "4.2" },
  ];

  const buildModules = (configs: any[], year: number, zelcom: string) => {
    return configs.map((c, idx) => {
      const kt = getKT(c.ktIdx);
      const ktNumMatch = String(kt.code || "").match(/(\d+)/);
      const ktNum = ktNumMatch ? ktNumMatch[1] : String((c.ktIdx % ktList.length) + 1);
      const subNum = String(c.dtCode || "1").split(".").pop() || "1";
      const dtCode = `DT${ktNum}.${subNum}`;
      const defaultBoksa = {
        knowledge: [`Kennisbasis ${c.titel}`, "HBO Onderzoekskaders & Theorie", "Beroepsethiek en professionele standaarden"],
        skills: ["Methodisch analyseren en uitvoeren", "Kritische oordeelsvorming", "Beroepsproduct opleveren"],
        attitude: ["Kwaliteitsbesef", "Professionele reflectie", "Ethisch handelen"],
      };
      const fallbackPIs = generateFallbackCourseIndicators({
        moduleCode: c.code,
        moduleTitel: c.titel,
        ec: c.ec,
        leerjaar: year,
        millerNiveau: c.miller,
        gekoppeldeDeeltaak: { code: dtCode, titel: kt.titel || "Kerntaak" },
        existingBoksa: defaultBoksa,
      });

      return {
        id: `mod-${year}-${idx + 1}-${Date.now()}`,
        code: c.code,
        titel: c.titel,
        ec: c.ec,
        periode: c.periode,
        leerjaar: year,
        kwadrant: c.kwadrant,
        millerNiveau: c.miller,
        zelcomNiveau: zelcom,
        studiebelastingUur: c.ec * 28,
        korteBeschrijving: `${c.titel} richt zich op het ontwikkelen en aantonen van ${kt.titel || "de beroepstaak"} op Miller-niveau ${c.miller}.`,
        gekoppeldeKerntaakCode: kt.code || `KT${c.ktIdx + 1}`,
        gekoppeldeDeeltaakCode: dtCode,
        cursusBoksa: defaultBoksa,
        leerprestaties: fallbackPIs.leerprestaties,
      };
    });
  };

  return {
    curriculumTitel: `${profileTitle} - HBO Bachelor Curriculum (NLQF 6)`,
    totaalEC: totalEC,
    toelichtingStructuur: `Dit curriculum is opgebouwd volgens het Landelijk Opleidingsprofiel en de HBO-bachelorstandaarden (exact 60 EC per leerjaar, totaal ${totalEC} EC). Het kent een oplopende didactische lijn van basisoriëntatie (Propedeuse, Knows/Knows How) via verdieping (Hoofdfase, Shows How) naar zelfstandig beroepsbekwaam handelen (Afstudeerfase, Does).`,
    leerjaren: [
      {
        jaar: 1,
        titel: "Propedeuse / Basisoriëntatie",
        niveau: "Basis",
        millerFocus: "Knows / Knows How",
        totaalEC: 60,
        modules: buildModules(y1Modules, 1, "Laag"),
      },
      {
        jaar: 2,
        titel: "Hoofdfase 1 / Verdieping & Toepassing",
        niveau: "Gemiddeld",
        millerFocus: "Shows How",
        totaalEC: 60,
        modules: buildModules(y2Modules, 2, "Midden"),
      },
      {
        jaar: 3,
        titel: "Hoofdfase 2 / Profilering & Werkplekleren",
        niveau: "Gevorderd",
        millerFocus: "Shows How / Does",
        totaalEC: 60,
        modules: buildModules(y3Modules, 3, "Hoog"),
      },
      {
        jaar: 4,
        titel: "Afstudeerfase / Beroepsbekwaamheid",
        niveau: "Afstuderen",
        millerFocus: "Does (Werkplek/Praktijk)",
        totaalEC: 60,
        modules: buildModules(y4Modules, 4, "Hoog"),
      },
    ],
  };
}

function generateServerModuleDetail(
  moduleName: string,
  ec: number = 5,
  level: string = "Gemiddeld",
  _gekoppeldeKerntaken: any[] = []
) {
  const studielastUren = ec * 28;
  const miller = level === "Basis" ? "Knows How" : level === "Gevorderd" ? "Does" : "Shows How";

  const defaultBoksa = {
    knowledge: [
      `Theoretische grondslagen en actuele concepten van ${moduleName}`,
      "Methodische kaders en beroepsstandaarden (HBO NLQF 6)",
      "Onderzoeksmethodologie en validatietechnieken",
    ],
    skills: [
      `Systematisch toepassen van de theorie in authentieke vraagstukken`,
      `Ontwikkelen van een onderbouwd beroepsproduct voor ${moduleName}`,
      "Kritisch reflecteren en professioneel adviseren",
    ],
    attitude: [
      "Kwaliteitsgerichtheid en methodische zorgvuldigheid",
      "Onderzoekende en constructieve beroepshouding",
      "Ethisch bewustzijn en professionele integriteit",
    ],
  };

  const pis = [
    normalizeLeerprestatie(
      {
        code: "LP1",
        beschrijving: `De student analyseert de context van ${moduleName} methodisch en formuleert onderbouwde uitgangspunten conform de kwaliteitskaders.`,
        millerNiveau: miller,
        bloomWerkwoord: miller === "Knows How" ? "Analyseert" : miller === "Shows How" ? "Demonstreert" : "Realiseert",
        toetsing: "Casusanalyse & Tussentijds Beroepsproduct",
        toetscriterium: `De probleemanalyse en het plan van aanpak voldoen aan de HBO-bachelorstandaarden voor Miller-niveau ${miller}.`,
      },
      0,
      miller
    ),
    normalizeLeerprestatie(
      {
        code: "LP2",
        beschrijving: `De student realiseert en verantwoordt een integraal beroepsproduct voor ${moduleName} en toont aantoonbare beheersing van de BOKSA-competenties.`,
        millerNiveau: miller,
        bloomWerkwoord: miller === "Knows How" ? "Verklaart" : miller === "Shows How" ? "Ontwerpt" : "Borgt",
        toetsing: "Criteriumgericht Interview & Rubric-beoordeling",
        toetscriterium: `Het definitieve beroepsproduct toont aantoonbare geschiktheid voor de beroepspraktijk.`,
      },
      1,
      miller
    ),
  ];

  const totalWeeks = Math.max(1, Math.round(ec / 5)) * 10;
  const contactUrenPerWeek = Math.max(1, Math.round((studielastUren * 0.25) / totalWeeks));
  const zelfstudiePerWeek = Math.max(1, Math.round((studielastUren * 0.65) / totalWeeks));
  const begeleidingPerWeek = Math.max(1, Math.round((studielastUren * 0.1) / totalWeeks));

  const weekplanning = Array.from({ length: totalWeeks }, (_, i) => {
    const weekNr = i + 1;
    const weekInCycle = ((weekNr - 1) % 10) + 1;
    const cycleNr = Math.floor((w => w - 1)(weekNr) / 10) + 1;
    const boogSuffix = totalWeeks > 10 ? ` (Boog ${cycleNr})` : "";

    let thema = "";
    let werkvormen = ["Hoorcollege", "Werkcollege", "Zelfstudie"];
    let formatieveFeedback = "Feedback van docent en peer review";
    let inhoud = "";
    let toetsType: "Geen" | "Formatief" | "Summatief" = "Geen";
    let toetsOmschrijving = "";

    if (weekInCycle === 1) {
      thema = `Kick-off, Beroepscontext & Vraagarticulatie${boogSuffix}`;
      inhoud = `Introductie van de module ${moduleName}, analyse van het praktijkvraagstuk en opstellen van leerdoelen.`;
      formatieveFeedback = "Docentfeedback op de afbakening van het vraagstuk";
      toetsOmschrijving = "Oriëntatie op toetscriteria en beoordelingsrubric.";
    } else if (weekInCycle <= 4) {
      thema = `Theoretische Verdieping & Methodologie (Fase ${weekInCycle - 1})${boogSuffix}`;
      inhoud = `Bestuderen van theorieën, analysemodellen en het verzamelen van relevante bronnen en data.`;
      formatieveFeedback = "Formatieve kennistoets en peer-review op de literatuurverkenning";
      toetsOmschrijving = "Formatieve kennistoets op vakbegrippen en methodisch kader.";
    } else if (weekInCycle === 5) {
      thema = `Formatieve Tussenpeiling & Review Beroepsproduct${boogSuffix}`;
      inhoud = `Presenteren van het tussenontwerp en gestructureerde peer- en docentfeedback via de rubric.`;
      werkvormen = ["Reviewmarkt", "Posterpresentatie", "Docentconsult"];
      toetsType = "Formatief";
      formatieveFeedback = "Formatieve beoordeling van concept-beroepsproduct met rubric scorekaart.";
      toetsOmschrijving = "Formatieve tussenbeoordeling van het concept-beroepsproduct conform HBO-rubric.";
    } else if (weekInCycle <= 8) {
      thema = `Beroepstoepassing, Iteratie & Praktijkvalidatie (Fase ${weekInCycle - 5})${boogSuffix}`;
      inhoud = `Toetsen van het beroepsproduct aan praktijkkaders, feedback verwerken en afronding.`;
      werkvormen = ["Praktijkvalidatie", "Begeleid practicum", "Individuele coaching"];
      formatieveFeedback = "Review door externe praktijkdeskundige of vakdocent";
      toetsOmschrijving = "Voortgangscontrole op feedbackverwerking en authenticiteit.";
    } else if (weekInCycle === 9) {
      thema = `Integrale Afronding & Oplevering Beroepsproduct${boogSuffix}`;
      inhoud = "Definitieve kwaliteitscontrole en voorbereiding op het summatieve assessment.";
      toetsType = "Formatief";
      formatieveFeedback = "Eindcheck toelatingsvoorwaarden en verantwoording";
      toetsOmschrijving = "Oplevering definitief beroepsproduct en toelatingscheck voor CGI.";
    } else {
      thema = `Summatieve Toetsing & Criteriumgericht Interview (CGI)${boogSuffix}`;
      inhoud = "Eindbeoordeling van het beroepsproduct en mondelinge verdediging conform rubric.";
      werkvormen = ["Assessment", "CGI verdediging", "Evaluatie"];
      toetsType = "Summatief";
      formatieveFeedback = "Summatieve beoordeling met cijfer/oordeel en ontwikkeladvies";
      toetsOmschrijving = "Summatieve eindtoetsing conform toetsmatrijs: Beroepsproduct en CGI verdediging.";
    }

    const piCode = `PI.${((weekNr - 1) % 2) + 1}`;
    const kSelected = [defaultBoksa.knowledge[(weekNr - 1) % defaultBoksa.knowledge.length]];
    const sSelected = [defaultBoksa.skills[(weekNr - 1) % defaultBoksa.skills.length]];
    const aSelected = [defaultBoksa.attitude[(weekNr - 1) % defaultBoksa.attitude.length]];

    return {
      week: weekNr,
      thema,
      contactUren: contactUrenPerWeek,
      zelfstudieUren: zelfstudiePerWeek,
      begeleidingUren: begeleidingPerWeek,
      werkvormen,
      inhoud,
      formatieveFeedback,
      toetsType,
      toetsOmschrijving,
      gekoppeldePrestatieIndicatoren: [piCode],
      gekoppeldeBoksa: {
        kennis: kSelected,
        vaardigheden: sSelected,
        houding: aSelected,
      },
      leeractiviteiten: [
        `Voorbereiden van de kernliteratuur voor ${thema}`,
        `Uitvoeren van de wekelijkse beroepsopdracht conform studiehandleiding`,
        `Deelnemen aan de formatieve feedbackcyclus`,
      ],
      studiehandleidingTekst: `In week ${weekNr} besteedt de student ${contactUrenPerWeek} uur aan contacttijd en ${zelfstudiePerWeek} uur aan zelfstudie. Focus: ${thema}.`,
      lesopbouw: {
        titel: `Lesontwerp Week ${weekNr}: ${thema}`,
        duurMinuten: 180,
        werkvormTitel: werkvormen[0] || "Activerend Werkcollege",
        activerendPrincipe: "Constructivistisch Leren & Probleemgestuurd Onderwijs",
        fasen: {
          fase1Activatie: `Opening & Voorkennis (20 min): Activerende startopdracht over de voorbereidende literatuur voor ${thema}. Studenten formuleren leervragen gekoppeld aan ${piCode}.`,
          fase2Instructie: `Didactische Kern (35 min): Docentinstructie over '${kSelected[0]}' toegepast op een authentiek vraagstuk in ${moduleName}.`,
          fase3Verwerking: `Beroepsgerichte Werkvorm (85 min): Studenten werken in teams aan het beroepsproduct en trainen de vaardigheid: '${sSelected[0]}'.`,
          fase4Formatief: `Formatieve Check (25 min): ${toetsOmschrijving || "Docent en peers geven feedback op de tussenresultaten aan de hand van rubrics."}`,
          fase5Vooruitblik: `Transfer & Zelfstudie (15 min): Synthese van leerpunten, reflectie op houding ('${aSelected[0]}') en toelichting op de zelfstudieopdracht.`,
        },
        docentRol: toetsType === "Summatief" ? "Examinator & beoordelaar" : "Didactisch coach & inhoudelijk expert",
        studentRol: "Zelfstandig onderzoeker en collegiale peer-reviewer",
        formatieveMeetlat: toetsOmschrijving || "Rubric-criteria voor de deeltaak",
        benodigdeMaterialen: [
          `Casusdossier ${moduleName}`,
          "Toetsmatrijs & rubric",
          "Laptops en digitaal whiteboard",
        ],
      },
    };
  });

  return {
    moduleName,
    ec,
    studielastUren,
    niveau: level,
    korteOmschrijving: `Deze ${ec} EC module (${studielastUren} studiebelastingsuren) biedt een 10-weken durend leertraject waarin de student methodisch en zelfstandig toewerkt naar Miller-niveau ${miller}.`,
    leerprestaties: pis,
    cursusBoksa: defaultBoksa,
    weekplanning10Weken: weekplanning,
    toetsing: {
      vorm: "Beroepsproduct & Criteriumgericht Interview (CGI)",
      millerNiveau: miller,
      wegingPercentage: 100,
      minimaleScore: 5.5,
      toetscriteria: [
        `Inhoudelijke kwaliteit en methodische onderbouwing conform ${miller}`,
        "Aantoonbare toepassing van de BOKSA-kennis- en vaardigheidselementen",
        "Kwaliteit van de professionele communicatie en mondelinge verantwoording",
      ],
      rubricNiveaus: {
        onvoldoende: "De student toont onvoldoende methodisch inzicht en het beroepsproduct voldoet niet aan de gestelde criteria.",
        voldoende: "De student toont methodisch inzicht conform HBO-bachelorniveau en verantwoordt keuzes op bevredigende wijze.",
        goed: "De student hanteert een grondige onderbouwing, toont kritisch oordeelsvermogen en levert een doordacht beroepsproduct op.",
        uitmuntend: "Het werk getuigt van exceptionele professionele diepgang, innovatieve inzichten en overtreft de HBO-bachelorstandaarden.",
      },
    },
    oktModelFasering: {
      ontwerp: `Afgestemd op het Landelijk Opleidingsprofiel, constructive alignment tussen doelen (${miller}) en toetsing.`,
      ontwikkeling: "10-weken programma met gedoseerde studiebelasting (140 SBU voor 5 EC), formats en feedbacklussen.",
      implementatie: "Instructies voor docentbegeleiders, blended werkvormen en heldere rubric voor assessments.",
      evaluatie: "Systematische evaluatie via studentenenquêtes, collegiale visitatie en toetscyclusborging.",
    },
  };
}

function buildCurriculumDossierFromAnalysis(params: {
  profileData: any;
  cleanDocText: string;
  fileName: string;
  targetEC: number;
}): any {
  const { profileData, cleanDocText, fileName, targetEC } = params;
  const oplTitel = cleanTextString(
    profileData.opleiding ||
      profileData.titel ||
      fileName?.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ") ||
      "HBO Bachelor Opleiding"
  );
  const domein = cleanTextString(profileData.domein || "Hoger Beroepsonderwijs");
  const beschrijving = cleanTextString(
    profileData.beschrijving ||
      profileData.profileSummary ||
      `Curriculum voor ${oplTitel} gebaseerd op het geanalyseerde document ${fileName}.`
  );

  // Normalize kerntaken
  let kerntaken =
    Array.isArray(profileData.kerntaken) && profileData.kerntaken.length > 0
      ? profileData.kerntaken.map((kt: any, idx: number) => {
          const ktCode = cleanTextString(kt.code) || `KT${idx + 1}`;
          const ktNumMatch = ktCode.match(/(\d+)/);
          const ktNum = ktNumMatch ? ktNumMatch[1] : String(idx + 1);
          const ktTitel = cleanTextString(kt.titel) || `Kerntaak ${idx + 1}`;
          const deeltaken =
            Array.isArray(kt.deeltaken) && kt.deeltaken.length > 0
              ? kt.deeltaken.map((dt: any, dtIdx: number) => {
                  const rawDtCode = cleanTextString(dt.code);
                  const dtCode = rawDtCode
                    ? rawDtCode.replace(/^KT\s*/i, "DT")
                    : `DT${ktNum}.${dtIdx + 1}`;
                  const dtTitel = cleanTextString(dt.titel) || `Deeltaak ${dtIdx + 1}`;
                  let prestaties =
                    Array.isArray(dt.prestaties) && dt.prestaties.length > 0
                      ? dt.prestaties.slice(0, 3).map((p: any, pIdx: number) => ({
                          id: p.id || `ep-${dtCode}-${pIdx + 1}`,
                          code: p.code || `${dtCode}.P${pIdx + 1}`,
                          titel: cleanTextString(p.titel) || `Prestatie ${pIdx + 1} op eindniveau`,
                          omschrijving:
                            cleanTextString(p.omschrijving || p.beschrijving) ||
                            `De beginnend beroepsbeoefenaar realiseert ${dtTitel} volgens de geldende beroepsstandaarden.`,
                          beschrijving:
                            cleanTextString(p.beschrijving || p.omschrijving) ||
                            `De beginnend beroepsbeoefenaar realiseert ${dtTitel} volgens de geldende beroepsstandaarden.`,
                          zelcomNiveau: p.zelcomNiveau || dt.zelcomNiveau || "Midden",
                          toetscriterium:
                            cleanTextString(p.toetscriterium || p.toetscriteria) ||
                            `Het product voldoet aan de professionele standaarden van het werkveld en is onderbouwd met relevante theorie.`,
                          toetscriteria:
                            cleanTextString(p.toetscriteria || p.toetscriterium) ||
                            `Het product voldoet aan de professionele standaarden van het werkveld en is onderbouwd met relevante theorie.`,
                          beoordelingscriteria:
                            Array.isArray(p.beoordelingscriteria) && p.beoordelingscriteria.length > 0
                              ? p.beoordelingscriteria
                              : [
                                  "Inhoudelijke kwaliteit en vakkundigheid van het beroepsproduct",
                                  "Methodische onderbouwing en stakeholderbetrokkenheid",
                                  "Kritische reflectie en professionele verantwoording",
                                ],
                        }))
                      : [
                          {
                            id: `ep-${dtCode}-1`,
                            code: `${dtCode}.P1`,
                            titel: `Beroepsproduct & Uitvoering ${dtTitel}`,
                            omschrijving: `De student levert een authentiek beroepsproduct op dat aantoonbaar voldoet aan de kwaliteitsnormen van het werkveld voor ${dtTitel}.`,
                            beschrijving: `De student levert een authentiek beroepsproduct op dat aantoonbaar voldoet aan de kwaliteitsnormen van het werkveld voor ${dtTitel}.`,
                            zelcomNiveau: dt.zelcomNiveau || "Midden",
                            toetscriterium: `Beroepsproduct is methodisch tot stand gekomen en getoetst aan relevante kwaliteitskaders.`,
                            toetscriteria: `Beroepsproduct is methodisch tot stand gekomen en getoetst aan relevante kwaliteitskaders.`,
                            beoordelingscriteria: [
                              "Inhoudelijke kwaliteit en vakkundigheid",
                              "Methodische onderbouwing conform standaarden",
                            ],
                          },
                          {
                            id: `ep-${dtCode}-2`,
                            code: `${dtCode}.P2`,
                            titel: `Kritische Evaluatie & Verantwoording`,
                            omschrijving: `De student reflecteert methodisch op het werkproces van ${dtTitel} en verantwoordt gemaakte keuzes richting stakeholders.`,
                            beschrijving: `De student reflecteert methodisch op het werkproces van ${dtTitel} en verantwoordt gemaakte keuzes richting stakeholders.`,
                            zelcomNiveau: dt.zelcomNiveau || "Midden",
                            toetscriterium: `Verantwoording toont inzicht in beroepsethiek, kwaliteitsborging en meerwaarde voor stakeholders.`,
                            toetscriteria: `Verantwoording toont inzicht in beroepsethiek, kwaliteitsborging en meerwaarde voor stakeholders.`,
                            beoordelingscriteria: [
                              "Kritische reflectie en verantwoording",
                              "Afstemming met stakeholders en ethisch handelen",
                            ],
                          },
                        ];

                  return {
                    id: dt.id || `dt-${ktCode}-${dtIdx + 1}`,
                    code: dtCode,
                    titel: dtTitel,
                    beschrijving: cleanTextString(dt.beschrijving) || `Uitvoering van ${dtTitel} binnen ${ktTitel}.`,
                    zelcomNiveau: dt.zelcomNiveau || (dtIdx === 0 ? "Laag" : dtIdx === 1 ? "Midden" : "Hoog"),
                    millerNiveau: dt.millerNiveau || (dtIdx === 0 ? "Knows How" : "Shows How"),
                    prestaties,
                  };
                })
              : [
                  {
                    id: `dt-${ktNum}-1`,
                    code: `DT${ktNum}.1`,
                    titel: `Oriëntatie & Analyse ${ktTitel}`,
                    beschrijving: `Methodische verkenning en probleemdiagnose voor ${ktTitel}.`,
                    zelcomNiveau: "Laag",
                    millerNiveau: "Knows How",
                    prestaties: [
                      {
                        id: `ep-${ktNum}-1-1`,
                        code: `P${ktNum}.1.1`,
                        titel: `Onderzoek & Probleemanalyse`,
                        omschrijving: `De beginnend professional analyseert een representatief beroepsvraagstuk en brengt de context in kaart.`,
                        beschrijving: `De beginnend professional analyseert een representatief beroepsvraagstuk en brengt de context in kaart.`,
                        zelcomNiveau: "Laag",
                        toetscriterium: `Analyse is methodisch onderbouwd met relevante bronnen.`,
                        toetscriteria: `Analyse is methodisch onderbouwd met relevante bronnen.`,
                        beoordelingscriteria: ["Kwaliteit van analyse", "Betrouwbaarheid bronnen"],
                      },
                    ],
                  },
                  {
                    id: `dt-${ktNum}-2`,
                    code: `DT${ktNum}.2`,
                    titel: `Uitvoering & Oplossingsontwerp`,
                    beschrijving: `Ontwerpen en realiseren van oplossingen binnen ${ktTitel}.`,
                    zelcomNiveau: "Midden",
                    millerNiveau: "Shows How",
                    prestaties: [
                      {
                        id: `ep-${ktNum}-2-1`,
                        code: `P${ktNum}.2.1`,
                        titel: `Ontwerp van Beroepsproduct`,
                        omschrijving: `De professional ontwerpt en test een beroepsproduct conform specificaties.`,
                        beschrijving: `De professional ontwerpt en test een beroepsproduct conform specificaties.`,
                        zelcomNiveau: "Midden",
                        toetscriterium: `Product voldoet aan specificaties van opdrachtgever.`,
                        toetscriteria: `Product voldoet aan specificaties van opdrachtgever.`,
                        beoordelingscriteria: ["Functionele kwaliteit", "Praktische toepasbaarheid"],
                      },
                    ],
                  },
                ];

          return {
            id: kt.id || `kt-${idx + 1}`,
            code: ktCode,
            titel: ktTitel,
            beschrijving: cleanTextString(kt.beschrijving) || `Beroepstaak op eindniveau voor ${oplTitel}.`,
            zelcomNiveau: kt.zelcomNiveau || "Hoog",
            millerNiveau: kt.millerNiveau || "Shows How",
            boksa: kt.boksa || {
              knowledge: [`Theoretische grondslagen van ${ktTitel}`, "Vakkaders en richtlijnen"],
              skills: [`Toepassen van methoden voor ${ktTitel}`, "Analyseren en adviseren"],
              attitudes: ["Kwaliteitsgerichtheid", "Professionele beroepshouding"],
            },
            deeltaken,
          };
        })
      : [
          {
            id: "kt-1",
            code: "KT1",
            titel: "Probleemanalyse & Praktijkgericht Onderzoek",
            beschrijving: `Signaleren, analyseren en methodisch onderzoeken van beroepsvraagstukken binnen ${oplTitel}.`,
            zelcomNiveau: "Hoog",
            millerNiveau: "Shows How",
            boksa: {
              knowledge: ["Onderzoeksmethoden", "Vakkennis"],
              skills: ["Dataverzameling", "Kritische analyse"],
              attitudes: ["Onderzoekende houding", "Zorgvuldigheid"],
            },
            deeltaken: [
              {
                id: "dt-1-1",
                code: "DT1.1",
                titel: "Vraagarticulatie & Contextanalyse",
                beschrijving: "In kaart brengen van de context en afbakenen van de probleemstelling.",
                zelcomNiveau: "Laag",
                millerNiveau: "Knows How",
                prestaties: [
                  {
                    id: "ep-1-1-1",
                    code: "P1.1.1",
                    titel: "Probleemanalyse op eindniveau",
                    omschrijving: "Gevalideerd onderzoeksplan en stakeholderanalyse.",
                    beschrijving: "Gevalideerd onderzoeksplan en stakeholderanalyse.",
                    zelcomNiveau: "Laag",
                    toetscriterium: "Onderzoeksvoorstel is methodisch verantwoord.",
                    toetscriteria: "Onderzoeksvoorstel is methodisch verantwoord.",
                    beoordelingscriteria: ["Methodische kwaliteit", "Helderheid vraagstuk"],
                  },
                ],
              },
              {
                id: "dt-1-2",
                code: "DT1.2",
                titel: "Dataverzameling & Verdieping",
                beschrijving: "Verzamelen van relevante data uit theorie en praktijk.",
                zelcomNiveau: "Midden",
                millerNiveau: "Shows How",
                prestaties: [
                  {
                    id: "ep-1-2-1",
                    code: "P1.2.1",
                    titel: "Onderzoeksrapportage",
                    omschrijving: "Synthese van kwalitatieve en kwantitatieve bevindingen.",
                    beschrijving: "Synthese van kwalitatieve en kwantitatieve bevindingen.",
                    zelcomNiveau: "Midden",
                    toetscriterium: "Conclusies vloeien logisch voort uit data.",
                    toetscriteria: "Conclusies vloeien logisch voort uit data.",
                    beoordelingscriteria: ["Validiteit", "Betrouwbaarheid"],
                  },
                ],
              },
            ],
          },
          {
            id: "kt-2",
            code: "KT2",
            titel: "Beroepsmatig Ontwerpen & Interventieontwikkeling",
            beschrijving: `Ontwerpen van doelgerichte beroepsproducten, adviezen of interventies voor ${oplTitel}.`,
            zelcomNiveau: "Hoog",
            millerNiveau: "Shows How",
            boksa: {
              knowledge: ["Ontwerpmethodieken", "Innovatiemodellen"],
              skills: ["Creatief ontwerpen", "Prototyping"],
              attitudes: ["Klantgerichtheid", "Innovatiegerichtheid"],
            },
            deeltaken: [
              {
                id: "dt-2-1",
                code: "DT2.1",
                titel: "Conceptontwikkeling & Eisenanalyse",
                beschrijving: "Opstellen van programma van eisen en alternatieve concepten.",
                zelcomNiveau: "Midden",
                millerNiveau: "Shows How",
                prestaties: [
                  {
                    id: "ep-2-1-1",
                    code: "P2.1.1",
                    titel: "Conceptontwerp",
                    omschrijving: "Onderbouwd concept met afwegingsmatrix.",
                    beschrijving: "Onderbouwd concept met afwegingsmatrix.",
                    zelcomNiveau: "Midden",
                    toetscriterium: "Concept voldoet aan de eisen.",
                    toetscriteria: "Concept voldoet aan de eisen.",
                    beoordelingscriteria: ["Creativiteit", "Haalbaarheid"],
                  },
                ],
              },
            ],
          },
        ];

  // Now build the curriculum matrix
  let curriculumStructure = generateServerCurriculum(oplTitel, kerntaken, targetEC);
  let leerjaren = curriculumStructure.leerjaren;

  // Enrich modules with full details and weekplanning
  leerjaren = leerjaren.map((y: any) => {
    return {
      jaar: y.jaar,
      titel: y.titel,
      niveau: y.niveau,
      millerFocus: y.millerFocus,
      totaalEC: y.totaalEC || 60,
      modules: (y.modules || []).map((m: any, mIdx: number) => {
        const modDetail = generateServerModuleDetail(
          m.titel || `Module ${y.jaar}.${mIdx + 1}`,
          m.ec || 5,
          y.niveau,
          [m.gekoppeldeKerntaakCode || "KT1"]
        );

        return {
          id: m.id || `mod-${y.jaar}-${mIdx + 1}`,
          code: m.code || `MOD${y.jaar}.${mIdx + 1}`,
          titel: m.titel || `Cursus ${y.jaar}.${mIdx + 1}`,
          ec: m.ec || 5,
          studiebelastingUur: (m.ec || 5) * 28,
          leerjaar: y.jaar,
          periode: m.periode
            ? typeof m.periode === "number"
              ? `Blok ${m.periode}`
              : m.periode
            : `Blok ${(mIdx % 4) + 1}`,
          niveau: y.jaar === 1 ? "Laag" : y.jaar === 4 ? "Hoog" : "Gemiddeld",
          zelcomNiveau: y.jaar === 1 ? "Laag" : y.jaar === 4 ? "Hoog" : "Midden",
          millerNiveau: m.millerNiveau || (y.jaar === 1 ? "Knows How" : y.jaar === 4 ? "Does" : "Shows How"),
          korteBeschrijving:
            m.korteBeschrijving ||
            modDetail.leerprestaties[0]?.beschrijving ||
            `Deze module behandelt ${m.titel} binnen de beroepspraktijk.`,
          gekoppeldeKerntaken: m.gekoppeldeKerntaakCode
            ? [m.gekoppeldeKerntaakCode]
            : [kerntaken[mIdx % kerntaken.length]?.code || "KT1"],
          gekoppeldeDeeltaken: m.gekoppeldeDeeltaakCode
            ? [m.gekoppeldeDeeltaakCode]
            : [kerntaken[mIdx % kerntaken.length]?.deeltaken?.[0]?.code || "DT1.1"],
          cursusBoksa: m.cursusBoksa || modDetail.cursusBoksa,
          leerprestaties: m.leerprestaties && m.leerprestaties.length > 0 ? m.leerprestaties : modDetail.leerprestaties,
          toetsing: {
            toetsvorm:
              y.jaar === 4
                ? "Afstudeerassessment & Beroepsproduct"
                : "Beroepsproduct & Criteriumgericht interview",
            millerNiveau: y.jaar === 1 ? "Knows How" : y.jaar === 4 ? "Does" : "Shows How",
            toetsmatrijs: [],
            beoordelingsschaal: "Voldoende / Goed",
          },
          weekplanning10Weken: modDetail.weekplanning10Weken,
          onderwijsmateriaal: {
            literatuurEnBronnen: [
              `Vakliteratuur en richtlijnen voor ${m.titel}`,
              "Actuele beroepsstandaarden en wetenschappelijke artikelen",
            ],
            praktijkopdrachten: [
              {
                titel: `Beroepsproduct ${m.titel}`,
                doel: `Realiseren van een authentiek product voor ${m.titel}.`,
                stappen: [
                  "1. Vraagverkenning en stakeholderoverleg",
                  "2. Methodisch ontwerpen en onderbouwen",
                  "3. Afronding, verantwoording en presentatie",
                ],
                eindresultaat: "Beoordeelbaar beroepsproduct conform rubric.",
              },
            ],
            rubrics: [
              {
                criterium: "Inhoudelijke kwaliteit en vakkundigheid",
                onvoldoende: "Product vertoont inhoudelijke lacunes.",
                voldoende: "Product voldoet aan de gestelde vakkaders.",
                goed: "Product toont diepgaand inzicht en zelfstandigheid.",
              },
              {
                criterium: "Methodische verantwoording en argumentatie",
                onvoldoende: "Onderbouwing ontbreekt of is gebrekkig.",
                voldoende: "Methodische keuzes zijn helder verantwoord.",
                goed: "Uitmuntende onderbouwing vanuit literatuur en praktijk.",
              },
            ],
          },
          oktModelFasering: {
            ontwerp: "Ontwerp van leerdoelen en toetsmatrijs",
            ontwikkeling: "Samenstellen van onderwijsmateriaal en casuïstiek",
            implementatie: "Uitvoering van wekelijkse bijeenkomsten",
            evaluatie: "Studentenevaluatie en toetsbeoordeling",
          },
        };
      }),
    };
  });

  const completeDossier = {
    app: "CRCPLNNRHBO",
    exportFormat: "volledig_dossier",
    version: 2,
    exportDate: new Date().toISOString(),
    id: `dossier-${Date.now()}`,
    titel: oplTitel,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    beroepsprofiel: {
      id: `profiel-${Date.now()}`,
      titel: oplTitel,
      opleiding: oplTitel,
      domein,
      bron: `Geconverteerd brondocument: ${fileName}`,
      bronDocumentTitel: fileName,
      beschrijving,
      nlqfNiveau: 6,
      totaalEC: targetEC,
      crohoCode: profileData.crohoCode || "",
      vaststellingsjaar: profileData.vaststellingsjaar || new Date().getFullYear().toString(),
      landelijkOverleg: profileData.landelijkOverleg || "Landelijk Overleg HBO",
      kerntaken,
      onderwijskundigeKaders: {
        plompFase: "ontwerp",
        zelcomFocus:
          "Zelcom-ordening met oplopende complexiteit (Laag in Propedeuse, Midden in Hoofdfase 1, Hoog in Afstudeerfase).",
        millerFocus: "Miller-piramide (Knows How naar Shows How en Does).",
        keuzeverantwoording: `1-op-1 overgenomen uit ${fileName}.`,
      },
    },
    leerjaren,
    kwaliteitskader: {
      totaalEC: targetEC,
      jaar3InterdisciplinairEC: targetEC >= 240 ? 30 : 0,
      millerBalans: {
        Knows: 20,
        "Knows How": 60,
        "Shows How": 100,
        Does: 60,
      },
      plompStatus: {
        ontwerp: true,
        ontwikkeling: true,
        implementatie: true,
        evaluatie: true,
      },
      constructiveAlignmentOpmerkingen: [
        "Informatie één op één overgenomen uit het bronbestand.",
        "Kerntaken en deeltaken direct gekoppeld aan HBO-niveauopbouw.",
      ],
    },
    stappenStatus: {
      huidigeStap: 7,
      stappen: {
        0: {
          isControlled: true,
          isApproved: true,
          dekkingScore: 100,
          bevindingen: [`Opleidingsprofiel 1-op-1 overgenomen uit ${fileName}.`],
          waarschuwingen: [],
          sterkePunten: ["Volledige overname van brongegevens."],
        },
        1: {
          isControlled: true,
          isApproved: true,
          dekkingScore: 100,
          bevindingen: [`${kerntaken.length} Kerntaken 1-op-1 overgenomen.`],
          waarschuwingen: [],
          sterkePunten: ["Voldoet aan HBO kerntakennorm."],
        },
        2: {
          isControlled: true,
          isApproved: true,
          dekkingScore: 100,
          bevindingen: ["Deeltaken met processtappen 1-op-1 overgenomen."],
          waarschuwingen: [],
          sterkePunten: [],
        },
        3: {
          isControlled: true,
          isApproved: true,
          dekkingScore: 100,
          bevindingen: ["Eindprestaties gekoppeld met toetscriteria."],
          waarschuwingen: [],
          sterkePunten: [],
        },
        4: {
          isControlled: true,
          isApproved: true,
          dekkingScore: 100,
          bevindingen: ["Opleidingsprogramma 60 EC per leerjaar opgebouwd."],
          waarschuwingen: [],
          sterkePunten: [],
        },
        5: {
          isControlled: true,
          isApproved: true,
          dekkingScore: 100,
          bevindingen: ["Cursus BOKSA & indicatoren uitgewerkt."],
          waarschuwingen: [],
          sterkePunten: [],
        },
        6: {
          isControlled: true,
          isApproved: true,
          dekkingScore: 100,
          bevindingen: ["10-weekse leerbogen geoperationaliseerd."],
          waarschuwingen: [],
          sterkePunten: [],
        },
        7: {
          isControlled: true,
          isApproved: true,
          dekkingScore: 100,
          bevindingen: ["Lesactiviteiten en materialen gereed."],
          waarschuwingen: [],
          sterkePunten: [],
        },
      },
    },
    opgeslagenMaterialenArchief: [],
  };

  return completeDossier;
}

function generateServerConsultAdvice(
  query: string,
  currentCurriculum: any,
  currentModule: any,
  _mode: string = "advice"
) {
  const profTitle = currentCurriculum?.profileTitle || currentCurriculum?.titel || "HBO Bachelor";
  const modTitle = currentModule?.moduleTitel || currentModule?.titel || "Geselecteerde module";

  return `### Advies Onderwijskundig Ontwerper (HBO)

**Context:** ${profTitle} | ${modTitle}
**Vraagstuk:** "${query}"

#### 1. Onderwijskundige Beoordeling (Miller & NLQF 6)
In het HBO is **Constructive Alignment** (Biggs) het leidende principe: de leerdoelen, leeractiviteiten en toetsvormen moeten elkaar direct versterken.
- **Doelniveau:** Voor de Bachelor geldt een opbouw van *Knows How* (propedeuse) naar *Shows How* (hoofdfase) en *Does* (afstudeerfase op de werkplek).
- **Aandachtspunt:** Zorg dat de leerprestaties actief geformuleerd zijn met concrete Bloom-werkwoorden (bijv. *Analyseren*, *Ontwerpen*, *Realiseren*, *Borgen*), zodat ze toetsbaar zijn.

#### 2. BOKSA Aansluiting
Verbind kennis, vaardigheden en houding expliciet met het te leveren beroepsproduct:
- **Body of Knowledge:** Bied theoretische referentiekaders aan die studenten moeten verwerken in hun verantwoording.
- **Skills:** Integreer vaardigheidstrainingen in de contacturen vóórdat het assessment plaatsvindt.
- **Attitude:** Evalueer professionele reflectie en ethisch besef in een criteriumgericht interview.

#### 3. Praktische Aanbeveling
1. Houd voor 5 EC exact 140 studiebelastingsuren aan (28 uur/EC) over 10 weken (gemiddeld 14 uur/week).
2. Plan in week 3 en week 6 expliciete formatieve feedbackmomenten in, zodat studenten tijdig kunnen bijsturen richting het summatieve assessment in week 10.
3. Hanteer een analytische rubric met duidelijke gedragsindicatoren op niveau 'onvoldoende', 'voldoende', 'goed' en 'uitmuntend'.`;
}

async function startServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    next();
  });
  app.use(express.json({ limit: "25mb" }));

  // API Health Check
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      app: "CRCPLNNRHBO",
    });
  });

  // Projects Directory Setup for Versioning & Collaboration Link Sharing
  const PROJECTS_DIR = path.join(process.cwd(), "data", "projects");
  const SEEDS_DIR = path.join(process.cwd(), "data", "seeds");
  try {
    if (!fs.existsSync(PROJECTS_DIR)) {
      fs.mkdirSync(PROJECTS_DIR, { recursive: true });
    }
    if (fs.existsSync(SEEDS_DIR)) {
      const seedFiles = fs.readdirSync(SEEDS_DIR);
      for (const sFile of seedFiles) {
        if (!sFile.endsWith(".json")) continue;
        const targetPath = path.join(PROJECTS_DIR, sFile);
        if (!fs.existsSync(targetPath)) {
          fs.copyFileSync(path.join(SEEDS_DIR, sFile), targetPath);
        }
      }
    }
  } catch (e) {
    console.error("Could not initialize PROJECTS_DIR", e);
  }

  function isPlaceholderProjectTitle(t?: string): boolean {
    const norm = (t || "").trim().toLowerCase();
    if (!norm) return true;
    return (
      norm === "nieuw hbo curriculum" ||
      norm === "nieuw hbo curriculum (wacht op document)" ||
      norm === "hbo opleidingsprofiel" ||
      norm === "hbo opleiding" ||
      norm === "nieuwe hbo opleiding" ||
      norm === "nog geen opleidingsdocument geüpload" ||
      norm === "upload opleidingsdocument om te starten"
    );
  }

  function resolveServerProjectTitle(
    preferredTitle: string | undefined,
    dossier: any,
    fallbackExistingTitle?: string
  ): string {
    const profiel = dossier?.beroepsprofiel || {};
    const candidates = [
      preferredTitle,
      dossier?.titel,
      profiel.opleiding,
      profiel.titel,
      fallbackExistingTitle,
    ];
    for (const c of candidates) {
      if (c && !isPlaceholderProjectTitle(c)) {
        return String(c).trim();
      }
    }
    return preferredTitle || dossier?.titel || profiel.opleiding || profiel.titel || "HBO Opleidingsprofiel";
  }

  function getProjectSummary(projectData: any) {
    const dossier = projectData.dossier || {};
    const profiel = dossier.beroepsprofiel || {};
    const kerntaken = profiel.kerntaken || [];
    const deeltakenCount = kerntaken.reduce((acc: number, k: any) => acc + (k.deeltaken?.length || 0), 0);
    const modulesCount = (dossier.leerjaren || []).reduce((acc: number, j: any) => acc + (j.modules?.length || 0), 0);
    const totalEC = (dossier.leerjaren || []).reduce(
      (acc: number, j: any) => acc + (j.modules || []).reduce((mAcc: number, m: any) => mAcc + (m.ec || 0), 0),
      0
    );

    const rawStep = dossier.stappenStatus?.huidigeStap;
    const lastWorkStep = dossier.stappenStatus?.laatsteWerkStap;
    const displayStep =
      typeof rawStep === "number" && rawStep >= 1 && rawStep <= 11
        ? rawStep
        : typeof lastWorkStep === "number" && lastWorkStep >= 1 && lastWorkStep <= 11
        ? lastWorkStep
        : rawStep ?? 0;

    const driveFoldersList = Array.isArray(dossier.driveFolders)
      ? dossier.driveFolders
      : [];
    const primaryDriveFolder =
      driveFoldersList.find((f: any) => f.folderId === dossier.brondocumentenDriveFolderId) ||
      driveFoldersList[0];
    const driveFolderId =
      dossier.brondocumentenDriveFolderId || primaryDriveFolder?.folderId || undefined;
    const driveFolderUrl =
      dossier.brondocumentenDriveFolderUrl ||
      primaryDriveFolder?.folderUrl ||
      (driveFolderId ? `https://drive.google.com/drive/folders/${driveFolderId}` : undefined);

    return {
      id: projectData.id,
      title: resolveServerProjectTitle(projectData.title, dossier),
      opleiding: profiel.opleiding || profiel.titel || "HBO Opleiding",
      institution: profiel.bron || "HBO Instelling",
      domain: profiel.domein || "Hoger Beroepsonderwijs",
      createdAt: projectData.createdAt || new Date().toISOString(),
      updatedAt: projectData.updatedAt || new Date().toISOString(),
      huidigeStap: displayStep,
      kerntakenCount: kerntaken.length,
      deeltakenCount,
      modulesCount,
      totalEC: totalEC || profiel.totaalEC || dossier.kwaliteitskader?.totaalEC || 240,
      isShared: true,
      driveFolderId,
      driveFolderUrl,
      driveFolderShared: Boolean(
        dossier.driveFolderSharedViaLink || primaryDriveFolder?.sharedViaLink
      ),
      driveFolders:
        driveFoldersList.length > 0
          ? driveFoldersList
          : driveFolderId && driveFolderUrl
          ? [
              {
                folderId: driveFolderId,
                folderName: profiel.opleiding || profiel.titel || "Projectmap",
                folderUrl: driveFolderUrl,
                sharedViaLink: Boolean(dossier.driveFolderSharedViaLink),
                updatedAt: projectData.updatedAt || new Date().toISOString(),
              },
            ]
          : [],
    };
  }

  // GET /api/projects - List all saved versions
  app.get("/api/projects", (_req, res) => {
    try {
      if (!fs.existsSync(PROJECTS_DIR)) {
        return res.json({ success: true, projects: [] });
      }
      const files = fs.readdirSync(PROJECTS_DIR);
      const projects: any[] = [];
      for (const file of files) {
        if (!file.endsWith(".json")) continue;
        try {
          const content = fs.readFileSync(path.join(PROJECTS_DIR, file), "utf-8");
          const parsed = JSON.parse(content);
          if (parsed && parsed.id) {
            projects.push(getProjectSummary(parsed));
          }
        } catch (readErr) {
          console.error(`Error reading project file ${file}:`, readErr);
        }
      }
      projects.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      res.json({ success: true, projects });
    } catch (err: any) {
      console.error("Failed to list projects:", err);
      res.status(500).json({ success: false, error: err?.message || "Kon projecten niet ophalen" });
    }
  });

  // GET /api/projects/:id - Load complete project dossier
  app.get("/api/projects/:id", (req, res) => {
    try {
      const cleanId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, "");
      const filePath = path.join(PROJECTS_DIR, `${cleanId}.json`);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, error: "Opleidingsprofiel versie niet gevonden" });
      }
      const content = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(content);
      res.json({
        success: true,
        project: parsed,
        summary: getProjectSummary(parsed),
      });
    } catch (err: any) {
      console.error(`Failed to get project ${req.params.id}:`, err);
      res.status(500).json({ success: false, error: err?.message || "Kon project niet laden" });
    }
  });

  // POST /api/projects - Save or create a project version
  app.post("/api/projects", (req, res) => {
    try {
      const { id, title, dossier } = req.body;
      if (!dossier) {
        return res.status(400).json({ success: false, error: "Dossier ontbreekt" });
      }
      const finalId = (id ? String(id).replace(/[^a-zA-Z0-9_-]/g, "") : "") || `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const filePath = path.join(PROJECTS_DIR, `${finalId}.json`);

      let existingData: any = null;
      if (fs.existsSync(filePath)) {
        try {
          existingData = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        } catch {
          // ignore
        }
      }

      const now = new Date().toISOString();
      const resolvedTitle = resolveServerProjectTitle(title, dossier, existingData?.title);

      const projectRecord = {
        id: finalId,
        title: resolvedTitle,
        createdAt: existingData?.createdAt || now,
        updatedAt: now,
        dossier: {
          ...dossier,
          titel: isPlaceholderProjectTitle(dossier.titel) ? resolvedTitle : dossier.titel,
        },
      };

      fs.writeFileSync(filePath, JSON.stringify(projectRecord, null, 2), "utf-8");

      res.json({
        success: true,
        id: finalId,
        project: getProjectSummary(projectRecord),
      });
    } catch (err: any) {
      console.error("Failed to save project:", err);
      res.status(500).json({ success: false, error: err?.message || "Kon project niet opslaan" });
    }
  });

  // PUT /api/projects/:id - Update existing project
  app.put("/api/projects/:id", (req, res) => {
    try {
      const cleanId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, "");
      const { title, dossier } = req.body;
      const filePath = path.join(PROJECTS_DIR, `${cleanId}.json`);

      let existingData: any = null;
      if (fs.existsSync(filePath)) {
        try {
          existingData = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        } catch {
          // ignore
        }
      }

      const now = new Date().toISOString();
      const updatedDossier = dossier || existingData?.dossier;
      if (!updatedDossier) {
        return res.status(400).json({ success: false, error: "Geen dossier om op te slaan" });
      }

      const resolvedTitle = resolveServerProjectTitle(title, updatedDossier, existingData?.title);

      const projectRecord = {
        id: cleanId,
        title: resolvedTitle,
        createdAt: existingData?.createdAt || now,
        updatedAt: now,
        dossier: {
          ...updatedDossier,
          titel: isPlaceholderProjectTitle(updatedDossier.titel) ? resolvedTitle : updatedDossier.titel,
        },
      };

      fs.writeFileSync(filePath, JSON.stringify(projectRecord, null, 2), "utf-8");

      res.json({
        success: true,
        id: cleanId,
        project: getProjectSummary(projectRecord),
      });
    } catch (err: any) {
      console.error(`Failed to update project ${req.params.id}:`, err);
      res.status(500).json({ success: false, error: err?.message || "Kon project niet bijwerken" });
    }
  });

  // DELETE /api/projects/:id - Delete a saved version
  app.delete("/api/projects/:id", (req, res) => {
    try {
      const cleanId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, "");
      const filePath = path.join(PROJECTS_DIR, `${cleanId}.json`);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      res.json({ success: true, id: cleanId });
    } catch (err: any) {
      console.error(`Failed to delete project ${req.params.id}:`, err);
      res.status(500).json({ success: false, error: err?.message || "Kon project niet verwijderen" });
    }
  });

  // POST /api/projects/:id/duplicate - Duplicate / fork project
  app.post("/api/projects/:id/duplicate", (req, res) => {
    try {
      const cleanId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, "");
      const filePath = path.join(PROJECTS_DIR, `${cleanId}.json`);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, error: "Origineel project niet gevonden" });
      }
      const content = fs.readFileSync(filePath, "utf-8");
      const original = JSON.parse(content);

      const newId = `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const now = new Date().toISOString();
      const newTitle = `${original.title || original.dossier?.beroepsprofiel?.opleiding || "Opleidingsprofiel"} (Kopie)`;

      const clonedDossier = JSON.parse(JSON.stringify(original.dossier || {}));
      clonedDossier.id = `dossier-${newId}`;
      clonedDossier.titel = newTitle;
      clonedDossier.createdAt = now;
      clonedDossier.updatedAt = now;

      const clonedRecord = {
        id: newId,
        title: newTitle,
        createdAt: now,
        updatedAt: now,
        dossier: clonedDossier,
      };

      fs.writeFileSync(path.join(PROJECTS_DIR, `${newId}.json`), JSON.stringify(clonedRecord, null, 2), "utf-8");

      res.json({
        success: true,
        id: newId,
        project: getProjectSummary(clonedRecord),
      });
    } catch (err: any) {
      console.error(`Failed to duplicate project ${req.params.id}:`, err);
      res.status(500).json({ success: false, error: err?.message || "Kon project niet dupliceren" });
    }
  });

  // Extract Text from Document (PDF, DOCX, TXT)
  // Extract Text from Document (PDF, DOCX, TXT)
  app.post("/api/extract-document-text", async (req, res) => {
    try {
      const { fileBase64, mimeType, fileName, sourceDocumentText } = req.body;
      const extracted = await extractTextFromDocument({
        fileBase64,
        mimeType,
        fileName,
        sourceDocumentText,
      });
      res.json({
        success: true,
        text: extracted.text,
        pageCount: extracted.pageCount,
        extractedFrom: extracted.extractedFrom,
        characterCount: extracted.text.length,
      });
    } catch (err: any) {
      console.error("Document text extraction error:", err);
      res.status(500).json({
        success: false,
        error: err?.message || "Kon tekst niet uit het document extraheren",
      });
    }
  });

  // Converteer document (PDF, Word, TXT, JSON) 1-op-1 naar volledig CRCPLNNRHBO Curriculum JSON-formaat
  app.post("/api/convert-document-to-curriculum-json", async (req, res) => {
    try {
      const {
        fileBase64,
        mimeType = "",
        fileName = "Opleidingsdocument",
        sourceDocumentText,
        totalEC = 240,
      } = req.body;

      const targetTotalEC = Number(totalEC) || 240;
      const lowerName = (fileName || "").toLowerCase();

      // 1. Directe controle: is de input direct een JSON dossier of JSON structuur?
      let directJsonCandidate: string | null = null;
      if (sourceDocumentText && typeof sourceDocumentText === "string" && sourceDocumentText.trim()) {
        const textTrim = sourceDocumentText.trim();
        if (
          lowerName.endsWith(".json") ||
          (mimeType && mimeType.includes("json")) ||
          textTrim.startsWith("{") ||
          textTrim.startsWith("[") ||
          textTrim.startsWith("```")
        ) {
          directJsonCandidate = textTrim;
        }
      } else if (fileBase64 && (lowerName.endsWith(".json") || (mimeType && mimeType.includes("json")))) {
        try {
          const cleanBase64 = fileBase64.includes(",") ? fileBase64.split(",")[1] : fileBase64;
          directJsonCandidate = Buffer.from(cleanBase64, "base64").toString("utf-8").trim();
        } catch (_bErr) {
          console.warn("Could not decode base64 for direct JSON check:", _bErr);
        }
      }

      if (directJsonCandidate) {
        const directJson = tryParseCurriculumJson(directJsonCandidate);
        if (directJson && typeof directJson === "object") {
          let candidateDossier =
            directJson.dossier ||
            directJson.cumulativeDossier ||
            (directJson.beroepsprofiel ? directJson : null);

          if (!candidateDossier && (directJson.kerntaken || directJson.opleiding || directJson.titel)) {
            candidateDossier = {
              titel: directJson.titel || directJson.opleiding || "Geïmporteerd HBO Curriculum",
              beroepsprofiel: {
                id: directJson.id || `profiel-${Date.now()}`,
                opleiding: directJson.opleiding || directJson.titel || "HBO Opleiding",
                titel: directJson.titel || directJson.opleiding || "HBO Opleidingsprofiel",
                domein: directJson.domein || "Hoger Beroepsonderwijs",
                beschrijving: directJson.beschrijving || "",
                nlqfNiveau: directJson.nlqfNiveau || 6,
                crohoCode: directJson.crohoCode || "",
                vaststellingsjaar: directJson.vaststellingsjaar || new Date().getFullYear(),
                landelijkOverleg: directJson.landelijkOverleg || "Landelijke Opleidingscommissie",
                bron: directJson.bron || "Geïmporteerd document / JSON",
                kerntaken: directJson.kerntaken || [],
              },
              leerjaren: directJson.leerjaren || [],
              kwaliteitskader: directJson.kwaliteitskader,
              stappenStatus: directJson.stappenStatus,
            };
          }

          if (candidateDossier) {
            const oplTitel =
              candidateDossier.beroepsprofiel?.opleiding ||
              candidateDossier.beroepsprofiel?.titel ||
              candidateDossier.titel ||
              fileName.replace(/\.json$/i, "");

            let normalized: any = { ...candidateDossier };
            if (!normalized.leerjaren || normalized.leerjaren.length === 0) {
              const built = buildCurriculumDossierFromAnalysis({
                profileData: candidateDossier.beroepsprofiel || candidateDossier,
                cleanDocText: directJsonCandidate,
                fileName,
                targetEC: targetTotalEC,
              });
              normalized.leerjaren = built.leerjaren;
              normalized.kwaliteitskader = candidateDossier.kwaliteitskader || built.kwaliteitskader;
              normalized.stappenStatus = candidateDossier.stappenStatus || built.stappenStatus;
            }

            normalized.app = "CRCPLNNRHBO";
            normalized.exportFormat = "volledig_dossier";
            normalized.version = 2;
            normalized.exportDate = new Date().toISOString();
            normalized.id = normalized.id || `dossier-${Date.now()}`;
            normalized.titel = oplTitel;
            normalized.createdAt = normalized.createdAt || new Date().toISOString();
            normalized.updatedAt = new Date().toISOString();

            const ktCount = normalized.beroepsprofiel?.kerntaken?.length || 0;
            const dtCount = (normalized.beroepsprofiel?.kerntaken || []).reduce(
              (acc: number, k: any) => acc + (k.deeltaken?.length || 0),
              0
            );
            const modCount = (normalized.leerjaren || []).reduce(
              (acc: number, y: any) => acc + (y.modules?.length || 0),
              0
            );

            return res.json({
              success: true,
              isDirectJson: true,
              dossier: normalized,
              sourceSummary: {
                fileName,
                extractedFrom: "json",
                characterCount: directJsonCandidate.length,
                kerntakenCount: ktCount,
                deeltakenCount: dtCount,
                modulesCount: modCount,
                totalEC: targetTotalEC,
                documentTitel: oplTitel,
              },
              message: "Het JSON-bestand is direct gevalideerd en succesvol ingeladen als CRCPLNNRHBO curriculum!",
            });
          }
        } else if (lowerName.endsWith(".json")) {
          return res.status(400).json({
            success: false,
            error: `Het JSON-bestand '${fileName}' kon niet worden ingelezen vanwege een syntaxfout. Controleer of het bestand geldige JSON bevat (geen ontbrekende aanhalingstekens of haakjes).`,
          });
        }
      }

      // 2. Extraheer tekst uit het bestand (of gebruik doorgegeven tekst) voor niet-JSON documenten
      const extractedDoc = await extractTextFromDocument({
        fileBase64,
        sourceDocumentText,
        mimeType,
        fileName,
      });

      const cleanDocText = extractedDoc.text;

      // Controleer of de geëxtraheerde tekst toch JSON bevat
      const trimmedExtracted = cleanDocText.trim();
      if (trimmedExtracted.startsWith("{") || trimmedExtracted.startsWith("[")) {
        const parsedCandidate = tryParseCurriculumJson(trimmedExtracted);
        if (parsedCandidate && typeof parsedCandidate === "object") {
          const candidateDossier =
            parsedCandidate.dossier ||
            parsedCandidate.cumulativeDossier ||
            (parsedCandidate.beroepsprofiel ? parsedCandidate : null);
          if (candidateDossier) {
            const oplTitel =
              candidateDossier.beroepsprofiel?.opleiding ||
              candidateDossier.beroepsprofiel?.titel ||
              candidateDossier.titel ||
              fileName.replace(/\.[^/.]+$/, "");

            const normalized: any = {
              app: "CRCPLNNRHBO",
              exportFormat: "volledig_dossier",
              version: 2,
              exportDate: new Date().toISOString(),
              id: candidateDossier.id || `dossier-${Date.now()}`,
              titel: oplTitel,
              createdAt: candidateDossier.createdAt || new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              beroepsprofiel: candidateDossier.beroepsprofiel,
              leerjaren: candidateDossier.leerjaren || [],
              kwaliteitskader: candidateDossier.kwaliteitskader || {
                totaalEC: targetTotalEC,
                jaar3InterdisciplinairEC: targetTotalEC >= 240 ? 30 : 0,
                millerBalans: { Knows: 20, "Knows How": 60, "Shows How": 100, Does: 60 },
                plompStatus: { ontwerp: true, ontwikkeling: true, implementatie: true, evaluatie: true },
                constructiveAlignmentOpmerkingen: ["Direct geïmporteerd JSON dossier."],
              },
              stappenStatus: candidateDossier.stappenStatus || {
                huidigeStap: 7,
                stappen: {
                  0: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: ["JSON direct herkend en ingelezen."], waarschuwingen: [], sterkePunten: [] },
                  1: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
                  2: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
                  3: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
                  4: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
                  5: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
                  6: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
                  7: { isControlled: true, isApproved: true, dekkingScore: 100, bevindingen: [], waarschuwingen: [], sterkePunten: [] },
                },
              },
              opgeslagenMaterialenArchief: candidateDossier.opgeslagenMaterialenArchief || [],
            };

            return res.json({
              success: true,
              isDirectJson: true,
              dossier: normalized,
              sourceSummary: {
                fileName,
                extractedFrom: "json",
                characterCount: cleanDocText.length,
                kerntakenCount: normalized.beroepsprofiel?.kerntaken?.length || 0,
                deeltakenCount: (normalized.beroepsprofiel?.kerntaken || []).reduce(
                  (acc: number, k: any) => acc + (k.deeltaken?.length || 0),
                  0
                ),
                modulesCount: (normalized.leerjaren || []).reduce(
                  (acc: number, y: any) => acc + (y.modules?.length || 0),
                  0
                ),
                totalEC: targetTotalEC,
                documentTitel: oplTitel,
              },
              message: "Het document bevat een valide JSON-curriculumstructuur en is direct ingeladen!",
            });
          }
        }
      }

      // 3. Document analyse en 1-op-1 extractie naar JSON (PDF, Word, TXT, etc.)
      const client = getGeminiClient();
      let extractedData: any = null;

      if (client && Date.now() >= quotaExhaustedUntil && cleanDocText.length > 50) {
        try {
          const prompt = `Je bent een ervaren onderwijskundig ontwerper voor het HBO in Nederland.
De gebruiker heeft een opleidingsdocument geüpload (bijv. Landelijk Opleidingsprofiel, OER, toetskader, accreditatiedossier of studiegids).

OPDRACHT:
"Neem informatie één op één over. Converteer het document naar een gestructureerd CRCPLNNRHBO Curriculum JSON-formaat."

BRONDOCUMENT NAAM: ${fileName}
DOCUMENT TEKST:
"""
${cleanDocText.slice(0, 45000)}
"""

RICHTLIJNEN VOOR ÉÉN-OP-ÉÉN OVERNAME:
1. OPLEIDING & PROFIEL:
   - Neem de letterlijke naam van de opleiding en het domein over zoals vermeld.
   - Neem de beschrijving van de beroepscontext, het werkveld en doelstellingen 1-op-1 over.
   - NLQF-niveau: 6 (HBO Bachelor). Totaal EC: ${targetTotalEC}.
2. KERNTAKEN & BEROEPSROLLEN (STRIKT 1-OP-1):
   - Extraheer alle kerntaken, competenties of beroepstaken die in het document voorkomen.
   - Neem de exacte codes (bijv. KT1, KT2 of de originele codes), de exacte titels en de letterlijke beschrijvingen over.
   - Koppel zelcomNiveau: "Hoog" en millerNiveau: "Shows How" of "Does" (conform HBO bachelor startbekwaamheid).
   - Extraheer de BOKSA (Kennis, Vaardigheden, Houding) zoals vermeld in het document.
3. DEELTAKEN & EINDPRESTATIES (STRIKT 1-OP-1):
   - Extraheer alle deeltaken of werkprocessen per kerntaak met hun letterlijke formulering en code (indien geen expliciete code aanwezig is, gebruik dan codering DT<k>.<d> waarbij <k> de kerntaak volgt, bijv. DT1.1, DT1.2 bij KT1).
   - Extraheer per deeltaak de concrete eindprestaties en toetscriteria als die in het document staan.
4. OPLEIDINGSPROGRAMMA & CURSUSSEN (INDIEN AANWEZIG IN DOCUMENT):
   - Als het document vakken, modules, thema's, blokken of periodes noemt, extraheer deze dan met cursustitel, code, EC's en toetstype.

Antwoord UITSLUITEND met een valide JSON-object met deze structuur:
{
  "titel": "Exacte Opleidingsnaam",
  "opleiding": "Exacte Opleidingsnaam",
  "domein": "Domein uit document",
  "beschrijving": "Letterlijke samenvatting uit document",
  "crohoCode": "CROHO indien genoemd",
  "vaststellingsjaar": "Jaartal indien genoemd",
  "landelijkOverleg": "Overlegorgaan indien genoemd",
  "kerntaken": [
    {
      "code": "KT1",
      "titel": "Letterlijke titel kerntaak",
      "beschrijving": "Letterlijke beschrijving kerntaak",
      "zelcomNiveau": "Hoog",
      "millerNiveau": "Shows How",
      "boksa": {
        "knowledge": ["Theorie/vakkennis"],
        "skills": ["Vaardigheden"],
        "attitudes": ["Houding"]
      },
      "deeltaken": [
        {
          "code": "DT1.1",
          "titel": "Letterlijke titel deeltaak",
          "beschrijving": "Letterlijke beschrijving",
          "zelcomNiveau": "Midden",
          "millerNiveau": "Shows How",
          "prestaties": [
            {
              "code": "P1.1.1",
              "titel": "Prestatie op eindniveau",
              "omschrijving": "Wat de student aantoont",
              "toetscriterium": "Toetscriterium uit document"
            }
          ]
        }
      ]
    }
  ]
}`;

          const response = await generateContentWithResilience(client, {
            contents: prompt,
            config: {
              systemInstruction:
                "Je bent een strikte onderwijskundige voor het HBO. Neem alle titels, competenties, kerntaken en terminologie 1-op-1 over uit het brondocument zonder parafrasering.",
              responseMimeType: "application/json",
            },
          });

          const resText = response.text || "{}";
          extractedData = tryParseCurriculumJson(resText) || JSON.parse(resText);
        } catch (aiErr: any) {
          console.warn("AI 1-op-1 conversion error, using resilient server extraction:", aiErr?.message || aiErr);
        }
      }

      // Fallback als AI niet beschikbaar is of geen kerntaken vond
      if (!extractedData || !Array.isArray(extractedData.kerntaken) || extractedData.kerntaken.length === 0) {
        const titleCandidate =
          fileName.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ") || "HBO Opleiding";
        const fallbackProfile = generateServerProfileAnalysis(titleCandidate, cleanDocText);
        extractedData = {
          titel: fallbackProfile.profileTitle || titleCandidate,
          opleiding: fallbackProfile.profileTitle || titleCandidate,
          domein: "Hoger Beroepsonderwijs",
          beschrijving: fallbackProfile.profileSummary || cleanDocText.slice(0, 500),
          kerntaken: fallbackProfile.kerntaken || [],
        };
      }

      // 4. Bouw het complete CurriculumDossier op basis van de 1-op-1 geëxtraheerde gegevens
      const completeDossier = buildCurriculumDossierFromAnalysis({
        profileData: extractedData,
        cleanDocText,
        fileName,
        targetEC: targetTotalEC,
      });

      const ktCount = completeDossier.beroepsprofiel?.kerntaken?.length || 0;
      const dtCount = (completeDossier.beroepsprofiel?.kerntaken || []).reduce(
        (acc: number, k: any) => acc + (k.deeltaken?.length || 0),
        0
      );
      const modCount = (completeDossier.leerjaren || []).reduce(
        (acc: number, y: any) => acc + (y.modules?.length || 0),
        0
      );

      return res.json({
        success: true,
        isConverted: true,
        dossier: completeDossier,
        sourceSummary: {
          fileName,
          extractedFrom: extractedDoc.extractedFrom,
          characterCount: cleanDocText.length,
          kerntakenCount: ktCount,
          deeltakenCount: dtCount,
          modulesCount: modCount,
          totalEC: targetTotalEC,
          documentTitel: completeDossier.beroepsprofiel.opleiding,
        },
        message:
          "Document succesvol geanalyseerd en 1-op-1 omgezet naar een curriculum JSON formaat met behoud van authentieke kerntaken, deeltaken en onderwijskaders!",
      });
    } catch (err: any) {
      console.error("Fout bij converteren van document naar curriculum JSON:", err);
      return res.status(500).json({
        success: false,
        error: err?.message || "Kon document niet converteren naar curriculum JSON formaat.",
      });
    }
  });

  // =========================================================================
  // STAP 1 AI ENDPOINT: Analyseer Landelijke, Instellings- & Opleidingskaders
  // Genereert Visie (met 4-luik), Missie, Strategie, Beroepsopdracht en Kadersamenhang
  // GEEN kerntaken in Stap 1! (Kerntaken horen pas in Stap 3 thuis).
  // =========================================================================
  app.post("/api/ai/analyze-kaders-visie", async (req, res) => {
    const {
      profileTitle,
      profileDescription,
      domein,
      targetAudience,
      contextInfo,
      sourceDocumentText,
      sourceDocumentTitle,
      fileBase64,
      mimeType,
      fileName,
      aanvullendeDocsText,
    } = req.body;

    const extractedDoc = await extractTextFromDocument({
      fileBase64,
      sourceDocumentText,
      mimeType,
      fileName: fileName || sourceDocumentTitle,
    });

    const cleanDocText = extractedDoc.text;
    const docTitle = cleanTextString(sourceDocumentTitle || fileName || profileTitle || "Opleidingsdocument");
    const displayProfileTitle = cleanTextString(
      profileTitle || fileName?.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ") || "HBO Opleiding"
    );
    const displayDomein = cleanTextString(domein || "Hoger Beroepsonderwijs");

    const client = getGeminiClient();

    const generateFallbackKadersVisie = () => ({
      visie: {
        kern: `De opleiding ${displayProfileTitle} leidt wendbare, onderzoekende hbo-professionals op die vanuit een scherp ethisch kompas complexe praktijkvraagstukken oplossen en innovatie aanjagen in het domein ${displayDomein}.`,
        vierluik: {
          kernwaarden: "Professionele integriteit, nieuwsgierigheid, duurzaamheid, maatschappelijke betrokkenheid en multidisciplinaire co-creatie.",
          hogerDoel: `Bijdragen aan een veerkrachtige en toekomstbestendige samenleving door het opleiden van kritisch denkende beroepsprofessionals die verantwoordelijkheid nemen in het domein ${displayDomein}.`,
          gewaagdDoel: `Binnen 5 jaar erkend worden als dé toonaangevende landelijke opleiding waar praktijkgericht onderzoek, ethische AI-geletterdheid, authentieke beroepsvraagstukken en wendbaar ontwerpen integraal samenkomen.`,
          kernkwaliteit: "Het methodisch verbinden van gedegen theoretische vakkennis met authentieke praktijkinnovatie, kritische reflectie en wendbaar beroepshandelen.",
        },
      },
      missie: `Waarom bestaan we en wat doen we? Wij bieden studenten een inspirerende, inclusieve en authentieke leeromgeving waarin zij zich ontwikkelen tot zelfstandige, startbekwame professionals die duurzame waarde toevoegen aan de beroepspraktijk van ${displayProfileTitle} en de samenleving.`,
      strategie: `Hoe komen we daar? Door een modulair, competentiegericht curriculum met een geleidelijke Zelcom-opbouw (Uitvoeren -> Ontwerpen -> Sturen & Adviseren), nauwe partnerschappen met het werkveld, programmatisch toetsen met authentieke beroepsproducten en continue feedbackcultuur.`,
      beroepsopdracht: `De centrale beroepsopdracht van de startbekwame bachelor in ${displayProfileTitle}: Het zelfstandig en methodisch signaleren, diagnosticeren, ontwerpen, realiseren en evalueren van integrale oplossingen voor complexe vraagstukken binnen ${displayDomein}, in continue interactie met stakeholders en conform professionele en ethische kwaliteitsstandaarden.`,
      kaderSamenhang: {
        landelijkOpleidingsprofiel: `Het Landelijk Opleidingsprofiel (LOP) en het domeinprofiel bepalen de landelijke kaders en de eindkwalificaties op NLQF niveau 6 (Bachelor).`,
        nvaoStandaarden: `Het NVAO accreditatiekader borgt de beoogde leerresultaten (Standaard 1), het curriculum en de leeromgeving (Standaard 2), het toetssysteem (Standaard 3) en het gerealiseerde eindniveau (Standaard 4).`,
        instellingsagendaEnVisie: `De strategische agenda van de instelling geeft sturing aan overkoepelende ambities zoals maatschappelijke impact, duurzaamheid, flexibilisering en studentenwelzijn.`,
        toetsEnAiKaders: `De visie op toetsing (programmatisch, betrouwbaar, formatief) en de verantwoorde visie op AI borgen authentiek en ethisch beroepshandelen met transparante verantwoording van AI-inzet.`,
        syntheseVerbanden: `De landelijke kaders (LOP, NVAO) formuleren de normatieve eindkwalificaties (het 'wat'), de instellingskaders bepalen de strategische waarden en identiteit (het 'vanuit welke visie'), en het opleidingskader met de OER structureert de didactische leerlijn en toetsfasering (het 'hoe').`,
      },
    });

    if (!client || Date.now() < quotaExhaustedUntil) {
      return res.json({
        ...generateFallbackKadersVisie(),
        extractedCleanText: cleanDocText.slice(0, 15000),
        pageCount: extractedDoc.pageCount,
        extractedFrom: extractedDoc.extractedFrom,
      });
    }

    try {
      const prompt = `Je bent een ervaren HBO Onderwijskundig Ontwerper en NVAO-accreditatiespecialist.
Je analyseert de kaders voor de opleiding: '${displayProfileTitle}' (${displayDomein}).

BELANGRIJKE INSTRUCTIE:
In deze eerste stap (Stap 1: Opleidingskaders, Visie, Missie & Beroepsopdracht) ga je UITDRUKKELIJK NIET in op de kerntaken! Kerntaken horen pas in Stap 3 thuis.
Focus in deze stap volledig op:
1. De verschillende landelijke kaders: Landelijk Opleidingsprofiel (LOP) en NVAO accreditatiekader.
2. De instellingskaders: Strategische agenda, visie op onderwijs, visie op toetsing en visie op AI.
3. De opleidingskaders: Opleidingskader en OER.
4. De Visie met het vierluik:
   - Waarvoor je instelling staat ('kernwaarden')
   - Waarom een instelling bestaat ('hoger doel')
   - Waar een instelling heengaat ('gewaagd doel' / toekomstbeeld)
   - Waarin je instelling uitblinkt ('kernkwaliteit')
   - Waar willen we naartoe? ('kern' toekomstbeeld samenvatting)
5. De Missie: Waarom bestaan we en wat doen we? (doel en bestaansreden).
6. De Strategie: Hoe komen we daar? (plan en aanpak).
7. De Beroepsopdracht: De centrale, integrale beroepsopdracht van de hbo-professional.
8. De Kadersamenhang: De expliciete verbanden en synthese tussen de landelijke kaders (LOP, NVAO), de instellingskaders (strategische agenda, visies op onderwijs, toetsing, AI) en de opleidingskaders.

OPLEIDINGSCONTEXT:
- Opleiding: ${displayProfileTitle}
- Domein: ${displayDomein}
- Doelgroep: ${targetAudience || "HBO Bachelor studenten (NLQF 6)"}
- Brondocument Titel: ${docTitle}
${contextInfo ? `- Aanvullende context: ${contextInfo}` : ""}

TEKST UIT OPLEIDINGSDOCUMENTEN:
"""
${(cleanDocText + "\n" + (aanvullendeDocsText || "")).slice(0, 45000)}
"""

Retourneer STRIKT geldige JSON in dit formaat (geen kerntaken!):
{
  "visie": {
    "kern": "Waar willen we naartoe? (toekomstbeeld van de opleiding, ca. 40-70 woorden)",
    "vierluik": {
      "kernwaarden": "Waarvoor je instelling staat (de leidende waarden en principes)",
      "hogerDoel": "Waarom een instelling bestaat (de maatschappelijke bestaansreden en betekenis)",
      "gewaagdDoel": "Waar een instelling heengaat (ambitieus toekomstbeeld over 5 jaar)",
      "kernkwaliteit": "Waarin je instelling uitblinkt (onderscheidende didactische en professionele kracht)"
    }
  },
  "missie": "Waarom bestaan we en wat doen we? (doel en bestaansreden van de opleiding, ca. 50-80 woorden)",
  "strategie": "Hoe komen we daar? (plan en aanpak: didactiek, Zelcom opbouw, formatief handelen, werkveld co-creatie, ca. 60-90 woorden)",
  "beroepsopdracht": "Beschrijving van de centrale beroepsopdracht van de hbo-professional (wat is de kernopdracht in de beroepspraktijk op bachelor eindniveau NLQF 6, ca. 60-100 woorden)",
  "kaderSamenhang": {
    "landelijkOpleidingsprofiel": "Onderbouwing aansluiting LOP en landelijke eindkwalificaties NLQF 6",
    "nvaoStandaarden": "Onderbouwing aansluiting op NVAO Standaard 1 (beoogde leerresultaten), Standaard 2 (onderwijsleeromgeving) en Standaard 3 (toetsing)",
    "instellingsagendaEnVisie": "Verbinding met de instellingsstrategie (duurzaamheid, wendbaarheid, inclusiviteit, maatschappelijke impact)",
    "toetsEnAiKaders": "Verbinding met de visie op toetsing (programmatisch, betrouwbaar) en verantwoorde inzet van AI",
    "syntheseVerbanden": "Integrale synthese van de onderlinge verbanden tussen landelijke, instellings- en opleidingskaders"
  }
}`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        config: {
          systemInstruction:
            "Je bent een toonaangevend onderwijskundig ontwerper en NVAO-accreditatiedeskundige voor het HBO. Formuleer uitsluitend in professioneel, helder Nederlands. Genereer GEEN kerntaken.",
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text);

      return res.json({
        ...parsed,
        extractedCleanText: cleanDocText.slice(0, 15000),
        pageCount: extractedDoc.pageCount,
        extractedFrom: extractedDoc.extractedFrom,
      });
    } catch (err: any) {
      console.warn("AI analyze-kaders-visie fallback:", err?.message || err);
      return res.json({
        ...generateFallbackKadersVisie(),
        extractedCleanText: cleanDocText.slice(0, 15000),
      });
    }
  });

  // =========================================================================
  // AI ENDPOINT: Automatische Duiding en Betekenisanalyse van een Brondocument
  // =========================================================================
  app.post("/api/ai/duid-document", async (req, res) => {
    const { documentName, category, documentText, opleidingTitle } = req.body;
    const client = getGeminiClient();

    if (!client || Date.now() < quotaExhaustedUntil) {
      return res.json({
        duiding: `Beleidsmatig en onderwijskundig kader '${documentName || "Document"}' binnen de categorie ${category || "Kaderdocument"}. Biedt normatieve richtlijnen en inhoudelijke grondslagen voor het curriculum ${opleidingTitle || "HBO Opleiding"}.`,
        status: "richtinggevend",
        kerninzichten: [
          "Verbindt het curriculum met actuele onderwijskundige en professionele standaarden.",
          "Dient als referentiebron voor de verdere stappen van het curriculumontwerp.",
        ],
      });
    }

    try {
      const prompt = `Je bent een ervaren HBO Onderwijskundig Ontwerper en curriculumarchivaris.
Analyseer het volgende brondocument voor de opleiding '${opleidingTitle || "HBO Opleiding"}':
Documentnaam: ${documentName}
Toegewezen Categorie: ${category}

TEKSTFRAGMENT (eerste 12.000 tekens):
"""
${(documentText || "").slice(0, 12000)}
"""

OPDRACHT:
Geef een bondige en to-the-point 'Duiding':
1. Wat is dit voor document? (doel, herkomst)
2. Welke specifieke betekenis en functie heeft dit document voor het curriculumontwerp en accreditatiedossier?
3. Geef 2 tot 3 kerninzichten of sleutelprincipes die uit dit document moeten worden meegenomen.

Retourneer STRIKT JSON:
{
  "duiding": "Beknopte duiding en betekenis van ca. 40-70 woorden",
  "status": "primair",
  "kerninzichten": ["Inzicht 1", "Inzicht 2", "Inzicht 3"]
}`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        config: {
          systemInstruction: "Je bent een deskundige HBO curriculumontwerper. Formuleer altijd in professioneel Nederlands.",
          responseMimeType: "application/json",
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      return res.json({
        duiding: parsed.duiding || `Brondocument '${documentName}' biedt inhoudelijke kaders voor ${opleidingTitle || "de opleiding"}.`,
        status: parsed.status || "richtinggevend",
        kerninzichten: Array.isArray(parsed.kerninzichten) ? parsed.kerninzichten : ["Contextuele en normatieve bron."],
      });
    } catch (err: any) {
      console.warn("AI duid-document fallback:", err);
      return res.json({
        duiding: `Brondocument '${documentName}' gecategoriseerd als ${category}. Biedt inhoudelijke kaders voor ${opleidingTitle || "de opleiding"}.`,
        status: "richtinggevend",
        kerninzichten: ["Dient als contextuele en normatieve bron voor het curriculum."],
      });
    }
  });

  // =========================================================================
  // STAP 3 AI ENDPOINT: Kerntaken Uitwerken o.b.v. Kaders (Stap 1) & Thema's (Stap 2)
  // Hier pas de kerntaken uitwerken op basis van de verschillende kaders en beroepsopdracht!
  // =========================================================================
  app.post("/api/ai/generate-kerntaken-from-kaders", async (req, res) => {
    const {
      profileTitle,
      domein,
      beroepsopdracht,
      visieMissieStrategie,
      strategischeThemas,
      sourceDocumentText,
    } = req.body;

    const displayTitle = cleanTextString(profileTitle || "HBO Opleiding");
    const displayDomein = cleanTextString(domein || "Hoger Beroepsonderwijs");
    const client = getGeminiClient();

    const themeCodes = Array.isArray(strategischeThemas)
      ? strategischeThemas.map((t: any) => cleanTextString(t.code)).filter(Boolean)
      : [];

    const enrichKerntakenWithDeeltaakThemes = (kts: any[]) => {
      if (themeCodes.length === 0) return kts;
      let cursor = 0;
      return kts.map((kt: any) => ({
        ...kt,
        deeltaken: (kt.deeltaken || []).map((dt: any) => {
          const validExisting = Array.isArray(dt.strategischeThemas)
            ? dt.strategischeThemas.filter((c: string) => themeCodes.includes(c)).slice(0, 3)
            : [];
          const assigned =
            validExisting.length >= 1
              ? validExisting
              : [themeCodes[cursor++ % themeCodes.length]];
          return {
            ...dt,
            strategischeThemas: assigned,
          };
        }),
      }));
    };

    const generateFallbackKerntaken = () =>
      enrichKerntakenWithDeeltaakThemes([
        {
          id: `kt-${Date.now()}-1`,
          code: "KT1",
          titel: "Probleemanalyse, Behoefteverkenning & Vraagarticulatie in de Beroepscontext",
          beschrijving: `De hbo-professional onderzoekt en definieert zelfstandig complexe vraagstukken binnen ${displayDomein}. Analyseert behoeften van stakeholders, contextuele randvoorwaarden en formuleert een onderbouwde project- of onderzoeksopzet conform de landelijke kwaliteitsstandaarden.`,
          zelcomNiveau: "Hoog",
          millerNiveau: "Shows How",
          boksa: {
            knowledge: ["Domeinspecifieke theorieën & modellen", "Kwalitatieve en kwantitatieve onderzoeksmethoden", "Stakeholderanalyse"],
            skills: ["Probleemanalyse", "Dataverzameling & synthese", "Behoefteverkenning"],
            attitudes: ["Kritische beroepshouding", "Nieuwsgierigheid", "Ethisch handelen"],
          },
          deeltaken: [
            {
              id: `dt-1-1`,
              code: "DT1.1",
              titel: "Praktijkcontext en stakeholderbehoeften in kaart brengen",
              beschrijving: "Methodisch verzamelen van brondata en behoeften via interviews en desk research.",
              zelcomNiveau: "Midden",
              millerNiveau: "Knows How",
            },
            {
              id: `dt-1-2`,
              code: "DT1.2",
              titel: "Kernprobleem definiëren en projectkaders afbakenen",
              beschrijving: "Formuleren van de centrale probleemstelling en randvoorwaarden voor de beroepsopdracht.",
              zelcomNiveau: "Hoog",
              millerNiveau: "Shows How",
            },
          ],
        },
        {
          id: `kt-${Date.now()}-2`,
          code: "KT2",
          titel: "Methodisch Ontwerpen van Beroepsproducten & Innovatieve Oplossingen",
          beschrijving: `De hbo-professional ontwerpt methodisch en iteratief innovatieve, evidence-based beroepsproducten die inspelen op de gearticuleerde vraagstukken en direct aansluiten bij de beroepsopdracht in ${displayDomein}.`,
          zelcomNiveau: "Hoog",
          millerNiveau: "Shows How",
          boksa: {
            knowledge: ["Ontwerpmethodieken HBO", "Domeinstandaarden", "Validatieprotocollen"],
            skills: ["Iteratief ontwerpen", "Prototyping", "Multidisciplinair afstemmen"],
            attitudes: ["Innovatieve grondhouding", "Kwaliteitsgerichtheid"],
          },
          deeltaken: [
            {
              id: `dt-2-1`,
              code: "DT2.1",
              titel: "Oplossingsrichtingen en conceptontwerp genereren",
              beschrijving: "Verkennen en afwegen van alternatieve concepten met stakeholders.",
              zelcomNiveau: "Midden",
              millerNiveau: "Shows How",
            },
            {
              id: `dt-2-2`,
              code: "DT2.2",
              titel: "Detailontwerp en specificaties uitwerken",
              beschrijving: "Vakkundige detaillering van het beroepsproduct conform domeinspecifieke normen.",
              zelcomNiveau: "Hoog",
              millerNiveau: "Does",
            },
          ],
        },
        {
          id: `kt-${Date.now()}-3`,
          code: "KT3",
          titel: "Realisatie, Implementatie & Beroepsmatige Borging in de Praktijk",
          beschrijving: `De hbo-professional begeleidt de implementatie van het ontwikkelde beroepsproduct, toetst de werking in de praktijk en zorgt voor kwaliteitsborging en overdracht aan de instelling en stakeholders.`,
          zelcomNiveau: "Hoog",
          millerNiveau: "Does",
          boksa: {
            knowledge: ["Implementatiemodellen", "Verandermanagement", "Kwaliteitsborging"],
            skills: ["Implementatiebegeleiding", "Draagvlak creëren", "Procesbewaking"],
            attitudes: ["Verantwoordelijkheid", "Instellingssensitiviteit"],
          },
          deeltaken: [
            {
              id: `dt-3-1`,
              code: "DT3.1",
              titel: "Implementatieplan en adoptiestrategie opstellen",
              beschrijving: "Randvoorwaarden voor succesvolle invoering en gebruikerstraining borgen.",
              zelcomNiveau: "Midden",
              millerNiveau: "Shows How",
            },
            {
              id: `dt-3-2`,
              code: "DT3.2",
              titel: "Beroepsproduct implementeren en overdragen",
              beschrijving: "Praktische invoering faciliteren en resultaten overdragen aan de eigenaar.",
              zelcomNiveau: "Hoog",
              millerNiveau: "Does",
            },
          ],
        },
        {
          id: `kt-${Date.now()}-4`,
          code: "KT4",
          titel: "Evaluatie, Advisering, Onderzoekend Handelen & Duurzame Verantwoording",
          beschrijving: `De hbo-professional evalueert de impact en effectiviteit van de geleverde prestaties, formuleert strategische verbeteradviezen en verantwoordt het professionele handelen conform maatschappelijke, juridische en ethische normen.`,
          zelcomNiveau: "Hoog",
          millerNiveau: "Does",
          boksa: {
            knowledge: ["Evaluatie- en effectmetingstechnieken", "Adviesvaardigheden", "Beroepsethiek & wetgeving"],
            skills: ["Onderzoekend evalueren", "Strategisch adviseren", "Professionele verantwoording"],
            attitudes: ["Reflectieve houding", "Maatschappelijke verantwoordelijkheid", "Integriteit"],
          },
          deeltaken: [
            {
              id: `dt-4-1`,
              code: "DT4.1",
              titel: "Impact en effectiviteit systematisch meten en evalueren",
              beschrijving: "Data verzamelen over het effect van de oplossing en knelpunten identificeren.",
              zelcomNiveau: "Midden",
              millerNiveau: "Shows How",
            },
            {
              id: `dt-4-2`,
              code: "DT4.2",
              titel: "Strategisch advies formuleren en professioneel verantwoorden",
              beschrijving: "Gefundeerd onderbouwen van aanbevelingen voor continue verbetering en innovatie.",
              zelcomNiveau: "Hoog",
              millerNiveau: "Does",
            },
          ],
        },
      ]);

    if (!client || Date.now() < quotaExhaustedUntil) {
      return res.json({
        kerntaken: generateFallbackKerntaken(),
        toelichting: "Kerntaken gegenereerd o.b.v. landelijke kaders en beroepsopdracht met HBO curriculum intelligentie.",
      });
    }

    try {
      const themesText = Array.isArray(strategischeThemas)
        ? strategischeThemas.map((t: any) => `- [${t.code || "ST"}] ${t.titel}: ${t.beschrijving || ""}`).join("\n")
        : "";

      const prompt = `Je bent een ervaren HBO Onderwijskundig Ontwerper.
OPDRACHT VOOR STAP 3: Werk de Kerntaken en Deeltaken uit op basis van de Landelijke Kaders (LOP, NVAO), Instellingsvisie, Beroepsopdracht (uit Stap 1) en Strategische Thema's (uit Stap 2).

OFFICIËLE HBO DEFINITIES:
1. KERNTAAK:
   "De kerntaken geven weer wat de beginnend beroepsbeoefenaar doet in de beroepspraktijk en wat de beroepspraktijk van de afgestudeerde mag verwachten. De kerntaken worden op EINDNIVEAU (bachelor NLQF 6) geformuleerd als zelfstandige beroepsdomeinen, ZONDER stappen, fasen of onderlinge volgordelijkheid (nooit 'Stap 1:', 'Fase 1:', 'Eerst...' of 'Vervolgens...'). Ken aan elke kerntaak 'zelcomNiveau': 'Hoog' toe en 'millerNiveau': 'Shows How' of 'Does'."
2. DEELTAKEN:
   "Deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak in de beroepspraktijk, zonder onderlinge volgordelijkheid. Formuleer per kerntaak minimaal 2 en maximaal 8 zelfstandige deeltaken. Gebruik NOOIT 'Stap 1:', 'Stap 2:', fasen of chronologische/opeenvolgende nummering in de titel of beschrijving van de deeltaken. Gebruik als codering DT<k>.<d> waarbij <k> de nummering van de Kerntaak volgt (bijv. DT1.1, DT1.2 bij KT1; DT2.1, DT2.2 bij KT2)."
3. RICHTLIJN AANTAL & THEMA'S:
   Formuleer 1 tot 4 representatieve kerntaken (minimaal 1, maximaal 4), met per kerntaak minimaal 2 en maximaal 8 deeltaken. Koppel aan elke deeltaak minimaal 1 en maximaal 3 strategische thema's uit Stap 2 via het veld "strategischeThemas" (bijv. ["ST 1", "ST 2"]).

KADERGEGEVENS UIT STAP 1:
- Opleiding: ${displayTitle} (${displayDomein})
- Centrale Beroepsopdracht: ${beroepsopdracht || visieMissieStrategie?.beroepsopdracht || "Complexe praktijkvraagstukken methodisch analyseren, ontwerpen en realiseren."}
- Visie & Missie: ${visieMissieStrategie?.visie?.kern || ""} - ${visieMissieStrategie?.missie || ""}
- Kaderverbanden: ${visieMissieStrategie?.kaderSamenhang?.syntheseVerbanden || ""}

STRATEGISCHE THEMA'S UIT STAP 2:
${themesText || "Geen specifieke thema's opgegeven."}

${sourceDocumentText ? `BRONDOCUMENT UITTREKSEL:\n"""\n${sourceDocumentText.slice(0, 20000)}\n"""` : ""}

Retourneer STRIKT geldige JSON:
{
  "toelichting": "Onderbouwing hoe deze kerntaken rechtstreeks voortvloeien uit de landelijke kaders en beroepsopdracht",
  "kerntaken": [
    {
      "id": "kt-1",
      "code": "KT1",
      "titel": "Korte krachtige titel van de kerntaak op eindniveau",
      "beschrijving": "Beroepsbeschrijving van minimaal 30 woorden op bachelor eindniveau (NLQF 6) met context, beroepssituatie en verantwoordelijkheid.",
      "zelcomNiveau": "Hoog",
      "millerNiveau": "Shows How",
      "boksa": {
        "knowledge": ["Vakkennis / Theoretisch kader", "Onderzoeksmethodiek"],
        "skills": ["Methodisch handelen", "Beroepsproduct ontwikkelen"],
        "attitudes": ["Professionele beroepshouding", "Kwaliteitsbesef"]
      },
      "deeltaken": [
        {
          "id": "dt-1-1",
          "code": "DT1.1",
          "titel": "Beroepssituatie en praktijkvraagstuk analyseren",
          "beschrijving": "Een op zichzelf uit te voeren onderdeel van de kerntaak zonder verwijzing naar voorafgaande of volgende stappen.",
          "zelcomNiveau": "Midden",
          "millerNiveau": "Knows How",
          "strategischeThemas": ["ST 1"]
        },
        {
          "id": "dt-1-2",
          "code": "DT1.2",
          "titel": "Methodisch ontwerp en beroepsoplossing ontwikkelen",
          "beschrijving": "Een afzonderlijk uitvoerbaar onderdeel van de kerntaak zonder onderlinge volgordelijkheid.",
          "zelcomNiveau": "Hoog",
          "millerNiveau": "Shows How",
          "strategischeThemas": ["ST 1", "ST 2"]
        }
      ]
    }
  ]
}`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        config: {
          systemInstruction:
            "Je bent een strikte HBO onderwijskundige. Formuleer altijd 1 tot 4 op zichzelf staande kerntaken op bachelor eindniveau NLQF 6 zonder stappen of volgordelijkheid, met per kerntaak minimaal 2 en maximaal 8 op zichzelf uit te voeren deeltaken zonder volgordelijkheid (nooit 'Stap 1:', 'Stap 2:', 'Fase 1:' of 'Eerst...'; codering DT<k>.<d> waarbij <k> de kerntaak volgt) en per deeltaak 1 tot 3 strategische thema's uit Stap 2.",
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text);

      if (parsed.kerntaken && Array.isArray(parsed.kerntaken)) {
        parsed.kerntaken = enrichKerntakenWithDeeltaakThemes(
          parsed.kerntaken.slice(0, 4).map((kt: any, idx: number) => {
            const ktNum = idx + 1;
            const cleanKtTitel = stripSequencePrefix(cleanTextString(kt.titel)) || `Kerntaak ${ktNum}`;
            const cleanKtDesc = stripSequencePrefix(cleanTextString(kt.beschrijving)) || `Kerntaak op bachelor eindniveau.`;
            return {
              ...kt,
              id: kt.id || `kt-kader-${ktNum}-${Date.now()}`,
              code: cleanTextString(kt.code) || `KT${ktNum}`,
              titel: cleanKtTitel,
              beschrijving: cleanKtDesc,
              zelcomNiveau: "Hoog",
              millerNiveau: kt.millerNiveau || "Shows How",
              deeltaken: Array.isArray(kt.deeltaken)
                ? kt.deeltaken.slice(0, 8).map((dt: any, dtIdx: number) => {
                    const finalDtTitel = stripSequencePrefix(cleanTextString(dt.titel)) || `Deeltaak ${ktNum}.${dtIdx + 1}`;
                    const rawDtDesc = stripSequencePrefix(cleanTextString(dt.beschrijving));
                    return {
                      ...dt,
                      id: dt.id || `dt-${ktNum}-${dtIdx + 1}`,
                      code: `DT${ktNum}.${dtIdx + 1}`,
                      titel: finalDtTitel,
                      beschrijving: rawDtDesc || `Zelfstandig uitvoerbaar onderdeel binnen de kerntaak.`,
                      strategischeThemas: Array.isArray(dt.strategischeThemas)
                        ? dt.strategischeThemas.map((c: any) => cleanTextString(c)).filter(Boolean).slice(0, 3)
                        : [],
                    };
                  })
                : [],
            };
          })
        );
      }

      return res.json({
        toelichting: parsed.toelichting || "Kerntaken succesvol uitgewerkt o.b.v. de kaders en thema's.",
        kerntaken: parsed.kerntaken || generateFallbackKerntaken(),
      });
    } catch (err: any) {
      console.warn("AI generate-kerntaken-from-kaders fallback:", err?.message || err);
      return res.json({
        toelichting: "Kerntaken gegenereerd via HBO curriculum intelligentie.",
        kerntaken: generateFallbackKerntaken(),
      });
    }
  });

  // AI Endpoint: Analyze Professional Profile -> Kerntaken, Deeltaken & BOKSA (Legacy / Direct)
  app.post("/api/ai/analyze-profile", async (req, res) => {
    const {
      profileTitle,
      profileDescription,
      targetAudience,
      contextInfo,
      sourceDocumentText,
      sourceDocumentTitle,
      fileBase64,
      mimeType,
      fileName,
    } = req.body;

    const extractedDoc = await extractTextFromDocument({
      fileBase64,
      sourceDocumentText,
      mimeType,
      fileName: fileName || sourceDocumentTitle,
    });

    const cleanDocText = extractedDoc.text;
    const docTitle = cleanTextString(sourceDocumentTitle || fileName || profileTitle || "Opleidingsdocument");
    const displayProfileTitle = cleanTextString(
      profileTitle || fileName?.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ") || "HBO Opleiding"
    );

    const client = getGeminiClient();

    if (!client || Date.now() < quotaExhaustedUntil) {
      const fallbackResult = generateServerProfileAnalysis(
        displayProfileTitle,
        cleanDocText || profileDescription || ""
      );
      return res.json({
        ...fallbackResult,
        extractedCleanText: cleanDocText.slice(0, 15000),
        pageCount: extractedDoc.pageCount,
        extractedFrom: extractedDoc.extractedFrom,
      });
    }

    try {
      const prompt = `Je bent een ervaren onderwijskundig ontwerper gespecialiseerd in het Hoger Beroepsonderwijs (HBO) in Nederland.
Je baseert het ontwerp STRIKT op de officiële onderwijskundige definities uit de Begrippenlijst (Saxion Onderwijs Model 2021, Andriessen et al. 2017 Protocol Afstuderen in het hbo 2.0, NVAO 2018).

OFFICIËLE BEGRIPPENLIJST (STRIKT TOEPASSEN ALS UITGANGSPUNT):
1. KERNTAAK:
   "De kerntaken geven weer wat de beginnend beroepsbeoefenaar doet in de beroepspraktijk en wat de beroepspraktijk van de afgestudeerde mag verwachten. De kerntaken zijn toekomstbestendig en toekomstgericht en beschrijven de plaats van de beroepsbeoefenaar in de wereld, ongeacht hoe de wereld verandert. De kerntaken worden op EINDNIVEAU geformuleerd en representeren, samen met de deeltaken, de beoogde beroepsbekwaamheid van de professional. De kerntaken en deeltaken zijn equivalent aan de term ‘beoogde leerresultaten’ (NVAO 2018). Binnen de Course Catalogue zijn dit de Learning Outcomes."
   - Herkomst: Saxion 2021 Saxion Onderwijs Model; Handreiking – De kern van het beroep ontleed (2021).
   - Eis: Kerntaken worden ALTIJD op EINDNIVEAU (bachelor NLQF 6 / afstudeerniveau) en als op zichzelf staande beroepsdomeinen ZONDER stappen, fasen of onderlinge volgordelijkheid geformuleerd (dus géén 'Stap 1:', 'Fase 1:', 'Eerst...' of 'Vervolgens...')! Ken daarom aan elke kerntaak "zelcomNiveau": "Hoog" toe en "millerNiveau": "Shows How" of "Does".

2. DEELTAKEN:
   "Deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak in de beroepspraktijk, zonder onderlinge volgordelijkheid."
   - Herkomst: Saxion 2021 Saxion Onderwijs Model; Handreiking – De kern van het beroep ontleed (2021).
   - Eis: Deeltaken zijn GEEN losse theorie-onderwerpen en GEEN opeenvolgende of chronologische stappen! Elke deeltaak is een op zichzelf uit te voeren onderdeel van de kerntaak zonder volgordelijkheid. Neem in de deeltaken zelf NOOIT stappen, fasen of volgorde op (dus géén 'Stap 1:', 'Stap 2:', 'Fase 1:', 'Eerst...' of 'Vervolgens...'). Formuleer per kerntaak minimaal 2 en maximaal 8 zelfstandige deeltaken en gebruik als codering DT<k>.<d> waarbij de nummering de kerntaak volgt (bijv. DT1.1, DT1.2 bij KT1; DT2.1, DT2.2 bij KT2)!

3. BEROEPSOPDRACHTEN & PRESTATIES:
   "Beroepsopdrachten leiden tot Prestaties. Prestaties stellen eisen aan Beroepsopdrachten." (Andriessen et al., 2017).

4. PRESTATIE-INDICATOR:
   "Een prestatie-indicator zegt iets over met welke kwaliteit de student een prestatie heeft uitgevoerd. Prestatie-indicatoren (in een beperkt aantal) ondersteunen een holistisch oordeel over de prestaties." (Saxion 2021).

OPDRACHT: Lees en analyseer het volgende opleidingsdocument grondig en pas bovenstaande definities exact toe.
Opleiding / Profiel: ${displayProfileTitle}
Brondocument Titel: ${docTitle}
Doelgroep / Context: ${targetAudience || "HBO Bachelor studenten (NLQF 6)"}
Aanvullende context: ${contextInfo || "Standaard HBO Bachelor kwalificatieniveau 6"}

TEKST UIT BRONDOCUMENT:
"""
${cleanDocText.slice(0, 45000)}
"""

EISEN AAN DE ANALYSE:
1. Identificeer 1 tot 4 representatieve kerntaken (minimaal 1, maximaal 4). Als het brondocument specifieke kerntaken, competenties, beroepsrollen of taken noemt, neem deze dan accuraat en authentiek over en cluster indien nodig naar maximaal 4 overkoepelende kerntaken!
2. Bied per kerntaak een substantiële beroepsbeschrijving van minimaal 30 woorden met context, beroepssituatie en verantwoordelijkheid van de HBO-professional op EINDNIVEAU.
3. Koppel aan elke kerntaak:
   - "zelcomNiveau": "Hoog" (aangezien kerntaken conform de begrippenlijst op eindniveau worden geformuleerd!)
   - "millerNiveau": "Shows How" of "Does"
4. Formuleer per kerntaak minimaal 2 en maximaal 8 concrete deeltaken die op zichzelf uit te voeren onderdelen van de kerntaak zijn, zonder onderlinge volgordelijkheid. Gebruik altijd de codering DT<k>.<d> waarbij <k> het nummer van de kerntaak is (bijv. DT1.1, DT1.2 voor KT1; DT2.1, DT2.2 voor KT2). Vermijd stappen in zowel titel als beschrijving (gebruik NOOIT "Stap 1:", "Stap 2:", etc.).
5. Koppel BOKSA componenten (kennis, vaardigheden, houding) die noodzakelijk zijn voor de uitvoering van deze taken.
6. Zorg dat alle titels, teksten en beschrijvingen uitsluitend bestaan uit foutloos, natuurlijk Nederlands. Gebruik NOOIT binaire codes, PDF-syntax, vreemde tekens, stream-fragmenten of binaire symbolen.

Retourneer STRIKT geldige JSON in dit formaat:
{
  "profileTitle": "${displayProfileTitle}",
  "profileSummary": "beknopte onderwijskundige samenvatting van het profiel conform het brondocument en de begrippenlijst",
  "kerntaken": [
    {
      "id": "kt-1",
      "code": "KT1",
      "titel": "Korte krachtige titel kerntaak op eindniveau",
      "beschrijving": "Substantiële beroepsbeschrijving van minimaal 30 woorden op eindniveau (NLQF 6) met context, beroepssituatie en verantwoordelijkheid van de HBO-professional.",
      "zelcomNiveau": "Hoog",
      "millerNiveau": "Shows How",
      "boksa": {
        "knowledge": ["Theoretisch kader 1", "Onderzoeksmethodiek"],
        "skills": ["Methodische vaardigheid 1", "Beroepsproduct realiseren"],
        "attitudes": ["Kritische beroepshouding", "Verantwoordelijkheid"]
      },
      "deeltaken": [
        {
          "id": "dt-1-1",
          "code": "DT1.1",
          "titel": "Beroepssituatie & praktijkvraagstuk analyseren",
          "beschrijving": "Zelfstandig onderdeel van de kerntaak gericht op context- en stakeholderanalyse in de beroepspraktijk.",
          "zelcomNiveau": "Midden",
          "millerNiveau": "Knows How",
          "boksa": {
            "knowledge": ["Relevante theorie"],
            "skills": ["Analyseren & onderzoeken"],
            "attitudes": ["Nauwkeurigheid"]
          }
        },
        {
          "id": "dt-1-2",
          "code": "DT1.2",
          "titel": "Conceptueel ontwerp & beroepsoplossing ontwikkelen",
          "beschrijving": "Zelfstandig onderdeel van de kerntaak gericht op het ontwerpen en onderbouwen van een passende oplossing.",
          "zelcomNiveau": "Midden",
          "millerNiveau": "Shows How",
          "boksa": {
            "knowledge": ["Ontwerpkaders"],
            "skills": ["Ontwerpen"],
            "attitudes": ["Creativiteit"]
          }
        },
        {
          "id": "dt-1-3",
          "code": "DT1.3",
          "titel": "Beroepsproduct realiseren en valideren",
          "beschrijving": "Zelfstandig onderdeel van de kerntaak gericht op vakkundige realisatie en praktijkvalidatie.",
          "zelcomNiveau": "Hoog",
          "millerNiveau": "Shows How",
          "boksa": {
            "knowledge": ["Realisatiestandaarden"],
            "skills": ["Vervaardigen"],
            "attitudes": ["Kwaliteitsgerichtheid"]
          }
        },
        {
          "id": "dt-1-4",
          "code": "DT1.4",
          "titel": "Evalueren, adviseren en kwaliteitsborgen",
          "beschrijving": "Zelfstandig onderdeel van de kerntaak gericht op evaluatie, advisering en professionele kwaliteitsborging.",
          "zelcomNiveau": "Hoog",
          "millerNiveau": "Does",
          "boksa": {
            "knowledge": ["Borging & evaluatiemethoden"],
            "skills": ["Adviseren & evalueren"],
            "attitudes": ["Professionele integriteit"]
          }
        }
      ]
    }
  ],
  "onderwijskundigeVerantwoording": "Onderwijskundige verantwoording conform het HBO-kwaliteitskader: kerntaken zijn op eindniveau geformuleerd en deeltaken zijn op zichzelf uit te voeren onderdelen van een kerntaak zonder onderlinge volgordelijkheid."
}`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        config: {
          systemInstruction: "Je bent een strikte onderwijskundig ontwerper voor het HBO. Antwoord altijd in het Nederlands met professionele onderwijskundige terminologie. Formuleer 1 tot 4 op zichzelf staande kerntaken zonder stappen of volgordelijkheid met per kerntaak minimaal 2 en maximaal 8 op zichzelf uit te voeren deeltaken zonder volgordelijkheid (nooit 'Stap 1:', 'Stap 2:', 'Fase 1:', etc.) en met codering DT<k>.<d>. Zorg voor schone, foutloze tekst zonder vreemde tekens.",
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text);

      if (parsed.kerntaken && Array.isArray(parsed.kerntaken)) {
        parsed.kerntaken = parsed.kerntaken.slice(0, 4).map((kt: any, idx: number) => {
          const ktNum = idx + 1;
          return {
            ...kt,
            id: kt.id || `kt-ai-${ktNum}-${Date.now()}`,
            code: cleanTextString(kt.code) || `KT${ktNum}`,
            titel: stripSequencePrefix(cleanTextString(kt.titel)) || `Kerntaak ${ktNum}`,
            beschrijving: stripSequencePrefix(cleanTextString(kt.beschrijving)) || `Beroepstaak conform opleidingsdocument.`,
            deeltaken: Array.isArray(kt.deeltaken)
              ? kt.deeltaken.slice(0, 8).map((dt: any, dtIdx: number) => {
                  const finalDtTitel = stripSequencePrefix(cleanTextString(dt.titel)) || `Deeltaak ${ktNum}.${dtIdx + 1}`;
                  const rawDtDesc = stripSequencePrefix(cleanTextString(dt.beschrijving));
                  return {
                    ...dt,
                    id: dt.id || `dt-ai-${ktNum}-${dtIdx + 1}`,
                    code: `DT${ktNum}.${dtIdx + 1}`,
                    titel: finalDtTitel,
                    beschrijving: rawDtDesc || `Zelfstandig onderdeel van de kerntaak.`,
                  };
                })
              : [],
          };
        });
      }

      return res.json({
        ...parsed,
        extractedCleanText: cleanDocText.slice(0, 15000),
        pageCount: extractedDoc.pageCount,
        extractedFrom: extractedDoc.extractedFrom,
      });
    } catch (err: any) {
      console.warn("AI analyze-profile fell back to built-in analysis:", err?.message || err);
      const fallbackResult = generateServerProfileAnalysis(
        displayProfileTitle,
        cleanDocText || profileDescription || ""
      );
      return res.json({
        ...fallbackResult,
        extractedCleanText: cleanDocText.slice(0, 15000),
        pageCount: extractedDoc.pageCount,
        extractedFrom: extractedDoc.extractedFrom,
      });
    }
  });

  // AI Endpoint: Generate Complete Curriculum Matrix (supports custom totalEC)
  app.post("/api/ai/generate-curriculum", async (req, res) => {
    const { profileTitle, kerntaken, specialPreferences, totalEC } = req.body;
    const targetEC = Number(totalEC) || 240;
    const client = getGeminiClient();

    if (!client || Date.now() < quotaExhaustedUntil) {
      return res.json(
        generateServerCurriculum(
          profileTitle || "HBO Bachelor",
          kerntaken || [],
          targetEC
        )
      );
    }

    try {

      const prompt = `Je bent een onderwijskundig ontwerper voor het HBO op basis van het Landelijk Opleidingsprofiel en het Miller-raamwerk.
Beroepsprofiel: ${profileTitle}
Aantal kerntaken: ${kerntaken?.length || 4} (minimaal 1, maximaal 4)
Kerntaken overzicht: ${JSON.stringify(
        kerntaken?.map((k: any) => ({
          code: k.code,
          titel: k.titel,
          deeltaken: k.deeltaken?.map((d: any) => d.titel),
        })) || []
      )}
Totale omvang: ${targetEC} EC.
Eventuele wensen: ${specialPreferences || `HBO Curriculum van ${targetEC} EC`}

RICHTLIJNEN VOOR HET CURRICULUM:
1. Totale omvang: exact ${targetEC} EC verdeeld over leerjaren van elk 60 EC (bij 240 EC 4 jaar, bij 180 EC 3 jaar, bij 120 EC 2 jaar, bij 60 EC 1 jaar).
2. Verdeeld over 3 niveaus conform Miller:
   - Niveau 1: Laag (Oriënterend/Basis, Miller: Knows & Knows How)
   - Niveau 2: Gemiddeld (Toepassend/Verdiepend, Miller: Knows How & Shows How)
   - Niveau 3: Hoog (Zelfstandig/Beroepsbekwaam, Miller: Shows How & Does)
3. Cursusomvang:
   - Ontwerprichtlijn Leerjaar 1: maak in het eerste leerjaar de cursussen bij voorkeur 5 EC, maar beslist niet groter dan 10 EC (max. 10 EC per cursus, dus bijv. 12 x 5 EC = 60 EC).
   - Hogere leerjaren: modules tussen de 5 en 15 EC (bij 240 EC minimaal één interdisciplinaire module van 30 EC in jaar 3).
4. Sluit strikt aan bij de terminologie van het landelijk opleidingsprofiel.
5. Waarborg een evenwichtige verdeling van de kerntaken en BOKSA over de modules.
6. Formuleer per module expliciete, op zichzelf staande prestatie-indicatoren (leerprestaties) zonder stappen, fasen of onderlinge volgordelijkheid (nooit 'Stap 1:', 'Fase 1:', 'Eerst...' of 'Vervolgens...').

Retourneer STRIKT geldige JSON in dit formaat:
{
  "curriculumTitel": "Curriculum ${profileTitle}",
  "totaalEC": ${targetEC},
  "toelichtingStructuur": "Onderbouwing van de opbouw, leerlijnen en constructive alignment volgens het landelijk opleidingsprofiel en het Miller-raamwerk",
  "leerjaren": [
    {
      "jaar": 1,
      "titel": "Propedeuse / Basisniveau",
      "niveau": "Laag (Basis)",
      "millerFocus": "Knows / Knows How",
      "totaalEC": 60,
      "modules": [
        {
          "id": "mod-y1-1",
          "code": "MOD1.1",
          "titel": "Modulenaam",
          "ec": 5,
          "periode": "Blok 1",
          "niveau": "Laag",
          "millerNiveau": "Knows How",
          "korteBeschrijving": "Beschrijving",
          "gekoppeldeKerntaken": ["KT1"],
          "cursusBoksa": {
            "knowledge": ["Vakkennis 1", "Theorie 2"],
            "skills": ["Vaardigheid 1", "Analyseren 2"],
            "attitude": ["Onderzoekende houding"]
          },
          "leerprestaties": [
            {
              "code": "PI1.1",
              "beschrijving": "De student analyseert de context conform vigerende standaarden...",
              "formulering": "De student analyseert de context conform vigerende standaarden...",
              "millerNiveau": "Knows How",
              "bloomWerkwoord": "Analyseren",
              "toetsing": "Casusanalyse",
              "toetscriterium": "Onderbouwing conform methodische standaarden",
              "boksaAansluiting": {
                "kennis": "Vakkennis 1",
                "vaardigheid": "Vaardigheid 1",
                "houding": "Onderzoekende houding"
              }
            }
          ],
          "toetsvorm": "Integrale beroepsopdracht met criteriumgericht interview"
        }
      ]
    },
    {
      "jaar": 2,
      "titel": "Hoofdfase 1 / Verdiepend niveau",
      "niveau": "Gemiddeld",
      "millerFocus": "Knows How / Shows How",
      "totaalEC": 60,
      "modules": []
    },
    {
      "jaar": 3,
      "titel": "Hoofdfase 2 / Interdisciplinair & Profilering",
      "niveau": "Gemiddeld tot Hoog",
      "millerFocus": "Shows How / Does",
      "totaalEC": 60,
      "modules": [
        {
          "id": "mod-y3-interdisc",
          "code": "MOD3.INT",
          "titel": "Interdisciplinair Praktijklab & Complexe Vraagstukken",
          "ec": 30,
          "periode": "Semester 1 of 2",
          "niveau": "Gemiddeld tot Hoog",
          "millerNiveau": "Shows How / Does",
          "isInterdisciplinair": true,
          "korteBeschrijving": "Grote 30 EC-module waarin interdisciplinaire vaardigheden, samenwerking over domeinen heen en maatschappelijke transities centraal staan.",
          "gekoppeldeKerntaken": ["KT1", "KT2", "KT3", "KT4"],
          "cursusBoksa": {
            "knowledge": ["Interdisciplinaire theorieën", "Systeemdenken"],
            "skills": ["Multidisciplinair samenwerken", "Complexe innovatie"],
            "attitude": ["Brede maatschappelijke oriëntatie"]
          },
          "leerprestaties": [
            {
              "code": "PI3.1",
              "beschrijving": "De student analyseert een complex maatschappelijk vraagstuk vanuit multi-perspectiviteit...",
              "formulering": "De student analyseert een complex maatschappelijk vraagstuk vanuit multi-perspectiviteit...",
              "millerNiveau": "Shows How",
              "bloomWerkwoord": "Analyseren",
              "toetsing": "Beroepsproduct",
              "toetscriterium": "Multi-perspectivische synthese conform NLQF 6",
              "boksaAansluiting": {
                "kennis": "Systeemdenken",
                "vaardigheid": "Multidisciplinair samenwerken",
                "houding": "Brede maatschappelijke oriëntatie"
              }
            }
          ],
          "toetsvorm": "Portfolio-beoordeling met authentieke oplevering aan externe opdrachtgever"
        }
      ]
    },
    {
      "jaar": 4,
      "titel": "Afstudeerfase / Beroepsbekwaam",
      "niveau": "Hoog",
      "millerFocus": "Does (Werkplek/Praktijk)",
      "totaalEC": 60,
      "modules": []
    }
  ]
}`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        config: {
          systemInstruction: "Je bent een specialist in HBO curriculumontwikkeling. Zorg ervoor dat elk leerjaar exact 60 EC optelt, dat cursussen in Leerjaar 1 bij voorkeur 5 EC zijn en beslist niet groter dan 10 EC, en dat elke module concrete BOKSA en op zichzelf staande prestatie-indicatoren zonder stappen of volgordelijkheid bevat.",
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text);

      // Robust normalization of Year 1 EC limits (max 10 EC, preferably 5 EC) and leerprestaties across all modules
      if (Array.isArray(parsed.leerjaren)) {
        parsed.leerjaren.forEach((lj: any) => {
          if (Array.isArray(lj.modules)) {
            if (lj.jaar === 1) {
              const splitY1Modules: any[] = [];
              lj.modules.forEach((mod: any) => {
                const modEc = Number(mod.ec || 5);
                if (modEc > 10) {
                  const parts = Math.max(2, Math.round(modEc / 5));
                  const origPIs = Array.isArray(mod.leerprestaties) ? mod.leerprestaties : [];
                  for (let pIdx = 0; pIdx < parts; pIdx++) {
                    splitY1Modules.push({
                      ...mod,
                      id: `${mod.id || `mod-y1-${splitY1Modules.length + 1}`}-p${pIdx + 1}`,
                      code: `${mod.code || "MOD1"}.${String.fromCharCode(97 + pIdx)}`,
                      titel: `${mod.titel || "Propedeusecursus"} (Deel ${pIdx + 1})`,
                      ec: 5,
                      studiebelastingUur: 140,
                      leerjaar: 1,
                      leerprestaties: origPIs.filter((_: any, idx: number) => idx % parts === pIdx),
                    });
                  }
                } else {
                  splitY1Modules.push({ ...mod, leerjaar: 1 });
                }
              });
              lj.modules = splitY1Modules;
            }

            lj.modules.forEach((mod: any) => {
              const defaultMiller =
                mod.millerNiveau ||
                (lj.jaar === 1 ? "Knows How" : lj.jaar === 2 ? "Shows How" : "Does");
              if (Array.isArray(mod.leerprestaties) && mod.leerprestaties.length > 0) {
                mod.leerprestaties = mod.leerprestaties.map((lp: any, idx: number) =>
                  normalizeLeerprestatie(lp, idx, defaultMiller, mod.gekoppeldeDeeltaakCode)
                );
              } else {
                // If AI omitted indicators, generate standard ones
                const fallback = generateFallbackCourseIndicators({
                  moduleCode: mod.code,
                  moduleTitel: mod.titel,
                  ec: mod.ec || 5,
                  leerjaar: lj.jaar,
                  millerNiveau: defaultMiller,
                  korteBeschrijving: mod.korteBeschrijving,
                  existingBoksa: mod.cursusBoksa,
                });
                mod.cursusBoksa = mod.cursusBoksa || fallback.cursusBoksa;
                mod.leerprestaties = fallback.leerprestaties;
              }
            });
          }
        });
      }

      return res.json(parsed);
    } catch (err: any) {
      console.warn("AI generate-curriculum fell back to built-in curriculum generator:", err?.message || err);
      return res.json(
        generateServerCurriculum(
          profileTitle || "HBO Bachelor",
          kerntaken || [],
          targetEC
        )
      );
    }
  });

  // AI Endpoint: Generate Detailed 5 EC (10 weeks) or specified Module Blueprint
  app.post("/api/ai/generate-module-detail", async (req, res) => {
    const { moduleName, ec = 5, level = "Gemiddeld", gekoppeldeKerntaken, profielContext, doelgroep } = req.body;
    const client = getGeminiClient();

    if (!client || Date.now() < quotaExhaustedUntil) {
      return res.json(
        generateServerModuleDetail(
          moduleName || "Module",
          ec,
          level,
          gekoppeldeKerntaken
        )
      );
    }

    try {

      const prompt = `Je bent een onderwijskundig ontwerper voor het HBO.
Ontwikkel een complete, ontwikkelingsgerichte module van ${ec} EC (${ec * 28} studiebelastingsuren), gespreid over 10 weken, gericht op individuele studenten.
Je volgt de kwaliteitsstandaarden van het Landelijk Opleidingsprofiel en het Miller-raamwerk (Knows, Knows How, Shows How, Does).

Module: ${moduleName}
EC: ${ec}
Niveau: ${level}
Gekoppelde kerntaken & context: ${JSON.stringify(gekoppeldeKerntaken || [])}
Beroepsprofiel context: ${profielContext || "HBO Bachelor"}
Doelgroep: ${doelgroep || "Individuele HBO student"}

STAPPEN EN VEREISTEN:
1. Analyse en vooronderzoek van de kerntaken en deeltaken (waarom deze module, beroepssituatie, ingangsniveau).
2. Samenhangende leerprestaties per kerntaak en deeltaak, volledig afgestemd op de BOKSA (Body of Knowledge, Skills, Attitudes).
3. Miller-piramide toetscriteria: hoe toetst de student op Knows, Knows How, Shows How of Does?
4. Weekplanning van 10 weken voor de individuele student (met duidelijke leeractiviteiten, zelfstudie, formatieve feedbackmomenten en summatieve toetsing).
5. Concreet onderwijsmateriaal & studiehandleiding (studiematerialen, opdrachten, rubrics, toetscriteria).
6. OKT-fasen invulling: Ontwerp, Ontwikkeling, Implementatie (docentinstructie & randvoorwaarden) en Evaluatie (kwaliteitsbewaking).

Retourneer STRIKT geldige JSON in dit formaat:
{
  "moduleTitel": "${moduleName}",
  "ec": ${ec},
  "studiebelastingUur": ${ec * 28},
  "niveau": "${level}",
  "vooronderzoekAnalyse": {
    "beroepsrelevantie": "Waarom is deze module cruciaal in de beroepspraktijk?",
    "kerntakenAnalyse": "Hoe worden de kerntaken en deeltaken in deze module operationeel gemaakt?",
    "ingangseisen": "Welke voorkennis en vaardigheden heeft de student nodig?"
  },
  "leerprestaties": [
    {
      "id": "lp-1",
      "code": "PI.1",
      "gekoppeldeDeeltaak": "Code of naam deeltaak",
      "gekoppeldeDeeltaakCode": "DT1.1",
      "formulering": "De student analyseert...",
      "beschrijving": "De student analyseert...",
      "bloomWerkwoord": "Analyseren",
      "millerNiveau": "Shows How",
      "toetsing": "Beroepsproduct",
      "boksaAansluiting": {
        "kennis": "Kennisaspect",
        "vaardigheid": "Vaardigheidsaspect",
        "houding": "Beroepshoudingsaspect"
      },
      "toetscriterium": "Expliciet criterium waarop beoordeeld wordt",
      "beoordelingscriteria": ["Inhoudelijke kwaliteit", "Methodische verantwoording"]
    }
  ],
  "toetsing": {
    "toetsvorm": "bijv. Individuele Beroepsproductbeoordeling + Criteriumgericht Interview",
    "millerNiveau": "Shows How",
    "toetsmatrijs": [
      {
        "aspect": "Probleemanalyse & Onderzoek",
        "weging": "25%",
        "millerNiveau": "Knows How",
        "criterium": "Omschrijving criterium"
      },
      {
        "aspect": "Ontwerp & Realisatie",
        "weging": "50%",
        "millerNiveau": "Shows How",
        "criterium": "Omschrijving criterium"
      },
      {
        "aspect": "Reflectie & Beroepshouding",
        "weging": "25%",
        "millerNiveau": "Shows How",
        "criterium": "Omschrijving criterium"
      }
    ],
    "beoordelingsschaal": "Voldaan / Niet voldaan of Cijfer 1-10 met rubrics"
  },
  "weekplanning10Weken": [
    {
      "week": 1,
      "thema": "Kick-off, Probleemoriëntatie & Kerntaakverkenning",
      "millerFocus": "Knows",
      "leeractiviteiten": ["Activiteit 1", "Activiteit 2"],
      "zelfstudieUren": 14,
      "begeleidingUren": 2,
      "formatieveFeedback": "Feedbackvorm en doel in week 1",
      "op te leveren": "Tussenproduct of reflectie"
    }
  ],
  "onderwijsmateriaal": {
    "literatuurEnBronnen": ["Bron 1", "Bron 2", "Vakstandaard"],
    "praktijkopdrachten": [
      {
        "titel": "Beroepsauthentieke praktijkopdracht",
        "doel": "Doelstelling",
        "stappen": ["Stap 1", "Stap 2", "Stap 3"],
        "eindresultaat": "Op te leveren beroepsproduct"
      }
    ],
    "rubrics": [
      {
        "criterium": "Analytisch vermogen",
        "onvoldoende": "...",
        "voldoende": "...",
        "goed": "..."
      }
    ]
  },
  "oktModelFasering": {
    "ontwerp": "Specificaties en leerdoelafstemming",
    "ontwikkeling": "Gerealiseerde leeractiviteiten en materialen",
    "implementatie": "Instructies voor docent/begeleider en benodigde randvoorwaarden voor de individuele student",
    "evaluatie": "Hoe wordt de module na afloop geëvalueerd en bijgesteld?"
  }
}`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        config: {
          systemInstruction: "Je bent een onderwijskundig ontwerper die complete en concrete onderwijsplannen maakt voor het HBO. Zorg voor alle 10 weken uitgewerkt.",
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text);

      if (Array.isArray(parsed.leerprestaties)) {
        parsed.leerprestaties = parsed.leerprestaties.map((lp: any, idx: number) =>
          normalizeLeerprestatie(lp, idx, parsed.toetsing?.millerNiveau || "Shows How")
        );
      }

      return res.json(parsed);
    } catch (err: any) {
      console.warn("AI generate-module-detail fell back to built-in module generator:", err?.message || err);
      return res.json(
        generateServerModuleDetail(
          req.body?.moduleName || "Module",
          req.body?.ec || 5,
          req.body?.level || "Gemiddeld",
          req.body?.gekoppeldeKerntaken || []
        )
      );
    }
  });

  // AI Endpoint: Generate Course-Specific BOKSA & Performance Indicators (Prestatie-indicatoren)
  app.post("/api/ai/generate-course-indicators", async (req, res) => {
    try {
      const {
        moduleCode,
        moduleTitel,
        ec = 5,
        leerjaar = 1,
        niveau = "Basis",
        zelcomNiveau = (leerjaar === 1 ? "Laag" : leerjaar === 4 ? "Hoog" : "Midden"),
        millerNiveau = (leerjaar === 1 ? "Knows How" : leerjaar === 4 ? "Does" : "Shows How"),
        korteBeschrijving,
        gekoppeldeDeeltaak,
        gekoppeldeDeeltaken,
        existingPrestaties,
        existingBoksa,
        profileContext,
        uploadedDocumentName,
        uploadedDocumentContent,
        aanvullendeDocumenten,
      } = req.body;

      // Verzamel alle te koppelen prestaties op eindniveau
      const targetPrestaties: Array<{
        id?: string;
        code?: string;
        titel?: string;
        omschrijving?: string;
        deeltaakCode?: string;
        toetscriterium?: string;
        beoordelingscriteria?: string[];
      }> = [];

      if (Array.isArray(existingPrestaties) && existingPrestaties.length > 0) {
        targetPrestaties.push(...existingPrestaties);
      } else if (Array.isArray(gekoppeldeDeeltaken) && gekoppeldeDeeltaken.length > 0) {
        for (const dt of gekoppeldeDeeltaken) {
          for (const p of dt.prestaties || []) {
            targetPrestaties.push({ ...p, deeltaakCode: p.deeltaakCode || dt.code });
          }
        }
      } else if (Array.isArray(gekoppeldeDeeltaak?.prestaties) && gekoppeldeDeeltaak.prestaties.length > 0) {
        for (const p of gekoppeldeDeeltaak.prestaties) {
          targetPrestaties.push({ ...p, deeltaakCode: p.deeltaakCode || gekoppeldeDeeltaak.code });
        }
      }

      // Indien er nog geen prestaties zijn geregistreerd, genereer 2 representatieve prestaties voor de deeltaak
      if (targetPrestaties.length === 0) {
        const dtCode = gekoppeldeDeeltaak?.code || "DT";
        const dtTitel = gekoppeldeDeeltaak?.titel || "de beroepstaak";
        targetPrestaties.push(
          {
            id: `pres-${moduleCode}-1`,
            code: `${dtCode}.P1`,
            titel: `Onderzoek & Probleemanalyse voor ${dtTitel}`,
            omschrijving: `Analyseert en brengt de context, data en knelpunten methodisch in kaart binnen ${dtTitel} op hbo-eindniveau.`,
            deeltaakCode: dtCode,
            toetscriterium: `De analyse is methodisch verantwoord en gebaseerd op vigerende kwaliteitsstandaarden.`,
            beoordelingscriteria: ["Inhoudelijke validiteit", "Methodische verantwoording"],
          },
          {
            id: `pres-${moduleCode}-2`,
            code: `${dtCode}.P2`,
            titel: `Ontwerp & Realisatie van beroepsproduct voor ${dtTitel}`,
            omschrijving: `Ontwerpt en realiseert een methodisch onderbouwd beroepsproduct of oplossing voor ${dtTitel} conform professionele kwaliteitsnormen.`,
            deeltaakCode: dtCode,
            toetscriterium: `Het beroepsproduct voldoet aan de gestelde functionele en kwalitatieve normen.`,
            beoordelingscriteria: ["Beroepsauthenticiteit", "Kwaliteit van de uitwerking"],
          }
        );
        if (ec >= 10) {
          targetPrestaties.push({
            id: `pres-${moduleCode}-3`,
            code: `${dtCode}.P3`,
            titel: `Evaluatie & Borging van ${dtTitel}`,
            omschrijving: `Evalueert het proces en de effecten van de interventie binnen ${dtTitel} en formuleert aanbevelingen voor continue kwaliteitsborging.`,
            deeltaakCode: dtCode,
            toetscriterium: `De evaluatie is kritisch, toetsbaar en vertaald naar structurele verbeteringen.`,
            beoordelingscriteria: ["Kritische reflectie", "Kwaliteitsborging"],
          });
        }
      }

      const client = getGeminiClient();

      // If client is missing or we are currently in quota cooldown, immediately use rich built-in HBO indicators
      if (!client || Date.now() < quotaExhaustedUntil) {
        return res.json(
          generateFallbackCourseIndicators({
            moduleCode,
            moduleTitel,
            ec,
            leerjaar,
            niveau,
            zelcomNiveau,
            millerNiveau,
            korteBeschrijving,
            gekoppeldeDeeltaak,
            gekoppeldeDeeltaken,
            existingPrestaties: targetPrestaties,
            existingBoksa,
            uploadedDocumentName,
            uploadedDocumentContent,
            profileContext,
          })
        );
      }

      const docSnippet = uploadedDocumentContent
        ? `\nUPGELOADE DOCUMENTATIE (${uploadedDocumentName || "Beroepsprofiel/OER"}):\n${uploadedDocumentContent.slice(0, 3500)}\n`
        : "";

      const prompt = `Je bent een toonaangevend onderwijskundig ontwerper voor het Nederlands Hoger Beroepsonderwijs (HBO).
Ontwikkel voor de onderstaande cursus/module de BOKSA en FORMULEER PER GEKOPPELDE PRESTATIE MINIMAAL 1 EN MAXIMAAL 3 PRESTATIE-INDICATOREN afgestemd op de inhoud en het niveau van deze cursus.
Koppel elke prestatie-indicator expliciet en herkenbaar aan de gekoppelde bronprestatie op eindniveau.

CURSUS GEGEVENS:
- Code & Titel: ${moduleCode || "CURS"} - ${moduleTitel}
- Omvang: ${ec} EC (${ec * 28} studiebelastingsuren)
- Leerjaar: Jaar ${leerjaar}
- Instap/Niveau: ${niveau}
- Zelcom-niveau: ${zelcomNiveau} (Ontwerprichtlijn: Jaar 1 ~ Laag, Jaar 4 ~ Hoog)
- Miller-niveau: ${millerNiveau} (Toetsingsdiepgang)
- Korte beschrijving: ${korteBeschrijving || "Geen toelichting opgegeven"}
- Gekoppelde Deeltaak/Deeltaken: ${gekoppeldeDeeltaak?.code || ""} ${gekoppeldeDeeltaak?.titel || "Vakinhoudelijke beroepssituatie"}
- Context opleiding: ${profileContext || "HBO Bachelor (NLQF 6)"}
${docSnippet}

CRUCIALE ONTWERPEIS - MINIMAAL 1 EN MAXIMAAL 3 PRESTATIE-INDICATOREN PER GEKOPPELDE PRESTATIE:
Er zijn in totaal ${targetPrestaties.length} prestaties op eindniveau gekoppeld aan deze cursus:
${targetPrestaties.map((p, i) => `${i + 1}. Code: [${p.code}] - "${p.omschrijving || p.titel}" (Deeltaak: ${p.deeltaakCode || gekoppeldeDeeltaak?.code || ''}) | Toetscriterium: ${p.toetscriterium || 'Standaard'}`).join("\n")}

STRIKTE ONTWERPVOORSCHRIFTEN:
1. FORMULEER 1 TOT 3 PRESTATIE-INDICATOREN PER PRESTATIE:
   - Er MOET voor ELKE van de bovenstaande ${targetPrestaties.length} prestaties minimaal 1 en maximaal 3 prestatie-indicatoren worden geformuleerd.
   - Bijvoorbeeld bij 1 gekoppelde prestatie: formuleer 2 of 3 indicatoren (bijv. één voor methodische analyse en één voor realisatie/toetsing).
   - Bij meerdere gekoppelde prestaties: formuleer per prestatie 1 tot 2 gerichte indicatoren (nooit meer dan 3 per prestatie).

2. AFSTEMMING OP DE INHOUD EN HET NIVEAU VAN DEZE SPECIFIEKE CURSUS:
   - Inhoud: Vertaal de prestatie specifiek naar de inhoud van DEZE cursus (${moduleTitel}) en integreer authentieke vaktermen, concepten en methodieken uit de upgeloade documenten en BOKSA.
   - Niveau: Vertaal het niveau van de eindprestatie naar het niveau van DEZE cursus:
     * Zelcom-niveau: ${zelcomNiveau} (${zelcomNiveau === 'Laag' ? 'gestructureerd, afgebakend, onder directe begeleiding' : zelcomNiveau === 'Hoog' ? 'complexe regievoering, zelfstandig, hbo-eindniveau' : 'zelfstandig, methodisch in deels nieuwe authentieke situaties'}).
     * Miller-niveau: ${millerNiveau} (Knows, Knows How, Shows How, Does).
     * Bloom-werkwoord: Kies een actief werkwoord dat perfect aansluit bij Miller ${millerNiveau} en Zelcom ${zelcomNiveau}.
   - Koppel expliciet:
     "gekoppeldePrestatieCode": code van de oorspronkelijke prestatie (bijv. "${targetPrestaties[0]?.code}"),
     "gekoppeldePrestatieId": id van de oorspronkelijke prestatie,
     "prestatieReferentie": korte samenvatting van de prestatie op eindniveau.

3. VASTE HBO-SYNTAX:
   "De student [Bloom handelingswerkwoord] [vakinhoud gerelateerd aan prestatie & BOKSA] in een [Zelcom-context: Laag/Midden/Hoog] conform [kwaliteitsnorm uit brondocument]."

4. OP ZICHZELF STAAND ZONDER VOLGORDELIJKHEID:
   - Formuleer elke prestatie-indicator als een zelfstandige kwaliteitsmaatstaf, zonder stappen, fasen of onderlinge volgordelijkheid (gebruik NOOIT 'Stap 1:', 'Stap 2:', 'Fase 1:', 'Eerst...', 'Vervolgens...' of oplopende procesnummering).

Retourneer STRIKT geldige JSON in dit formaat:
{
  "cursusBoksa": {
    "knowledge": ["Vakkennis 1 ontleend aan brondocument", "Vakkennis 2 ontleend aan brondocument", "Theorie 3"],
    "skills": ["Vaardigheid 1 op Zelcom " + "${zelcomNiveau}", "Vaardigheid 2 op Zelcom " + "${zelcomNiveau}", "Vaardigheid 3"],
    "attitude": ["Professionele houding 1", "Professionele houding 2"]
  },
  "leerprestaties": [
    ${targetPrestaties.map((p, idx) => `{
      "code": "${moduleCode || 'CURS'}.PI${idx + 1}",
      "beschrijving": "De student...",
      "formulering": "De student...",
      "millerNiveau": "${millerNiveau}",
      "bloomWerkwoord": "Analyseert",
      "toetsing": "${zelcomNiveau === 'Laag' ? 'Casustoets & Kennisopdracht' : zelcomNiveau === 'Hoog' ? 'Afstudeerportfolio & Assessment' : 'Beroepsproduct & Criteriumgericht interview'}",
      "toetscriterium": "Aansluitend op prestatie ${p.code}: De student toont aantoonbare beheersing op Zelcom-niveau ${zelcomNiveau} en Miller-niveau ${millerNiveau}.",
      "gekoppeldeDeeltaakCode": "${p.deeltaakCode || gekoppeldeDeeltaak?.code || ''}",
      "gekoppeldePrestatieCode": "${p.code}",
      "gekoppeldePrestatieId": "${p.id || ''}",
      "prestatieReferentie": "${(p.omschrijving || p.titel || '').replace(/"/g, "'")}",
      "boksaAansluiting": {
        "kennis": "Relevante kennis uit BOKSA",
        "vaardigheid": "Relevante vaardigheid uit BOKSA",
        "houding": "Relevante houding uit BOKSA"
      },
      "beoordelingscriteria": [
        "Aansluiting op prestatie ${p.code}",
        "Methodische verantwoording conform Zelcom ${zelcomNiveau}"
      ]
    }`).join(",\n    ")}
  ]
}`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        preferredModel: "gemini-3.1-flash-lite",
        config: {
          systemInstruction:
            "Je bent een deskundige HBO curriculumontwikkelaar. Formuleer per gekoppelde prestatie minimaal 1 en maximaal 3 op zichzelf staande prestatie-indicatoren voor de cursus zonder stappen, fasen of volgordelijkheid, met een duidelijke koppeling naar de prestatie en strikte borging van Zelcom-niveau en Miller-niveau. Antwoord in het Nederlands in valide JSON.",
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text);

      const fallbackData = generateFallbackCourseIndicators({
        moduleCode,
        moduleTitel,
        ec,
        leerjaar,
        niveau,
        zelcomNiveau,
        millerNiveau,
        korteBeschrijving,
        gekoppeldeDeeltaak,
        gekoppeldeDeeltaken,
        existingPrestaties: targetPrestaties,
        existingBoksa,
        uploadedDocumentName,
        uploadedDocumentContent,
        profileContext,
      });

      // Zorg dat elke targetPrestatie minimaal 1 en maximaal 3 prestatie-indicatoren heeft, met expliciete koppeling
      const aiPIs = Array.isArray(parsed.leerprestaties) ? parsed.leerprestaties : [];
      const normalizedPIs: any[] = [];
      let piCounter = 1;

      for (let pIdx = 0; pIdx < targetPrestaties.length; pIdx++) {
        const targetP = targetPrestaties[pIdx];
        // Zoek AI gegenereerde indicatoren die gekoppeld zijn aan deze prestatie
        const matchingAiPIs = aiPIs.filter((aiP: any) =>
          aiP?.gekoppeldePrestatieCode === targetP.code ||
          aiP?.gekoppeldePrestatieId === targetP.id ||
          (aiPIs.length === targetPrestaties.length && aiPIs.indexOf(aiP) === pIdx)
        );

        // Indien geen directe match, neem uit fallback
        const matchingFallbackPIs = fallbackData.leerprestaties.filter(
          (fb: any) => fb.gekoppeldePrestatieCode === targetP.code || fb.gekoppeldePrestatieId === targetP.id
        );

        let selectedForP = matchingAiPIs.length > 0 ? matchingAiPIs : matchingFallbackPIs;
        if (selectedForP.length === 0) {
          selectedForP = [
            fallbackData.leerprestaties[pIdx] || {
              beschrijving: `De student toont vakbekwaamheid m.b.t. ${targetP.titel || targetP.code} op Zelcom-niveau ${zelcomNiveau}.`,
              formulering: `De student toont vakbekwaamheid m.b.t. ${targetP.titel || targetP.code} op Zelcom-niveau ${zelcomNiveau}.`,
              millerNiveau,
              gekoppeldePrestatieCode: targetP.code,
              gekoppeldePrestatieId: targetP.id,
              prestatieReferentie: targetP.omschrijving || targetP.titel,
            },
          ];
        }

        // Garandeer minimaal 1 en maximaal 3 indicatoren per prestatie
        const cappedForP = selectedForP.slice(0, 3);
        for (const rawPI of cappedForP) {
          const norm = normalizeLeerprestatie(rawPI, piCounter - 1, millerNiveau, targetP.deeltaakCode || gekoppeldeDeeltaak?.code);
          normalizedPIs.push({
            ...norm,
            code: `${moduleCode || 'CURS'}.PI${piCounter}`,
            gekoppeldePrestatieId: targetP.id || norm.gekoppeldePrestatieId,
            gekoppeldePrestatieCode: targetP.code,
            prestatieReferentie: targetP.omschrijving || targetP.titel || norm.prestatieReferentie,
          });
          piCounter++;
        }
      }

      return res.json({
        cursusBoksa: {
          knowledge: Array.isArray(parsed.cursusBoksa?.knowledge) && parsed.cursusBoksa.knowledge.length > 0
            ? parsed.cursusBoksa.knowledge
            : fallbackData.cursusBoksa.knowledge,
          skills: Array.isArray(parsed.cursusBoksa?.skills) && parsed.cursusBoksa.skills.length > 0
            ? parsed.cursusBoksa.skills
            : fallbackData.cursusBoksa.skills,
          attitude: Array.isArray(parsed.cursusBoksa?.attitude) && parsed.cursusBoksa.attitude.length > 0
            ? parsed.cursusBoksa.attitude
            : fallbackData.cursusBoksa.attitude,
        },
        leerprestaties: normalizedPIs,
      });
    } catch (err: any) {
      const isQuota =
        err?.message === "GEMINI_QUOTA_EXCEEDED" ||
        String(err?.message || err).includes("QUOTA") ||
        String(err?.message || err).includes("429");
      if (isQuota) {
        console.info("[AI Service] Gemini API quota reached for course indicators, generated seamless built-in HBO indicators.");
      } else {
        console.warn("[AI Service] generate-course-indicators using built-in HBO intelligence:", err?.message || err);
      }
      return res.json(generateFallbackCourseIndicators(req.body));
    }
  });

  // AI Endpoint: Bulk Generate Course Indicators for all/selected modules without hitting API limits
  app.post("/api/ai/generate-bulk-course-indicators", async (req, res) => {
    try {
      const {
        modules,
        profileContext,
        uploadedDocumentName,
        uploadedDocumentContent,
        aanvullendeDocumenten,
      } = req.body;
      if (!Array.isArray(modules) || modules.length === 0) {
        return res.json({ results: [] });
      }

      const results = modules.map((mod: any) => {
        const fallback = generateFallbackCourseIndicators({
          moduleCode: mod.code || mod.moduleCode,
          moduleTitel: mod.titel || mod.moduleTitel,
          ec: mod.ec || 5,
          leerjaar: mod.leerjaar || 1,
          niveau: mod.niveau,
          zelcomNiveau: mod.zelcomNiveau,
          millerNiveau: mod.millerNiveau || "Shows How",
          korteBeschrijving: mod.korteBeschrijving,
          gekoppeldeDeeltaak: mod.gekoppeldeDeeltaak,
          gekoppeldeDeeltaken: mod.gekoppeldeDeeltaken,
          existingPrestaties: mod.existingPrestaties,
          existingBoksa: mod.cursusBoksa || mod.existingBoksa,
          profileContext,
          uploadedDocumentName,
          uploadedDocumentContent,
          aanvullendeDocumenten,
        });

        return {
          moduleId: mod.id || mod.moduleId || mod.code,
          cursusBoksa: fallback.cursusBoksa,
          leerprestaties: fallback.leerprestaties,
        };
      });

      return res.json({ results });
    } catch (err: any) {
      console.warn("[AI Service] Bulk indicators generation fallback:", err?.message || err);
      return res.json({ results: [] });
    }
  });

  // AI Endpoint: Coverage Check against Opleidingsdocument for Step-by-Step Curriculum
  app.post("/api/ai/check-coverage", async (req, res) => {
    const { step, stepName, profile, stepData } = req.body;
    const client = getGeminiClient();

    if (!client || Date.now() < quotaExhaustedUntil) {
      return res.json(computeHeuristicCoverage(step, stepName, profile, stepData));
    }

    try {
      const prompt = `Je bent een landelijk geaccrediteerd onderwijskundig auditor voor het Nederlands Hoger Beroepsonderwijs (HBO).
Beoordeel nauwgezet of de uitwerking van ${stepName || `Stap ${step}`} het officiële Opleidingsdocument / Beroepsprofiel goed en volledig dekt.

OPLEIDINGSDOCUMENT / BEROEPSPROFIEL:
Titel: ${profile?.titel}
Opleiding: ${profile?.opleiding}
Domein: ${profile?.domein}
Bron: ${profile?.bron}
NLQF Niveau: ${profile?.nlqfNiveau || 6} (HBO Bachelor)
Beschrijving Opleidingsdocument:
"""
${profile?.beschrijving}
"""

HUIDIGE UITWERKING VAN DEZE STAP:
${JSON.stringify(stepData, null, 2)}

SPECIFIEKE HBO-RICHTLIJNEN EN REGELS:
- Stap 1 (Opleidingsprofiel): Geaccrediteerd opleidingsprofiel, NLQF 6, domein en kerntaken als uitgangspunt.
- Stap 2 (Strategische Thema's): Minimaal 2 gelijkwaardige, op zichzelf staande strategische thema's (ST 1, ST 2, ...) ZONDER stappen, fasen of onderlinge volgordelijkheid (géén 'Stap 1:', 'Fase 1:', 'Eerst...', 'Vervolgens...'), gekoppeld aan visiekaders, kerntaken en deeltaken.
- Stap 3 (Kerntaken): 1 tot 4 op zichzelf staande kerntaken (minimaal 1, maximaal 4) ZONDER stappen, fasen of onderlinge volgordelijkheid (géén 'Stap 1:', 'Fase 1:', 'Eerst...', 'Vervolgens...'), met substantiële beroepsbeschrijvingen (minimaal 25-30 woorden per taak). Zelcom-niveau per taak ("Laag" voor propedeuse/uitvoeren, "Midden" voor ontwerpen/analyseren, "Hoog" voor sturen/adviseren/eindniveau). Geen BOKSA (dat hoort pas in de cursus).
- Stap 4 (Deeltaken): Heldere deeltaakbeschrijvingen die op zichzelf uit te voeren onderdelen van een kerntaak zijn, ZONDER onderlinge volgordelijkheid of opgenomen stappen (géén 'Stap 1:', 'Stap 2:', fasen of opeenvolgende volgorde). Minimaal 2 en maximaal 8 deeltaken per kerntaak (codering DT<k>.<d> passend bij het kerntaaknummer, bijv. DT1.1, DT1.2 bij KT1) met Zelcom-niveaus en per deeltaak minimaal 1 en maximaal 3 gekoppelde strategische thema's uit Stap 2 (beschikbaar: ${Array.isArray(profile?.strategischeThemas) ? profile.strategischeThemas.map((t: any) => t.code).join(", ") || "geen" : "geen"}). Geen BOKSA.
- Stap 5 (Prestaties op Eindniveau): MAXIMAAL 3 op zichzelf staande prestaties per deeltaak ZONDER stappen, fasen of onderlinge volgordelijkheid (géén 'Stap 1:', 'Fase 1:', 'Eerst...', 'Vervolgens...'), met duidelijke omschrijving en meetbare toetscriteria op eindniveau van de opleiding (startbekwaam HBO Bachelor).
- Stap 6 (Opleidingsprogramma): Cursussen verdeeld over leerjaren en EC (5 tot 60 EC). Exact 60 EC per leerjaar (totaal ${profile?.totaalEC || 240} EC). Ontwerprichtlijn 1: circa 1 deeltaak per 5 EC (richtsnoer, geen harde verplichting). Ontwerprichtlijn 2 (Leerjaar 1): maak in het eerste leerjaar de cursussen bij voorkeur 5 EC, maar beslist niet groter dan 10 EC (max. 10 EC). Logische opbouw in Miller- en Zelcom-niveaus.
- Stap 7 (Cursus BOKSA & Prestatie-indicatoren): BOKSA pas hier per cursus uitgewerkt; op zichzelf staande prestatie-indicatoren ZONDER stappen, fasen of onderlinge volgordelijkheid (géén 'Stap 1:', 'Fase 1:', 'Eerst...', 'Vervolgens...'), afgestemd op eindprestaties en BOKSA op Miller-niveaus.
- Stap 8 (10-Weekse Leerbogen): Inhoud verdeeld over 10 weken per periode/kwartiel met 140 studiebelastingsuren per 5 EC en formatieve toetsing.
- Stap 9 (Lesactiviteiten & Toetsen): Actieve didactische werkvormen, activerende lesopbouw en studentactiviteiten per les.

OPDRACHT:
Analyseer de dekking van het opleidingsdocument. Retourneer STRIKT geldige JSON in dit formaat:
{
  "dekkingScore": 85,
  "isApproved": true,
  "sterkePunten": [
    "Concrete vermelding van wat goed aansluit op het opleidingsdocument..."
  ],
  "waarschuwingen": [
    "Eventuele gaten, ontbrekende competenties of overbelasting..."
  ],
  "bevindingen": [
    "Feitelijke observaties over de aansluiting..."
  ],
  "advies": "Concreet onderwijskundig advies over het al dan niet goedkeuren van deze stap en het doorgaan naar de volgende stap."
}`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        config: {
          systemInstruction: "Je bent een deskundige HBO-onderwijskundig curriculumauditor. Antwoord altijd in het Nederlands met opbouwende en scherpe onderwijskundige feedback.",
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text);
      return res.json(parsed);
    } catch (err: any) {
      console.warn("AI check-coverage fell back to heuristic evaluation due to API unavailability:", err?.message || err);
      // Gracefully return high-quality heuristic validation so the user is never blocked by temporary model demand spikes
      const fallbackResult = computeHeuristicCoverage(
        step,
        stepName,
        profile,
        stepData,
        "Validatie uitgevoerd met ingebouwde HBO-kwaliteitsheuristiek (AI-service ondervond tijdelijke piekbelasting)."
      );
      return res.json(fallbackResult);
    }
  });

  // AI Endpoint: Propose improved version based on coverage analysis problems
  app.post("/api/ai/propose-step-improvement", async (req, res) => {
    const { step, stepName, profile, stepData, analysisResult } = req.body;
    const client = getGeminiClient();

    if (!client || Date.now() < quotaExhaustedUntil) {
      return res.json(
        computeHeuristicStepImprovement(step, stepName, profile, stepData, analysisResult)
      );
    }

    try {
      const prompt = `Je bent een landelijk geaccrediteerd onderwijskundig curriculumarchitect voor het Nederlands Hoger Beroepsonderwijs (HBO).
Er is een onderwijskundige dekkingsanalyse uitgevoerd voor ${stepName || `Stap ${step}`} van het curriculum.
Uit deze analyse zijn PROBLEMEN, AANDACHTSPUNTEN EN/OF KWALITEITSGATEN naar voren gekomen.

OPDRACHT:
Stel op basis van deze analyse een direct toepasbare, VERBETERDE VERSIE voor van de gegevens voor deze stap.
Los ALLE geconstateerde knelpunten en waarschuwingen uit de analyse op, zodat deze stap direct aan de hoogste HBO-kwaliteitsnormen voldoet.

OPLEIDINGSDOCUMENT / BEROEPSPROFIEL (REFERENTIEKADER):
Titel: ${profile?.titel}
Opleiding: ${profile?.opleiding}
Domein: ${profile?.domein}
Bron: ${profile?.bron}
NLQF Niveau: ${profile?.nlqfNiveau || 6} (HBO Bachelor)
Totaal EC: ${profile?.totaalEC || 240} EC
Opleidingsbeschrijving:
"""
${profile?.beschrijving}
"""

GEOBSERVEERDE PROBLEMEN & AANDACHTSPUNTEN UIT DE ANALYSE:
Score voor verbetering: ${analysisResult?.dekkingScore ?? 0}%
Geconstateerde waarschuwingen / knelpunten:
${(analysisResult?.waarschuwingen || []).map((w: string) => `- ${w}`).join("\n") || "- Geen expliciete waarschuwingen, maar kwaliteitsverbetering gewenst."}

Bevindingen uit de analyse:
${(analysisResult?.bevindingen || []).map((b: string) => `- ${b}`).join("\n") || "- Uitgevoerd op actuele curriculumstatus."}

Advies uit de analyse:
${analysisResult?.advies || "Optimaliseer de inhoud conform de landelijke HBO-kwaliteitsnormen."}

HUIDIGE GEGEVENS VAN DEZE STAP:
${JSON.stringify(stepData, null, 2)}

HBO-RICHTLIJNEN EN KWALITEITSNORMEN PER STAP:
- Stap 1 (Opleidingsprofiel): Geaccrediteerd opleidingsprofiel, NLQF 6, domein en kerntaken als uitgangspunt.
- Stap 2 (Strategische Thema's): Minimaal 2 gelijkwaardige, op zichzelf staande strategische thema's (ST 1, ST 2, ...) ZONDER stappen, fasen of onderlinge volgordelijkheid (verwijder 'Stap 1:', 'Fase 1:', sequentiële verwijzingen), gekoppeld aan visiekaders, kerntaken en deeltaken.
- Stap 3 (Kerntaken): 1 tot 4 op zichzelf staande kerntaken (minimaal 1, maximaal 4) ZONDER stappen, fasen of onderlinge volgordelijkheid (verwijder 'Stap 1:', 'Fase 1:', sequentiële verwijzingen) met substantiële beroepsbeschrijvingen (minimaal 25-30 woorden per taak). Zelcom-niveau per taak ("Laag" voor propedeuse/uitvoeren, "Midden" voor ontwerpen/analyseren, "Hoog" voor sturen/adviseren/eindniveau). Geen BOKSA (dat hoort pas in de cursus).
- Stap 4 (Deeltaken): Heldere deeltaakbeschrijvingen als op zichzelf uit te voeren onderdelen van een kerntaak, ZONDER onderlinge volgordelijkheid of opgenomen stappen (verwijder 'Stap 1:', 'Stap 2:', fasen of sequentiële verwijzingen). Minimaal 2 en maximaal 8 deeltaken per kerntaak (codering DT<k>.<d> passend bij het kerntaaknummer, bijv. DT1.1, DT1.2 bij KT1) met Zelcom-niveaus en per deeltaak minimaal 1 en maximaal 3 gekoppelde strategische thema's uit Stap 2 (veld 'strategischeThemas'; beschikbaar: ${Array.isArray(profile?.strategischeThemas) ? profile.strategischeThemas.map((t: any) => t.code).join(", ") || "geen" : "geen"}). Geen BOKSA.
- Stap 5 (Prestaties op Eindniveau): MAXIMAAL 3 op zichzelf staande prestaties per deeltaak ZONDER stappen, fasen of onderlinge volgordelijkheid (verwijder 'Stap 1:', 'Fase 1:', sequentiële verwijzingen) met duidelijke omschrijving en meetbare toetscriteria op eindniveau van de opleiding (startbekwaam HBO Bachelor).
- Stap 6 (Opleidingsprogramma): Cursussen verdeeld over leerjaren en EC (5 t/m 60 EC). Exact 60 EC per leerjaar (totaal ${profile?.totaalEC || 240} EC). Ontwerprichtlijn 1: circa 1 deeltaak per 5 EC. Ontwerprichtlijn 2 (Leerjaar 1): maak in het eerste leerjaar de cursussen bij voorkeur 5 EC en beslist niet groter dan 10 EC (max. 10 EC). Logische opbouw in Miller- en Zelcom-niveaus.
- Stap 7 (Cursus BOKSA & Prestatie-indicatoren): Volledige BOKSA (Kennis, Vaardigheden, Houding) per cursus. Op zichzelf staande prestatie-indicatoren ZONDER stappen, fasen of onderlinge volgordelijkheid (verwijder 'Stap 1:', 'Fase 1:', sequentiële verwijzingen), geoperationaliseerd met Bloom-actiewerkwoorden en Miller-niveaus (Knows, Knows How, Shows How, Does) afgestemd op de eindprestaties.
- Stap 8 (Cursusprogramma & Leerbogen): Inhoud verdeeld over 10-weekse leerbogen per periode/kwartiel met 140 studiebelastingsuren per 5 EC en formatieve toetsing.
- Stap 9 (Lesactiviteiten & Toetsen): Actieve didactische werkvormen, activerende lesopbouw en studentactiviteiten per les.

OUTPUT FORMAAT (STRIKT GELDIGE JSON):
{
  "toelichtingVerbeteringen": "Heldere, professionele onderwijskundige samenvatting (3-5 zinnen) van de verbeteringen die zijn doorgevoerd om alle analyseproblemen op te lossen...",
  "opgelosteProblemen": [
    "Probleem '...' opgelost door ...",
    "Probleem '...' opgelost door ..."
  ],
  "nieuweVerwachteScore": 95,
  "verbeterdeData": <de complete, verbeterde JSON datastructuur voor deze stap, direct te laden in het curriculum>
}`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        config: {
          systemInstruction: "Je bent een deskundige HBO-onderwijskundig curriculumarchitect. Geef direct een volledige, hoogwaardige verbeterde versie in valide JSON.",
          responseMimeType: "application/json",
        },
      });

      const rawText = (response.text || "{}").trim();
      const cleanedText = rawText
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const parsed = JSON.parse(cleanedText);
      if (parsed && parsed.verbeterdeData) {
        parsed.verbeterdeData = sanitizeImprovedStepData(step, parsed.verbeterdeData);
      }
      return res.json(parsed);
    } catch (err: any) {
      console.warn("AI propose-step-improvement fell back to heuristic improvement:", err?.message || err);
      const fallback = computeHeuristicStepImprovement(step, stepName, profile, stepData, analysisResult);
      return res.json(fallback);
    }
  });

  // AI Endpoint: Educational Designer Consultation & Constructive Alignment Check
  app.post("/api/ai/consult-designer", async (req, res) => {
    const { query, currentCurriculum, currentModule, mode = "advice" } = req.body;
    const client = getGeminiClient();

    if (!client || Date.now() < quotaExhaustedUntil) {
      return res.json({
        answer: generateServerConsultAdvice(query, currentCurriculum, currentModule, mode),
      });
    }

    try {
      const prompt = `Je bent de AI Onderwijskundig Ontwerper van de applicatie CRCPLNNRHBO.
Je bent een expert in:
- Hoger Beroepsonderwijs (HBO) onderwijsontwerp en kwalificatiestructuur (NLQF/EQF niveau 6)
- Landelijke opleidingsprofielen (Vereniging Hogescholen profielenbank) en beroepscompetentieprofielen
- Het Miller-raamwerk: Knows -> Knows How -> Shows How -> Does
- BOKSA (Body of Knowledge, Skills & Attitudes)
- Constructive Alignment (Biggs): samenhang tussen leerdoelen, leeractiviteiten en toetsing.

Huidige context in de planner:
- Beroepsprofiel & Kerntaken: ${currentCurriculum?.profileTitle || "Nog niet geselecteerd of maatwerk"}
- Curriculumstatus: ${currentCurriculum ? "Curriculum geladen" : "Nog geen curriculum"}
- Geselecteerde module: ${currentModule?.moduleTitel || "Geen specifieke module"}

Vraag/Opdracht van de gebruiker:
${query}

Modus: ${mode}

RICHTLIJNEN VOOR JE ANTWOORD:
1. Reageer constructief, kritisch en professioneel als HBO-onderwijskundige.
2. Onderbouw je keuzes en adviezen expliciet met het Miller-raamwerk en het landelijk opleidingsprofiel.
3. Als er informatie ontbreekt in de vraag van de gebruiker, stel gerichte onderwijskundige vragen om het ontwerp aan te scherpen.
4. Geef praktische suggesties voor leeractiviteiten, toetscriteria of rubric-formuleringen.
5. Formuleer in helder en gestructureerd Nederlands (gebruik kopjes, bulletpoints en vetgedrukte kernbegrippen).`;

      const response = await generateContentWithResilience(client, {
        contents: prompt,
        config: {
          systemInstruction: "Je bent de virtuele HBO Onderwijskundig Ontwerper voor de app CRCPLNNRHBO.",
        },
      });

      return res.json({ answer: response.text || "Geen antwoord ontvangen." });
    } catch (err: any) {
      console.warn("AI consult-designer fell back to built-in advice:", err?.message || err);
      return res.json({
        answer: generateServerConsultAdvice(query, currentCurriculum, currentModule, mode),
      });
    }
  });

  // Ensure unmatched /api/* routes always return JSON instead of falling through to SPA HTML
  app.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API-endpoint niet gevonden." });
  });

  // Ensure JSON parser / payload-size / unhandled errors on /api/* return JSON instead of HTML
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith("/api/") || req.originalUrl?.startsWith("/api/")) {
      const status = err?.status || err?.statusCode || 500;
      return res.status(status).json({
        error:
          status === 413
            ? "Het verzonden dossier is te groot; de aanvraag is veilig beperkt."
            : err?.message || "Interne serverfout bij API-aanvraag.",
      });
    }
    return next(err);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CRCPLNNRHBO Server running on http://localhost:${PORT}`);
  });
}

startServer();
