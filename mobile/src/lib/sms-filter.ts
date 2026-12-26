import { smsBanks } from '../../../src/common/sms-templates';

const discardPhrases = [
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
] as const;

const amount = /(?:rs\.?|inr|₹)\s*\d/i;
const spent = /\b(?:sent|spent|debited|paid|withdrawn|purchase|transferred)\b/i;
const notSpending =
  /\b(?:credited|received|refund(?:ed)?|reversed|reversal|cashback|offer|discount|reward|apply now|due|request(?:ed)?|loan)\b/i;

function matchesTemplate(body: string) {
  return smsBanks.some(({ templates }) =>
    templates.some(
      ({ regex, keywords, excludeKeywords }) =>
        !excludeKeywords?.some((word) => body.includes(word)) &&
        keywords.every((word) => (typeof word === 'string' ? body.includes(word) : word.test(body))) &&
        regex.test(body),
    ),
  );
}

/** A one-time password or another code, which never leaves this phone. */
export function isCode(body: string): boolean {
  const normalized = body.toLowerCase().replace(/\s+/g, ' ');
  return discardPhrases.some((phrase) => normalized.includes(phrase));
}

/**
 * Keeps everything that isn't about money spent on this phone. A known template always passes, whatever footer
 * the bank adds. Wording alone also passes, so a bank added on the server, or one that rewrites its alerts,
 * doesn't lose payments until the next app update. The server ignores what it can't read.
 */
export function shouldDiscardSms(body: string): boolean {
  const normalized = body.toLowerCase().replace(/\s+/g, ' ');
  if (isCode(body)) return true;
  if (matchesTemplate(body)) return false;
  return !(amount.test(normalized) && spent.test(normalized) && !notSpending.test(normalized));
}
