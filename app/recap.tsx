import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { Button } from '@/components/Button';
import { colors, column, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { ABOUT, byRarity, MARK, tally } from '@/data/rarity';
import { addDays } from '@/data/corpus';
import { localISODate } from '@/data/dates';
import {
  recapForFriends,
  recapForParent,
  recapOf,
  weekLabel,
  weekStart,
} from '@/data/recap';
import { siteLink } from '@/data/share';
import { shareMessage } from '@/shareMessage';
import { useApp } from '@/stores/AppStore';

/** One week, Monday to Sunday. Opens on the last finished week, or on the
 *  current one with ?week=this, and any before with the day it starts. */
export default function RecapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { week } = useLocalSearchParams<{ week?: string }>();
  const { hydrated, completions, collectedWords, reviewLog, streak, settings, updateSettings } =
    useApp();
  const [copied, setCopied] = useState<'friends' | 'parent'>();

  const thisWeek = weekStart(localISODate());
  const current = week === 'this';
  const lastWeek = addDays(thisWeek, -7);
  // Progress links to weeks further back by the day they start.
  const older = /^\d{4}-\d\d-\d\d$/.test(week ?? '') && !Number.isNaN(Date.parse(week!)) && weekStart(week!) < lastWeek;
  const start = current ? thisWeek : older ? weekStart(week!) : lastWeek;
  const r = recapOf(start, completions, collectedWords, reviewLog);

  // Seen once is seen: Home stops calling it new.
  useEffect(() => {
    if (hydrated && start === lastWeek && settings.recapSeen !== start) {
      updateSettings({ recapSeen: start, recapSeenOn: localISODate() });
    }
  }, [hydrated, lastWeek, start, settings.recapSeen, updateSettings]);

  const share = async (who: 'friends' | 'parent') => {
    const text =
      who === 'friends'
        ? recapForFriends(r, streak.count, siteLink())
        : recapForParent(r, siteLink());
    if (!(await shareMessage(text))) return;
    setCopied(who);
    setTimeout(() => setCopied(undefined), 1800);
  };

  const best = tally(r.words, ['Arcane', 'Rare'], ' · ');
  const more = r.words.length - r.wordsBefore;
  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
          ...column,
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: insets.bottom + 28,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.top}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
            hitSlop={12}
            style={styles.back}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <View style={styles.tabs}>
            {([['last', 'Last week'], ['this', 'This week']] as const).map(([key, label]) => {
              const on = !older && current === (key === 'this');
              return (
                <Pressable
                  key={key}
                  onPress={() => router.setParams({ week: key })}
                  style={[styles.tab, on && styles.tabOn]}
                  accessibilityRole="tab"
                  aria-selected={on}
                >
                  <Text style={[styles.tabText, on && { color: colors.text }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.back} />
        </View>

        {r.puzzles === 0 && r.words.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {current ? 'Your week starts with one puzzle' : 'No puzzles that week'}
            </Text>
            <Text style={styles.emptyBody}>
              {current
                ? 'Solve one and your words, days and reviews will add up here.'
                : 'This week is a clean page.'}
            </Text>
            <Button label="Find a puzzle" onPress={() => router.navigate('/(tabs)/puzzles')} />
          </View>
        ) : (
          <>
            <LinearGradient
              colors={['#1F4668', '#16293D']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.card}
            >
              <Text style={styles.dates}>
                {weekLabel(r.start, r.end)}
                {current ? ', so far' : ''}
              </Text>
              <Text style={styles.big}>{r.words.length}</Text>
              <Text style={styles.bigLabel}>
                new {r.words.length === 1 ? 'word' : 'words'}
              </Text>
              {best !== '' && <Text style={styles.best}>{best}</Text>}
              {/* Only ever good news: a quieter week needs no commentary. */}
              {!current && r.wordsBefore > 0 && more > 0 && (
                <Text style={styles.more}>{more} more than the week before</Text>
              )}
              <View style={styles.week}>
                {r.days.map(({ day, solved }) => (
                  <View key={day} style={styles.day}>
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: solved ? colors.orange : colors.track },
                      ]}
                    >
                      {solved && <Ionicons name="flame" size={16} color="#fff" />}
                    </View>
                    <Text style={styles.dayLabel}>
                      {new Date(`${day}T12:00:00`).toLocaleDateString('en-US', {
                        weekday: 'narrow',
                      })}
                    </Text>
                  </View>
                ))}
              </View>
              <View style={styles.stats}>
                <Stat value={r.puzzles} label={r.puzzles === 1 ? 'puzzle' : 'puzzles'} />
                <Stat value={r.daysPlayed} label={r.daysPlayed === 1 ? 'day' : 'days'} />
                <Stat value={r.reviews} label={r.reviews === 1 ? 'review' : 'reviews'} />
              </View>
            </LinearGradient>

            <View style={{ gap: 8, marginTop: 14 }}>
              <Button
                label={copied === 'friends' ? 'Copied' : 'Share with friends'}
                onPress={() => void share('friends')}
              />
              {r.words.length > 0 && (
                <Button
                  label={copied === 'parent' ? 'Copied' : 'Show a parent what I learned'}
                  variant="secondary"
                  onPress={() => void share('parent')}
                />
              )}
            </View>

            {r.words.length > 0 && (
              <>
                <Text style={styles.heading}>Can you still define them?</Text>
                <Text style={styles.how}>Hardest first. Tap a word to check.</Text>
                {byRarity(r.words).map(({ rarity, words }) => (
                  <View key={rarity ?? 'more'} style={styles.group}>
                    <View style={styles.groupHead}>
                      <Text style={styles.groupName} accessibilityRole="header">
                        {rarity && MARK[rarity] ? `${MARK[rarity]} ` : ''}
                        {rarity ?? 'More words'}
                      </Text>
                      <Text style={styles.groupCount}>{words.length}</Text>
                    </View>
                    {rarity && ABOUT[rarity] && <Text style={styles.about}>{ABOUT[rarity]}</Text>}
                    {words.map((w) => (
                      <WordRow key={w.word} word={w.word} definition={w.definition} />
                    ))}
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/** Hidden until tapped, so the list is a quick self-test, not a glossary. */
function WordRow({ word, definition }: { word: string; definition: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Pressable
      onPress={() => setOpen(!open)}
      style={styles.word}
      accessibilityRole="button"
      aria-expanded={open}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.wordText}>{word}</Text>
        {open && <Text style={styles.definition}>{definition}</Text>}
      </View>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  back: { width: 36, height: 36, justifyContent: 'center' },
  tabs: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  tab: { minHeight: 36, paddingHorizontal: 14, justifyContent: 'center', borderRadius: radius.pill },
  tabOn: { backgroundColor: colors.card },
  tabText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.textMuted },
  card: {
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.track,
    padding: 20,
    alignItems: 'center',
  },
  dates: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textSoft },
  big: { fontFamily: fonts.display, fontSize: 84, lineHeight: 92, color: colors.yellow, marginTop: 6 },
  bigLabel: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  more: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.mint, marginTop: 6 },
  week: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  day: { alignItems: 'center', gap: 4 },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dayLabel: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textSoft },
  stats: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.track,
  },
  statValue: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  statLabel: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textSoft },
  heading: {
    fontFamily: fonts.display,
    fontSize: 17,
    color: colors.text,
    marginTop: 26,
  },
  how: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted, marginTop: 2 },
  best: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.yellow, marginTop: 5 },
  group: { marginTop: 18 },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 6 },
  groupName: { fontFamily: fonts.display, fontSize: 15, color: colors.text },
  groupCount: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textMuted },
  about: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginTop: -3, marginBottom: 8 },
  word: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 6,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  wordText: { fontFamily: fonts.display, fontSize: 17, color: colors.yellow },
  definition: {
    fontFamily: fonts.serif,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textSoft,
    marginTop: 4,
  },
  empty: {
    gap: 12,
    padding: 22,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  emptyTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  emptyBody: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textSoft,
  },
});
