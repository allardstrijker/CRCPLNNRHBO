import React, { useState } from "react";
import { ChevronDown, ChevronRight, Edit3, CheckCircle2 } from "lucide-react";

interface DocumentCollapsibleSectionProps {
  id: string;
  numberPrefix?: string; // e.g. "Hoofdstuk 3" or "§ 3.1"
  title: string;
  subtitle?: string;
  summaryText?: string;
  badge?: React.ReactNode;
  isExpanded: boolean;
  onToggleExpand: () => void;
  children: React.ReactNode;
  editable?: boolean;
  isEditing?: boolean;
  onStartEdit?: () => void;
  renderEditForm?: () => React.ReactNode;
  level?: 1 | 2 | 3; // 1 = Chapter, 2 = Paragraph, 3 = Item
  className?: string;
}

export const DocumentCollapsibleSection: React.FC<DocumentCollapsibleSectionProps> = ({
  id,
  numberPrefix,
  title,
  subtitle,
  summaryText,
  badge,
  isExpanded,
  onToggleExpand,
  children,
  editable = false,
  isEditing = false,
  onStartEdit,
  renderEditForm,
  level = 2,
  className = "",
}) => {
  // Styling by hierarchy level
  const isChapter = level === 1;
  const isParagraph = level === 2;

  return (
    <section
      id={id}
      className={`rounded-xl transition-all scroll-mt-24 ${
        isChapter
          ? "border-2 border-stone-300 bg-white shadow-sm mb-6"
          : isParagraph
          ? "border border-stone-200 bg-white shadow-2xs mb-4"
          : "border border-stone-200 bg-stone-50/70 mb-3"
      } ${className}`}
    >
      {/* Section Header */}
      <div
        className={`p-4 flex flex-wrap items-center justify-between gap-3 border-b transition-colors ${
          isExpanded ? "border-stone-200" : "border-transparent"
        } ${isChapter ? "bg-stone-50/90" : "bg-stone-50/50"}`}
      >
        {/* Left: Number, Title & Subtitle */}
        <div
          onClick={onToggleExpand}
          className="flex-1 min-w-[240px] flex items-start gap-3 cursor-pointer select-none group"
        >
          <div className="p-1 rounded-md text-stone-400 group-hover:text-stone-900 group-hover:bg-stone-200/60 transition mt-0.5">
            {isExpanded ? (
              <ChevronDown className="w-5 h-5 text-stone-700" />
            ) : (
              <ChevronRight className="w-5 h-5 text-stone-500" />
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              {numberPrefix && (
                <span
                  className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                    isChapter
                      ? "bg-stone-900 text-white"
                      : "bg-stone-200 text-stone-800"
                  }`}
                >
                  {numberPrefix}
                </span>
              )}
              <h3
                className={`font-bold text-stone-900 leading-tight group-hover:text-emerald-800 transition ${
                  isChapter ? "text-base lg:text-lg" : "text-sm lg:text-base"
                }`}
              >
                {title}
              </h3>
              {badge}
            </div>

            {subtitle && (
              <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                {subtitle}
              </p>
            )}

            {/* When collapsed, show quick summary preview */}
            {!isExpanded && summaryText && (
              <div className="text-xs text-stone-600 mt-1.5 line-clamp-1 italic bg-stone-100/70 px-2 py-0.5 rounded">
                {summaryText}
              </div>
            )}
          </div>
        </div>

        {/* Right: Actions (Bewerken & Status) */}
        <div className="flex items-center gap-2">
          {editable && onStartEdit && !isEditing && (
            <button
              id={`btn-inline-edit-${id}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStartEdit();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-stone-300 text-stone-700 bg-white hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 shadow-2xs transition"
              title="Deze sectie direct op dezelfde plek bewerken (WYSIWYG)"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Bewerken</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleExpand}
            className="text-xs text-stone-500 hover:text-stone-900 px-2 py-1 rounded hover:bg-stone-200/50 transition font-medium"
          >
            {isExpanded ? "Inklappen" : "Uitklappen"}
          </button>
        </div>
      </div>

      {/* Content Area */}
      {isExpanded && (
        <div className="p-4 lg:p-6 transition-all">
          {/* If actively editing on this spot, show the in-place editor */}
          {isEditing && renderEditForm ? (
            <div className="animate-in fade-in duration-150">
              {renderEditForm()}
            </div>
          ) : (
            children
          )}
        </div>
      )}
    </section>
  );
};
