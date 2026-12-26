import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{
  installedFromFile?(): boolean;
  alwaysLocationLabel?(): string | null;
}>('TrackCrowSms');

/** Android holds back SMS access for these installs until the person allows it. */
export const installedFromFile = () => native?.installedFromFile?.() ?? false;

/** Android's own words for background location, in the phone's language. */
export const alwaysLocationLabel = () => native?.alwaysLocationLabel?.() || 'Allow all the time';
