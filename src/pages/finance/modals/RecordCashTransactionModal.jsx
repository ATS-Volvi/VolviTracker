import React, { useState, useEffect, useMemo, useRef } from 'react';
import { convertToUsd, getExchangeRate } from '../financeCalcs';
import { useData } from '../../../context/DataContext';

const CURRENCIES = ['INR', 'USD', 'AED', 'SAR', 'EUR', 'GBP'];
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const parseInvoiceAttachment = (notes) => {
  if (!notes || typeof notes !== 'string') return null;
  try {
    const parsed = JSON.parse(notes);
    if (parsed && parsed.invoiceFileName) {
      return {
        name: parsed.invoiceFileName,
        type: parsed.invoiceFileType || '',
        dataUrl: parsed.invoiceFileData || ''
      };
    }
  } catch {
    // Plain text notes, not an attachment payload
  }
  return null;
};

export const RecordCashTransactionModal = ({
  isOpen,
  onClose,
  accounts = [],
  employees: employeesProp = null,
  exchangeRates = {},
  onSave,
  initialType = 'Inflow',
  initialCurrency = 'INR',
  editingTxn = null
}) => {
  const dataCtx = useData();
  const employees = useMemo(() => {
    const list = Array.isArray(employeesProp) ? employeesProp : (dataCtx?.employees || []);
    return [...list]
      .filter((e) => e && e.fullName)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [employeesProp, dataCtx?.employees]);

  const fileInputRef = useRef(null);

  const [entryType, setEntryType] = useState('Inflow'); // 'Inflow' (Credit) | 'Outflow' (Debit)
  const [employee, setEmployee] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [reference, setReference] = useState('');
  const [amountNative, setAmountNative] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [description, setDescription] = useState('');
  const [invoiceFile, setInvoiceFile] = useState(null); // { name, type, dataUrl }
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFileError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (editingTxn) {
      setEntryType(editingTxn.type === 'Inflow' ? 'Inflow' : 'Outflow');
      const existingEmp =
        editingTxn.employee ||
        (employees.some((e) => e.fullName === editingTxn.counterparty) ? editingTxn.counterparty : '');
      setEmployee(existingEmp || '');
      setDate(editingTxn.date || new Date().toISOString().split('T')[0]);
      setReference(editingTxn.reference || editingTxn.voucherNo || '');
      setAmountNative(editingTxn.amountNative != null ? String(editingTxn.amountNative) : '');
      setCurrency((editingTxn.currency || initialCurrency || 'INR').toUpperCase());
      setDescription(editingTxn.description || '');
      setInvoiceFile(parseInvoiceAttachment(editingTxn.notes));
      return;
    }

    setEntryType(initialType === 'Outflow' || initialType === 'ExtraPayment' ? 'Outflow' : 'Inflow');
    setEmployee('');
    setDate(new Date().toISOString().split('T')[0]);
    setReference('');
    setAmountNative('');
    setCurrency((initialCurrency || 'INR').toUpperCase());
    setDescription('');
    setInvoiceFile(null);
  }, [isOpen, initialType, initialCurrency, editingTxn, employees]);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) {
      setInvoiceFile(null);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileError('File exceeds the 10 MB limit.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setInvoiceFile({
        name: file.name,
        type: file.type,
        dataUrl: typeof reader.result === 'string' ? reader.result : ''
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveFile = () => {
    setInvoiceFile(null);
    setFileError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const num = parseFloat(amountNative);
    if (Number.isNaN(num) || num <= 0) return;

    const rate = getExchangeRate(currency, exchangeRates);
    const amountUsd = convertToUsd(num, currency, exchangeRates);
    const matchingAccount =
      accounts.find((a) => (a.currency || '').toUpperCase() === currency) || accounts[0];

    const isCredit = entryType === 'Inflow';
    const trimmedRef = reference.trim();
    const trimmedDesc = description.trim();
    const trimmedEmp = employee.trim();

    let notesValue = editingTxn?.notes || '';
    if (invoiceFile) {
      notesValue = JSON.stringify({
        invoiceFileName: invoiceFile.name,
        invoiceFileType: invoiceFile.type,
        invoiceFileData: invoiceFile.dataUrl
      });
    } else if (parseInvoiceAttachment(notesValue)) {
      notesValue = '';
    }

    const savedTxn = {
      ...(editingTxn || {}),
      id: editingTxn?.id || `CB-TXN-${Date.now()}`,
      voucherNo: trimmedRef || editingTxn?.voucherNo || `CB-${Date.now()}`,
      date,
      type: entryType,
      category: editingTxn?.category || (isCredit ? 'Manual Credit' : 'Manual Debit'),
      accountId: editingTxn?.accountId || matchingAccount?.id || '',
      accountName: editingTxn?.accountName || matchingAccount?.accountName || `${currency} Account`,
      entity: editingTxn?.entity || matchingAccount?.entity || 'Volvitech',
      counterparty: trimmedEmp || editingTxn?.counterparty || '',
      employee: trimmedEmp,
      description: trimmedDesc || (isCredit ? 'Manual credit entry' : 'Manual debit entry'),
      reference: trimmedRef,
      paymentMode: editingTxn?.paymentMode || 'Bank Transfer',
      currency,
      exchangeRate: rate,
      amountNative: num,
      amountUsd,
      status: editingTxn?.status || 'Reconciled',
      notes: notesValue
    };

    onSave(savedTxn);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-fade-in text-left">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200/80 animate-slide-up">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between">
          <div>
            <h3 className="text-xl font-extrabold text-slate-900 font-display tracking-tight">
              {editingTxn ? 'Edit Cash Book Entry' : 'Add Cash Book Entry'}
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Record a manual credit or debit
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            aria-label="Close modal"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Entry type */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Entry type
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setEntryType('Inflow')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-sm font-semibold border transition-all cursor-pointer ${
                  entryType === 'Inflow'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200/90 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">south_west</span>
                <span>Credit</span>
              </button>

              <button
                type="button"
                onClick={() => setEntryType('Outflow')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-sm font-semibold border transition-all cursor-pointer ${
                  entryType !== 'Inflow'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200/90 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">north_east</span>
                <span>Debit</span>
              </button>
            </div>
          </div>

          {/* Employee (optional) */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Employee (optional)
            </label>
            <select
              value={employee}
              onChange={(e) => setEmployee(e.target.value)}
              className="input-field"
            >
              <option value="">Select employee</option>
              {employee && !employees.some((e) => e.fullName === employee) && (
                <option value={employee}>{employee}</option>
              )}
              {employees.map((emp) => (
                <option key={emp.id} value={emp.fullName}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          </div>

          {/* Date & Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="input-field"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Reference
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Receipt, cheque, or transfer no."
                className="input-field"
              />
            </div>
          </div>

          {/* Amount & Currency */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Amount
              </label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={amountNative}
                onChange={(e) => setAmountNative(e.target.value)}
                placeholder="0.00"
                className="input-field font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="input-field font-semibold"
              >
                {CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What was this transaction for?"
              className="input-field resize-y"
              required
            />
          </div>

          {/* Invoice file (optional) */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Invoice file (optional)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={handleFileChange}
              className="w-full border border-slate-200/90 rounded-xl px-3 py-2 text-sm text-slate-600 bg-white file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 transition cursor-pointer"
            />
            {invoiceFile && (
              <div className="mt-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-700">
                <span className="truncate font-medium flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-blue-600">attach_file</span>
                  {invoiceFile.name}
                </span>
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="text-slate-400 hover:text-rose-600 transition shrink-0"
                  title="Remove file"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            )}
            {fileError ? (
              <p className="text-xs text-rose-600 mt-1.5 font-medium">{fileError}</p>
            ) : (
              <p className="text-xs text-slate-400 mt-1.5">PDF, JPG, or PNG, up to 10 MB.</p>
            )}
          </div>

          {/* Footer Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
            >
              {editingTxn ? 'Save changes' : 'Save entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RecordCashTransactionModal;
