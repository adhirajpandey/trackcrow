import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useState } from 'react';
import { Sheet } from '../sheet';
import { FormField, FormInput } from '../form-controls';
import { Button } from '../ui';
import { errorMessage } from '../transactions/shared';
import { ApiError } from '../../lib/api/client';

export function NameSheet({
  title,
  initialName = '',
  maxLength,
  onSave,
  onClose,
}: {
  title: string;
  initialName?: string;
  maxLength: number;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // The sheet slides away before its owner drops it. Dropping an open sheet leaves it stuck on screen.
  const [open, setOpen] = useState(true);
  async function save() {
    if (busy || !open || !name.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      await onSave(name.trim());
      setOpen(false);
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.status === 409
          ? 'This name already exists. Choose another name.'
          : errorMessage(caught),
      );
    }
    setBusy(false);
  }
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <BottomSheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16 }}>
        <FormField label="Name" error={error}>
          <FormInput
            inSheet
            accessibilityLabel="Name"
            value={name}
            onChangeText={(value) => {
              setName(value);
              setError(undefined);
            }}
            maxLength={maxLength}
            editable={!busy}
            autoFocus
          />
        </FormField>
        <Button
          label={busy ? 'Saving…' : 'Save'}
          disabled={busy || !open || !name.trim()}
          onPress={() => void save()}
        />
      </BottomSheetScrollView>
    </Sheet>
  );
}
