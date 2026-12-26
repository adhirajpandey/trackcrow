import type { SmsPermission } from './sms-permission';

export type SmsGuide = 'ask' | 'restricted' | 'settings';

/**
 * What stands between the person and SMS access. Android refuses apps installed from a file until
 * "Allow restricted settings" is chosen: either at once, or with a notice instead of its usual question.
 */
export function smsGuide({ permission, instant, fromFile }: {
  permission: SmsPermission;
  /** The answer came too fast for a person to have given it. */
  instant: boolean;
  fromFile: boolean;
}): SmsGuide {
  if (fromFile && permission !== 'granted') return 'restricted';
  if (permission === 'never_ask_again') return 'settings';
  return instant ? 'restricted' : 'ask';
}
