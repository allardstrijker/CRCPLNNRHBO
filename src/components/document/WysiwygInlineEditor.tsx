import React, { useState, useRef } from "react";
import { Bold, Italic, List, Heading2, Check, X, Eye, Edit3, Trash2 } from "lucide-react";
import { ZelcomLevel, MillerLevel, ZELCOM_DEFINITIONS, StrategischThema } from "../../types";

interface WysiwygInlineEditorProps {
  initialTitle?: string;
  initialCode?: string;
  initialDescription?: string;
  initialZelcom?: ZelcomLevel;
  initialMiller?: MillerLevel;
  showTitleField?: boolean;
  showCodeField?: boolean;
  showZelcomField?: boolean;
  showMillerField?: boolean;
  showCriteriaField?: boolean;
  initialCriteria?: string;
  showThemesField?: boolean;
  availableThemes?: StrategischThema[];
  initialThemes?: string[];
  minThemes?: number;
  maxThemes?: number;
  titleLabel?: string;
  codeLabel?: string;
  descriptionLabel?: string;
  onSave: (data: {
    title: string;
    code: string;
    description: string;
    zelcomNiveau?: ZelcomLevel;
    millerNiveau?: MillerLevel;
    criteria?: string;
    strategischeThemas?: string[];
  }) => void;
  onCancel: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
}

function renderFormattedInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      tokens.push(<strong key={`b-${keyIdx++}`} className="font-bold text-stone-950">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      tokens.push(<em key={`i-${keyIdx++}`} className="italic text-stone-800">{token.slice(1, -1)}</em>);
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function renderWysiwygText(text: string): React.ReactNode {
  if (!text) return null;
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={i} className="text-xs font-bold text-stone-900 pt-1">
              {renderFormattedInline(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="text-emerald-600 font-bold mt-0.5">•</span>
              <span>{renderFormattedInline(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderFormattedInline(line)}</p>;
      })}
    </div>
  );
}

