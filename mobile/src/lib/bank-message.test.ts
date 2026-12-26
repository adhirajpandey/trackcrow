import assert from 'node:assert/strict';
import test from 'node:test';
import { bankDraft, draftFromParams, readBankMessage, referenceWindow, sharedBankText } from './bank-message';

const now = new Date('2026-12-25T18:32:14.123Z'); // Just after midnight in India.
const samples = [
  ['Sent Rs.1,230.65 from Kotak Bank A/c X0000 to Store on 07-04-26.UPI Ref 000000000001.', 1230.65, '000000000001', '2026-04-07'],
  ['Rs.234.56 spent via Kotak Debit Card XX0000 at Shop on 13/09/2025.', 234.56, null, '2025-09-13'],
  ['INR 200 spent on Kotak Credit Card x0000 on 28-FEB-2026 at UPI-000000000002-Store. Avl limit INR 300', 200, '000000000002', '2026-02-28'],
  ['INR 24 spent on Kotak Credit Card x0000 on 02-Jul-26 at UPI-K-000000000003-Store.', 24, '000000000003', '2026-07-02'],
  ['Sent Rs.10.00\nFrom HDFC Bank A/C X0000\nTo Shop\nOn 01/02/25\nRef 000000000004', 10, '000000000004', '2025-02-01'],
  ['Sent Rs.80 From HDFC Bank A/C X0000 To Shop On 02/02/25 Ref 000000000005', 80, '000000000005', '2025-02-02'],
  ['A/c X0000 debited INR 2,300.50 Dt 01-10-26 12:34:56 to Store thru UPI:000000000006.Bal INR 5000.00 -PNB', 2300.5, '000000000006', '2026-10-01'],
  ['SBI A/c XX00 debited by Rs 45.50 on 02-12-26 to Shop, credited to Shop (UPI Ref No. 000000000007)', 45.5, '000000000007', '2026-12-02'],
  ['ICICI Bank Acct XX00 debited for Rs. 1,20,000 on 21-Dec-26; UPI Ref: 000000000008', 120000, '000000000008', '2026-12-21'],
  ['Axis Bank: INR 135.00 debited from A/c XX00 on 12/12/2026. UPI/P2M/Shop UTR: 000000000009', 135, '000000000009', '2026-12-12'],
  ['Paid ₹70 to Shop via UPI. Transaction reference number: 000000000010', 70, '000000000010', null],
  ['Dear UPI user A/C X0000 debited by 240.0 on date 05Dec26 trf to CR STORES Refno 000000000012', 240, '000000000012', '2026-12-05'],
  ['Sent Rs.60 from A/c X0000 to CR Stores. UPI Ref 000000000013', 60, '000000000013', null],
  ['Avl Bal: Rs. 2,345. Spent INR 83.05 at Shop. RRN 000000000011', 83.05, '000000000011', null],
] as const;
for (const [index, [text, amount, reference, date]] of samples.entries()) {
  test(`spending alert ${index + 1} preserves paise, leading zeros and date`, () => {
    const result = readBankMessage(text, now);
    assert.deepEqual([result.kind, result.amount, result.reference, result.date], ['spend', amount, reference, date]);
  });
}

test('date and time use IST down to the second and support midnight', () => {
  for (const day of ['25-12-26', '25/12/26', '25/12/2026', '25-Dec-26']) {
    const result = readBankMessage(`Paid ₹15 on ${day} 00:00:01`, now);
    assert.equal(result.time, '00:00:01');
    assert.equal(result.timestamp, '2026-12-24T18:30:01.000Z');
  }
  assert.equal(readBankMessage('Paid ₹10 on 26/12/26 at 00:01', now).timestamp, '2026-12-25T18:31:00.000Z');
});

test('earlier dates default to noon, impossible, missing, today and future dates use now', () => {
  for (const day of ['25-12-26', '25-12-26 24:00:00'])
    assert.equal(readBankMessage(`Paid ₹15 on ${day}`, now).timestamp, '2026-12-25T06:30:00.000Z');
  for (const day of ['', '29-02-26', '31-13-25', '26/12/2026', '26-Dec-26 00:05:00', '01-01-27'])
    assert.equal(readBankMessage(`Paid ₹15 on ${day}`, now).timestamp, now.toISOString());
});

test('codes take priority over payment wording and never supply draft fields', () => {
  for (const prefix of ['OTP', 'One-time password', 'Verification code', 'Valid for']) {
    const result = readBankMessage(`${prefix} 123456. Paid ₹15 UPI Ref 000000000012`, now);
    assert.equal(result.kind, 'code');
    assert.equal(result.reference, null);
    assert.equal(result.amount, null);
  }
});

test('incoming credits and refunds stay local', () => {
  for (const text of ['Received ₹22', 'A/c credited INR 333', 'Refund of Rs.5', '₹30 refunded to card', '₹200 credited, sender debited', 'Rs 90 sent by Ravi, credited to your A/c'])
    assert.equal(readBankMessage(text, now).kind, 'money_in');
});

