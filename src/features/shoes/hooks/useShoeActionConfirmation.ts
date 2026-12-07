import { useRef, useState } from 'react';

interface ConfirmationDialog<T> {
  confirmation: T;
  // Keep the last confirmation while the native modal animates out.
  status: 'open' | 'confirming' | 'hidden';
}

export function useShoeActionConfirmation<T extends { action: string }>(
  applyConfirmation: (confirmation: T) => Promise<unknown>,
) {
  const [dialog, setDialog] = useState<ConfirmationDialog<T> | null>(null);
  const currentDialog = useRef<ConfirmationDialog<T> | null>(null);

  function updateDialog(next: ConfirmationDialog<T>) {
    currentDialog.current = next;
    setDialog(next);
  }

  function showConfirmation(confirmation: T) {
    updateDialog({ confirmation, status: 'open' });
  }

  function cancelConfirmation() {
    const current = currentDialog.current;
    if (!current || current.status === 'hidden' || current.confirmation !== dialog?.confirmation) {
      return;
    }
    updateDialog({ ...current, status: 'hidden' });
  }

  async function confirmShoeAction() {
    if (!dialog || currentDialog.current !== dialog || dialog.status !== 'open') return;

    const pendingDialog: ConfirmationDialog<T> = { ...dialog, status: 'confirming' };
    updateDialog(pendingDialog);

    try {
      await applyConfirmation(dialog.confirmation);
      if (currentDialog.current === pendingDialog) {
        updateDialog({ ...pendingDialog, status: 'hidden' });
      }
    } catch (error) {
      console.error(
        '[useShoeActionConfirmation] 신발 상태 변경 실패:',
        dialog.confirmation.action,
        error,
      );
      if (currentDialog.current === pendingDialog) updateDialog({ ...dialog });
    }
  }

  return { dialog, showConfirmation, cancelConfirmation, confirmShoeAction };
}
