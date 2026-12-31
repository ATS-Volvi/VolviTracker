import React from 'react';
import GenerateInvoiceModal from './GenerateInvoiceModal';

export const EditInvoiceModal = ({
  isOpen,
  onClose,
  onSave,
  invoice = null,
  clientPos = [],
  lockedPeriods = [],
  isSubmitting = false,
}) => {
  if (!isOpen || !invoice) return null;

  return (
    <GenerateInvoiceModal
      isOpen={isOpen}
      onClose={onClose}
      onSave={onSave}
      editingInvoice={invoice}
      clientPos={clientPos}
      lockedPeriods={lockedPeriods}
      isSubmitting={isSubmitting}
    />
  );
};

export default EditInvoiceModal;