export const WysiwygInlineEditor: React.FC<WysiwygInlineEditorProps> = ({
  initialTitle = "",
  initialCode = "",
  initialDescription = "",
  initialZelcom = "Midden",
  initialMiller = "Shows How",
  showTitleField = true,
  showCodeField = true,
  showZelcomField = true,
  showMillerField = false,
  showCriteriaField = false,
  initialCriteria = "",
  showThemesField = false,
  availableThemes = [],
  initialThemes = [],
  minThemes = 1,
  maxThemes = 3,
  titleLabel = "Titel",
  codeLabel = "Code / Kenmerk *",
  descriptionLabel = "Beschrijving & Inhoud",
  onSave,
  onCancel,
  onDelete,
  deleteLabel = "Verwijderen",
}) => {
  const [title, setTitle] = useState(initialTitle);
  const [code, setCode] = useState(initialCode);
  const [description, setDescription] = useState(initialDescription);
  const [zelcom, setZelcom] = useState<ZelcomLevel>(initialZelcom);
  const [miller, setMiller] = useState<MillerLevel>(initialMiller);
  const [criteria, setCriteria] = useState(initialCriteria);
  const [selectedThemes, setSelectedThemes] = useState<string[]>(initialThemes);
  const [themeError, setThemeError] = useState<string | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Formatting helpers for WYSIWYG text area
  const insertFormatting = (prefix: string, suffix: string = "") => {
    const textarea = textareaRef.current;
    if (!textarea) {
      setDescription((prev) => `${prev}\n${prefix}`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = description.substring(start, end);
    const replacement = `${prefix}${selectedText || "tekst"}${suffix}`;

    const newDescription =
      description.substring(0, start) + replacement + description.substring(end);
    setDescription(newDescription);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selectedText.length || 5));
    }, 10);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      showThemesField &&
      availableThemes.length > 0 &&
      (selectedThemes.length < minThemes || selectedThemes.length > maxThemes)
    ) {
      setThemeError(
        `Selecteer minimaal ${minThemes} en maximaal ${maxThemes} strategische thema's.`
      );
      return;
    }
    setThemeError(null);
    onSave({
      title: title.trim(),
      code: code.trim(),
      description: description.trim(),
      zelcomNiveau: showZelcomField ? zelcom : undefined,
      millerNiveau: showMillerField ? miller : undefined,
      criteria: showCriteriaField ? criteria.trim() : undefined,
      strategischeThemas: showThemesField ? selectedThemes : undefined,
    });
  };

  return (
    <div
      id="wysiwyg-inline-editor-card"
      className="p-5 rounded-xl border-2 border-emerald-600 bg-white shadow-lg space-y-4 animate-in fade-in duration-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-600 text-white text-xs font-bold">
            <Edit3 className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-bold text-stone-900 uppercase tracking-wider">
            In-place bewerken (WYSIWYG)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsPreview(!isPreview)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
              isPreview
                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                : "bg-stone-100 text-stone-600 border-stone-200 hover:bg-stone-200"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isPreview ? "Formulier Weergeven" : "Live Voorbeeld"}</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleFormSubmit} className="space-y-4">
        {/* Code & Title inputs */}
        {(showCodeField || showTitleField) && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {showCodeField && (
              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-1">
                  {codeLabel}
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="bijv. KT1, DT1.1 of C6"
                  className="w-full text-xs font-semibold p-2.5 rounded-lg border border-stone-300 bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            )}

            {showTitleField && (
              <div className={showCodeField ? "md:col-span-3" : "md:col-span-4"}>
                <label className="block text-[11px] font-bold text-stone-700 mb-1">
                  {titleLabel} *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Vul hier de titel of omschrijving in..."
                  className="w-full text-xs font-semibold p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            )}
          </div>
        )}

        {/* Level Selectors */}
        {(showZelcomField || showMillerField) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-stone-50 rounded-lg border border-stone-200">
            {showZelcomField && (
              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-1.5">
                  Zelcom Niveau (HBO Competentieniveau):
                </label>
                <div className="flex gap-2">
                  {(["Laag", "Midden", "Hoog"] as ZelcomLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setZelcom(lvl)}
                      className={`flex-1 py-1.5 px-2 rounded text-xs font-bold border transition-all text-center ${
                        zelcom === lvl
                          ? "bg-stone-900 text-white border-stone-900 shadow-2xs"
                          : "bg-white text-stone-700 border-stone-300 hover:bg-stone-100"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-stone-500 mt-1">
                  {ZELCOM_DEFINITIONS[zelcom]?.label || ""}
                </p>
              </div>
            )}

            {showMillerField && (
              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-1.5">
                  Miller Niveau (Toetsing & Beroepsproduct):
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(["Knows", "Knows How", "Shows How", "Does"] as MillerLevel[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMiller(m)}
                      className={`py-1 px-2 rounded text-xs font-bold border transition-all text-center ${
                        miller === m
                          ? "bg-amber-600 text-white border-amber-600 shadow-2xs"
                          : "bg-white text-stone-700 border-stone-300 hover:bg-stone-100"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Rich Description Section */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-[11px] font-bold text-stone-700">
              {descriptionLabel} *
            </label>

            {/* WYSIWYG Toolbar */}
            <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-md border border-stone-200">
              <button
                type="button"
                onClick={() => insertFormatting("**", "**")}
                title="Vetgedrukt"
                className="p-1 rounded hover:bg-white text-stone-700 hover:text-stone-900 transition"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormatting("*", "*")}
                title="Cursief"
                className="p-1 rounded hover:bg-white text-stone-700 hover:text-stone-900 transition"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormatting("\n- ")}
                title="Opsommingslijst"
                className="p-1 rounded hover:bg-white text-stone-700 hover:text-stone-900 transition"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormatting("\n### ")}
                title="Tussenkop"
                className="p-1 rounded hover:bg-white text-stone-700 hover:text-stone-900 transition"
              >
                <Heading2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {isPreview ? (
            <div className="p-3.5 rounded-lg border border-emerald-300 bg-emerald-50/30 text-xs text-stone-800 leading-relaxed min-h-[100px]">
              {description ? (
                renderWysiwygText(description)
              ) : (
                <span className="text-stone-400 italic">Nog geen beschrijving ingevoerd...</span>
              )}
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              id="wysiwyg-description-input"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Geef een inhoudelijke en substantiële beschrijving volgens de landelijke HBO standaarden..."
              className="w-full text-xs p-3 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-600 font-sans leading-relaxed"
            />
          )}
          <div className="flex justify-between items-center text-[10px] text-stone-500 mt-1">
            <span>Direct bewerkbaar op dezelfde plek. Wijzigingen worden direct doorgevoerd.</span>
            <span>{description.length} tekens</span>
          </div>
        </div>

        {/* Optional Criteria Field */}
        {showCriteriaField && (
          <div>
            <label className="block text-[11px] font-bold text-stone-700 mb-1">
              Toets- en Beoordelingscriteria:
            </label>
            <textarea
              rows={2}
              value={criteria}
              onChange={(e) => setCriteria(e.target.value)}
              placeholder="Beschrijf wanneer de student deze prestatie aantoonbaar beheerst op het vereiste niveau..."
              className="w-full text-xs p-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-600 leading-relaxed"
            />
          </div>
        )}

        {/* Optional Strategic Themes Field */}
        {showThemesField && availableThemes.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-[11px] font-bold text-stone-700">
                Gekoppelde Strategische Thema&apos;s * (minimaal {minThemes}, maximaal {maxThemes}):
              </label>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  selectedThemes.length >= minThemes && selectedThemes.length <= maxThemes
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {selectedThemes.length}/{maxThemes} geselecteerd
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {availableThemes.map((st) => {
                const isSelected = selectedThemes.includes(st.code);
                const isMaxReached = !isSelected && selectedThemes.length >= maxThemes;
                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={isMaxReached}
                    onClick={() => {
                      if (isSelected) {
                        setSelectedThemes(selectedThemes.filter((c) => c !== st.code));
                        setThemeError(null);
                      } else if (selectedThemes.length < maxThemes) {
                        setSelectedThemes([...selectedThemes, st.code]);
                        setThemeError(null);
                      }
                    }}
                    className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition flex items-center gap-1.5 ${
                      isSelected
                        ? "bg-sky-700 text-white border-sky-700 font-bold shadow-2xs cursor-pointer"
                        : isMaxReached
                        ? "bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed opacity-60"
                        : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100 cursor-pointer"
                    }`}
                  >
                    <span className="font-mono">{st.code}</span>
                    <span className="truncate max-w-[160px]">{st.titel}</span>
                    {isSelected && <span className="font-bold">✓</span>}
                  </button>
                );
              })}
            </div>
            {themeError && (
              <p className="text-[11px] font-semibold text-rose-600 mt-1">{themeError}</p>
            )}
          </div>
        )}

        {/* Footer Actions on the Same Spot */}
        <div className="flex items-center justify-between pt-3 border-t border-stone-200">
          <div>
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleteLabel}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition"
            >
              <X className="w-3.5 h-3.5" />
              <span>Annuleren</span>
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition transform active:scale-98"
            >
              <Check className="w-4 h-4" />
              <span>Opslaan (Bewerking Toepassen)</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
