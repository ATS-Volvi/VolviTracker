import React from 'react';

/**
 * Enterprise Accounting Page Header
 * Features page title, contextual description, primary CTA button and export actions.
 * Designed with breathable spacing, subtle borders, and harmonious hierarchy.
 */
export default function FinancePageHeader({
  title,
  subtitle,
  description,
  primaryAction,
  secondaryAction,
  exportActions = [],
  actions = [],
  onExportXlsx,
  onExportCsv,
  badge,
  children
}) {
  const displaySubtitle = subtitle || description;

  const combinedExportActions = exportActions.length > 0 ? exportActions : actions;

  return (
    <div className="space-y-4">
      {/* Main Title & Action Row */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pt-1">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-[28px] font-bold text-gray-900 tracking-tight leading-tight">
              {title}
            </h1>
            {badge && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 uppercase tracking-wider">
                {badge}
              </span>
            )}
          </div>
          {displaySubtitle && (
            <p className="text-sm text-gray-500 mt-1 leading-relaxed">
              {displaySubtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-nowrap overflow-x-auto pb-0.5 shrink-0">
          {children}

          {/* Combined Export / Header Actions */}
          {combinedExportActions.length > 0 && (
            <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
              {combinedExportActions.map((act, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={act.onClick}
                  title={act.title || act.label}
                  className="px-2.5 py-2 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 border border-gray-200/90 rounded-xl transition shadow-2xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {act.icon && (
                    <span className="material-symbols-outlined text-[16px] text-gray-500">
                      {act.icon}
                    </span>
                  )}
                  <span>{act.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Export Dropdown / Individual action buttons */}
          {(onExportXlsx || onExportCsv) && (
            <div className="flex items-center gap-1 bg-white border border-gray-200/90 rounded-xl p-1 shadow-2xs shrink-0">
              {onExportXlsx && (
                <button
                  type="button"
                  onClick={onExportXlsx}
                  title="Export to Excel Spreadsheet (.xlsx)"
                  className="px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:text-emerald-700 hover:bg-emerald-50/70 rounded-lg transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px] text-emerald-600">file_download</span>
                  <span>Excel</span>
                </button>
              )}
              {onExportCsv && (
                <button
                  type="button"
                  onClick={onExportCsv}
                  title="Export to Comma Separated Values (.csv)"
                  className="px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:text-blue-700 hover:bg-blue-50/70 rounded-lg transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px] text-blue-600">table_chart</span>
                  <span>CSV</span>
                </button>
              )}
            </div>
          )}

          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              disabled={secondaryAction.disabled}
              className={`px-3 py-2 text-xs font-semibold rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition shadow-2xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                secondaryAction.disabled ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              {secondaryAction.icon && (
                <span className="material-symbols-outlined text-[16px] text-gray-500">{secondaryAction.icon}</span>
              )}
              <span>{secondaryAction.label}</span>
            </button>
          )}

          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              disabled={primaryAction.disabled}
              className={`px-3.5 py-2 text-xs font-bold text-white bg-gray-900 hover:bg-gray-800 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                primaryAction.disabled ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {primaryAction.icon || 'add'}
              </span>
              <span>{primaryAction.label}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

