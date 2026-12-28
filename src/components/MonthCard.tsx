import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { localISODate } from '@/data/dates';
import { monthOf, monthsPlayed, SAVER_EVERY, MAX_SAVERS } from '@/data/streak';
import { useApp } from '@/stores/AppStore';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

const INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** The streak, on a calendar that turns back as far as the first solve. */
export function MonthCard() {
  const { completions, streak } = useApp();
  const months = monthsPlayed(completions);
  const [back, setBack] = useState(0);
  const month = months[Math.min(back, months.length - 1)];
  const days = monthOf(month, completions, streak);
  const name = new Date(`${month}-15T12:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    ...(month.slice(0, 4) !== localISODate().slice(0, 4) && { year: 'numeric' }),
  });
  const played = days.filter((d) => d?.state === 'solved' || d?.state === 'rescued').length;
  const toNext = SAVER_EVERY - (streak.count % SAVER_EVERY);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="flame" size={26} color={colors.orange} />
        <Text style={styles.count}>{streak.count}</Text>
        <Text style={styles.unit}>-day streak</Text>
        {streak.best > streak.count && <Text style={styles.best}>Longest: {streak.best}</Text>}
      </View>

      <View style={styles.month}>
        <Turn icon="chevron-back" label="Earlier month" off={back >= months.length - 1} onPress={() => setBack(back + 1)} />
        <Text style={styles.name}>{name}</Text>
        <Turn icon="chevron-forward" label="Later month" off={back === 0} onPress={() => setBack(back - 1)} />
      </View>

      <View accessible accessibilityLabel={`Played ${played} ${played === 1 ? 'day' : 'days'} in ${name}`}>
        <View style={styles.grid}>
          {INITIALS.map((d, i) => (
            <Text key={i} style={[styles.cell, styles.initial]}>{d}</Text>
          ))}
          {days.map((d, i) => (
            <View key={i} style={styles.cell}>
              {d && (
                <View
                  style={[
                    styles.dot,
                    (d.state === 'solved' || d.state === 'rescued') && { backgroundColor: colors.orange },
                    d.state === 'saved' && { backgroundColor: colors.masteryNew },
                    d.state === 'open' && styles.today,
                  ]}
                >
                  <Text
                    style={[
                      styles.number,
                      d.state === 'missed' && { color: colors.textMuted },
                      d.state === 'open' && { color: colors.text },
                      (d.state === 'solved' || d.state === 'rescued' || d.state === 'saved') && styles.on,
                    ]}
                  >
                    {Number(d.day.slice(8))}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.savers}>
        <Ionicons name="shield-checkmark" size={16} color={colors.masteryNew} />
        <Text style={styles.saverText}>
          {streak.savers === 0
            ? 'No streak savers left. '
            : `${streak.savers} streak ${streak.savers === 1 ? 'saver' : 'savers'} ready for a missed day. `}
          {streak.savers < MAX_SAVERS && `${toNext} more ${toNext === 1 ? 'day' : 'days'} earns another.`}
          {days.some((d) => d?.state === 'saved') && ' Blue days are ones a saver covered.'}
        </Text>
      </View>
    </View>
  );
}

function Turn({ icon, label, off, onPress }: {
  icon: 'chevron-back' | 'chevron-forward';
  label: string;
  off: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={[styles.turn, off && { opacity: 0.25 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center' },
  count: { fontFamily: fonts.display, fontSize: 28, color: colors.text, marginLeft: 7 },
  unit: { fontFamily: fonts.display, fontSize: 17, color: colors.text, marginTop: 6 },
  best: { flex: 1, textAlign: 'right', fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textMuted },
  month: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  turn: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 2 },
  initial: { textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 11, color: colors.textMuted },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.orange },
  number: { fontFamily: fonts.bodyBold, fontSize: 13, color: 'rgba(255,255,255,0.35)' },
  on: { fontFamily: fonts.bodyExtra, color: '#2A1000' },
  savers: { flexDirection: 'row', gap: 8, marginTop: 12 },
  saverText: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
