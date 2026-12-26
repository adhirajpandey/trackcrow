import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { Credentials } from '../../lib/api/client';
import { updateRecipient } from '../../lib/api/recipients';
import { TextEditSheet } from '../text-edit-sheet';
import { useToast } from '../toast-host';
import { errorMessage } from '../transactions/shared';
import { TextLink } from '../ui';
import { useInvalidateRecipientsAndRules } from './shared';

/** Some bank messages hold only a UPI ID. Naming it once names every payment to it, past and future. */
export function NamePayee({
  credentials: c,
  recipientUuid,
  name,
  disabled = false,
}: {
  credentials: Credentials;
  recipientUuid: string;
  name: string;
  disabled?: boolean;
}) {
  const toast = useToast();
  const invalidate = useInvalidateRecipientsAndRules(c.apiUrl);
  const [open, setOpen] = useState(false);
  const save = useMutation({
    mutationFn: (displayName: string) => updateRecipient(c, recipientUuid, { displayName }),
    onSuccess: (_result, displayName) => toast({ message: `${name} is now ${displayName}.` }),
    onError: (error) => toast({ message: errorMessage(error) }),
    onSettled: () => invalidate(),
  });
  if (!name.includes('@')) return null;
  return (
    <>
      <TextLink label="Give it a name" accessibilityLabel={`Give ${name} a name`} disabled={disabled || save.isPending} onPress={() => setOpen(true)} />
      <TextEditSheet
        open={open}
        title="Who is this?"
        value=""
        placeholder="A shop or a person"
        maxLength={200}
        validate={(value) => (value.trim() ? undefined : 'Enter a name.')}
        onDone={(value) => save.mutate(value.trim())}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
