import { AppRegistry } from 'react-native';
import { registerRootComponent } from 'expo';
import SmsSpikeScreen from './src/sms-spike-screen';
import { smsSpikeTask } from './src/lib/sms-spike-native';

AppRegistry.registerHeadlessTask('TrackCrowSmsSpike', () => smsSpikeTask);
registerRootComponent(SmsSpikeScreen);
