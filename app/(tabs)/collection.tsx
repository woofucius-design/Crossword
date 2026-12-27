import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FitWord } from '@/components/FitWord';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { Button } from '@/components/Button';
import { TierBadge } from '@/components/TierBadge';
import { WordCard } from '@/components/WordCard';
import { WordDetailSheet } from '@/components/WordDetailSheet';
import { colors, column, masteryColor, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { dailyId, nextStarter } from '@/data/puzzles';
import { TIER_NAME, TIERS } from '@/data/retention';
import { sortWords } from '@/data/wordSort';
import { SortMenu } from '@/components/SortMenu';
import type { CollectedWord, MasteryTier } from '@/types/models';

type Tab = 'all' | MasteryTier;

export default function CollectionScreen() {
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const insets = useSafeAreaInsets();
  const { collectedWords, solvedIds, settings, updateSettings } = useApp();
  const sort = settings.wordSort;
  const [tab, setTab] = useState<Tab>('all');
  const [detail, setDetail] = useState<CollectedWord | null>(null);

  // Every word is at one level, so these add up to the total.
  const levels = TIERS.map((tier) => ({
    tier,
    count: collectedWords.filter((w) => w.mastery === tier).length,
  }));
  const mastered = levels.find((l) => l.tier === 'mastered')!.count;

  const justCollected = useMemo(
    () =>
      [...collectedWords]
        .sort((a, b) => +new Date(b.collectedAt) - +new Date(a.collectedAt))
        .slice(0, 5),
    [collectedWords],
  );

  const filtered = useMemo(() => {
    const base = tab === 'all' ? collectedWords : collectedWords.filter((w) => w.mastery === tab);
    return sortWords(base, sort);
  }, [tab, collectedWords, sort]);

  const rows: CollectedWord[][] = [];
  for (let i = 0; i < filtered.length; i += 2) {
    rows.push(filtered.slice(i, i + 2));
  }

  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
          ...column,
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: 28,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>My Collection</Text>
          <Pressable
            hitSlop={10}
            onPress={() => router.push('/(tabs)/profile')}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <Text style={styles.gear}>⚙</Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroRow}>
            <View>
              <Text style={styles.heroNumber}>{collectedWords.length}</Text>
              <Text style={styles.heroLabel}>Words collected</Text>
            </View>
            <View>
              <Text style={[styles.heroNumber, { color: colors.masteryMastered }]}>{mastered}</Text>
              <Text style={styles.heroLabel}>Mastered</Text>
            </View>
          </View>
          {collectedWords.length > 0 && (
            <View
              style={styles.bar}
              accessible
              accessibilityLabel={levels
                .filter((l) => l.count > 0)
                .map((l) => `${l.count} ${TIER_NAME[l.tier]}`)
                .join(', ')}
            >
              {levels.map(
                (l) =>
                  l.count > 0 && (
                    <View key={l.tier} style={[styles.barPart, { flex: l.count, backgroundColor: masteryColor[l.tier] }]} />
                  ),
              )}
            </View>
          )}
        </View>

        {/* Nothing to shelve yet: say how it fills up instead of showing
            empty shelves. */}
        {collectedWords.length === 0 ? (
          <View style={styles.blank}>
            <Text style={styles.blankTitle}>Your words will live here</Text>
            <Text style={styles.blankBody}>
              Every SAT word you solve in a puzzle is added automatically, with its
              definition, and comes back for review just before you'd forget it.
            </Text>
            <Button
              label="Play a puzzle"
              onPress={() => openPuzzle(nextStarter(solvedIds) ?? dailyId())}
            />
          </View>
        ) : (
          <>
        {/* Just collected */}
        <Text style={styles.sectionLabel}>● JUST COLLECTED</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
        >
          {justCollected.map((w) => (
            <Pressable
              key={w.id}
              style={styles.justCard}
              onPress={() => setDetail(w)}
            >
              <TierBadge tier={w.mastery} />
              <FitWord word={w.word} style={styles.justWord} />
              <Text style={styles.justDef} numberOfLines={3}>
                {w.definition}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Tabs */}
        <View style={styles.tabBar}>
          <TabButton label="All" count={collectedWords.length} active={tab === 'all'} onPress={() => setTab('all')} />
          {levels.map(
            ({ tier, count }) =>
              (count > 0 || tab === tier) && (
                <TabButton
                  key={tier}
                  label={TIER_NAME[tier]}
                  dot={masteryColor[tier]}
                  count={count}
                  active={tab === tier}
                  onPress={() => setTab(tier)}
                />
              ),
          )}
        </View>

        {filtered.length > 1 && (
          <SortMenu value={sort} onChange={(wordSort) => updateSettings({ wordSort })} />
        )}

        {tab === 'new' && filtered.length > 0 && (
          <Text style={styles.about}>
            Filled in by their crossings before you were asked. Answer one in a puzzle or a quiz and it
            takes the level you show.
          </Text>
        )}

        {/* Word grid */}
        {filtered.length === 0 ? (
          <Text style={styles.empty}>No words here yet — solve a puzzle to collect some.</Text>
        ) : (
          rows.map((row, i) => (
            <View key={i} style={styles.gridRow}>
              {row.map((w) => (
                <WordCard key={w.id} word={w} onPress={setDetail} />
              ))}
              {/* As much padding as a card, or the last one comes out wider. */}
              {row.length === 1 && <View style={{ flex: 1, paddingHorizontal: 14 }} />}
            </View>
          ))
        )}
          </>
        )}
      </ScrollView>

      <WordDetailSheet
        word={detail}
        onClose={() => setDetail(null)}
      />
    </ScreenBackground>
  );
}

function TabButton({
  label,
  dot,
  count,
  active,
  onPress,
}: {
  label: string;
  /** The level's colour in the bar above. */
  dot?: string;
  count: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.tabButton, active && styles.tabButtonActive]}
    >
      {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      <Text style={[styles.tabLabel, active && { color: colors.text }]}>{label}</Text>
      <View style={[styles.tabCount, active && { backgroundColor: colors.yellow }]}>
        <Text style={[styles.tabCountText, active && { color: '#3A2A00' }]}>
          {count}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  blank: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 12,
    marginTop: 4,
  },
  blankTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  blankBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.7)',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.text,
  },
  gear: { fontSize: 20, color: colors.textMuted },
  hero: {
    backgroundColor: 'rgba(255,229,102,0.08)',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.22)',
    padding: 16,
    marginBottom: spacing.sectionGap,
  },
  heroRow: { flexDirection: 'row', gap: 32 },
  heroNumber: {
    fontFamily: fonts.display,
    fontSize: 36,
    color: colors.yellow,
  },
  heroLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 2,
  },
  bar: { flexDirection: 'row', gap: 2, height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14 },
  barPart: { minWidth: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sectionLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.9,
    marginTop: 14,
    marginBottom: 8,
  },
  justCard: {
    width: 130,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.3)',
    padding: 11,
  },
  justWord: {
    fontFamily: fonts.display,
    fontSize: 15,
    color: colors.text,
    marginTop: 7,
  },
  justDef: {
    fontFamily: fonts.serif,
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 3,
    lineHeight: 14,
  },
  about: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.textMuted, marginBottom: 12 },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 16,
    marginBottom: 12,
  },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabButtonActive: {
    backgroundColor: 'rgba(255,229,102,0.12)',
    borderColor: 'rgba(255,229,102,0.4)',
  },
  tabLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 12.5,
    color: colors.textMuted,
  },
  tabCount: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 7,
    minWidth: 18,
    paddingHorizontal: 5,
    paddingVertical: 1,
    alignItems: 'center',
  },
  tabCountText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.textMuted,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 24,
  },
});
