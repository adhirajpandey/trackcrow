import { transactionDraft } from './transaction-draft';
import { isCode } from './sms-filter';
import { isDateKey, istDateKey, istDateTime, parseIstDateTime } from './transaction-dates';

export const MESSAGE_LIMIT = 4000;
const MESSAGE_NAMESPACE = '63a76b65-5557-4375-8321-e789623a601a';
type Kind = 'spend' | 'money_in' | 'code' | 'not_a_payment';
export type BankMessage = {
  kind: Kind;
  amount: number | null;
  reference: string | null;
  payee: string | null;
  date: string | null;
  time: string | null;
  timestamp: string;
};

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function readDate(text: string) {
  const found = /\b(\d{2})(?:[-/](?=\d{2}[-/]|[a-z]{3}[-/])|(?=[a-z]{3}\d))(\d{2}|[a-z]{3})[-/]?(\d{4}|\d{2})\b(?:[,\s]+(?:at\s+)?(\d{2}:\d{2}(?::\d{2})?)\b)?/i.exec(text);
  if (!found) return { date: null, time: null };
  const [, day, month, year, clock] = found;
  const number = month.length === 2 ? month : String(months.indexOf(month.toLowerCase()) + 1).padStart(2, '0');
  const date = `${year.length === 2 ? '20' : ''}${year}-${number}-${day}`;
  if (!isDateKey(date)) return { date: null, time: null };
  const time = clock && /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(clock) ? clock : null;
  return { date, time };
}

function readAmount(text: string) {
  const money = /(?:₹|\b(?:inr|rs\.?|rupees))\s*[:.-]?\s*(\d[\d,]*(?:\.\d{1,2})?)(?!\d|\.\d)/gi;
  for (const match of text.matchAll(money)) {
    const before = text.slice(0, match.index).trimEnd();
    if (/\b(?:(?:avl|avail|available)?bal(?:ance)?|limit|available|avl|outstanding)\b(?:\s+(?:is|of))?[\s.:=-]*$/i.test(before)) continue;
    const amount = Number(match[1].replaceAll(',', ''));
    if (amount > 0 && Number.isSafeInteger(Math.round(amount * 100))) return amount;
  }
  // State Bank writes "debited by 240.0" with no currency.
  const bare = /\bdebited\s+(?:by|for|with)\s+(\d[\d,]*(?:\.\d{1,2})?)(?![\d.])/i.exec(text)?.[1];
  return bare ? Number(bare.replaceAll(',', '')) || null : null;
}

