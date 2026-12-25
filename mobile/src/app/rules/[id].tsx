import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, EllipsisVertical, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Modal, StyleSheet, Text, View } from 'react-native';
import { CategoryMark } from '../../components/category-mark';
import { CategorySheet } from '../../components/category-sheet';
import { ChoiceChip } from '../../components/choice-chip';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { useInvalidateRecipientsAndRules } from '../../components/recipients/shared';
import { StackScreen } from '../../components/screen';
import { SelectSheet } from '../../components/select-sheet';
import { StickySaveBar } from '../../components/sticky-save-bar';
import { TextEditSheet } from '../../components/text-edit-sheet';
import { useToast } from '../../components/toast-host';
import { RecipientPicker } from '../../components/transactions/recipient-picker';
import { TransactionSession, errorMessage } from '../../components/transactions/shared';
import {
  DetailRow,
  Group,
  HeaderIconButton,
  InfoNote,
  InlineError,
  ListRow,
  MARK_INSET,
  Panel,
  Skeleton,
  Toggle,
  type,
} from '../../components/ui';
import { fetchCategories } from '../../lib/api/categories';
import { ApiError, type Credentials } from '../../lib/api/client';
import { fetchRecipientDetail } from '../../lib/api/recipients';
import { createRule, deleteRule, fetchRule, updateRule, type Rule, type RuleInput } from '../../lib/api/rules';
import { categoryPath } from '../../lib/category-visuals';
import { queryKeys } from '../../lib/query-keys';
import { draftFromRule, newRuleDraft, ruleDraftInput, type RuleDraft } from '../../lib/rule-draft';
import { ruleSentence } from '../../lib/rule-summary';
import { colors } from '../../theme';

type Conflict = { uuid: string; name: string; input: RuleInput };

export default function RuleEditorScreen() {
  const params = useLocalSearchParams<{ id: string; recipientUuid?: string; enable?: string }>();
  const one = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);
  const id = one(params.id) ?? 'new';
  return (
    <TransactionSession>
      {(c) => (
        <Loader
          key={id}
          credentials={c}
          id={id}
          recipientUuid={one(params.recipientUuid)}
          enable={one(params.enable) === '1'}
        />
      )}
    </TransactionSession>
  );
}

function Loader({
  credentials: c,
  id,
  recipientUuid,
  enable,
}: {
  credentials: Credentials;
  id: string;
  recipientUuid?: string;
  enable: boolean;
}) {
  const isNew = id === 'new';
  const rule = useQuery({
    queryKey: [...queryKeys.rules(c.apiUrl), 'detail', id],
    enabled: !isNew,
    queryFn: ({ signal }) => fetchRule(c, id, signal),
    // The form copies this once, so it must never start from a rule kept from an earlier visit.
    gcTime: 0,
  });
  const recipient = useQuery({
    queryKey: queryKeys.recipient(c.apiUrl, recipientUuid ?? ''),
    enabled: isNew && Boolean(recipientUuid),
    queryFn: ({ signal }) => fetchRecipientDetail(c, recipientUuid!, signal),
  });
  const pending = isNew ? Boolean(recipientUuid) && recipient.isPending : rule.isPending;
  const failed = isNew ? recipient.isError : rule.isError;
  if (pending || failed) {
    return (
      <StackScreen title={isNew ? 'New rule' : 'Edit rule'} close={isNew} fallback="/rules">
        {pending ? (
          <Skeleton height={240} />
        ) : (
          <InlineError
            message={errorMessage(isNew ? recipient.error : rule.error)}
            onRetry={() => void (isNew ? recipient.refetch() : rule.refetch())}
          />
        )}
      </StackScreen>
    );
  }
  const draft = rule.data ? draftFromRule(rule.data) : newRuleDraft(recipient.data ?? null);
  return (
    <RuleForm
      credentials={c}
      rule={rule.data}
      initial={enable ? { ...draft, isEnabled: true } : draft}
    />
  );
}

function leaveEditor() {
  if (router.canGoBack()) router.back();
  else router.replace('/rules');
}

function isDraftDirty(draft: RuleDraft, initial: RuleDraft) {
  return (
    draft.name !== initial.name ||
    draft.recipient?.uuid !== initial.recipient?.uuid ||
    draft.actionType !== initial.actionType ||
    draft.categoryUuid !== initial.categoryUuid ||
    draft.subcategoryUuid !== initial.subcategoryUuid ||
    draft.isEnabled !== initial.isEnabled
  );
}

