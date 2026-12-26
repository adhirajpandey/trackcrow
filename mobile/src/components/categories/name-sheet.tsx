import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useState } from 'react';
import { Sheet } from '../sheet';
import { FormField, FormInput } from '../form-controls';
import { Button } from '../ui';
import { errorMessage } from '../transactions/shared';
import { ApiError } from '../../lib/api/client';

type NameProps = {
  initialName?: string;
  maxLength: number;
  onSave: (name: string) => Promise<void>;
};

/** The field and its button, for a sheet that is already open. Never open a second sheet over it. */
export function NameForm({ initialName = '', maxLength, onSave, onSaved }: NameProps & { onSaved?: () => void }) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved'>('editing');
  const idle = status === 'editing';
  async function save() {
    if (!idle || !name.trim()) return;
    setStatus('saving');
    setError(undefined);
    try {
      await onSave(name.trim());
      setStatus('saved');
      onSaved?.();
    } catch (caught) {
      setStatus('editing');
      setError(
        caught instanceof ApiError && caught.status === 409
          ? 'You already have this name. Choose another.'
          : errorMessage(caught),
      );
    }
  }
  return (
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
          editable={idle}
          autoFocus
        />
      </FormField>
      <Button label={idle ? 'Save' : 'Saving…'} disabled={!idle || !name.trim()} onPress={() => void save()} />
    </BottomSheetScrollView>
  );
}

export function NameSheet({ title, onClose, ...form }: NameProps & { title: string; onClose: () => void }) {
  // The sheet slides away before its owner drops it. Dropping an open sheet leaves it stuck on screen.
  const [open, setOpen] = useState(true);
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <NameForm {...form} onSaved={() => setOpen(false)} />
    </Sheet>
  );
}
