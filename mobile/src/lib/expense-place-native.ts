import AsyncStorage from '@react-native-async-storage/async-storage';
import { hasForegroundLocation, locate, requestForegroundLocation } from './current-location';
import { createExpensePlace } from './expense-place';

const KEY = 'trackcrow.expensePlace.v1';

export const expensePlace = createExpensePlace({
  readOn: async () => (await AsyncStorage.getItem(KEY)) === 'on',
  writeOn: (on) => AsyncStorage.setItem(KEY, on ? 'on' : 'off'),
  hasAccess: hasForegroundLocation,
  requestAccess: requestForegroundLocation,
  locate,
});
