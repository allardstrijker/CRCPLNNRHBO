import React, { useState } from "react";
import { OFFICIAL_BEGRIPPENLIJST, BegripItem } from "../data/begrippenlijst";
import {
  BookOpen,
  X,
  Search,
  CheckCircle2,
  BookmarkCheck,
  FileText,
  HelpCircle,
  ExternalLink,
  Layers,
  Sparkles,
} from "lucide-react";

interface BegrippenlijstModalProps {
  isOpen: boolean;
  onClose: () => void;
  highlightBegrip?: string;
}

export const BegrippenlijstModal: React.FC<BegrippenlijstModalProps> = ({
  isOpen,
  onClose,
  highlightBegrip,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  if (!isOpen) return null;

  const filtered = OFFICIAL_BEGRIPPENLIJST.filter((item) => {
    const matchesSearch =
      item.begrip.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.omschrijving.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.herkomst.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.verwijzing || "").toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;
    if (selectedCategory === "taken") {
      return item.id.includes("kerntaak") || item.id.includes("deeltaak");
    }
    if (selectedCategory === "toetsing") {
      return (
        item.id.includes("prestatie") ||
        item.id.includes("toets") ||
        item.id.includes("opdracht")
      );
    }
    if (selectedCategory === "leerresultaten") {
      return item.id.includes("leerresulta") || item.id.includes("leeruitkomst");
    }
    return true;
  });

  return (
    <div
      id="begrippenlijst-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="begrippenlijst-modal-content"
        className="relative bg-white rounded-2xl shadow-2xl max-w-4xl w-full border border-stone-200 overflow-hidden my-8 max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 bg-stone-900 text-white flex items-center justify-between shrink-0 border-b border-stone-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white">
                  Onderwijskundige Begrippenlijst
                </h2>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800">
                  Vastgesteld Toetskader
                </span>
              </div>
              <p className="text-xs text-stone-400 mt-0.5">
                Landelijk Kwaliteitsmodel HBO • Andriessen et al. (2017) • NVAO • VH
              </p>
            </div>
          </div>
          <button
            id="btn-close-begrippenlijst-modal"
            type="button"
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="p-4 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Zoek begrip, herkomst of definitie..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 text-stone-800"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                selectedCategory === "all"
                  ? "bg-stone-900 text-white"
                  : "bg-white text-stone-600 hover:bg-stone-100 border border-stone-200"
              }`}
            >
              Alle ({OFFICIAL_BEGRIPPENLIJST.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedCategory("taken")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                selectedCategory === "taken"
                  ? "bg-emerald-700 text-white"
                  : "bg-white text-stone-600 hover:bg-stone-100 border border-stone-200"
              }`}
            >
              Kerntaken & Deeltaken
            </button>
            <button
              type="button"
              onClick={() => setSelectedCategory("toetsing")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                selectedCategory === "toetsing"
                  ? "bg-emerald-700 text-white"
                  : "bg-white text-stone-600 hover:bg-stone-100 border border-stone-200"
              }`}
            >
              Prestaties & Toetsing
            </button>
            <button
              type="button"
              onClick={() => setSelectedCategory("leerresultaten")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                selectedCategory === "leerresultaten"
                  ? "bg-emerald-700 text-white"
                  : "bg-white text-stone-600 hover:bg-stone-100 border border-stone-200"
              }`}
            >
              Leerresultaten & Uitkomsten
            </button>
          </div>
        </div>

        {/* Scrollable list of terms */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {filtered.map((item) => {
            const isHighlighted =
              highlightBegrip &&
              item.begrip.toLowerCase().includes(highlightBegrip.toLowerCase());

            return (
              <div
                key={item.id}
                id={`card-begrip-${item.id}`}
                className={`p-5 rounded-xl border transition-all ${
                  isHighlighted
                    ? "border-emerald-500 bg-emerald-50/40 shadow-md ring-2 ring-emerald-500/20"
                    : "border-stone-200 bg-white hover:border-stone-300 shadow-2xs"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 mb-2.5">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                      <span>{item.begrip}</span>
                    </h3>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-md border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3" />
                      Vastgesteld
                    </span>
                    {item.portfolio && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-md border border-blue-200">
                        <BookmarkCheck className="w-3 h-3" />
                        Portfolio: Ja
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-stone-500 bg-stone-100 px-2.5 py-1 rounded-md">
                    Herkomst: <strong className="text-stone-700">{item.herkomst}</strong>
                  </div>
                </div>

                <div className="text-xs text-stone-700 leading-relaxed bg-stone-50/70 p-3.5 rounded-lg border border-stone-200/80 mb-3 font-normal">
                  {item.omschrijving}
                </div>

                {item.toelichting && (
                  <div className="text-xs text-stone-600 bg-white p-3 rounded-lg border border-stone-200 flex items-start gap-2 mb-3">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-stone-800">Didactische toelichting: </strong>
                      <span>{item.toelichting}</span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 pt-1 border-t border-stone-100">
                  {item.verwijzing ? (
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-stone-400" />
                      <span>Verwijzing: <em className="text-stone-700">{item.verwijzing}</em></span>
                    </div>
                  ) : (
                    <div />
                  )}
                  {item.didactischeRol && (
                    <div className="text-stone-500 italic">
                      Rol: {item.didactischeRol}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-stone-100 border-t border-stone-200 flex items-center justify-between text-xs text-stone-600 shrink-0">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-stone-400" />
            <span>Alle definities zijn overgenomen conform de landelijke HBO kwaliteitsstandaarden en accreditatie-eisen.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-stone-900 text-white font-bold hover:bg-stone-800 transition"
          >
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
};
