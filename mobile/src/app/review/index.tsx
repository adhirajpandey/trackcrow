import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { EllipsisVertical, EyeOff, FileText } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { CategoryChooser } from '../../components/category-chooser';
import { DeckBar } from '../../components/review/deck-bar';
import { DeckCard } from '../../components/review/deck-card';
import { DeckFinish } from '../../components/review/deck-finish';
import { useReviewDeck } from '../../components/review/use-review-deck';
import { StackScreen } from '../../components/screen';
import { SelectSheet } from '../../components/select-sheet';
import { TextEditSheet } from '../../components/text-edit-sheet';
import { useToast } from '../../components/toast-host';
import { IgnoreRecipient } from '../../components/transactions/actions';
import { TransactionSession, errorMessage, useTransactionOptions } from '../../components/transactions/shared';
import { Button, HeaderIconButton, InlineError, Skeleton, type } from '../../components/ui';
import type { Credentials } from '../../lib/api/client';
import type { Transaction } from '../../lib/api/transactions';
import { typedCurrency } from '../../lib/expense-defaults';
import { formatCurrency } from '../../lib/format';
import { decodeFilters } from '../../lib/transaction-filters';
import { colors, radii, space } from '../../theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));
const openOverview = () => (router.canGoBack() ? router.dismissTo('/') : router.replace('/'));

export default function ReviewScreen() {
  const { startDate, endDate } = decodeFilters(useLocalSearchParams());
  return (
    <TransactionSession>
      {(credentials) => <Review credentials={credentials} startDate={startDate} endDate={endDate} />}
    </TransactionSession>
  );
}

