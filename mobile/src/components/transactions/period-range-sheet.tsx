import { useRef, useState } from 'react';
import { Calendar } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { dateRange, dayLabel, istDateTime } from '../../lib/transaction-dates';
import { FormField, SelectRow } from '../form-controls';
import { Sheet } from '../sheet';
import { openIstPicker } from './form-fields';
import { Button, type } from '../ui';
export function PeriodRangeSheet({
  startDate,
  endDate,
  onApply,
  onClose,
}: {
  startDate: string;
  endDate: string;
  onApply: (start: string, end: string) => void;
  onClose: () => void;
}) {
  const [start, setStart] = useState(startDate),
    [end, setEnd] = useState(endDate);
  const [open, setOpen] = useState(true);
  const chosen = useRef<[string, string] | null>(null);
  const valid = dateRange(start, end);
  function choose(range: [string, string]) {
    chosen.current = range;
    setOpen(false);
  }
  const days = valid ? Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000) + 1 : 0;
  function pick(which: 'start' | 'end') {
    const value = which === 'start' ? start : end;
    openIstPicker('date', `${value || istDateTime(new Date().toISOString()).slice(0, 10)} 00:00`, (time) =>
      (which === 'start' ? setStart : setEnd)(time.slice(0, 10)),
    );
  }
  return (
    <Sheet
      size="fit"
      open={open}
      title="Choose dates"
      onClose={() => (chosen.current ? onApply(...chosen.current) : onClose())}
      footer={
        <Button
          label={valid ? `Show ${days} ${days === 1 ? 'day' : 'days'}` : 'Show payments'}
          disabled={!valid}
          onPress={() => choose([start, end])}
        />
      }
    >
      <View style={styles.content}>
        <FormField label="From">
          <SelectRow
            label="Start date"
            icon={Calendar}
            chevron="down"
            value={start ? dayLabel(start) : undefined}
            placeholder="Choose a start date"
            onPress={() => pick('start')}
          />
        </FormField>
        <FormField label="To">
          <SelectRow
            label="End date"
            icon={Calendar}
            chevron="down"
            value={end ? dayLabel(end) : undefined}
            placeholder="Choose an end date"
            onPress={() => pick('end')}
          />
        </FormField>
        {valid ? null : (
          <Text accessibilityRole="alert" style={type.error}>
            The first day can’t be after the last one.
          </Text>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14, paddingBottom: 8 },
});
