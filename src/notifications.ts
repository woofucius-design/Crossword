import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Reminder } from '@/data/reminders';

/**
 * Local notifications, booked on the device. No push service and no server:
 * nothing about the player leaves the phone.
 */
export const remindersSupported = Platform.OS === 'ios' || Platform.OS === 'android';

const CHANNEL = 'daily-puzzle';

/** Asks permission. False means the player, or their settings, said no. */
export async function allowReminders(): Promise<boolean> {
  if (!remindersSupported) return false;
  try {
    // Android 13+ only shows the permission prompt once a channel exists.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Daily puzzle',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

let queue: Promise<void> = Promise.resolve();

/** Replaces everything booked with `plan`. Calls run one after another, so a
 *  solve and a settings change can't leave two sets behind. */
export function bookReminders(plan: Reminder[]): void {
  if (!remindersSupported) return;
  queue = queue
    .then(async () => {
      await Notifications.cancelAllScheduledNotificationsAsync();
      for (const { at, title, body } of plan) {
        await Notifications.scheduleNotificationAsync({
          content: { title, body },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: at,
            channelId: CHANNEL,
          },
        });
      }
    })
    .catch(() => {});
}
