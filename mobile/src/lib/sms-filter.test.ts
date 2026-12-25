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
    test(`accepts assembled ${name} and rejects mixed content`, () => {
      const body = samples[name];
      assert.ok(body && regex.test(body));
      const parts = [body.slice(0, 13), body.slice(13)];
      assert.equal(shouldDiscardSms(parts[0]), true);
      assert.equal(shouldDiscardSms(parts.join('')), false);
      for (const extra of ['Your OTP is 1234', 'Offer ends today', 'INR 50 credited', 'Reversed', 'Win a prize today', 'Balance: 500']) {
        assert.equal(shouldDiscardSms(body + ' ' + extra), true);
        assert.equal(shouldDiscardSms(extra + ' ' + body), true);
      }
    });
  }
}

test('drops unknowns, credits, promotions, balances and reversals', () => {
  for (const text of ['', 'Sent Rs.100 to shop', 'Your monthly statement is ready.', 'Apply now',
    'A/c X0001 credited for INR 226.00 thru UPI.-PNB', 'A/c X0001 Bal INR 9999.00.-PNB',
    'A/c X0001 UPI debit reversed for INR 70.00. Bal INR 9999.00.-PNB']) {
    assert.equal(shouldDiscardSms(text), true);
  }
});
