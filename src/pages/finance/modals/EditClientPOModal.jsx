import React from 'react';
import RegisterClientPOModal from './RegisterClientPOModal';

export const EditClientPOModal = ({
  isOpen,
  onClose,
  onSave,
  clientPo = null,
  lockedPeriods = [],
  isSubmitting = false,
}) => {
  if (!isOpen || !clientPo) return null;

  return (
    <RegisterClientPOModal
      isOpen={isOpen}
      onClose={onClose}
      onSave={onSave}
      editingPo={clientPo}
      lockedPeriods={lockedPeriods}
      isSubmitting={isSubmitting}
    />
  );
};

export default EditClientPOModal;
