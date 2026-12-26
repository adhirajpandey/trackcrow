import { router } from 'expo-router';

const addByHand = () => router.push('/transactions/new');

/** The way forward on an empty list. Pasting leads when bank SMS isn't doing the work. */
export function addActions(importing: boolean, variant: 'primary' | 'secondary' = 'primary') {
  if (importing) return { action: { label: 'Add an expense', variant, onPress: addByHand } };
  return {
    action: { label: 'Paste a bank message', variant, onPress: () => router.push('/transactions/message') },
    secondaryAction: { label: 'Add by hand', onPress: addByHand },
  };
}
