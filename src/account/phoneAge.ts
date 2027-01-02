import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { AGE_KEY, ageOnPhone } from './age';

/** Reads what a phone remembers of the age question, before anything asks. A browser can be
 *  asked on the spot, and needs none of this. */
export async function loadAge(): Promise<void> {
  if (Platform.OS === 'web') return;
  const since = Number(await AsyncStorage.getItem(AGE_KEY).catch(() => null)) || 0;
  ageOnPhone(since, (at) => void AsyncStorage.setItem(AGE_KEY, String(at)).catch(() => {}));
}
