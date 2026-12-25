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

// Never let an embedded example in a promotion or a second, sensitive message
// qualify just because one part matches a payment template.
const mixed = /\b(?:credited|credit received|reversed|reversal|refunded?|cashback|promo(?:tion)?|offer|apply now|discount|reward|verification|passcode|password|pin)\b/i;

export function shouldDiscardSms(body: string): boolean {
  const normalized = body.toLowerCase().replace(/\s+/g, ' ');
  if (discardPhrases.some((phrase) => normalized.includes(phrase)) || mixed.test(body)) return true;
  const text = body.trim();
  return !smsBanks.some(({ templates }) => templates.some(({ regex, keywords, excludeKeywords }) => {
    if (excludeKeywords?.some((word) => text.includes(word))) return false;
    if (!keywords.every((word) => typeof word === 'string' ? text.includes(word) : word.test(text))) return false;
    const match = regex.exec(text);
    if (!match?.groups || match.index !== 0) return false;
    const amount = Number(match.groups.amount.replace(/,/g, ''));
    return Number.isFinite(amount) && amount > 0 && Boolean((match.groups.recipient ?? match.groups.recipient_name)?.trim());
  }));
}
