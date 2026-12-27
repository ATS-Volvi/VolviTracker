import React from 'react';

/**
 * Currency amount formatter helper
 */
export const formatFinanceCurrency = (amount, currency = 'USD') => {
  const num = Number(amount) || 0;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: num % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2
  });
  if (currency === 'USD') return `$${formatted}`;
  if (currency === 'INR') return `₹${formatted}`;
  if (currency === 'AED') return `AED ${formatted}`;
  if (currency === 'SAR') return `SAR ${formatted}`;
  return `${currency} ${formatted}`;
};

/**
 * Reusable KPI Cards Component
 * Automatically adapts grid columns based on card count to ensure all KPIs align in a single clean row on standard and wide screens.
 */
export default function FinanceKpiCards({
  cards = [],
  currency = 'USD',
  columns,
  loading = false,
  className = ''
}) {
  // Determine optimal responsive grid columns based on number of cards
  const resolvedColumns = columns || (
    cards.length === 6
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
      : cards.length === 5
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
      : cards.length === 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : cards.length === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
  );

  if (loading) {
    const skeletonCount = cards.length > 0 ? cards.length : 6;
    return (
      <div className={`grid ${resolvedColumns} gap-3 sm:gap-4 ${className}`}>
        {Array.from({ length: skeletonCount }).map((_, i) => (
          <div
            key={i}
            className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5 shadow-xs flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="h-3 w-20 sm:w-24 rounded-md animate-shimmer bg-slate-200/90" />
                <div className="h-5 w-5 rounded-full animate-shimmer bg-slate-200/90 opacity-70" />
              </div>
              <div className="h-7 w-28 sm:w-32 rounded-lg animate-shimmer bg-slate-200/90 mb-2" />
            </div>
            <div className="h-2.5 w-16 sm:w-20 rounded-md animate-shimmer bg-slate-200/90 mt-2 opacity-80" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`grid ${resolvedColumns} gap-3 sm:gap-4 ${className}`}>
      {cards.map((card, idx) => {
        const isMoney = card.formatCurrency !== false;
        const displayValue = isMoney && typeof card.value === 'number'
          ? formatFinanceCurrency(card.value, card.currency || currency)
          : card.value;

        return (
          <div
            key={card.id || idx}
            className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5 shadow-xs hover:border-gray-200 transition relative overflow-hidden flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 uppercase tracking-wider truncate">
                  {card.label || card.title}
                </span>
                {card.icon && (
                  <span className={`material-symbols-outlined text-[18px] shrink-0 ${card.iconColor || 'text-gray-400'}`}>
                    {card.icon}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-2 mt-1">
                <div className="text-xl sm:text-2xl font-extrabold text-gray-900 font-display tracking-tight truncate">
                  {displayValue}
                </div>
                {card.badge && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-gray-100 text-gray-600 shrink-0">
                    {card.badge}
                  </span>
                )}
              </div>
            </div>

            {(card.subtext || card.change) && (
              <div className="text-[11px] sm:text-xs text-gray-500 font-medium mt-2 flex items-center gap-1 truncate">
                {card.subtextIcon && (
                  <span className={`material-symbols-outlined text-[13px] shrink-0 ${card.subtextColor || 'text-gray-400'}`}>
                    {card.subtextIcon}
                  </span>
                )}
                <span className={`truncate ${card.subtextColor || 'text-gray-500'}`}>{card.subtext || card.change}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
