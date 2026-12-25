import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { EllipsisVertical, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CategoryMark } from '../components/category-mark';
import { StackScreen } from '../components/screen';
import { NameSheet } from '../components/categories/name-sheet';
import { ConfirmDialog } from '../components/confirm-dialog';
import { EmptyState } from '../components/empty-state';
import { SelectSheet } from '../components/select-sheet';
import { useToast } from '../components/toast-host';
import { TransactionSession, errorMessage, useInvalidateLedger } from '../components/transactions/shared';
import { Button, Group, InlineError, ListRow, Skeleton, type } from '../components/ui';
import * as api from '../lib/api/categories';
import type { Credentials } from '../lib/api/client';
import { queryKeys } from '../lib/query-keys';
import { colors, radii } from '../theme';

type Editor = { kind: 'category' | 'subcategory'; uuid?: string; name?: string; categoryUuid?: string };
type Removal = { kind: 'category' | 'subcategory' | 'reset'; uuid?: string; name?: string };
export default function CategoriesScreen() {
  return <TransactionSession>{(credentials) => <Categories credentials={credentials} />}</TransactionSession>;
}
function Categories({ credentials: c }: { credentials: Credentials }) {
  const client = useQueryClient();
  const invalidateLedger = useInvalidateLedger(c);
  const toast = useToast();
  const categories = useQuery({
    queryKey: queryKeys.categories(c.apiUrl),
    queryFn: ({ signal }) => api.fetchCategories(c, signal),
  });
  const [editor, setEditor] = useState<Editor | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [menu, setMenu] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  async function invalidate() {
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.categories(c.apiUrl) }),
      invalidateLedger(),
    ]);
  }
  async function save(name: string) {
    if (!editor || busy) return;
    setBusy(true);
    try {
      if (editor.kind === 'category') {
        if (editor.uuid) await api.updateCategory(c, editor.uuid, name);
        else await api.createCategory(c, name);
      } else {
        const input = { name, categoryUuid: editor.categoryUuid! };
        if (editor.uuid) await api.updateSubcategory(c, editor.uuid, input);
        else await api.createSubcategory(c, input);
      }
      await invalidate();
      toast({
        message: editor.uuid
          ? 'Name updated.'
          : `${editor.kind === 'category' ? 'Category' : 'Subcategory'} added.`,
      });
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!removal || busy) return;
    setBusy(true);
    try {
      if (removal.kind === 'reset') await api.resetCategories(c);
      else if (removal.kind === 'category') await api.deleteCategory(c, removal.uuid!);
      else await api.deleteSubcategory(c, removal.uuid!);
      setRemoval(null);
      await invalidate();
      toast({
        message:
          removal.kind === 'reset' ? 'Default categories restored.' : 'Deleted. Affected rules need repair.',
      });
    } catch (caught) {
      setRemoval(null);
      toast({ message: errorMessage(caught) });
    } finally {
      setBusy(false);
    }
  }
  const warning =
    removal?.kind === 'reset'
      ? 'This deletes all your categories and subcategories and restores the defaults. Affected transactions lose their category and subcategory. Affected rules move to "needs repair".'
      : removal?.kind === 'category'
        ? 'This also deletes its subcategories. Affected transactions lose their category and subcategory. Affected rules move to "needs repair".'
        : 'Affected transactions lose this subcategory and keep their category. Affected rules move to "needs repair".';
  return (
    <StackScreen
      title="Categories"
      fallback="/(tabs)/more"
      actions={
        <Button
          label="New category"
          compact
          variant="quiet"
          disabled={busy}
          onPress={() => setEditor({ kind: 'category' })}
        />
      }
    >
      {categories.isPending ? (
        <>
          <Skeleton height={160} />
          <Skeleton height={160} />
        </>
      ) : categories.isError ? (
        <InlineError message={errorMessage(categories.error)} onRetry={() => void categories.refetch()} />
      ) : !categories.data.length ? (
        <EmptyState title="No categories" message="Add your own categories or restore the defaults below." />
      ) : (
        categories.data.map((category) => (
          <Group key={category.uuid}>
            <ListRow
              title={category.name}
              leading={<CategoryMark category={category.name} />}
              trailing={<EllipsisVertical size={20} color={colors.mutedForeground} />}
              accessibilityHint="Rename or delete category"
              disabled={busy}
              onPress={() => setMenu({ kind: 'category', uuid: category.uuid, name: category.name })}
            />
            <View style={styles.chips}>
              {category.subcategories.map((sub) => (
                <Pressable
                  key={sub.uuid}
                  accessibilityRole="button"
                  accessibilityHint="Rename or delete subcategory"
                  style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
                  disabled={busy}
                  onPress={() =>
                    setMenu({
                      kind: 'subcategory',
                      uuid: sub.uuid,
                      name: sub.name,
                      categoryUuid: category.uuid,
                    })
                  }
                >
                  <Text style={type.strong}>{sub.name}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add subcategory to ${category.name}`}
                style={({ pressed }) => [styles.chip, styles.add, pressed && styles.pressed]}
                disabled={busy}
                onPress={() => setEditor({ kind: 'subcategory', categoryUuid: category.uuid })}
              >
                <Plus size={16} color={colors.primaryInk} />
                <Text style={type.link}>Add</Text>
              </Pressable>
            </View>
          </Group>
        ))
      )}
      <Button
        label="Restore default categories"
        variant="quiet"
        textStyle={{ color: colors.destructiveInk }}
        disabled={busy || categories.isPending || categories.isError}
        onPress={() => setRemoval({ kind: 'reset' })}
      />
      <SelectSheet
        open={Boolean(menu)}
        title={menu?.name ?? ''}
        options={[
          { value: 'rename', label: 'Rename', description: 'Change its name everywhere', icon: Pencil },
          {
            value: 'delete',
            label: 'Delete',
            destructive: true,
            description:
              menu?.kind === 'category'
                ? 'Also deletes its subcategories'
                : 'Transactions keep their category',
            icon: Trash2,
          },
        ]}
        onClose={() => setMenu(null)}
        onSelect={(action) => {
          if (!menu) return;
          if (action === 'rename') setEditor(menu);
          else setRemoval({ kind: menu.kind, uuid: menu.uuid, name: menu.name });
        }}
      />
      {editor ? (
        <NameSheet
          key={`${editor.kind}:${editor.uuid ?? editor.categoryUuid ?? 'new'}`}
          title={`${editor.uuid ? 'Rename' : 'Add'} ${editor.kind}`}
          initialName={editor.name}
          maxLength={100}
          onSave={save}
          onClose={() => setEditor(null)}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(removal)}
        title={removal?.kind === 'reset' ? 'Reset defaults?' : `Delete ${removal?.name ?? ''}?`}
        message={warning}
        destructive
        busy={busy}
        confirmLabel={removal?.kind === 'reset' ? 'Reset defaults' : 'Delete'}
        onConfirm={() => void remove()}
        onClose={() => setRemoval(null)}
      />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 14 },
  chip: {
    minHeight: 44,
    maxWidth: '100%',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.muted,
  },
  pressed: { opacity: 0.6 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.paperMint },
});
