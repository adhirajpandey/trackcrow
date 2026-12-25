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
const mixed = /\b(?:credited|credit received|reversed|reversal|refund(?:ed)?|cashback|promo(?:tion)?|offer|apply now|discount|reward|verification|passcode|password|pin)\b/i;

// Some server patterns end at the reference or date. Only accept known
// bank footers after that point, never arbitrary multipart text.
function knownFooter(name: string, tail: string) {
  if (name === 'PNB_UPI_DEBIT') {
    return /^[\d,.]+(?:\s+Not u\?\s*Fwd this SMS to \d+ to block UPI\.)?\s*\.?-\s*PNB$/i.test(tail);
  }
  if (!tail || tail === '.') return true;
  if (name === 'KOTAK_UPI') return /^\.?\s*Not done by you\? Tap https:\/\/kotak\.bank\.in\/KBANKT\/Fraud$/i.test(tail);
  if (name === 'KOTAK_CREDIT_CARD') {
    return /^Avl limit INR [\d,.]+(?: Fraud\? https:\/\/kotak\.bank\.in\/KBANKT\/CCTXN)?$/i.test(tail);
  }
  return false;
}

export function shouldDiscardSms(body: string): boolean {
  const normalized = body.toLowerCase().replace(/\s+/g, ' ');
  if (discardPhrases.some((phrase) => normalized.includes(phrase)) || mixed.test(normalized)) return true;
  const text = body.trim();
  return !smsBanks.some(({ templates }) => templates.some(({ name, regex, keywords, excludeKeywords }) => {
    if (excludeKeywords?.some((word) => text.includes(word))) return false;
    if (!keywords.every((word) => typeof word === 'string' ? text.includes(word) : word.test(text))) return false;
    const match = regex.exec(text);
    if (!match?.groups || match.index !== 0 || !knownFooter(name, text.slice(match[0].length).trim())) return false;
    const amount = Number(match.groups.amount.replace(/,/g, ''));
    return Number.isFinite(amount) && amount > 0 && Boolean((match.groups.recipient ?? match.groups.recipient_name)?.trim());
  }));
}
