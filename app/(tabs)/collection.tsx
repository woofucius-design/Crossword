import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { Button } from '@/components/Button';
import { TierBadge } from '@/components/TierBadge';
import { WordCard } from '@/components/WordCard';
import { WordDetailSheet } from '@/components/WordDetailSheet';
import { LevelMeter } from '@/components/LevelMeter';
import { colors, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { dailyId, nextStarter } from '@/data/puzzles';
import { quizReady, reviewOrder } from '@/data/retention';
import { sortWords } from '@/data/wordSort';
import { SortMenu } from '@/components/SortMenu';
import type { CollectedWord } from '@/types/models';

type Tab = 'all' | 'untested' | 'learning' | 'mastered';

export default function CollectionScreen() {
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  // A word that isn't ready for a quiz can still be studied.
  const practise = (w: CollectedWord) =>
    router.navigate({
      pathname: '/(tabs)/review',
      params: { focus: w.word, mode: quizReady(w) ? 'quiz' : 'cards' },
    });
  const insets = useSafeAreaInsets();
  const { collectedWords, solvedIds, settings, updateSettings } = useApp();
  const sort = settings.wordSort;
  const [tab, setTab] = useState<Tab>('all');
  const [detail, setDetail] = useState<CollectedWord | null>(null);

  const mastered = collectedWords.filter((w) => w.mastery === 'mastered');
  const learning = collectedWords.filter((w) => w.mastery === 'learning' || w.mastery === 'familiar');
  const untested = collectedWords.filter((w) => w.mastery === 'new');

  const justCollected = useMemo(
    () =>
      [...collectedWords]
        .sort((a, b) => +new Date(b.collectedAt) - +new Date(a.collectedAt))
        .slice(0, 5),
    [collectedWords],
  );

  const focusQueue = useMemo(
    () =>
      reviewOrder(collectedWords.filter((w) => quizReady(w))).slice(0, 6),
    [collectedWords],
  );

  const filtered = useMemo(() => {
    const base = { mastered, learning, untested, all: collectedWords }[tab];
    return sortWords(base, sort);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, collectedWords, sort]);

  const rows: CollectedWord[][] = [];
  for (let i = 0; i < filtered.length; i += 2) {
    rows.push(filtered.slice(i, i + 2));
  }

  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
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

        {/* Stats strip */}
        <View style={styles.statsStrip}>
          <View style={styles.heroTile}>
            <Text style={styles.heroNumber}>{collectedWords.length}</Text>
            <Text style={styles.heroLabel}>Words Collected</Text>
          </View>
          <View style={styles.stackedColumn}>
            <View style={styles.smallTile}>
              <Text style={[styles.smallValue, { color: colors.masteryMastered }]}>
                {mastered.length}
              </Text>
              <Text style={styles.smallLabel}>Mastered</Text>
            </View>
            <View style={styles.smallTile}>
              <Text style={[styles.smallValue, { color: colors.masteryLearning }]}>
                {learning.length}
              </Text>
              <Text style={styles.smallLabel}>Still learning</Text>
            </View>
          </View>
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
              <Text style={styles.justWord}>{w.word}</Text>
              <Text style={styles.justDef} numberOfLines={3}>
                {w.definition}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* What gave trouble first, once it has rested */}
        {focusQueue.length > 0 && (
          <>
        <View style={styles.focusHeader}>
          <Text style={styles.sectionLabel}>REVIEW NEXT</Text>
          <Text style={styles.focusCount}>trickiest first</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
        >
          {focusQueue.map((w) => {
            return (
              <Pressable
                key={w.id}
                style={styles.focusCard}
                onPress={() => practise(w)}
              >
                <TierBadge tier={w.mastery} />
                <View style={styles.focusBody}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.focusWord}>{w.word}</Text>
                    <Text style={styles.focusDef} numberOfLines={2}>
                      {w.definition}
                    </Text>
                  </View>
                </View>
                <View style={{ marginTop: 10 }}>
                  <LevelMeter tier={w.mastery} />
                </View>
                <View style={styles.reviewBtn}>
                  <Text style={styles.reviewBtnText}>Review</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
          </>
        )}

        {/* Tabs */}
        <View style={styles.tabBar}>
          <TabButton label="All" count={collectedWords.length} active={tab === 'all'} onPress={() => setTab('all')} />
          {(untested.length > 0 || tab === 'untested') && (
            <TabButton label="Untested" count={untested.length} active={tab === 'untested'} onPress={() => setTab('untested')} />
          )}
          <TabButton label="Learning" count={learning.length} active={tab === 'learning'} onPress={() => setTab('learning')} />
          <TabButton label="Mastered" count={mastered.length} active={tab === 'mastered'} onPress={() => setTab('mastered')} />
        </View>

        {filtered.length > 1 && (
          <SortMenu value={sort} onChange={(wordSort) => updateSettings({ wordSort })} />
        )}

        {tab === 'untested' && untested.length > 0 && (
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
              {row.length === 1 && <View style={{ flex: 1 }} />}
            </View>
          ))
        )}
          </>
        )}
      </ScrollView>

      <WordDetailSheet
        word={detail}
        onClose={() => setDetail(null)}
        onPractice={(w) => {
          setDetail(null);
          practise(w);
        }}
        onProve={(w) => {
          setDetail(null);
          router.navigate({
            pathname: '/(tabs)/review',
            params: { focus: w.word, mode: 'master' },
          });
        }}
      />
    </ScreenBackground>
  );
}

function TabButton({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.tabButton, active && styles.tabButtonActive]}
    >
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
  statsStrip: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: spacing.sectionGap,
  },
  heroTile: {
    flex: 1.3,
    backgroundColor: 'rgba(255,229,102,0.08)',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.22)',
    padding: 16,
    justifyContent: 'center',
  },
  heroNumber: {
    fontFamily: fonts.display,
    fontSize: 40,
    color: colors.yellow,
  },
  heroLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 2,
  },
  stackedColumn: {
    flex: 1,
    gap: 8,
  },
  smallTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 11,
    justifyContent: 'center',
  },
  smallValue: {
    fontFamily: fonts.display,
    fontSize: 20,
  },
  smallLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
  },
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
  focusHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  focusCount: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 8,
  },
  focusCard: {
    width: 210,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  focusBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  focusWord: {
    fontFamily: fonts.display,
    fontSize: 16,
    color: colors.text,
  },
  focusDef: {
    fontFamily: fonts.serif,
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
    lineHeight: 14,
  },
  reviewBtn: {
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 9,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reviewBtnText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 12.5,
    color: colors.yellow,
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
