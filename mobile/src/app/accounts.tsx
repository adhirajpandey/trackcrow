import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Banknote, CreditCard, Landmark, Pencil, Wallet } from 'lucide-react-native';
import { StackScreen } from '../components/screen';
import { TextEditSheet } from '../components/text-edit-sheet';
import { EmptyState } from '../components/empty-state';
import { useToast } from '../components/toast-host';
import { TransactionSession, errorMessage, useInvalidateLedger } from '../components/transactions/shared';
import { Button, Group, InlineError, ListRow, Skeleton } from '../components/ui';
import { fetchAccounts, createAccount, updateAccount, type Account } from '../lib/api/accounts';
import { ApiError, type Credentials } from '../lib/api/client';
import { queryKeys } from '../lib/query-keys';
import { colors } from '../theme';

/** Accounts only have a name, so the icon goes by what it says. */
function accountIcon(name: string) {
  if (/\bcash\b/i.test(name)) return Banknote;
  if (/\bcard\b/i.test(name)) return CreditCard;
  if (/\bwallet\b/i.test(name)) return Wallet;
  return Landmark;
}

export default function AccountsScreen() {
  return <TransactionSession>{(credentials) => <Accounts credentials={credentials} />}</TransactionSession>;
}
function Accounts({ credentials: c }: { credentials: Credentials }) {
  const client = useQueryClient();
  const invalidate = useInvalidateLedger(c);
  const toast = useToast();
  const accounts = useQuery({
    queryKey: queryKeys.accounts(c.apiUrl),
    queryFn: ({ signal }) => fetchAccounts(c, signal),
  });
  const [editor, setEditor] = useState<Account | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(name: string) {
    if (!editor || busy) return;
    setBusy(true);
    try {
      if (editor === 'new') await createAccount(c, name);
      else await updateAccount(c, editor.uuid, name);
      await Promise.all([client.invalidateQueries({ queryKey: queryKeys.accounts(c.apiUrl) }), invalidate()]);
      toast({ message: editor === 'new' ? 'Account added.' : 'Account renamed.' });
    } catch (caught) {
      toast({
        message:
          caught instanceof ApiError && caught.status === 409
            ? 'You already have an account with this name. Choose another.'
            : errorMessage(caught),
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <StackScreen
      title="Accounts"
      fallback="/(tabs)/more"
      actions={
        <Button
          label="Add account"
          variant="quiet"
          compact
          disabled={busy}
          onPress={() => setEditor('new')}
        />
      }
    >
      {accounts.isPending ? (
        <Skeleton height={160} />
      ) : accounts.isError ? (
        <InlineError message={errorMessage(accounts.error)} onRetry={() => void accounts.refetch()} />
      ) : !accounts.data.length ? (
        <EmptyState
          icon={Landmark}
          title="No accounts yet"
          message="Add the bank accounts and cards you pay with."
        />
      ) : (
        <Group inset={50}>
          {accounts.data.map((account) => {
            const Icon = accountIcon(account.name);
            return (
              <ListRow
                key={account.uuid}
                title={account.name.trim() || 'Unnamed account'}
                leading={<Icon size={22} color={colors.foreground} />}
                trailing={<Pencil size={18} color={colors.mutedForeground} />}
                accessibilityHint="Rename account"
                disabled={busy}
                onPress={() => setEditor(account)}
              />
            );
          })}
        </Group>
      )}
      {editor ? (
        <TextEditSheet
          open
          title={editor === 'new' ? 'Add account' : 'Rename account'}
          value={editor === 'new' ? '' : editor.name}
          placeholder="Everyday savings"
          maxLength={100}
          validate={(value) => {
            const name = value.trim().replace(/\s+/g, ' ');
            if (!name) return 'Enter an account name.';
            if (
              accounts.data?.some(
                (account) =>
                  (editor === 'new' || account.uuid !== editor.uuid) &&
                  account.name.toLowerCase() === name.toLowerCase(),
              )
            )
              return 'You already have an account with this name. Choose another.';
          }}
          onDone={(value) => void save(value.trim())}
          onClose={() => setEditor(null)}
        />
      ) : null}
    </StackScreen>
  );
}
