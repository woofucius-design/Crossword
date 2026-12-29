import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { sendFeedback } from './config';
import { newId } from './store';

export const KINDS = { broken: 'Something broke', clue: 'A clue is off', idea: 'An idea', other: 'Something else' } as const;
export type Kind = keyof typeof KINDS;

/** Where in the app they were when they wrote it. */
export interface Place {
  from: 'profile' | 'results' | 'puzzle' | 'crash';
  puzzle?: string;
  /** The clue on screen, as "12A: Pet's doctor". */
  clue?: string;
  /** For a crash, what the app says went wrong. */
  error?: string;
}

export interface Feedback extends Place {
  id: string;
  kind: Kind;
  text: string;
  at: string;
  version: string;
  /** "web, 390×844, Mozilla/5.0 (iPhone; ..." */
  device: string;
}

/** Long enough for a story, short enough to be read. */
export const LONGEST = 2000;
const KEY = 'lexicon.feedback.v1';
const WAITING = 10;

function device(): string {
  if (Platform.OS !== 'web') return `${Platform.OS} ${Platform.Version}`;
  return `web, ${window.innerWidth}×${window.innerHeight}, ${navigator.userAgent}`.slice(0, 300);
}

async function waiting(): Promise<Feedback[]> {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
const keep = (list: Feedback[]) =>
  (list.length > 0 ? AsyncStorage.setItem(KEY, JSON.stringify(list.slice(-WAITING))) : AsyncStorage.removeItem(KEY)).catch(() => {});

/** Sends it, or keeps it to send when there is a connection. True if it has gone. */
export async function giveFeedback(kind: Kind, text: string, place: Place): Promise<boolean> {
  const f: Feedback = {
    ...place,
    error: place.error?.slice(0, 1500),
    id: newId(),
    kind,
    text: text.trim().slice(0, LONGEST),
    at: new Date().toISOString(),
    version: Constants.expoConfig?.version ?? '',
    device: device(),
  };
  if (await sendFeedback(f)) return true;
  await keep([...(await waiting()), f]);
  return false;
}

/** Tries again with what an earlier visit couldn't send. */
export async function sendWaiting(): Promise<void> {
  const list = await waiting();
  const left: Feedback[] = [];
  for (const f of list) if (left.length > 0 || !(await sendFeedback(f))) left.push(f);
  if (left.length < list.length) await keep(left);
}
