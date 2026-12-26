import { bankSms } from '../../lib/capabilities';
import { DeleteAccount } from '../../components/delete-account';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import {
  Activity,
  ChevronRight,
  ClipboardPaste,
  Landmark,
  ShieldCheck,
  LogOut,
  MessageSquareText,
  RotateCcw,
  SlidersHorizontal,
  Tags,
  UserRound,
  UsersRound,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, View } from 'react-native';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { ExpensePlaceRow } from '../../components/expense-place';
import { PaymentLocationRow } from '../../components/payment-location';
import { TabScreen } from '../../components/screen';
import { useRuleCount } from '../../components/rules/use-rule-count';
import { useToast } from '../../components/toast-host';
import { Chip, DetailRow, Group, ListRow, SectionHeader, Skeleton } from '../../components/ui';
import { useCredentials } from '../../lib/credentials';
import { importStatus } from '../../lib/import-status';
import { DEFAULT_API_URL, onboarding, useSetupMode } from '../../lib/onboarding';
import { useSmsIngestion } from '../../lib/sms-ingestion';
import { colors, space } from '../../theme';

const pages: [string, string, Href, LucideIcon][] = [
  ['Recipients', 'Names, aliases and payment history', '/recipients', UsersRound],
  ['Rules', 'File or ignore future payments', '/rules', WandSparkles],
  ['Categories', 'Organize your spending', '/categories', Tags],
  ['Accounts', 'Name the accounts you pay from', '/accounts', Landmark],
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <SectionHeader title={title} />
      <Group inset={50}>{children}</Group>
    </View>
  );
}
function Row({
  icon: Icon,
  title,
  subtitle,
  value,
  badge,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  value?: string;
  badge?: string;
  onPress?: () => void;
}) {
  return (
    <ListRow
      leading={<Icon size={22} color={colors.foreground} />}
      title={title}
      subtitle={subtitle}
      value={value}
      onPress={onPress}
      trailing={
        <>
          {badge ? (
            <View>
              <Chip tone="uncategorized" label={badge} />
            </View>
          ) : null}
          {onPress ? <ChevronRight size={18} color={colors.mutedForeground} /> : null}
        </>
      }
    />
  );
}

export default function MoreScreen() {
  const { state, disconnect } = useCredentials();
  const saved = state.status === 'ready' ? state.credentials : null;
  const apiUrl = saved?.apiUrl ?? DEFAULT_API_URL;
  const setup = useSetupMode(apiUrl);
  const sms = useSmsIngestion();
  const status = importStatus(sms, Boolean(saved), setup.mode === 'sms');
  const broken = useRuleCount(saved, 'needsRepair').data ?? 0;
  const cache = useQueryClient();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const signIn = () => router.push('/settings');

  async function signOut() {
    setBusy(true);
    try {
      if ((await disconnect()) === 'failed')
        toast({ message: 'Signed out here, but the server token could not be revoked.' });
    } catch {
      toast({ message: 'Signed out, but this phone could not clear its saved credentials.' });
    } finally {
      cache.clear();
      setBusy(false);
      setConfirm(false);
    }
  }
  async function restart() {
    try {
      await onboarding.clear(apiUrl);
      router.push('/onboarding');
    } catch {
      toast({ message: 'Could not restart setup. Try again.' });
    }
  }
  return (
    <TabScreen title="More">
      <View style={{ gap: space.section }}>
        {state.status === 'loading' ? (
          <Skeleton height={62} />
        ) : (
          <Group>
            <Row
              icon={UserRound}
              title={saved ? 'Account' : 'Sign in'}
              subtitle={
                saved?.method === 'google'
                  ? saved.email
                  : saved
                    ? 'Connected with an access token'
                    : 'Open your TrackCrow ledger'
              }
              onPress={saved ? undefined : signIn}
            />
          </Group>
        )}
        <Section title="Manage">
          {pages.map(([title, subtitle, href, icon]) => (
            <Row
              key={title}
              title={title}
              subtitle={subtitle}
              icon={icon}
              badge={href === '/rules' && broken ? `${broken} to fix` : undefined}
              onPress={() => router.push(href)}
            />
          ))}
        </Section>
        <Section title={bankSms ? 'Import' : 'Adding payments'}>
          {!bankSms ? null : setup.ready && sms.ready ? (
            <Row
              title="Bank SMS"
              icon={MessageSquareText}
              subtitle={status.message}
              value={status.label}
              onPress={
                status.action === 'signin'
                  ? signIn
                  : status.action === 'details'
                    ? () => router.push('/diagnostics')
                    : restart
              }
            />
          ) : (
            <Skeleton height={62} />
          )}
          {bankSms ? <PaymentLocationRow /> : null}
          <Row title="Paste a bank message" icon={ClipboardPaste} onPress={() => router.push('/transactions/message')} />
          {bankSms ? null : <ExpensePlaceRow />}
        </Section>
        <Section title="App">
          {bankSms ? <Row title="Run setup again" icon={RotateCcw} onPress={restart} /> : null}
          {bankSms ? <Row title="Diagnostics" icon={Activity} onPress={() => router.push('/diagnostics')} /> : null}
          <Row
            title="Advanced"
            subtitle="Server and access token"
            icon={SlidersHorizontal}
            onPress={() => router.push({ pathname: '/settings', params: { advanced: '1' } })}
          />
          <Row title="Privacy policy" icon={ShieldCheck}
            onPress={() => void Linking.openURL(`${apiUrl}/privacy`).catch(() => toast({ message: 'Could not open the privacy policy.' }))} />
          <DetailRow
            label="Version"
            value={`${Constants.expoConfig?.version ?? 'Unknown'} (${Constants.platform?.android?.versionCode ?? Constants.expoConfig?.android?.versionCode ?? '?'})`}
          />
        </Section>
        {saved ? (
          <ListRow
            title="Sign out"
            titleColor={colors.destructiveInk}
            leading={<LogOut size={20} color={colors.destructiveInk} />}
            disabled={busy}
            onPress={() => setConfirm(true)}
          />
        ) : null}
        {saved ? <DeleteAccount credentials={saved} /> : null}
      </View>
      <ConfirmDialog
        open={confirm}
        title="Sign out?"
        message={bankSms ? 'Unsent bank SMS on this phone will be cleared. Your saved payments will stay in your account.' : 'Your saved payments will stay in your account.'}
        confirmLabel="Sign out"
        destructive
        busy={busy}
        onConfirm={() => void signOut()}
        onClose={() => setConfirm(false)}
      />
    </TabScreen>
  );
}
