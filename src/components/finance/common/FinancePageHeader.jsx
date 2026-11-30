import React from 'react';
import { Link } from 'react-router-dom';

/**
 * Enterprise Accounting Page Header
 * Features breadcrumb navigation, category tags, page title, contextual description,
 * primary CTA button and export actions dropdown.
 * Designed with breathable spacing, subtle borders, and harmonious hierarchy.
 */
export default function FinancePageHeader({
  title,
  subtitle,
  description,
  module = 'AR', // 'AR' | 'AP' | 'Finance'
  moduleName = 'Accounts Receivable',
  breadcrumbs = [],
  primaryAction,
  secondaryAction,
  exportActions = [],
  actions = [],
  onExportXlsx,
  onExportCsv,
  badge,
  children
}) {
  const isAR = module === 'AR';
  const isAP = module === 'AP';
  const displaySubtitle = subtitle || description;

  const combinedExportActions = exportActions.length > 0 ? exportActions : actions;

  return (
    <div className="space-y-4">
      {/* Breadcrumb Bar */}
      <div className="flex items-center justify-between text-xs pb-3 border-b border-gray-100/90 flex-wrap gap-3">
        <nav className="flex items-center gap-2 text-gray-500 font-medium flex-wrap" aria-label="Breadcrumb">
          <Link
            to="/finance"
            className="hover:text-indigo-600 transition flex items-center gap-1.5 font-semibold text-gray-600"
          >
            <span className="material-symbols-outlined text-[17px] text-indigo-600">account_balance</span>
            <span>Finance</span>
          </Link>

          <span className="text-gray-300 font-light">/</span>

          <Link
            to={isAR ? '/finance/client-invoices' : isAP ? '/finance/supplier-invoices' : '/finance'}
            className="hover:text-indigo-600 transition text-gray-600 font-medium"
          >
            {moduleName}
          </Link>

          {breadcrumbs.map((bc, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            const href = bc.href || bc.to;
            return (
              <React.Fragment key={idx}>
                <span className="text-gray-300 font-light">/</span>
                {href && !isLast ? (
                  <Link to={href} className="hover:text-indigo-600 transition text-gray-600 font-medium">
                    {bc.label}
                  </Link>
                ) : (
                  <span className={isLast ? 'text-gray-900 font-semibold' : 'text-gray-600'}>
                    {bc.label}
                  </span>
                )}
              </React.Fragment>
            );
          })}

          {breadcrumbs.length === 0 && (
            <>
              <span className="text-gray-300 font-light">/</span>
              <span className="text-gray-900 font-semibold">{title}</span>
            </>
          )}

          {badge && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 uppercase tracking-wider ml-1">
              {badge}
            </span>
          )}
        </nav>

        {/* Cross-module Quick Links */}
        <div className="flex items-center gap-3 text-xs">
          {isAR ? (
            <Link
              to="/finance/supplier-invoices"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1 transition-colors"
            >
              <span>Accounts Payable (AP)</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          ) : (
            <Link
              to="/finance/client-invoices"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1 transition-colors"
            >
              <span>Accounts Receivable (AR)</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          )}
          <span className="text-gray-200">|</span>
          <Link
            to="/finance/cash-book"
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 hover:underline flex items-center gap-1 transition-colors"
          >
            <span>Cash Book</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
        </div>
      </div>

      {/* Main Title & Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-1">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-gray-900 tracking-tight leading-tight">
            {title}
          </h1>
          {displaySubtitle && (
            <p className="text-sm text-gray-500 mt-1 leading-relaxed">
              {displaySubtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {children}

          {/* Combined Export / Header Actions */}
          {combinedExportActions.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {combinedExportActions.map((act, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={act.onClick}
                  title={act.label}
                  className="px-3 py-2 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 border border-gray-200/90 rounded-xl transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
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
            <div className="flex items-center gap-1 bg-white border border-gray-200/90 rounded-xl p-1 shadow-2xs">
              {onExportXlsx && (
                <button
                  type="button"
                  onClick={onExportXlsx}
                  title="Export to Excel Spreadsheet (.xlsx)"
                  className="px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:text-emerald-700 hover:bg-emerald-50/70 rounded-lg transition flex items-center gap-1.5 cursor-pointer"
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
                  className="px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:text-blue-700 hover:bg-blue-50/70 rounded-lg transition flex items-center gap-1.5 cursor-pointer"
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
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition shadow-2xs flex items-center gap-1.5 cursor-pointer ${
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
              className={`px-4 py-2 text-xs font-bold text-white bg-gray-900 hover:bg-gray-800 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer ${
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

