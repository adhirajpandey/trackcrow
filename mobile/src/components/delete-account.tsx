import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { fetchGoogleClientId, fetchMe, postJson, type Credentials } from '../lib/api';
import { useCredentials } from '../lib/credentials';
import { getGoogleIdToken } from '../lib/google-sign-in';
import { colors } from '../theme';
import { ConfirmDialog } from './confirm-dialog';
import { useToast } from './toast-host';
import { ListRow } from './ui';

export function DeleteAccount({ credentials }: { credentials: Credentials }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const cache = useQueryClient();
  const { disconnect } = useCredentials();

  async function remove() {
    setBusy(true);
    try {
      const me = await fetchMe(credentials);
      const google = await getGoogleIdToken(await fetchGoogleClientId(credentials.apiUrl));
      if (google.status === 'cancelled') return;
      await postJson(credentials, '/api/account/delete', {
        account: me.uuid, idToken: google.idToken, confirmation: 'DELETE',
      });
      cache.clear();
      try {
        await disconnect();
        toast({ message: 'TrackCrow account deleted.' });
      } catch {
        toast({ message: 'Account deleted. Clear TrackCrow’s storage in Android settings to remove what’s left on this phone.' });
      }
    } catch {
      toast({ message: 'Couldn’t confirm deletion. Check your connection and choose the same Google account.' });
    } finally {
      setOpen(false);
      setBusy(false);
    }
  }

  return (
    <>
      <ListRow title="Delete account" subtitle="Erase everything you saved" titleColor={colors.mutedForeground}
        leading={<Trash2 size={20} color={colors.mutedForeground} />}
        disabled={busy} onPress={() => setOpen(true)} />
      <ConfirmDialog open={open} title="Delete your TrackCrow account?"
        message="This erases your payments, categories, rules and everything else in your account, on every device. It can’t be undone. Google will ask you to confirm it’s you."
        confirmLabel="Delete account" cancelLabel="Keep my account" destructive busy={busy}
        onConfirm={() => void remove()} onClose={() => setOpen(false)} />
    </>
  );
}