test('invalid shares, balances, failed payments and reminders stay local', () => {
  for (const text of [null, {}, [], '', ' ', 'sent yesterday', 'UPI', 'Avl bal INR 40', '₹25 payment failed',
    'A/c will be debited INR 99', 'Paid ₹33'.padEnd(4001)])
    assert.equal(readBankMessage(text, now).kind, 'not_a_payment');
  assert.equal(readBankMessage('Paid ₹33'.padEnd(4000), now).kind, 'spend');
  assert.equal(readBankMessage('Acct debited. Available balance is ₹100', now).amount, null);
});

test('draft contains only editable hints and the day window crosses year boundaries', () => {
  assert.deepEqual(bankDraft(readBankMessage(samples[6][0], now)), {
    payee: 'Store', amount: '2300.5', time: '2026-10-01 12:34', reference: '000000000006', focus: 'payee',
  });
  assert.deepEqual(referenceWindow('2025-12-31T18:30:00Z'), { startDate: '2025-12-31', endDate: '2026-01-02' });
});

test('a share must be a single, bounded plain text payload', () => {
  const item = { shareType: 'text', mimeType: 'text/plain', value: 'Paid ₹33' };
  assert.equal(sharedBankText([item]), item.value);
  for (const payload of [null, [], [null], [item, item], [{ ...item, shareType: 'url' }],
    [{ ...item, mimeType: 'text/html' }], [{ ...item, value: 42 }], [{ ...item, value: 'content://file' }],
    [{ ...item, value: item.value.padEnd(4001) }]])
    assert.equal(sharedBankText(payload), '');
});

test('only valid draft fields prefill Add and malformed or future links keep defaults', () => {
  const hints = bankDraft(readBankMessage(samples[6][0], now));
  const draft = draftFromParams(hints, now);
  assert.equal(draft.time, hints.time);
  assert.equal(draft.amount, hints.amount);
  assert.equal(draft.reference, hints.reference);
  assert.deepEqual(draftFromParams({ ...hints, focus: undefined }, now), draftFromParams({}, now));
  assert.deepEqual(draftFromParams({
    focus: 'payee', amount: '1,23', reference: 'bad', time: '2026-12-26 09:00',
  }, now), draftFromParams({}, now));
});

test('compact balance labels and reversal notices never supply a payment from the balance', () => {
  assert.equal(readBankMessage('A/c X0000 AvlBal INR 999.00', now).amount, null);
  assert.equal(readBankMessage('A/c X0000 UPI debit reversed for INR 50.00. Bal INR 1000.00.', now).kind, 'money_in');
  assert.equal(readBankMessage('A/c X0000 credited INR 42.00 thru UPI.AvlBal INR 999.00', now).kind, 'money_in');
  assert.equal(readBankMessage('Paid Rs 50. Transaction ID: 000000000012', now).reference, '000000000012');
});

test('suggests who was paid from the wordings other banks use, and nothing when it is unclear', () => {
  for (const [text, payee] of [
    ['Dear UPI user A/C X0000 debited by 150.0 on date 26Dec26 trf to RAMESH TEA Refno 000000000003. If not u? call 1800000000. -SBI', 'RAMESH TEA'],
    ['ICICI Bank Acct XX000 debited for Rs 240.00 on 26-Dec-26; BLUE TOKAI credited. UPI:000000000004. Call 1800000000 for dispute.', 'BLUE TOKAI'],
    ['INR 135.00 debited\nA/c no. XX0000\n12-12-26, 10:11:12\nUPI/P2M/000000000009/METRO MART\nNot you? SMS BLOCKUPI', 'METRO MART'],
    ['Paid ₹70 to Shop via UPI. Transaction reference number: 000000000010', 'Shop'],
    ['Sent Rs.60 from A/c X0000 to CR Stores. UPI Ref 000000000013', 'CR Stores'],
    ['Rs.90 debited from A/c X0000 to chai.point@okdemo on 26-12-26', 'chai.point@okdemo'],
    ['Rs.90 sent to your account 0000', null],
    ['Rs.90 debited. SMS BLOCK to 7300000000', null],
    ['INR 24 spent on Kotak Credit Card x0000 on 02-Jul-26 at UPI-K-000000000003-Store.', null],
  ] as const) assert.equal(readBankMessage(text, now).payee, payee, text);
});

test('a suggested name from a link must look like a name', () => {
  assert.equal(draftFromParams({ focus: 'payee', payee: 'Ramesh Tea' }, now).suggestedPayee, 'Ramesh Tea');
  for (const payee of ['http://x.example/', '<b>x</b>', '12345', 'x'.repeat(61), ''])
    assert.equal(draftFromParams({ focus: 'payee', payee }, now).suggestedPayee, '');
  assert.equal(draftFromParams({ payee: 'Ramesh Tea' }, now).suggestedPayee, '');
});
