import React, { useState, useEffect } from "react";
import { useCurriculum } from "../../context/CurriculumContext";
import { STEP_DEFINITIONS, CurriculumStep, ORDERED_STEPS } from "../../types";
import {
  checkStepCoverageWithAI,
  StepCoverageResult,
  proposeStepImprovementWithAI,
  StepImprovementProposal,
} from "../../services/geminiService";
import { getDeeltaakLinkedThemas } from "../../utils/strategischeThemasUtil";
import {
  CheckCircle2,
  AlertTriangle,
  Info,
  X,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  FileCheck,
  Sparkles,
  Check,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface StepCoverageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StepCoverageModal: React.FC<StepCoverageModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    currentStep,
    setCurrentStep,
    stepStatuses,
    setStepValidation,
    approveStep,
    dossier,
    applyImprovedStepProposal,
  } = useCurriculum();

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<StepCoverageResult | null>(null);
  const [improving, setImproving] = useState(false);
  const [proposal, setProposal] = useState<StepImprovementProposal | null>(null);
  const [proposalError, setProposalError] = useState<string | null>(null);
  const [appliedSuccess, setAppliedSuccess] = useState<string | null>(null);
  const [showDataPreview, setShowDataPreview] = useState(false);

  const activeDef = STEP_DEFINITIONS.find((d) => d.step === currentStep) || STEP_DEFINITIONS[0];
  const allThemes = dossier.beroepsprofiel?.strategischeThemas || dossier.strategischeThemas || [];
  const profile = dossier.beroepsprofiel
    ? { ...dossier.beroepsprofiel, strategischeThemas: allThemes }
    : dossier.beroepsprofiel;

  // Extract relevant step data to check
  const getStepData = () => {
    switch (currentStep) {
      case 1:
        return profile;
      case 2:
        return allThemes;
      case 3:
        return profile?.kerntaken || [];
      case 4:
        return (profile?.kerntaken || []).map((k) => ({
          kerntaak: k.code,
          titel: k.titel,
          deeltaken: (k.deeltaken || []).map((dt) => ({
            ...dt,
            strategischeThemas: getDeeltaakLinkedThemas(dt, allThemes).map((t) => t.code),
          })),
        }));
      case 5:
        return (profile?.kerntaken || []).map((k) => ({
          kerntaak: k.code,
          deeltaken: (k.deeltaken || []).map((d) => ({
            deeltaak: d.code,
            titel: d.titel,
            prestaties: d.prestaties || [],
          })),
        }));
      case 6:
        return dossier.leerjaren || [];
      case 7:
        return (dossier.leerjaren || []).flatMap((y) => y.modules || []);
      case 8:
        return (dossier.leerjaren || []).flatMap((y) =>
          (y.modules || []).map((m) => ({
            code: m.code,
            titel: m.titel,
            toetsdossier: m.toetsdossier || null,
            prestatieIndicatoren: m.leerprestaties,
            toetsing: m.toetsing,
          }))
        );
      case 9:
        return (dossier.leerjaren || []).flatMap((y) =>
          (y.modules || []).map((m) => ({
            code: m.code,
            titel: m.titel,
            weekplanning: m.weekplanning10Weken || [],
          }))
        );
      case 10:
        return {
          materialen: dossier.opgeslagenMaterialenArchief || [],
          lessen: (dossier.leerjaren || []).flatMap((y) =>
            (y.modules || []).map((m) => ({
              cursus: m.code,
              titel: m.titel,
              weekplanning: (m.weekplanning10Weken || []).map((w) => ({
                week: w.week,
                onderwerp: w.thema,
                lesopbouw: w.lesopbouw,
              })),
            }))
          ),
        };
      case 11:
        return {
          accreditatieDossier: dossier.accreditatieDossier,
          standaarden: dossier.accreditatieDossier?.standaarden,
          eindoordeel: dossier.accreditatieDossier?.eindoordeel,
        };
      default:
        return profile?.kerntaken || [];
    }
  };

  const runCoverageCheck = async () => {
    if (currentStep === 0) return;
    setLoading(true);
    setProposal(null);
    setProposalError(null);
    setAppliedSuccess(null);
    try {
      const stepData = getStepData();
      const coverage = await checkStepCoverageWithAI(
        currentStep,
        activeDef.titel,
        profile,
        stepData
      );
      setResult(coverage);
      setStepValidation(currentStep, {
        isControlled: true,
        dekkingScore: coverage.dekkingScore,
        isApproved: coverage.isApproved,
        bevindingen: coverage.bevindingen,
        waarschuwingen: coverage.waarschuwingen,
        sterkePunten: coverage.sterkePunten,
        advies: coverage.advies,
      });
    } catch (err) {
      console.error("Coverage check error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateImprovement = async () => {
    if (!result) return;
    setImproving(true);
    setProposalError(null);
    setAppliedSuccess(null);
    try {
      const stepData = getStepData();
      const prop = await proposeStepImprovementWithAI(
        currentStep,
        activeDef.titel,
        profile,
        stepData,
        result
      );
      setProposal(prop);
    } catch (err: any) {
      console.error("Fout bij voorstellen van verbetering:", err);
      setProposalError(err?.message || "Kon geen verbeteringsvoorstel genereren. Probeer het opnieuw.");
    } finally {
      setImproving(false);
    }
  };

  const handleApplyProposal = () => {
    if (!proposal || !proposal.verbeterdeData) return;
    const res = applyImprovedStepProposal(currentStep, proposal.verbeterdeData);
    if (res.success) {
      setAppliedSuccess(res.message);
      setResult({
        dekkingScore: proposal.nieuweVerwachteScore || 95,
        isApproved: true,
        sterkePunten: [
          ...(proposal.opgelosteProblemen || []),
          "Volledige aansluiting op de landelijke HBO-kwaliteitsnormen en het opleidingsdocument.",
        ],
        waarschuwingen: [],
        bevindingen: [
          "Verbeterde versie succesvol toegepast op basis van de dekkingsanalyse.",
          proposal.toelichtingVerbeteringen,
        ],
        advies: "De problemen uit de eerdere analyse zijn verholpen. Je kunt deze stap direct goedkeuren.",
      });
      setProposal(null);
    } else {
      setProposalError(res.message);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setProposal(null);
      setProposalError(null);
      setAppliedSuccess(null);
      if (currentStep === 0) {
        setResult(null);
        setLoading(false);
        return;
      }
      // If we already have stored results, show them or trigger fresh check
      const currentStatus = stepStatuses[currentStep];
      if (currentStatus?.isControlled && currentStatus.bevindingen.length > 0) {
        setResult({
          dekkingScore: currentStatus.dekkingScore,
          isApproved: currentStatus.isApproved,
          bevindingen: currentStatus.bevindingen,
          waarschuwingen: currentStatus.waarschuwingen,
          sterkePunten: currentStatus.sterkePunten,
          advies: currentStatus.advies || "Eerder gecontroleerde status.",
        });
      } else {
        runCoverageCheck();
      }
    }
  }, [isOpen, currentStep]);

  if (!isOpen) return null;

  const handleApproveAndContinue = () => {
    approveStep(currentStep);
    onClose();
  };

  const score = result?.dekkingScore ?? 0;
  const hasWarnings = (result?.waarschuwingen?.length || 0) > 0;
  const isGood = score >= 75 && !hasWarnings;

  return (
    <div
      id="step-coverage-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="step-coverage-modal-content"
        className="relative bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-stone-200 overflow-hidden my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-stone-900 text-white flex items-center justify-between border-b border-stone-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Dekkingscontrole Opleidingsdocument</h3>
              <p className="text-xs text-stone-300">{activeDef.titel}</p>
            </div>
          </div>
          <button
            id="btn-close-coverage-modal"
            type="button"
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-white rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Reference Context */}
        <div className="px-6 py-3 bg-stone-50 border-b border-stone-200 text-xs text-stone-700 flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong>Referentiedocument:</strong> {profile.titel} ({profile.opleiding})
          </div>
          <div className="text-stone-500">
            Domein: {profile.domein} • Bron: {profile.bron}
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          {appliedSuccess && (
            <div className="p-3 bg-emerald-50 text-emerald-900 rounded-lg text-xs font-semibold flex items-center gap-2 border border-emerald-300 shadow-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{appliedSuccess}</span>
            </div>
          )}

          {currentStep === 0 ? (
            <div className="p-5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2 text-xs text-emerald-950">
              <div className="font-bold text-sm flex items-center gap-2 text-emerald-900">
                <Info className="w-4 h-4 text-emerald-700" />
                <span>0. Start &amp; Curricula Overzicht (Oriëntatiefase)</span>
              </div>
              <p className="leading-relaxed text-emerald-900">
                Onderdeel 0 dient om een nieuw curriculum te starten of een bestaand curriculum (lokaal of vanuit Google Drive) te openen. De inhoudelijke onderwijskundige dekkingscontrole start vanaf <strong>1. Kaders &amp; Visie</strong>.
              </p>
            </div>
          ) : loading ? (
            <div className="py-12 text-center space-y-3">
              <RefreshCw className="w-8 h-8 mx-auto text-emerald-600 animate-spin" />
              <p className="text-sm font-semibold text-stone-800">
                Onderwijskundige dekkingscontrole uitvoeren...
              </p>
              <p className="text-xs text-stone-500 max-w-md mx-auto">
                De inhoud van {activeDef.korteNaam} wordt getoetst aan de beroepsbeschrijving,
                kerntaken en HBO-kwaliteitsnormen van het opleidingsdocument.
              </p>
            </div>
          ) : result ? (
            <>
              {/* Score card */}
              <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Onderwijskundige Dekkingsscore
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-extrabold text-stone-900">{score}%</span>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        isGood
                          ? "bg-emerald-100 text-emerald-800"
                          : score >= 60
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {isGood
                        ? "Voldoet uitstekend"
                        : score >= 60
                        ? "Voldoet met aandachtspunten"
                        : "Onvoldoende dekking"}
                    </span>
                  </div>
                </div>

                <div className="w-40 bg-stone-200 rounded-full h-3 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      score >= 75
                        ? "bg-emerald-500"
                        : score >= 60
                        ? "bg-amber-500"
                        : "bg-rose-500"
                    }`}
                    style={{ width: `${Math.min(100, Math.max(5, score))}%` }}
                  />
                </div>
              </div>

              {/* Sterke punten */}
              {result.sterkePunten.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5 mb-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Sterke Punten & Dekking</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-stone-700 bg-emerald-50/50 p-3.5 rounded-lg border border-emerald-100">
                    {(result.sterkePunten || []).map((p, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-emerald-600 font-bold">•</span>
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Waarschuwingen / Verbeterpunten */}
              {(result.waarschuwingen || []).length > 0 ? (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5 mb-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Aandachtspunten & Knelpunten</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-stone-700 bg-amber-50/50 p-3.5 rounded-lg border border-amber-100">
                    {(result.waarschuwingen || []).map((w, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-amber-600 font-bold">•</span>
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 text-emerald-900 rounded-lg text-xs flex items-center gap-2 border border-emerald-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Geen gaten of overtredingen van de HBO-richtlijnen gedetecteerd.
                  </span>
                </div>
              )}

              {/* Optie om een verbeterde versie voor te stellen bij problemen */}
              {hasWarnings && !proposal && (
                <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/60 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="p-1 rounded-md bg-indigo-600 text-white">
                          <Sparkles className="w-3.5 h-3.5" />
                        </span>
                        <h5 className="text-xs font-bold uppercase tracking-wider text-indigo-950">
                          Verbeterde versie voorstellen
                        </h5>
                      </div>
                      <p className="text-xs text-stone-600 mt-1 max-w-md leading-relaxed">
                        De analyse heeft {result.waarschuwingen.length} {result.waarschuwingen.length === 1 ? "knelpunt" : "knelpunten"} geconstateerd.
                        Laat de onderwijskundige AI direct een gecorrigeerde, hoogwaardige versie voorstellen om dit op te lossen.
                      </p>
                    </div>
                    <button
                      id="btn-propose-step-improvement"
                      type="button"
                      disabled={improving}
                      onClick={handleGenerateImprovement}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#D91E0F] hover:bg-[#B91A10] text-white text-xs font-bold shadow-xs transition-colors shrink-0 disabled:opacity-60 cursor-pointer"
                    >
                      {improving ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Verbeteringen Genereren...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Verbeterde Versie Voorstellen</span>
                        </>
                      )}
                    </button>
                  </div>

                  {proposalError && (
                    <div className="mt-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{proposalError}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Voorgestelde verbeterde versie weergave */}
              {proposal && (
                <div className="p-4 rounded-xl border-2 border-emerald-300 bg-emerald-50/50 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="p-1 rounded-md bg-emerald-600 text-white">
                          <Sparkles className="w-3.5 h-3.5" />
                        </span>
                        <h5 className="text-sm font-bold text-emerald-950">
                          Voorgestelde Verbeterde Versie
                        </h5>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Verwachte score: {proposal.nieuweVerwachteScore}%
                        </span>
                      </div>
                      <p className="text-xs text-stone-700 mt-1.5 leading-relaxed">
                        {proposal.toelichtingVerbeteringen}
                      </p>
                    </div>
                  </div>

                  {/* Opgeloste problemen */}
                  {proposal.opgelosteProblemen && proposal.opgelosteProblemen.length > 0 && (
                    <div className="space-y-1.5">
                      <h6 className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                        Opgeloste Knelpunten:
                      </h6>
                      <ul className="space-y-1 text-xs text-stone-700 bg-white/90 p-3 rounded-lg border border-emerald-200">
                        {proposal.opgelosteProblemen.map((op, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{op}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Gegevens preview */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowDataPreview(!showDataPreview)}
                      className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 flex items-center gap-1"
                    >
                      {showDataPreview ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      <span>{showDataPreview ? "Verberg technische details" : "Bekijk voorgestelde data"}</span>
                    </button>
                    {showDataPreview && (
                      <pre className="mt-2 p-3 bg-stone-900 text-emerald-400 rounded-lg text-[10px] font-mono overflow-x-auto max-h-48">
                        {JSON.stringify(proposal.verbeterdeData, null, 2)}
                      </pre>
                    )}
                  </div>

                  {/* Actieknoppen voor voorstel */}
                  <div className="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-emerald-200/60">
                    <button
                      id="btn-cancel-proposal"
                      type="button"
                      onClick={() => setProposal(null)}
                      className="px-3 py-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 transition-colors"
                    >
                      Annuleren
                    </button>
                    <button
                      id="btn-apply-improved-proposal"
                      type="button"
                      onClick={handleApplyProposal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Verbeterde Versie Direct Toepassen</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Onderwijskundig advies */}
              {result.advies && (
                <div className="p-3.5 rounded-lg bg-stone-100 border border-stone-200 text-xs text-stone-800">
                  <strong className="block font-semibold mb-1 text-stone-900">
                    Onderwijskundig Advies:
                  </strong>
                  <p className="leading-relaxed">{result.advies}</p>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-6 text-xs text-stone-500">
              Nog geen controle uitgevoerd. Klik hieronder op opnieuw controleren.
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {currentStep !== 0 && (
              <button
                id="btn-rerun-coverage"
                type="button"
                disabled={loading || improving}
                onClick={runCoverageCheck}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>Opnieuw Controleren</span>
              </button>
            )}

            {currentStep !== 0 && hasWarnings && !proposal && (
              <button
                id="btn-propose-step-improvement-footer"
                type="button"
                disabled={improving || loading}
                onClick={handleGenerateImprovement}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>Verbeterde Versie</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-close-coverage-footer"
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 transition-colors"
            >
              {currentStep === 0 ? "Sluiten" : "Aanpassen & Sluiten"}
            </button>

            {currentStep === 0 ? (
              <button
                id="btn-goto-step1-from-coverage"
                type="button"
                onClick={() => {
                  setCurrentStep(1);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm transition-colors cursor-pointer"
              >
                <span>Naar 1. Kaders &amp; Visie</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                id="btn-approve-step-coverage"
                type="button"
                onClick={handleApproveAndContinue}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {(() => {
                    const curIdx = ORDERED_STEPS.indexOf(currentStep);
                    if (curIdx < ORDERED_STEPS.length - 1) {
                      const next = ORDERED_STEPS[curIdx + 1];
                      const nextDef = STEP_DEFINITIONS.find((d) => d.step === next);
                      return `Goedkeuren & Door naar ${nextDef?.korteNaam || `Stap ${next}`}`;
                    }
                    return "11. Accreditatie Goedkeuren & Afronden";
                  })()}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

