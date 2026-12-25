import Constants from 'expo-constants';

// Missing metadata must not enable background capture.
export const bankSms = Constants.expoConfig?.extra?.bankSms === true;
