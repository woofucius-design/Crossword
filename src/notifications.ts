import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

/**
 * One local notification a day, scheduled on the device. No push service and
 * no server: nothing about the player leaves the phone.
 */
export const remindersSupported = Platform.OS === 'ios' || Platform.OS === 'android';

const ID = 'daily-puzzle';

/** Turns the reminder on at `hour`, or off with null. Resolves to whether the
 *  reminder is now in the state asked for; false means permission was denied. */
export async function setDailyReminder(hour: number | null): Promise<boolean> {
  if (!remindersSupported) return false;
  await Notifications.cancelScheduledNotificationAsync(ID).catch(() => {});
  if (hour === null) return true;

  // Android 13+ only shows the permission prompt once a channel exists.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ID, {
      name: 'Daily puzzle',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;

  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title: "Today's puzzle is ready",
      body: 'A few minutes, a few new words.',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute: 0,
      channelId: ID,
    },
  });
  return true;
}