/** A name worth suggesting, from the wordings SBI, ICICI, Axis and most others use. */
function readPayee(text: string) {
  const name = String.raw`([^\n,;()/]{2,60}?)`;
  const found = [
    // "UPI/P2M/123456/CHAI POINT Not you?"
    new RegExp(String.raw`\bupi/p2[am]/\d+/${name}(?=\s+(?:not you|sms|call)\b|[/\n.]|$)`, 'i'),
    // "debited for Rs 70 on 21-Dec-26; CHAI POINT credited."
    new RegExp(String.raw`;\s*${name}\s+credited\b`, 'i'),
    // "trf to CHAI POINT Refno 1234", "to Chai Point on 02-12-26", "at Chai Point."
    new RegExp(String.raw`\b(?:to|at)\s+(?!(?:your|ur|a/c|ac|acct|account|the|upi)\b)${name}(?=\s*(?:[,;()\n]|\.(?:\s|$|upi|ref)|\b(?:ref(?:no|erence)?|upi|on|via|thru|through|from|using|is|utr|rrn|txn|avl|avbl|bal)\b|$))`, 'i'),
  ].map((pattern) => pattern.exec(text)?.[1].trim()).find(Boolean);
  return found && isPayeeName(found) ? found : null;
}
const isPayeeName = (name: string) => /^[\p{L}\p{N}][\p{L}\p{N} .&'’@_-]{1,59}$/u.test(name) && /\p{L}/u.test(name);

// The server alone identifies the payee. These hints guard the upload and fill a manual draft.
export function readBankMessage(input: unknown, now = new Date()): BankMessage {
  const text = typeof input === 'string' && input.length <= MESSAGE_LIMIT ? input.trim() : '';
  const empty = { amount: null, reference: null, payee: null, date: null, time: null, timestamp: now.toISOString() };
  if (isCode(text)) return { ...empty, kind: 'code' };
  if (!text || /\b(?:failed|declined|unsuccessful|scheduled|will be debited|request to pay)\b/i.test(text))
    return { ...empty, kind: 'not_a_payment' };

  const amount = readAmount(text);
  const reference = /\b(?:(?:ref(?:erence)?|utr|rrn|txn|transaction)(?:\s*(?:no\.?|number|id))?|upi\s*[-:/](?:k-)?)\s*[:.#/-]?\s*(\d{6,24})\b/i.exec(text)?.[1] ?? null;
  const outgoing = /\b(?:debited|spent|sent|paid|transferred|withdrawn|dr)\b/i.test(text);
  const incoming = text.search(/\b(?:credited|received|refund(?:ed)?|reversed|cashback|cr)\b/i);
  // A payment can name the payee's credit later on, and a payee can be called "CR Stores".
  const spent = text.search(/\b(?:debited|spent|sent|paid|withdrawn)\b/i);
  const moneyIn = incoming >= 0 && (spent < 0 || incoming < spent ||
    /\b(?:refund(?:ed)?|reversed|credited (?:to|in) (?:your|ur))\b/i.test(text));
  const kind = moneyIn ? 'money_in' : outgoing && (amount || reference) ? 'spend' : 'not_a_payment';
  const { date, time } = readDate(text);
  const instant = date && (time || date < istDateKey(now)) ? Date.parse(`${date}T${time ?? '12:00'}+05:30`) : now.getTime();
  const payee = kind === 'spend' ? readPayee(text) : null;
  return { kind, amount, reference, payee, date, time, timestamp: new Date(Math.min(instant, now.getTime())).toISOString() };
}

export function referenceWindow(timestamp: string) {
  const day = Date.parse(timestamp);
  return { startDate: istDateKey(new Date(day - 86400000)), endDate: istDateKey(new Date(day + 86400000)) };
}

export type BankDraftParams = { payee?: string; amount?: string; time?: string; reference?: string; focus?: string };

export function bankDraft({ amount, timestamp, reference, payee }: BankMessage): BankDraftParams {
  return { payee: payee ?? '', amount: amount ? String(amount) : '', time: istDateTime(timestamp), reference: reference ?? '', focus: 'payee' };
}

// Route parameters can also come from an external link. Never copy arbitrary text into the form. A name only waits
// in the search box, where the person has to pick it.
export function draftFromParams(params: BankDraftParams, now = new Date()) {
  const draft = { ...transactionDraft(undefined, now), suggestedPayee: '' };
  if (params.focus !== 'payee') return draft;
  const { amount, time, reference, payee } = params;
  if (typeof payee === 'string' && isPayeeName(payee)) draft.suggestedPayee = payee;
  if (typeof amount === 'string' && /^\d{1,9}(?:\.\d{1,2})?$/.test(amount)) draft.amount = amount;
  if (typeof time === 'string' && parseIstDateTime(time) && time <= draft.time) draft.time = time;
  if (typeof reference === 'string' && /^\d{6,24}$/.test(reference)) draft.reference = reference;
  return draft;
}

export type BankImport = {
  message: string;
  hints: BankMessage;
  idempotencyKey: string;
  repeat: boolean;
};

// Keep the timestamp and key together through a failed request, including an explicit second payment.
export function prepareBankImport(
  input: string,
  uuidV5: (value: string, namespace: string) => string,
  now = new Date(),
): BankImport | Exclude<Kind, 'spend'> {
  const hints = readBankMessage(input, now);
  if (hints.kind !== 'spend') return hints.kind;
  const message = input.trim();
  return { message, hints, idempotencyKey: uuidV5(message, MESSAGE_NAMESPACE), repeat: false };
}

export function sharedBankText(payloads: unknown): string {
  if (!Array.isArray(payloads) || payloads.length !== 1) return '';
  const item = payloads[0];
  return item?.shareType === 'text' && item.mimeType === 'text/plain' &&
    typeof item.value === 'string' && item.value.length <= MESSAGE_LIMIT && !/^\w+:\/\//.test(item.value.trim())
    ? item.value
    : '';
}
