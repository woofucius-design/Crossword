import { Platform } from 'react-native';

/** What the player's things are kept on, in words: a website is in a browser, an app on a phone. */
export const HERE = Platform.OS === 'web' ? 'in this browser' : 'on this device';
export const THIS = Platform.OS === 'web' ? 'this browser' : 'this device';
