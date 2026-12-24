import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { hourLabel, suggestedHour } from '@/data/reminders';
import { allowReminders, remindersSupported } from '@/notifications';
import { useApp } from '@/stores/AppStore';

/**
 * Offers the daily reminder once, just after a daily is solved: the moment
 * someone might want another, and the only time asking isn't an
 * interruption. Whatever they answer, it doesn't ask again.
 */
export function ReminderOffer() {
  const { settings, updateSettings } = useApp();
  const [hour] = useState(() => suggestedHour());
  const [answer, setAnswer] = useState<'yes' | 'blocked'>();

  if (!remindersSupported) return null;
  if (answer) {
    return (
      <Text style={styles.done}>
        {answer === 'yes'
          ? `Done. We'll let you know around ${hourLabel(hour)}. Change it any time in Profile.`
          : 'Notifications are off for LEXICON. You can turn them on in your device settings.'}
      </Text>
    );
  }
  if (settings.reminderAsked || settings.reminderHour !== null) return null;

  const accept = async () => {
    const ok = await allowReminders();
    updateSettings({ reminderAsked: true, reminderHour: ok ? hour : null });
    setAnswer(ok ? 'yes' : 'blocked');
  };
  return (
    <View style={styles.card}>
      <Ionicons name="notifications-outline" size={22} color={colors.yellow} />
      <Text style={styles.text}>Want a nudge around {hourLabel(hour)} when tomorrow's is ready?</Text>
      <Pressable
        onPress={() => void accept()}
        style={({ pressed }) => [styles.yes, pressed && { opacity: 0.8 }]}
        accessibilityRole="button"
      >
        <Text style={styles.yesText}>Yes</Text>
      </Pressable>
      <Pressable
        onPress={() => updateSettings({ reminderAsked: true })}
        hitSlop={8}
        style={styles.no}
        accessibilityRole="button"
      >
        <Text style={styles.noText}>No</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    padding: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.3)',
    backgroundColor: 'rgba(255,229,102,0.07)',
  },
  text: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 13.5, lineHeight: 18, color: colors.text },
  yes: {
    minHeight: 40,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: radius.button,
    backgroundColor: colors.yellow,
  },
  yesText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: '#3A2A00' },
  no: { minHeight: 40, paddingHorizontal: 6, justifyContent: 'center' },
  noText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textMuted },
  done: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 12,
  },
});
