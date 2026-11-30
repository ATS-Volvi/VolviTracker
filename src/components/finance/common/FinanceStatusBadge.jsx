import React from 'react';

/**
 * Standardized financial status badge for AR & AP.
 * Features clean, restrained enterprise typography, subtle borders, and color-coded status dots.
 */
export default function FinanceStatusBadge({ status, size = 'sm', className = '' }) {
  const norm = String(status || '').trim().toLowerCase();

  let styles = {
    bg: 'bg-gray-50',
    text: 'text-gray-700',
    border: 'border-gray-200',
    dot: 'bg-gray-400',
    label: status || 'Pending'
  };

  if (['paid', 'settled', 'full', 'fulfilled', 'reconciled', 'allocated'].includes(norm)) {
    styles = {
      bg: 'bg-emerald-50/80',
      text: 'text-emerald-700',
      border: 'border-emerald-200/60',
      dot: 'bg-emerald-500',
      label: status || 'Allocated'
    };
  } else if (['partially paid', 'partially allocated', 'partial', 'in progress'].includes(norm)) {
    styles = {
      bg: 'bg-amber-50/80',
      text: 'text-amber-700',
      border: 'border-amber-200/60',
      dot: 'bg-amber-500',
      label: status || 'Partially Allocated'
    };
  } else if (['unpaid', 'unallocated', 'pending', 'open', 'active'].includes(norm)) {
    styles = {
      bg: 'bg-blue-50/80',
      text: 'text-blue-700',
      border: 'border-blue-200/60',
      dot: 'bg-blue-500',
      label: status || 'Unallocated'
    };
  } else if (['overdue', 'late', 'defaulted'].includes(norm)) {
    styles = {
      bg: 'bg-rose-50/80',
      text: 'text-rose-700',
      border: 'border-rose-200/60',
      dot: 'bg-rose-500',
      label: status || 'Overdue'
    };
  } else if (['void', 'voided', 'cancelled'].includes(norm)) {
    styles = {
      bg: 'bg-slate-100',
      text: 'text-slate-600 line-through',
      border: 'border-slate-300',
      dot: 'bg-slate-400',
      label: status || 'Void'
    };
  } else if (['verified & approved', 'approved', 'matched'].includes(norm)) {
    styles = {
      bg: 'bg-teal-50',
      text: 'text-teal-700',
      border: 'border-teal-200',
      dot: 'bg-teal-500',
      label: status || 'Approved'
    };
  } else if (['variance hold', 'hold', 'discrepancy'].includes(norm)) {
    styles = {
      bg: 'bg-orange-50',
      text: 'text-orange-700',
      border: 'border-orange-200',
      dot: 'bg-orange-500',
      label: status || 'Variance Hold'
    };
  } else if (['draft'].includes(norm)) {
    styles = {
      bg: 'bg-zinc-100',
      text: 'text-zinc-600',
      border: 'border-zinc-200',
      dot: 'bg-zinc-400',
      label: 'Draft'
    };
  }

  const sizeClasses = size === 'xs'
    ? 'text-[10px] px-1.5 py-0.5 gap-1 font-semibold'
    : size === 'md'
    ? 'text-xs px-2.5 py-1 gap-1.5 font-bold'
    : 'text-[11px] px-2 py-0.5 gap-1.5 font-semibold';

  return (
    <span
      className={`inline-flex items-center rounded-md border tracking-tight select-none ${styles.bg} ${styles.text} ${styles.border} ${sizeClasses} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dot}`} />
      <span>{styles.label}</span>
    </span>
  );
}
