import React, { useEffect } from 'react';
import FinanceStatusBadge from './FinanceStatusBadge';

/**
 * Enterprise Financial Record Detail Drawer (Slide-Over)
 */
export default function FinanceDetailDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  status,
  badge,
  actions = [],
  children
}) {
  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-xl bg-white shadow-2xl flex flex-col border-l border-gray-200 animate-in slide-in-from-right duration-250">
          {/* Drawer Header */}
          <div className="px-6 py-5 border-b border-gray-100 bg-gray-50/50 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h2 className="text-lg font-bold text-gray-900 font-display tracking-tight">
                  {title}
                </h2>
                {status && <FinanceStatusBadge status={status} size="sm" />}
                {badge && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    {badge}
                  </span>
                )}
              </div>
              {subtitle && <p className="text-xs text-gray-500 font-medium">{subtitle}</p>}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition cursor-pointer"
              title="Close drawer (Esc)"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Action Toolbar */}
          {actions && actions.length > 0 && (
            <div className="px-6 py-3 border-b border-gray-100 bg-white flex items-center gap-2 flex-wrap">
              {actions.map((act, idx) => {
                const isDanger = act.variant === 'danger';
                const isPrimary = act.variant === 'primary';

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={act.onClick}
                    disabled={act.disabled}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                      act.disabled ? 'opacity-50 cursor-not-allowed' : ''
                    } ${
                      isDanger
                        ? 'text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200'
                        : isPrimary
                        ? 'text-white bg-gray-900 hover:bg-gray-800'
                        : 'text-gray-700 bg-white hover:bg-gray-50 border border-gray-200'
                    }`}
                  >
                    {act.icon && (
                      <span className="material-symbols-outlined text-[15px]">{act.icon}</span>
                    )}
                    <span>{act.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
