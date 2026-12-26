import { AndroidHaptics, performAndroidHapticsAsync } from 'expo-haptics';

const feedback = {
  saved: AndroidHaptics.Confirm,
  filed: AndroidHaptics.Clock_Tick,
  toggled: AndroidHaptics.Toggle_On,
  failed: AndroidHaptics.Reject,
};

/** Android handles system preferences. Feedback must never interrupt an action. */
export function haptic(moment: keyof typeof feedback) {
  void performAndroidHapticsAsync(feedback[moment]).catch(() => undefined);
}
