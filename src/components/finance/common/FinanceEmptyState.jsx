import React from 'react';

/**
 * Clean empty state for finance data tables and views.
 */
export default function FinanceEmptyState({
  icon = 'receipt_long',
  title = 'No records found',
  description = 'There are no financial records matching your current filter criteria.',
  action,
  secondaryAction,
  className = ''
}) {
  return (
    <div className={`p-12 text-center flex flex-col items-center justify-center ${className}`}>
      <div className="w-14 h-14 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-center mb-4 text-gray-400 shadow-2xs">
        <span className="material-symbols-outlined text-[28px]">{icon}</span>
      </div>

      <h3 className="text-base font-bold text-gray-900 tracking-tight mb-1">{title}</h3>
      <p className="text-xs text-gray-500 max-w-sm mb-5 leading-relaxed">{description}</p>

      {(action || secondaryAction) && (
        <div className="flex items-center gap-2.5">
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="px-3.5 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl transition cursor-pointer"
            >
              {secondaryAction.label}
            </button>
          )}

          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className="px-4 py-2 text-xs font-bold text-white bg-gray-900 hover:bg-gray-800 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">{action.icon || 'add'}</span>
              <span>{action.label}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
