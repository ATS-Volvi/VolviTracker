import React from 'react';

/**
 * Standard enterprise filter bar for AR and AP finance modules.
 */
export default function FinanceFilterBar({
  search = '',
  onSearchChange,
  searchPlaceholder = 'Search records...',
  currency = 'ALL',
  onCurrencyChange,
  currencies = ['ALL', 'USD', 'INR', 'AED'],
  entityFilter = 'ALL',
  onEntityFilterChange,
  entityOptions = [],
  entityLabel = 'Entity',
  statusFilter = 'ALL',
  onStatusFilterChange,
  statusOptions = [],
  dateValue = '',
  onDateChange,
  dateLabel = 'As of Date',
  onReset,
  children
}) {
  const hasActiveFilters = Boolean(
    (search && search.trim()) ||
    (currency && currency !== 'ALL') ||
    (entityFilter && entityFilter !== 'ALL') ||
    (statusFilter && statusFilter !== 'ALL') ||
    dateValue
  );

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* Left: Search input */}
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <span className="material-symbols-outlined text-[18px] text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 select-none pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange && onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-8 py-2 text-xs bg-gray-50/70 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-gray-800 placeholder-gray-400 font-medium transition"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange && onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">cancel</span>
            </button>
          )}
        </div>

        {/* Right: Currency switcher + Dropdowns */}
        <div className="flex items-center gap-2 flex-wrap justify-start lg:justify-end">
          {/* Currency Switcher */}
          {onCurrencyChange && currencies && (
            <div className="flex items-center gap-1 bg-gray-50/80 border border-gray-200/80 p-0.5 rounded-xl">
              {currencies.map((curr) => {
                const isActive = currency === curr;
                return (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => onCurrencyChange(curr)}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/50'
                    }`}
                  >
                    {curr}
                  </button>
                );
              })}
            </div>
          )}

          {/* Entity Dropdown (Client / Supplier) */}
          {onEntityFilterChange && entityOptions.length > 0 && (
            <select
              value={entityFilter}
              onChange={(e) => onEntityFilterChange(e.target.value)}
              className="text-xs bg-white border border-gray-200 rounded-xl px-3 py-1.5 font-medium text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
            >
              <option value="ALL">All {entityLabel}s</option>
              {entityOptions.map((opt) => {
                const val = typeof opt === 'string' ? opt : opt.value;
                const lab = typeof opt === 'string' ? opt : opt.label;
                return (
                  <option key={val} value={val}>
                    {lab}
                  </option>
                );
              })}
            </select>
          )}

          {/* Status Dropdown */}
          {onStatusFilterChange && statusOptions.length > 0 && (
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="text-xs bg-white border border-gray-200 rounded-xl px-3 py-1.5 font-medium text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}

          {/* Date Input */}
          {onDateChange && (
            <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-xl px-2 py-1 text-xs text-gray-700">
              <span className="material-symbols-outlined text-[15px] text-gray-400">calendar_today</span>
              <span className="text-[10px] uppercase font-bold text-gray-400 mr-1">{dateLabel}:</span>
              <input
                type="date"
                value={dateValue}
                onChange={(e) => onDateChange(e.target.value)}
                className="text-xs text-gray-700 font-medium focus:outline-none bg-transparent cursor-pointer"
              />
            </div>
          )}

          {/* Custom Slots */}
          {children}

          {/* Reset Action */}
          {hasActiveFilters && onReset && (
            <button
              type="button"
              onClick={onReset}
              className="text-xs font-semibold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">restart_alt</span>
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
