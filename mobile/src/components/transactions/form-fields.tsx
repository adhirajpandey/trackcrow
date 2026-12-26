import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Calendar, Clock } from 'lucide-react-native';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import type { Account } from '../../lib/api/accounts';
import type { Transaction, TransactionType } from '../../lib/api/transactions';
import { isTwelveHour } from '../../lib/clock';
import { cleanAmount } from '../../lib/expense-defaults';
import type { PaymentChange } from '../../lib/payment-change';
import { dayLabel, istDateTime, parseIstDateTime } from '../../lib/transaction-dates';
import { draftInput, transactionDraft } from '../../lib/transaction-draft';
import { paymentTypes as paymentTypeLabels } from '../category-mark';
import { FormField, FormInput, SelectRow } from '../form-controls';
import { SelectSheet } from '../select-sheet';
import { Sheet } from '../sheet';
import { TextEditSheet } from '../text-edit-sheet';
import { Button } from '../ui';

const paymentTypes: TransactionType[] = ['UPI', 'CARD', 'CASH', 'NETBANKING', 'OTHER'];

function amountError(amount: string) {
  return amount && (!Number.isFinite(Number(amount)) || Number(amount) <= 0) ? 'Enter an amount above zero.' : undefined;
}

export function openIstPicker(mode: 'date' | 'time', time: string, onPick: (time: string) => void) {
  DateTimePickerAndroid.open({
    value: new Date(parseIstDateTime(time) ?? Date.now()),
    mode,
    is24Hour: !isTwelveHour(),
    timeZoneName: 'Asia/Kolkata',
    onValueChange: (_event, date) => {
      if (date) onPick(istDateTime(date.toISOString()));
    },
  });
}

export type PaymentField = 'type' | 'accountUuid' | 'remarks' | 'reference' | 'locationRaw';
export type PaymentFieldValues = {
  type: TransactionType;
  accountUuid: string | null;
  remarks: string | null;
  reference: string | null;
  locationRaw: string | null;
};

const textFields = {
  remarks: { title: 'Note', placeholder: 'What it was for', multiline: true },
  reference: { title: 'Reference', placeholder: 'UPI or bank reference', multiline: false },
  locationRaw: { title: 'Place', placeholder: 'Where you paid', multiline: false },
};
const NO_ACCOUNT = 'none';
const ADD_ACCOUNT = 'add';

/** One sheet per payment value. Each closes before it reports the new value. */
export function PaymentFieldSheets({
  field,
  values,
  accounts,
  onChange,
  onClose,
}: {
  field: PaymentField | null;
  values: PaymentFieldValues;
  /** Undefined until loaded. */
  accounts: Account[] | undefined;
  onChange: (change: PaymentChange) => void;
  onClose: () => void;
}) {
  const text = field === 'remarks' || field === 'reference' || field === 'locationRaw' ? field : null;
  return (
    <>
      <SelectSheet
        open={field === 'type'}
        title="Paid with"
        selected={values.type}
        options={paymentTypes.map((value) => ({ value, ...paymentTypeLabels[value] }))}
        onClose={onClose}
        onSelect={(value) => onChange({ type: value as TransactionType })}
      />
      <SelectSheet
        open={field === 'accountUuid'}
        title="Account"
        selected={values.accountUuid ?? NO_ACCOUNT}
        options={[
          ...(accounts ?? []).map((item) => ({ value: item.uuid, label: item.name })),
          { value: NO_ACCOUNT, label: 'No account' },
          ...(accounts?.length === 0 ? [{ value: ADD_ACCOUNT, label: 'Add an account' }] : []),
        ]}
        onClose={onClose}
        onSelect={(value) => {
          if (value === ADD_ACCOUNT) router.push('/accounts');
          else onChange({ accountUuid: value === NO_ACCOUNT ? null : value });
        }}
      />
      <TextEditSheet
        open={Boolean(text)}
        title={text ? textFields[text].title : ''}
        placeholder={text ? textFields[text].placeholder : undefined}
        multiline={text ? textFields[text].multiline : false}
        value={text ? (values[text] ?? '') : ''}
        onClose={onClose}
        onDone={(value) => {
          if (text) onChange({ [text]: value.trim() || null });
        }}
      />
    </>
  );
}

/** Amount and date change the ledger, so they share a sheet with an explicit save. */
export function AmountDateSheet({
  open,
  transaction,
  onSave,
  onClose,
}: {
  open: boolean;
  transaction: Transaction;
  onSave: (change: PaymentChange) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => transactionDraft(transaction));
  const [closing, setClosing] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  const saved = useRef<PaymentChange | null>(null);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(transactionDraft(transaction));
      setClosing(false);
    }
  }
  const input = draftInput(draft, transaction);
  const changed = Boolean(input) && (input!.amount !== transaction.amount || input!.timestamp !== transaction.timestamp);
  const setTime = (time: string) => setDraft((current) => ({ ...current, time }));
  return (
    <Sheet
      open={open && !closing}
      title="Amount and date"
      size="fit"
      onClose={() => {
        const change = saved.current;
        saved.current = null;
        onClose();
        if (change) onSave(change);
      }}
      footer={
        <Button
          label="Save changes"
          disabled={!changed || closing}
          onPress={() => {
            if (!input) return;
            saved.current = { amount: input.amount, timestamp: input.timestamp };
            setClosing(true);
          }}
        />
      }
    >
      <FormField label="Amount" error={draft.amount ? amountError(draft.amount) : 'Enter an amount.'}>
        <FormInput
          inSheet
          prefix="₹"
          accessibilityLabel="Amount in rupees"
          placeholder="0"
          keyboardType="decimal-pad"
          value={draft.amount}
          onChangeText={(text) => setDraft((current) => ({ ...current, amount: cleanAmount(text) }))}
        />
      </FormField>
      <FormField label="Date">
        <SelectRow
          label="Date"
          icon={Calendar}
          chevron="down"
          value={dayLabel(draft.time.slice(0, 10))}
          placeholder="Choose a date"
          onPress={() => openIstPicker('date', draft.time, setTime)}
        />
      </FormField>
      <FormField label="Time">
        <SelectRow
          label="Time"
          icon={Clock}
          chevron="down"
          value={draft.time.slice(11)}
          placeholder="Choose a time"
          onPress={() => openIstPicker('time', draft.time, setTime)}
        />
      </FormField>
    </Sheet>
  );
}
