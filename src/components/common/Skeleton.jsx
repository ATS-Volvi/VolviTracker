import React from 'react';

/**
 * Base Shimmer Skeleton Element
 * Soft light grey with subtle smooth shimmer animation
 */
export function Skeleton({
  className = '',
  width,
  height,
  circle = false,
  rounded = 'rounded-md',
  style = {},
  ...props
}) {
  const inlineStyle = {
    ...(width ? { width: typeof width === 'number' ? `${width}px` : width } : {}),
    ...(height ? { height: typeof height === 'number' ? `${height}px` : height } : {}),
    ...style
  };

  return (
    <div
      aria-hidden="true"
      className={`animate-shimmer bg-slate-200/90 ${
        circle ? 'rounded-full' : rounded
      } ${className}`}
      style={inlineStyle}
      {...props}
    />
  );
}

/**
 * Reusable KPI Cards Skeleton
 * Matches the exact card layout of VolviTracker KPI cards in light grey and white
 */
export function KpiCardsSkeleton({ count = 5, columns, className = '' }) {
  const resolvedColumns = columns || (
    count === 6
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
      : count === 5
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
      : count === 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : count === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
  );

  return (
    <div className={`grid ${resolvedColumns} gap-3 sm:gap-4 ${className}`}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5 shadow-xs flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <Skeleton className="h-3 w-20 sm:w-24" />
              <Skeleton circle className="h-5 w-5 opacity-70" />
            </div>
            <Skeleton className="h-7 w-28 sm:w-32 mb-2" />
          </div>
          <Skeleton className="h-2.5 w-16 sm:w-20 mt-2 opacity-80" />
        </div>
      ))}
    </div>
  );
}

/**
 * Reusable Table Skeleton
 * Light grey table container with light header and shimmering cell rows
 */
export function TableSkeleton({
  columns = 7,
  rows = 5,
  showHeader = true,
  className = ''
}) {
  const colCount = typeof columns === 'number' ? columns : columns.length;
  const colHeaders = Array.isArray(columns) ? columns : null;

  // Stagger cell widths for natural variation
  const widths = ['w-3/4', 'w-1/2', 'w-4/5', 'w-2/3', 'w-3/5', 'w-5/6', 'w-1/3'];

  return (
    <div className={`bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden ${className}`}>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          {showHeader && (
            <thead className="border-b border-gray-100 text-gray-500 font-semibold uppercase text-[10px] tracking-wider bg-gray-50/60 select-none">
              <tr>
                {Array.from({ length: colCount }).map((_, cIdx) => (
                  <th key={cIdx} className="py-3.5 px-6">
                    {colHeaders && colHeaders[cIdx] ? (
                      <span className="text-gray-400 font-medium">{colHeaders[cIdx]}</span>
                    ) : (
                      <Skeleton className="h-3 w-16" />
                    )}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody className="divide-y divide-gray-100/80">
            {Array.from({ length: rows }).map((_, rIdx) => (
              <tr key={rIdx} className="hover:bg-slate-50/30">
                {Array.from({ length: colCount }).map((_, cIdx) => (
                  <td key={cIdx} className="py-4 px-6">
                    <Skeleton
                      className={`h-3 ${widths[(rIdx + cIdx) % widths.length]}`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Complete Standard Finance / Operations Page Skeleton
 */
export function FinancePageSkeleton({
  kpiCount = 5,
  kpiColumns,
  tableColumns = 8,
  tableRows = 6,
  showFilterBar = true
}) {
  return (
    <div className="space-y-6">
      {/* Top KPI Cards Skeleton */}
      {kpiCount > 0 && (
        <KpiCardsSkeleton count={kpiCount} columns={kpiColumns} />
      )}

      {/* Filter Bar Skeleton */}
      {showFilterBar && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <Skeleton className="h-9 w-64 rounded-xl" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-28 rounded-xl" />
            <Skeleton className="h-9 w-28 rounded-xl" />
            <Skeleton className="h-9 w-24 rounded-xl" />
          </div>
        </div>
      )}

      {/* Table Skeleton */}
      <TableSkeleton columns={tableColumns} rows={tableRows} />
    </div>
  );
}

/**
 * Reusable Detail Drawer / Panel Skeleton
 */
export function DetailDrawerSkeleton({ className = '' }) {
  return (
    <div className={`p-6 space-y-6 ${className}`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-gray-100">
        <div className="space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-3.5 w-32" />
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>

      {/* Key Metrics / Attributes Grid */}
      <div className="grid grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="p-3 bg-gray-50 rounded-xl space-y-1.5">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-100 pb-2">
        <Skeleton className="h-7 w-20 rounded-lg" />
        <Skeleton className="h-7 w-20 rounded-lg" />
        <Skeleton className="h-7 w-20 rounded-lg" />
      </div>

      {/* Content lines */}
      <div className="space-y-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    </div>
  );
}

export default Skeleton;
