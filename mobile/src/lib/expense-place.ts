import { parseIstDateTime } from './transaction-dates';

const ABOUT_NOW_MS = 10 * 60 * 1000;

export type PlaceResult = { status: 'found'; place: string } | { status: 'not_found' | 'denied' | 'blocked' };
export type ExpensePlaceDeps = {
  readOn: () => Promise<boolean>;
  writeOn: (on: boolean) => Promise<void>;
  hasAccess: () => Promise<boolean>;
  requestAccess: () => Promise<'granted' | 'denied' | 'blocked'>;
  locate: () => Promise<string | null>;
};

/** Where the phone is says where a payment happened only while the payment is about now. */
export function isAboutNow(time: string, openedAt: string) {
  const paid = parseIstDateTime(time);
  const opened = parseIstDateTime(openedAt);
  return Boolean(paid && opened) && Math.abs(Date.parse(paid!) - Date.parse(opened!)) <= ABOUT_NOW_MS;
}

/** Location for expenses added by hand: only while the app is open, and off until the person turns it on. */
export function createExpensePlace(deps: ExpensePlaceDeps) {
  const locate = async (): Promise<PlaceResult> => {
    const place = await deps.locate();
    return place ? { status: 'found', place } : { status: 'not_found' };
  };
  async function allow() {
    return (await deps.hasAccess()) ? 'granted' : deps.requestAccess();
  }
  return {
    async state(): Promise<'off' | 'on' | 'blocked'> {
      if (!(await deps.readOn())) return 'off';
      return (await deps.hasAccess()) ? 'on' : 'blocked';
    },
    /** The person asked, so Android may show its prompt. */
    async find(): Promise<PlaceResult> {
      const access = await allow();
      return access === 'granted' ? locate() : { status: access };
    },
    /** Never shows a prompt. Null when it's off or Android no longer allows it. */
    async findQuietly(): Promise<string | null> {
      if (!(await deps.readOn()) || !(await deps.hasAccess())) return null;
      const result = await locate();
      return result.status === 'found' ? result.place : null;
    },
    /** Stays off when Android says no, so the switch never promises what it can't do. */
    async turnOn() {
      const access = await allow();
      if (access === 'granted') await deps.writeOn(true);
      return access;
    },
    turnOff: () => deps.writeOn(false),
  };
}
