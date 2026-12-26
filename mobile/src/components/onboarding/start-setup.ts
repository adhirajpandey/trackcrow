import { router } from 'expo-router';
import { onboarding } from '../../lib/onboarding';

/** Opens setup at the automatic payments step. Back returns without changing anything. */
export async function startSetup(apiUrl: string) {
  await onboarding.clear(apiUrl);
  router.push('/onboarding');
}
