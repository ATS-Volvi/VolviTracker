import React, { useState, useMemo } from 'react';
import FinanceEmptyState from './FinanceEmptyState';

/**
 * Enterprise Finance Data Table
 * Features column sorting, pagination, empty states, and row click handling.
 */
export default function FinanceDataTable({
  columns = [],
  data = [],
  keyField = 'id',
  loading = false,
  pagination = true,
  defaultPageSize = 10,
  pageSizeOptions = [10, 25, 50],
  emptyTitle = 'No records found',
  emptyDescription = 'There are no records to display.',
  emptyAction,
  emptyIcon = 'receipt_long',
  onRowClick,
  rowClassName,
  className = ''
}) {
  const [sortField, setSortField] = useState('');
  const [sortDirection, setSortDirection] = useState('asc'); // 'asc' | 'desc'
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  // Sorting
  const sortedData = useMemo(() => {
    if (!sortField) return data;
    return [...data].sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      // Handle numbers
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
      }

      // Handle strings
      aVal = String(aVal || '').toLowerCase();
      bVal = String(bVal || '').toLowerCase();
      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [data, sortField, sortDirection]);

  // Pagination
  const totalRecords = sortedData.length;
  const totalPages = Math.ceil(totalRecords / pageSize) || 1;
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedData = useMemo(() => {
    if (!pagination) return sortedData;
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, pagination, safePage, pageSize]);

  const handleSort = (col) => {
    if (!col.sortable && col.sortable !== undefined) return;
    const field = col.key;
    if (sortField === field) {
      if (sortDirection === 'asc') setSortDirection('desc');
      else {
        setSortField('');
        setSortDirection('asc');
      }
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const visibleColumns = columns.filter((col) => !col.hidden);

  return (
    <div className={`bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden ${className}`}>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-gray-100 text-gray-500 font-semibold uppercase text-[10px] tracking-wider bg-gray-50/50 select-none">
            <tr>
              {visibleColumns.map((col) => {
                const isSorted = sortField === col.key;
                const isSortable = col.sortable !== false;
                const alignClass = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';

                return (
                  <th
                    key={col.key}
                    onClick={() => isSortable && handleSort(col)}
                    className={`py-3.5 px-6 font-semibold ${alignClass} ${
                      isSortable ? 'cursor-pointer hover:text-gray-900 transition' : ''
                    }`}
                    style={col.width ? { width: col.width } : undefined}
                  >
                    <div className={`inline-flex items-center gap-1.5 ${col.align === 'right' ? 'justify-end' : ''}`}>
                      <span>{col.label}</span>
                      {isSortable && (
                        <span className="material-symbols-outlined text-[14px]">
                          {isSorted
                            ? sortDirection === 'asc'
                              ? 'arrow_upward'
                              : 'arrow_downward'
                            : 'unfold_more'}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100/80">
            {loading ? (
              // Loading Skeleton Rows with smooth shimmer
              [1, 2, 3, 4, 5, 6].map((i) => {
                const widths = ['w-3/4', 'w-1/2', 'w-4/5', 'w-2/3', 'w-3/5', 'w-5/6', 'w-1/3'];
                return (
                  <tr key={i} className="hover:bg-slate-50/20">
                    {visibleColumns.map((col, cIdx) => {
                      const widthClass = widths[(i + cIdx) % widths.length];
                      const alignClass = col.align === 'right' ? 'justify-end' : col.align === 'center' ? 'justify-center' : '';
                      return (
                        <td key={cIdx} className="py-4 px-6">
                          <div className={`flex items-center ${alignClass}`}>
                            <div className={`h-3 rounded-md animate-shimmer bg-slate-200/90 ${widthClass}`} />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            ) : paginatedData.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length} className="p-0">
                  <FinanceEmptyState
                    icon={emptyIcon}
                    title={emptyTitle}
                    description={emptyDescription}
                    action={emptyAction}
                  />
                </td>
              </tr>
            ) : (
              paginatedData.map((row, rIdx) => {
                const rowKey = row[keyField] || rIdx;
                const isClickable = Boolean(onRowClick);

                return (
                  <tr
                    key={rowKey}
                    onClick={() => onRowClick && onRowClick(row)}
                    className={`hover:bg-slate-50/70 transition group ${
                      isClickable ? 'cursor-pointer' : ''
                    } ${typeof rowClassName === 'function' ? rowClassName(row) : ''}`}
                  >
                    {visibleColumns.map((col) => {
                      const alignClass = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
                      const cellContent = col.render
                        ? col.render(row, rIdx)
                        : row[col.key] !== undefined && row[col.key] !== null
                        ? String(row[col.key])
                        : '—';

                      return (
                        <td key={col.key} className={`py-3.5 px-6 ${alignClass}`}>
                          {cellContent}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {pagination && !loading && totalRecords > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-6 py-3 border-t border-gray-100 text-xs text-gray-500 gap-3">
          <div className="flex items-center gap-3">
            <span>
              Showing <span className="font-bold text-gray-800">{(safePage - 1) * pageSize + 1}</span> to{' '}
              <span className="font-bold text-gray-800">{Math.min(safePage * pageSize, totalRecords)}</span> of{' '}
              <span className="font-bold text-gray-800">{totalRecords}</span> entries
            </span>

            {pageSizeOptions.length > 1 && (
              <div className="flex items-center gap-1.5 ml-2">
                <span className="text-[11px] text-gray-400">Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="text-xs bg-white border border-gray-200 rounded-lg px-2 py-0.5 text-gray-700 focus:outline-none cursor-pointer"
                >
                  {pageSizeOptions.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 self-end sm:self-auto">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              title="Previous Page"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_left</span>
            </button>

            <span className="px-2 text-xs font-semibold text-gray-700">
              Page {safePage} of {totalPages}
            </span>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              title="Next Page"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