function RuleForm({ credentials: c, rule, initial }: { credentials: Credentials; rule?: Rule; initial: RuleDraft }) {
  const [draft, setDraft] = useState(initial);
  const [picker, setPicker] = useState<'recipient' | 'category' | null>(null);
  const [nameOpen, setNameOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [disabledExisting, setDisabledExisting] = useState(false);
  const toast = useToast();
  const invalidate = useInvalidateRecipientsAndRules(c.apiUrl);

  const categories = useQuery({
    queryKey: queryKeys.categories(c.apiUrl),
    queryFn: ({ signal }) => fetchCategories(c, signal),
  });

  // An empty name falls back to the recipient's name.
  const named = { ...draft, name: draft.name.trim() || (draft.recipient?.displayName.slice(0, 100) ?? '') };
  const input = ruleDraftInput(named, categories.data ?? []);
  const category = categories.data?.find((item) => item.uuid === draft.categoryUuid);
  const subcategory = category?.subcategories.find((item) => item.uuid === draft.subcategoryUuid);

  const save = useMutation({
    mutationFn: async ({ input, replaceUuid }: { input: RuleInput; replaceUuid?: string }) => {
      if (replaceUuid) {
        await updateRule(c, replaceUuid, { isEnabled: false });
        setDisabledExisting(true);
      }
      return rule ? updateRule(c, rule.uuid, input) : createRule(c, input);
    },
    onSuccess: (saved) => {
      toast({ message: saved.isEnabled ? 'Rule saved. New payments follow it.' : 'Rule saved. It’s paused for now.' });
      leaveEditor();
    },
    onError: (error, variables) => {
      if (error instanceof ApiError && error.code === 'RULE_RECIPIENT_CONFLICT') {
        const details = error.details as { existingRule?: { uuid?: string; name?: string } } | undefined;
        if (details?.existingRule?.uuid) {
          setConflict({
            uuid: details.existingRule.uuid,
            name: details.existingRule.name ?? 'Existing rule',
            input: variables.input,
          });
          return;
        }
      }
      setConflict(null);
    },
    onSettled: () => invalidate(),
  });

  const remove = useMutation({
    mutationFn: () => deleteRule(c, rule!.uuid),
    onSuccess: async () => {
      await invalidate();
      toast({ message: 'Rule deleted. Payments you already have stay where they are.' });
      leaveEditor();
    },
    onError: (error) => toast({ message: errorMessage(error) }),
  });

  const busy = save.isPending || remove.isPending;
  const dirty = isDraftDirty(draft, initial);

  const requestClose = useCallback(() => {
    if (busy) return;
    if (dirty) setDiscarding(true);
    else leaveEditor();
  }, [busy, dirty]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (picker || nameOpen || menuOpen || conflict || deleting || discarding) return false;
      requestClose();
      return true;
    });
    return () => subscription.remove();
  }, [picker, nameOpen, menuOpen, conflict, deleting, discarding, requestClose]);

  function change(patch: Partial<RuleDraft>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    save.reset();
  }
  // The server paused a broken rule, so giving it an action again also turns it back on.
  const repaired = rule?.actionStatus === 'NEEDS_REPAIR' ? { isEnabled: true } : {};

  const categoryLabel = category ? categoryPath(category.name, subcategory?.name) : null;
  const broken = rule?.actionStatus === 'NEEDS_REPAIR' && draft.actionType === 'CATEGORIZE' && !category;

  return (
    <StackScreen
      title={rule ? 'Edit rule' : 'New rule'}
      close={!rule}
      fallback="/rules"
      onBack={requestClose}
      actions={
        rule ? (
          <HeaderIconButton
            icon={EllipsisVertical}
            label="More actions"
            disabled={busy}
            onPress={() => setMenuOpen(true)}
          />
        ) : undefined
      }
      footer={
        <StickySaveBar
          label="Save rule"
          saving={save.isPending}
          disabled={!input || busy}
          onSave={() => {
            if (input) save.mutate({ input });
          }}
        />
      }
    >
      {rule && broken ? (
        <Panel tone="review" style={styles.notice}>
          <Text style={type.body}>
            {ruleSentence(rule)}. Choose a category or ignore new payments before saving.
          </Text>
        </Panel>
      ) : null}

      <View style={styles.sentenceBlock}>
        <Text style={type.label}>When a payment is to</Text>
        <Group>
          <ListRow
            title={draft.recipient?.displayName ?? 'Choose a recipient'}
            titleColor={draft.recipient ? undefined : colors.primaryInk}
            subtitle={draft.recipient ? undefined : 'Required'}
            trailing={<ChevronRight size={18} color={colors.mutedForeground} />}
            accessibilityLabel={`When a payment is to ${draft.recipient?.displayName ?? 'not chosen'}. Choose recipient`}
            disabled={busy}
            onPress={() => setPicker('recipient')}
          />
        </Group>
      </View>

      <View style={styles.sentenceBlock}>
        <View style={styles.chips}>
          <ChoiceChip
            label="File it under"
            selected={draft.actionType === 'CATEGORIZE'}
            disabled={busy}
            onPress={() => change({ actionType: 'CATEGORIZE' })}
          />
          <ChoiceChip
            label="Ignore it"
            selected={draft.actionType === 'IGNORE'}
            disabled={busy}
            onPress={() => change({ actionType: 'IGNORE', ...repaired })}
          />
        </View>

        {draft.actionType === 'CATEGORIZE' ? (
          <>
            <Group inset={MARK_INSET}>
              <ListRow
                leading={<CategoryMark category={category?.name ?? null} />}
                title={
                  categoryLabel ?? (categories.isPending ? 'Loading categories…' : 'Choose a category')
                }
                titleColor={categoryLabel ? undefined : colors.primaryInk}
                subtitle={categoryLabel ? undefined : 'Pick a category and subcategory'}
                trailing={<ChevronRight size={18} color={colors.mutedForeground} />}
                accessibilityLabel={`File it under ${categoryLabel ?? 'not chosen'}. Choose category`}
                disabled={busy || categories.isPending}
                onPress={() => setPicker('category')}
              />
            </Group>
            {categories.isError ? (
              <InlineError message={errorMessage(categories.error)} onRetry={() => void categories.refetch()} />
            ) : null}
            {draft.categoryUuid && !category && categories.isSuccess ? (
              <Text accessibilityRole="alert" style={type.error}>
                The saved category is unavailable. Choose a category.
              </Text>
            ) : null}
            {draft.subcategoryUuid && !subcategory && category ? (
              <Text accessibilityRole="alert" style={type.error}>
                The saved subcategory is unavailable. Choose a category or subcategory.
              </Text>
            ) : null}
          </>
        ) : (
          <InfoNote>
            New bank messages for this recipient won’t be added. Payments you already have stay where they are.
          </InfoNote>
        )}
      </View>

      <Group>
        <ListRow
          title={draft.isEnabled ? 'Rule is on' : 'Rule is paused'}
          subtitle="Applies to future bank messages"
          trailing={
            <Toggle
              accessibilityLabel="Rule is on"
              value={draft.isEnabled}
              disabled={busy}
              onValueChange={(isEnabled) => change({ isEnabled })}
            />
          }
        />
        <DetailRow
          label="Name"
          value={draft.name.trim() || null}
          placeholder={draft.recipient ? draft.recipient.displayName : 'Optional'}
          disabled={busy}
          onPress={() => setNameOpen(true)}
        />
      </Group>

      <InfoNote>Rules apply to future imports. Payments you already have stay where they are.</InfoNote>

      {save.isError ? (
        <Text accessibilityRole="alert" style={type.error}>
          {disabledExisting
            ? 'The previous rule was paused, but this rule was not saved. Try saving again or turn the previous rule back on. '
            : ''}
          {errorMessage(save.error)}
        </Text>
      ) : null}

      {picker === 'recipient' ? (
        <RecipientPicker
          credentials={c}
          onClose={() => setPicker(null)}
          onSelect={(recipient) => change({ recipient })}
        />
      ) : null}

      <CategorySheet
        open={picker === 'category'}
        categories={categories.data ?? []}
        selected={draft.categoryUuid}
        selectedSubcategory={draft.subcategoryUuid}
        onClose={() => setPicker(null)}
        onSelect={(categoryUuid, subcategoryUuid) => change({ categoryUuid, subcategoryUuid, ...repaired })}
      />

      <TextEditSheet
        open={nameOpen}
        title="Rule name"
        value={draft.name}
        placeholder={draft.recipient ? draft.recipient.displayName : 'Auto-filled from recipient'}
        maxLength={100}
        doneLabel="Done"
        validate={(value) => (value.trim().length > 100 ? 'Keep the name under 100 characters.' : undefined)}
        onDone={(name) => change({ name })}
        onClose={() => setNameOpen(false)}
      />

      <SelectSheet
        open={menuOpen}
        title="Rule actions"
        options={[
          {
            value: 'delete',
            label: 'Delete rule',
            description: 'Payments you already have stay where they are',
            icon: Trash2,
            destructive: true,
          },
        ]}
        onClose={() => setMenuOpen(false)}
        onSelect={(action) => {
          if (action === 'delete') setDeleting(true);
        }}
      />

      <ConfirmDialog
        open={Boolean(conflict)}
        title="Replace existing rule?"
        message={
          conflict
            ? `Pause "${conflict.name}" and save this rule for this recipient? Payments you already have stay where they are.`
            : ''
        }
        confirmLabel="Replace rule"
        busy={save.isPending}
        onClose={() => {
          setConflict(null);
          save.reset();
        }}
        onConfirm={() => {
          if (conflict) save.mutate({ input: conflict.input, replaceUuid: conflict.uuid });
        }}
      />

      <ConfirmDialog
        open={deleting}
        title="Delete rule?"
        message="Payments you already have stay where they are."
        confirmLabel="Delete rule"
        destructive
        busy={remove.isPending}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate()}
      />

      <ConfirmDialog
        open={discarding}
        title="Discard changes?"
        message="Your changes to this rule won’t be saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onClose={() => setDiscarding(false)}
        onConfirm={() => {
          setDiscarding(false);
          leaveEditor();
        }}
      />

      <Modal visible={busy && !conflict && !deleting} transparent statusBarTranslucent onRequestClose={() => undefined}>
        <View style={styles.overlay}>
          <Panel tone="paper" style={styles.saving}>
            <Text style={type.body}>Saving rule…</Text>
          </Panel>
        </View>
      </Modal>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  notice: { padding: 14 },
  sentenceBlock: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.scrim,
  },
  saving: { padding: 20 },
});
