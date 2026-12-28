import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { addDays } from '@/data/corpus';
import { localISODate } from '@/data/dates';
import { tally } from '@/data/rarity';
import { recapOf, weekInWords, weekStart } from '@/data/recap';
import { useApp } from '@/stores/AppStore';
import type { Settings } from '@/types/models';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** Whether last week still has a card of its own. */
export function lastWeekIsNews(settings: Settings, today: string = localISODate()): boolean {
  return settings.recapSeen !== addDays(weekStart(today), -7) || settings.recapSeenOn === today;
}

/**
 * A week in a sentence, and the way to its recap. Last week's shows only while it is
 * news: until it is opened, and for the rest of that day, since a card that vanished
 * when tapped left people wondering where it went.
 */
export function WeekCard({ which }: { which: 'last' | 'this' }) {
  const router = useRouter();
  const { completions, collectedWords, reviewLog, settings } = useApp();
  const today = localISODate();
  const past = which === 'last';
  const start = past ? addDays(weekStart(today), -7) : weekStart(today);
  const r = useMemo(
    () => recapOf(start, completions, collectedWords, reviewLog),
    [start, completions, collectedWords, reviewLog],
  );
  const isNew = past && settings.recapSeen !== start;
  if (past && (r.puzzles === 0 || !lastWeekIsNews(settings, today))) return null;
  const best = tally(r.words);
  return (
    <Pressable
      onPress={() => router.push(past ? '/recap' : '/recap?week=this')}
      style={({ pressed }) => [styles.card, isNew && styles.fresh, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
    >
      <View style={styles.row}>
        <Text style={styles.title}>{past ? 'Last week' : 'This week'}</Text>
        {isNew && <Text style={styles.badge}>NEW</Text>}
        <Text style={styles.go}>See and share</Text>
        <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
      </View>
      <Text style={styles.body}>{weekInWords(r)}</Text>
      {best !== '' && <Text style={styles.best}>{best}</Text>}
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
  fresh: { borderColor: colors.goldLine, backgroundColor: colors.goldFill },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  badge: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.onGold,
    backgroundColor: colors.yellow,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
    overflow: 'hidden',
  },
  go: { flex: 1, textAlign: 'right', fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSoft, marginTop: 3 },
  best: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.yellow, marginTop: 3 },
  days: { flexDirection: 'row', marginTop: 11 },
  day: { flex: 1, alignItems: 'center', gap: 3 },
  dot: {
    width: 25,
    height: 25,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.track,
  },
  dotOn: { backgroundColor: colors.orange },
  letter: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textDim },
});