function Review({
  credentials: c,
  startDate,
  endDate,
}: {
  credentials: Credentials;
  startDate?: string;
  endDate?: string;
}) {
  const deck = useReviewDeck(c, startDate, endDate);
  const { categories } = useTransactionOptions(c);
  const { current, progress, suggested, source } = deck;
  const [menuOpen, setMenuOpen] = useState(false);
  const [noteFor, setNoteFor] = useState<Transaction | null>(null);
  const [ignoring, setIgnoring] = useState<Transaction | null>(null);
  const [cardHeight, setCardHeight] = useState(0);
  const [cardAway, setCardAway] = useState(false);
  // Every card starts at the top.
  const [shown, setShown] = useState(current?.uuid);
  if (shown !== current?.uuid) {
    setShown(current?.uuid);
    setCardAway(false);
  }
  const scroll = useRef<ScrollView>(null);
  const opened = useRef<string | null>(null);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [current?.uuid]);
  const { refreshCard } = deck;
  const refresh = useRef(refreshCard);
  useEffect(() => {
    refresh.current = refreshCard;
  });
  useFocusEffect(
    useCallback(() => {
      const uuid = opened.current;
      opened.current = null;
      if (uuid) void refresh.current(uuid);
    }, []),
  );

  // Undo doesn't end with this screen: the last choice can still be taken back from the one behind it.
  const toast = useToast();
  const latest = useRef({ deck, toast });
  useEffect(() => {
    latest.current = { deck, toast };
  });
  useEffect(
    () => () => {
      const { deck: last, toast: show } = latest.current;
      if (last.lastFiled) show({ message: `${last.lastName}: ${last.lastOutcome}`, undo: last.undo });
    },
    [],
  );

  const loading = source.status === 'loading' && deck.exhausted;
  if (loading || (source.status === 'error' && !source.rows.length))
    return (
      <StackScreen title="Review">
        {loading ? (
          <>
            <Skeleton height={210} style={styles.cardSkeleton} />
            <Skeleton height={54} />
          </>
        ) : (
          <InlineError message={errorMessage(source.error)} onRetry={() => void source.load()} />
        )}
      </StackScreen>
    );

  const roundLabel = `${progress.done} of ${progress.size} this round`;
  const bar = (
    <DeckBar
      name={deck.lastName}
      outcome={deck.lastOutcome}
      onUndo={deck.canUndo ? deck.undo : undefined}
      onSkip={current && !progress.complete ? deck.skip : undefined}
      skipLabel={deck.skipLabel}
    />
  );
  // Every loaded card is done, but some never loaded. Saying "all filed" here would be wrong.
  if (!current && source.status === 'error' && deck.left > deck.skipped)
    return (
      <StackScreen title="Review" footer={deck.canUndo ? bar : undefined}>
        <InlineError
          message={`Some payments still to file didn’t load. ${errorMessage(source.error)}`}
          onRetry={() => void source.load()}
        />
      </StackScreen>
    );
  if ((!current || progress.complete) && deck.saving)
    return (
      <StackScreen title="Review" footer={bar}>
        {/* Most saves land before this shows, so the round ends without a flash. */}
        <Animated.View entering={FadeIn.delay(400)}>
          <Text style={type.muted}>Saving your last choices</Text>
        </Animated.View>
      </StackScreen>
    );
  if (!current || progress.complete)
    return (
      <StackScreen scroll={false} footer={deck.canUndo ? bar : undefined}>
        <DeckFinish
          filed={deck.filed}
          skipped={deck.skipped}
          left={deck.left}
          batch={Boolean(current)}
          onContinue={deck.nextBatch}
          onRevisit={deck.revisit}
          onDone={close}
          onOverview={openOverview}
        />
      </StackScreen>
    );

  return (
    <StackScreen
      // Categories can be a scroll away from the card. The payment being filed stays in sight.
      title={cardAway ? `${typedCurrency(current.amount)} to ${current.recipientDisplayName}` : `${deck.left} to file`}
      scroll={false}
      footer={bar}
      actions={<HeaderIconButton icon={EllipsisVertical} label="More actions" onPress={() => setMenuOpen(true)} />}
    >
      <View accessible accessibilityRole="progressbar" accessibilityLabel={`Review progress, ${roundLabel}`} style={styles.progress}>
        <Text style={type.caption}>{roundLabel}</Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(progress.done / Math.max(1, progress.size)) * 100}%` }]} />
        </View>
      </View>
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.content}
        // Every event counts: a dropped last one would leave the wrong title.
        onScroll={({ nativeEvent }) => setCardAway(cardHeight > 0 && nativeEvent.contentOffset.y > cardHeight / 2)}
      >
        <View onLayout={({ nativeEvent }) => setCardHeight(nativeEvent.layout.height)}>
          <DeckCard
            transaction={current}
            context={deck.context}
            position={deck.position}
            groupSize={deck.groupSize}
            larger={deck.larger}
            failed={deck.failed}
            largestFirst={deck.largestFirst}
            onNote={() => setNoteFor(current)}
          />
        </View>
        {deck.suggesting ? (
          <Skeleton height={54} />
        ) : suggested ? (
          <View style={styles.suggestion}>
            <Button
              label={suggested.path}
              // Out of the ordinary for them, so the usual answer is offered but not pushed.
              variant={deck.larger ? 'secondary' : 'primary'}
              accessibilityLabel={`File under ${suggested.path}, suggested`}
              onPress={() => deck.file(suggested)}
            />
            {deck.canFileAll || deck.canAutomate ? (
              <View style={styles.more}>
                {deck.canFileAll ? (
                  <Button
                    compact
                    variant="secondary"
                    label={deck.setAside.length ? `File ${deck.alike} here` : `File all ${deck.alike} here`}
                    accessibilityLabel={`File ${deck.alike} payments to ${current.recipientDisplayName} under ${suggested.path}`}
                    onPress={() => deck.file(suggested, { all: true })}
                    style={styles.flex}
                  />
                ) : null}
                {deck.canAutomate ? (
                  <Button
                    compact
                    variant="secondary"
                    label="Always file here"
                    accessibilityLabel={`Always file ${current.recipientDisplayName} under ${suggested.path}`}
                    onPress={() => deck.file(suggested, { always: true })}
                    style={styles.flex}
                  />
                ) : null}
              </View>
            ) : null}
            {deck.canFileAll && deck.setAside.length ? (
              <Text style={type.muted}>
                {deck.setAside.length === 1
                  ? `${formatCurrency(deck.setAside[0].amount)} is larger than usual, so it stays for you to check.`
                  : `${deck.setAside.length} larger payments stay for you to check.`}
              </Text>
            ) : null}
          </View>
        ) : null}
        <Text style={[type.label, styles.choose]}>{suggested ? 'Or somewhere else' : 'File it under'}</Text>
        {categories.isPending ? (
          <Skeleton height={240} />
        ) : categories.isError ? (
          <InlineError message={errorMessage(categories.error)} onRetry={() => void categories.refetch()} />
        ) : (
          <CategoryChooser
            categories={categories.data}
            onSelect={({ categoryUuid, subcategoryUuid }) => {
              const category = categories.data.find((item) => item.uuid === categoryUuid);
              const sub = category?.subcategories.find((item) => item.uuid === subcategoryUuid);
              if (!category) return;
              deck.file({
                categoryUuid,
                subcategoryUuid,
                category: category.name,
                path: sub ? `${category.name}, ${sub.name}` : category.name,
              });
            }}
          />
        )}
      </ScrollView>
      <SelectSheet
        open={menuOpen}
        title={current.recipientDisplayName}
        options={[
          { value: 'details', label: 'Open details', description: 'See and change every field', icon: FileText },
          { value: 'ignore', label: 'Ignore future bank messages', description: 'Payments you already have won’t change', icon: EyeOff },
        ]}
        onClose={() => setMenuOpen(false)}
        onSelect={(action) => {
          if (action === 'ignore') setIgnoring(current);
          else {
            opened.current = current.uuid;
            router.push({ pathname: '/transactions/[id]', params: { id: current.uuid } });
          }
        }}
      />
      <TextEditSheet
        open={Boolean(noteFor)}
        title="Note"
        value={noteFor?.remarks ?? ''}
        placeholder="What was it for?"
        multiline
        onClose={() => setNoteFor(null)}
        onDone={(remarks) => {
          if (noteFor) void deck.saveNote(noteFor, remarks);
        }}
      />
      {ignoring ? <IgnoreRecipient credentials={c} transaction={ignoring} onClose={() => setIgnoring(null)} /> : null}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  cardSkeleton: { borderRadius: 20 },
  progress: { marginHorizontal: space.screen, gap: 4 },
  track: {
    height: 6,
    borderRadius: radii.pill,
    overflow: 'hidden',
    backgroundColor: colors.well,
  },
  fill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.foreground },
  content: { padding: space.screen, paddingTop: 12, paddingBottom: 32, gap: 14 },
  suggestion: { gap: 10 },
  more: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  choose: { marginBottom: -4 },
});
