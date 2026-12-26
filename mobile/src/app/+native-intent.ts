import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';
import { sharedBankText } from '../lib/bank-message';

// The router handles the launch and subsequent links. Only an opaque sequence number reaches
// navigation. Leave setup and sign-in in place until the root layout can open the payment.
let sequence = 0;
let pending: { id: string; text: string } | undefined;
const listeners = new Set<() => void>();

export function subscribeToShare(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function pendingShare() {
  return pending?.id;
}

export function peekShare(id: string) {
  return pending?.id === id ? pending.text : undefined;
}

export function clearShare(id: string) {
  if (!pending || pending.id !== id) return;
  pending = undefined;
  listeners.forEach((listener) => listener());
}

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    if (new URL(path, 'app:///').hostname !== 'expo-sharing') return path;
  } catch {
    return '/';
  }

  let text = '';
  try {
    // Never resolve links or download files to discover what was shared.
    text = sharedBankText(getSharedPayloads());
  } catch {
    // An unreadable payload gets the same local response as a share without text.
  } finally {
    try {
      clearSharedPayloads();
    } catch {
      // A missing native context must not take down the router or submit stale data.
      text = '';
    }
  }
  // Android can deliver one share twice while the app starts. The second copy is empty and must not replace it.
  if (!text && pending?.text) return initial ? '/' : null;
  pending = { id: String(++sequence), text };
  listeners.forEach((listener) => listener());
  return initial ? '/' : null;
}
