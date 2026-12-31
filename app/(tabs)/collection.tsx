import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { ScreenTitle } from '@/components/ScreenTitle';
import { useLearnedHere } from '@/hooks/useLearnedHere';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { Button } from '@/components/Button';
import { WordCard } from '@/components/WordCard';
import { WordDetailSheet } from '@/components/WordDetailSheet';
import { select } from '@/theme/haptics';
import { colors, column, masteryColor, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { dailyId, nextStarter } from '@/data/puzzles';
import { TIER_NAME, TIERS } from '@/data/retention';
import { sortsBefore, sortWords } from '@/data/wordSort';
import { SortMenu } from '@/components/SortMenu';
import type { CollectedWord, MasteryTier } from '@/types/models';

/** Learned here is part of Mastered, not a level after it. */
type Tab = 'all' | MasteryTier | 'learned';

export default function CollectionScreen() {
  const openPuzzle = useOpenPuzzle();
  const wide = useWindowDimensions().width >= 700;
  const insets = useSafeAreaInsets();
  const { collectedWords, solvedIds, settings, updateSettings, sayKnew } = useApp();
  const learned = useLearnedHere();
  const { wordSort: sort, wordSortBefore: before } = settings;
  const [tab, setTab] = useState<Tab>('all');
  const [detail, setDetail] = useState<CollectedWord | null>(null);
  /** The word they last said they knew all along, to take back. */
  const [knew, setKnew] = useState<string>();
  // From a puzzle's results, to the words it spoke of.
  const { show } = useLocalSearchParams<{ show?: string }>();
  const navigation = useNavigation();
  useEffect(() => {
    if (show !== 'learned') return;
    setTab('learned');
    // Used up, or every later visit would land here too.
    navigation.setParams({ show: '' } as never);
  }, [show, navigation]);
  useFocusEffect(useCallback(() => () => setKnew(undefined), []));

  // Every word is at one level, so these add up to the total.
  const levels = TIERS.map((tier) => ({
    tier,
    count: collectedWords.filter((w) => w.mastery === tier).length,
  }));
  const mastered = levels.find((l) => l.tier === 'mastered')!.count;

  const filtered = useMemo(() => {
    const base = tab === 'all' ? collectedWords : collectedWords.filter((w) => (tab === 'learned' ? learned.has(w.word) : w.mastery === tab));
    return sortWords(base, sort, before, learned);
  }, [tab, collectedWords, sort, before, learned]);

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
        <ScreenTitle title="Collection" />

        <View style={styles.hero}>
          <View style={styles.heroRow}>
            <View>
              <Text style={styles.heroNumber}>{collectedWords.length}</Text>
              <Text style={styles.heroLabel}>Collected</Text>
            </View>
            <View>
              <Text style={[styles.heroNumber, { color: colors.masteryMasteredLight }]}>{mastered}</Text>
              <Text style={styles.heroLabel}>Mastered</Text>
            </View>
            {/* Some of those. Nothing to show for the first days, and a nought would only discourage. */}
            {learned.size > 0 && (
              <View>
                <Text style={[styles.heroNumber, { color: colors.learnedHere }]}>{learned.size}</Text>
                <Text style={styles.heroLabel}>Learned here</Text>
              </View>
            )}
          </View>
          {collectedWords.length > 0 && (
            <View
              style={styles.bar}
              accessible
              accessibilityLabel={levels
                .filter((l) => l.count > 0)
                .map((l) => `${l.count} ${TIER_NAME[l.tier]}${l.tier === 'mastered' && learned.size > 0 ? `, ${learned.size} of them learned here` : ''}`)
                .join(', ')}
            >
              {levels.map(
                (l) =>
                  l.count - (l.tier === 'mastered' ? learned.size : 0) > 0 && (
                    <View
                      key={l.tier}
                      style={[styles.barPart, { flex: l.count - (l.tier === 'mastered' ? learned.size : 0), backgroundColor: masteryColor[l.tier] }]}
                    />
                  ),
              )}
              {learned.size > 0 && <View style={[styles.barPart, { flex: learned.size, backgroundColor: colors.learnedHere }]} />}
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
        {/* One row that scrolls to the screen's edge, however many levels there are. A
            mouse can't push a row sideways, so where there is room they wrap. */}
        <ScrollView
          horizontal={!wide}
          showsHorizontalScrollIndicator={false}
          style={styles.tabBar}
          contentContainerStyle={[styles.tabRow, wide && styles.tabWrap]}
        >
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
          {(learned.size > 0 || tab === 'learned') && (
            <TabButton
              label="Learned here"
              dot={colors.learnedHere}
              count={learned.size}
              active={tab === 'learned'}
              onPress={() => setTab('learned')}
            />
          )}
        </ScrollView>

        {filtered.length > 1 && (
          <SortMenu
            value={sort}
            then={before?.[0]}
            onChange={(wordSort) => updateSettings({ wordSort, wordSortBefore: sortsBefore(wordSort, sort, before) })}
          />
        )}

        {tab === 'new' && filtered.length > 0 && (
          <Text style={styles.about}>
            Filled in by their crossings before you were asked. Answer one in a puzzle or a quiz and it
            takes the level you show.
          </Text>
        )}

        {tab === 'learned' && filtered.length > 0 && (
          <Text style={styles.about}>
            These gave you trouble at first, and now you've mastered them. If you already knew one, take it
            off. It stays mastered.
          </Text>
        )}
        {tab === 'learned' && knew && (
          <View style={styles.off} accessibilityLiveRegion="polite">
            <Text style={styles.offText}>{knew} is off this list. It's still mastered.</Text>
            <Pressable
              onPress={() => {
                sayKnew(knew, null);
                setKnew(undefined);
              }}
              hitSlop={12}
              accessibilityRole="button"
            >
              <Text style={styles.undo}>Undo</Text>
            </Pressable>
          </View>
        )}

        {/* Word grid */}
        {filtered.length === 0 ? (
          <Text style={styles.empty}>
            {tab === 'learned' ? 'None right now. Words that give you trouble and that you then master show up here.' : 'No words at this level right now.'}
          </Text>
        ) : (
          rows.map((row, i) => (
            <View key={i} style={styles.gridRow}>
              {row.map((w) => (
                <WordCard
                  key={w.id}
                  word={w}
                  onPress={setDetail}
                  learned={learned.has(w.word)}
                  onKnew={
                    tab === 'learned'
                      ? (x) => {
                          select();
                          sayKnew(x.word, true);
                          setKnew(x.word);
                        }
                      : undefined
                  }
                />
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
        <Text style={[styles.tabCountText, active && { color: colors.onGold }]}>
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
  blankTitle: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  blankBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSoft,
  },
  hero: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: spacing.sectionGap,
  },
  heroRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 10 },
  heroNumber: {
    fontFamily: fonts.display,
    fontSize: 34,
    color: colors.yellow,
  },
  heroLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 2,
  },
  bar: { flexDirection: 'row', gap: 2, height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14 },
  barPart: { minWidth: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  off: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.surface },
  offText: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.text },
  undo: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.yellow },
  about: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginBottom: 12 },
  tabBar: { marginHorizontal: -spacing.screen, marginBottom: 12, flexGrow: 0 },
  tabWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  tabRow: { gap: 7, paddingHorizontal: spacing.screen },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 13,
    borderRadius: radius.button,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabButtonActive: {
    backgroundColor: colors.goldFill,
    borderColor: colors.goldLine,
  },
  tabLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 13,
    color: colors.textMuted,
  },
  tabCount: {
    backgroundColor: colors.track,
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
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 24,
  },
});
