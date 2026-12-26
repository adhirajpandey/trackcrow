import { smsBanks } from '../../../src/common/sms-templates';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shouldDiscardSms } from './sms-filter';

for (const phrase of [
  'otp',
  'one time password',
  'one-time password',
  'verification code',
  'security code',
  'authentication code',
  'do not share otp',
  'do not share this code',
  'never share otp',
  'valid for',
  'expires in',
  'use this otp',
  'enter otp',
]) {
  test(`discards messages containing "${phrase}" anywhere, regardless of case`, () => {
    for (const text of [phrase, phrase.toUpperCase(), phrase.replace(/(^| )./g, (s) => s.toUpperCase())]) {
      assert.equal(shouldDiscardSms(`Bank notice: ${text} 123456. End of notice.`), true);
    }
  });
}

test('discards transaction alerts containing a listed phrase without an exception', () => {
  assert.equal(shouldDiscardSms('Sent Rs.100.00 to merchant. Do not share OTP.'), true);
  assert.equal(shouldDiscardSms('Rs.250 spent via a debit card. Offer valid for today.'), true);
});

const samples: Record<string, string> = {
  KOTAK_UPI: 'Sent Rs.90.00 from Kotak Bank AC X0001 to shop@upi on 16-09-25.UPI Ref 100000000001.',
  KOTAK_CARD: 'Rs.240.46 spent via Kotak Debit Card XX0001 at SHOP on 13/09/2025.',
  KOTAK_CREDIT_CARD: 'INR 200 spent on Kotak Credit Card x0001 on 28-FEB-2026 at UPI-K-100000000001-SHOP. Avl limit INR 100',
  HDFC_UPI_FORMATTED: 'Sent Rs.1,234.56\nFrom HDFC Bank A/C 1234\nTo merchant@upi\nOn 12/06/26\nRef 100000000001',
  HDFC_UPI: 'Sent Rs.100 From HDFC Bank A/C 1234 To Cafe On 12/06/26 Ref 100000000001',
  PNB_UPI_DEBIT: 'A/c X0001 debited INR 1,250.50 Dt 01-10-26 12:34:56 to Example Cafe thru UPI:100000000001.Bal INR 9999.00 Not u?Fwd this SMS to 0000000000 to block UPI.-PNB',
};

for (const { templates } of smsBanks) {
  for (const { name, regex } of templates) {
    test(`accepts ${name} with any footer, and never with a one-time password`, () => {
      const body = samples[name];
      assert.ok(body && regex.test(body));
      for (const footer of ['', ' Not you? Call 18000000000.', '\nNot You?\nCall 1800/SMS BLOCK UPI to 7300000000'])
        assert.equal(shouldDiscardSms(body + footer), false);
      assert.equal(shouldDiscardSms(`${body} Your OTP is 1234`), true);
    });
  }
}

test('accepts spending from banks and wordings the app does not know yet', () => {
  for (const text of [
    'INR 450.00 debited from A/c XX0001 on 24-12-26 to SHOP. UPI Ref 100000000001.',
    'Rs 1,200 spent on your Example Bank card ending 0001 at CAFE.',
    'You have paid Rs.60 to Tea Stall via UPI.',
  ])
    assert.equal(shouldDiscardSms(text), false);
});

test('keeps credits, promotions, balances, reversals and reminders on the phone', () => {
  for (const text of [
    '',
    'Your monthly statement is ready.',
    'Get 10% cashback when Rs.500 is spent on your card.',
    'Rs.500 credited to A/c X0001. Sent by SOMEONE.',
    'A/c X0001 credited for INR 226.00 thru UPI.-PNB',
    'A/c X0001 Bal INR 9999.00.-PNB',
    'A/c X0001 UPI debit reversed for INR 70.00. Bal INR 9999.00.-PNB',
    'Rs.2,000 is due on your card. It must be paid by 5 Jan.',
    'SHOP has requested Rs.300. Once approved it will be debited.',
    'Rs.5,00,000 loan approved. Amount sent in minutes.',
  ])
    assert.equal(shouldDiscardSms(text), true, text);
});
