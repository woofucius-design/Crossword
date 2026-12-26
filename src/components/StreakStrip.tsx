import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { lastWeek, MAX_SAVERS, SAVER_EVERY, type DayState } from '@/data/streak';
import { useApp } from '@/stores/AppStore';

const LOOK: Record<DayState, { icon?: 'flame' | 'people' | 'shield-checkmark'; bg: string; says: string }> = {
  solved: { icon: 'flame', bg: colors.orange, says: 'solved' },
  rescued: { icon: 'people', bg: colors.orange, says: "won back with a friend's help" },
  saved: { icon: 'shield-checkmark', bg: colors.masteryNew, says: 'covered by a streak saver' },
  open: { bg: 'transparent', says: 'not solved yet' },
  missed: { bg: 'rgba(255,255,255,0.07)', says: 'no puzzle' },
};

/** The last seven days and the savers in hand. */
export function StreakStrip() {
  const { completions, streak } = useApp();
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.week}>
        {lastWeek(completions, streak).map(({ day, state }, i) => {
          const date = new Date(`${day}T12:00:00`);
          const look = LOOK[state];
          return (
            <View
              key={day}
              style={styles.day}
              accessible
              accessibilityLabel={`${date.toLocaleDateString('en-US', { weekday: 'long' })}, ${look.says}`}
            >
              <View
                style={[styles.dot, { backgroundColor: look.bg }, state === 'open' && styles.open]}
              >
                {look.icon && <Ionicons name={look.icon} size={16} color="#fff" />}
              </View>
              <Text style={[styles.label, i === 6 && { color: colors.text }]}>
                {date.toLocaleDateString('en-US', { weekday: 'narrow' })}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.savers}>
        <Ionicons name="shield-checkmark" size={15} color={colors.masteryNew} />
        <Text style={styles.saverText}>
          {streak.savers === 0
            ? 'No streak savers left. '
            : `${streak.savers} streak ${streak.savers === 1 ? 'saver' : 'savers'} ready for a missed day. `}
          {streak.savers < MAX_SAVERS && nextSaver(streak.count)}
        </Text>
      </View>
    </View>
  );
}

function nextSaver(count: number): string {
  const left = SAVER_EVERY - (count % SAVER_EVERY);
  return `${left} more ${left === 1 ? 'day' : 'days'} earns another.`;
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 4 },
  dot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  open: { borderWidth: 2, borderColor: colors.orange, borderStyle: 'dashed' },
  label: { fontFamily: fonts.bodyBold, fontSize: 12.5, color: colors.textMuted },
  savers: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  saverText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
});
