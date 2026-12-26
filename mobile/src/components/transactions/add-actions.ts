import { router } from 'expo-router';

const addByHand = () => router.push('/transactions/new');

/** The way forward on an empty list. `waiting`: bank SMS will fill it, and there is nothing to try first. */
export function addActions(waiting: boolean, variant: 'primary' | 'secondary' = 'primary') {
  if (waiting) return { action: { label: 'Add an expense', variant, onPress: addByHand } };
  return {
    action: { label: 'Paste a bank message', variant, onPress: () => router.push('/transactions/message') },
    secondaryAction: { label: 'Add by hand', onPress: addByHand },
  };
}
