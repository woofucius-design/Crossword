import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { addDays } from '@/data/corpus';
import { localISODate } from '@/data/dates';
import { recapOf, weekInWords, weekStart } from '@/data/recap';
import { useApp } from '@/stores/AppStore';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * The player's week, always in the same place. A finished week shows first, marked
 * new until it is opened, and stays for the rest of that day: a card that vanished
 * when tapped left people wondering where it went. After that, the week under way.
 */
export function WeekCard() {
  const router = useRouter();
  const { completions, collectedWords, reviewLog, settings } = useApp();
  const today = localISODate();
  const monday = weekStart(today);
  const [last, current] = useMemo(
    () => [addDays(monday, -7), monday].map((w) => recapOf(w, completions, collectedWords, reviewLog)),
    [monday, completions, collectedWords, reviewLog],
  );
  const unseen = settings.recapSeen !== last.start;
  const past = last.puzzles > 0 && (unseen || settings.recapSeenOn === today);
  const r = past ? last : current;
  const isNew = past && unseen;
  return (
    <Pressable
      onPress={() => router.push(past ? '/recap' : '/recap?week=this')}
      style={({ pressed }) => [styles.card, isNew && styles.fresh, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
    >
      <View style={styles.row}>
        <Text style={styles.title}>{past ? 'Last week' : 'This week'}</Text>
        {isNew && <Text style={styles.badge}>NEW</Text>}
        <Text style={styles.go}>{past ? 'See and share' : 'See it'}</Text>
        <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
      </View>
      <Text style={styles.body}>{weekInWords(r)}</Text>
      <View style={styles.days} accessibilityLabel={`Played ${r.daysPlayed} of 7 days`}>
        {r.days.map(({ day, solved }) => (
          <View key={day} style={styles.day}>
            <View style={[styles.dot, solved && styles.dotOn]}>
              {solved && <Ionicons name="flame" size={13} color="#fff" />}
            </View>
            <Text style={[styles.letter, day === today && { color: colors.text }]}>
              {new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'narrow' })}
            </Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    marginBottom: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  fresh: { borderColor: 'rgba(255,229,102,0.45)', backgroundColor: 'rgba(255,229,102,0.07)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  badge: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: '#3A2A00',
    backgroundColor: colors.yellow,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
    overflow: 'hidden',
  },
  go: { flex: 1, textAlign: 'right', fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.8)', marginTop: 3 },
  days: { flexDirection: 'row', marginTop: 11 },
  day: { flex: 1, alignItems: 'center', gap: 3 },
  dot: {
    width: 25,
    height: 25,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  dotOn: { backgroundColor: colors.orange },
  letter: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.textDim },
});
