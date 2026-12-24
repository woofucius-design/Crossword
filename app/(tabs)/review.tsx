import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { StoryTab } from '@/components/review/StoryTab';
import { FlashcardTab } from '@/components/review/FlashcardTab';
import { QuizTab } from '@/components/review/QuizTab';
import { colors, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { urgencyScore } from '@/data/retention';
import { aiAvailable } from '@/data/ai';
import type { CollectedWord } from '@/types/models';

type Tab = 'story' | 'cards' | 'quiz';

function parseFocus(raw?: string): string[] {
  return raw ? raw.split(',').filter(Boolean) : [];
}

const TABS: { key: Tab; icon: string; label: string }[] = [
  { key: 'cards', icon: '⟳', label: 'Cards' },
  { key: 'quiz', icon: '◉', label: 'Quiz' },
  ...(aiAvailable ? [{ key: 'story' as const, icon: '✨', label: 'Story' }] : []),
];

const SESSION = 8;

export default function ReviewScreen() {
  const insets = useSafeAreaInsets();
  const { collectedWords, profile, reviewWord, hydrated } = useApp();
  const [tab, setTab] = useState<Tab>('cards');
  // Set when arriving from a solved puzzle, so "Review These Words" actually
  // reviews those words. They'd otherwise sink to the bottom: urgencyScore
  // ranks by decay, and a word collected seconds ago is the least urgent
  // thing in the collection.
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  // Screen-scoped, not router.setParams: the latter dispatches without a
  // source, so it lands on the root navigator's focused route rather than
  // this screen's own params, and the focus string would never clear.
  const navigation = useNavigation();

  // Captured into state rather than read straight from the param. Lazily
  // initialising covers a fresh mount (no frame of unpinned order), and the
  // effect covers arriving at an already-mounted tab with new params.
  const [pinned, setPinned] = useState<string[]>(() => parseFocus(focus));
  useEffect(() => {
    if (!focus) return;
    setPinned(parseFocus(focus));
    // Consume it: the param lives on the tab's route, so leaving it set
    // would re-pin these words every later visit. Cleared to '' rather than
    // undefined — expo-router runs values through decodeURIComponent, which
    // turns undefined into the literal string "undefined" and stays truthy.
    navigation.setParams({ focus: '' } as never);
  }, [focus, navigation]);

  // The pin belongs to the session the student arrived in. Coming back to
  // Review later should give the normal urgency ordering.
  useFocusEffect(useCallback(() => () => setPinned([]), []));

  const pick = (): CollectedWord[] => {
    const byUrgency = [...collectedWords].sort(
      (a, b) => urgencyScore(b) - urgencyScore(a),
    );
    if (pinned.length === 0) return byUrgency.slice(0, SESSION);
    const wanted = new Set(pinned);
    const first = byUrgency.filter((w) => wanted.has(w.word));
    const rest = byUrgency.filter((w) => !wanted.has(w.word));
    return [...first, ...rest].slice(0, Math.max(SESSION, first.length));
  };

  // A session is a fixed list, dealt when the screen gains focus or the mode
  // changes. It must not follow `collectedWords` live: every answer changes a
  // word's retention, and re-sorting under a running quiz or card deck swaps
  // the current question and skips others.
  const [reviewWords, setReviewWords] = useState<CollectedWord[]>([]);
  const latestPick = useRef(pick);
  latestPick.current = pick;
  const [session, setSession] = useState(0);
  const deal = useCallback(() => {
    setReviewWords(latestPick.current());
    setSession((n) => n + 1);
  }, []);
  useFocusEffect(deal);
  useEffect(deal, [deal, tab, pinned, hydrated]);

  const focused = pinned.length > 0;
  const highlight = reviewWords.slice(0, 2).map((w) => w.word);

  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Review Session</Text>
            <Text style={styles.subtitle}>
              {reviewWords.length} {reviewWords.length === 1 ? 'word' : 'words'}, most faded first
            </Text>
          </View>
          <View style={styles.streakChip}>
            <Text style={styles.streakText}>🔥 {profile.streak}</Text>
          </View>
        </View>

        {highlight.length > 0 && (
          <View style={styles.contextBanner}>
            <Text style={styles.contextIcon}>{focused ? '✨' : '🧠'}</Text>
            <Text style={styles.contextText}>
              {focused ? 'Just collected: ' : 'Most urgent: '}
              <Text style={styles.contextWords}>{highlight.join(', ')}</Text>
            </Text>
          </View>
        )}

        {/* Tab selector */}
        <View style={styles.tabSelector}>
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[styles.tab, active && styles.tabActive]}
              >
                <Text style={styles.tabIcon}>{t.icon}</Text>
                <Text style={[styles.tabLabel, active && { color: colors.yellow }]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ marginTop: 16 }}>
          {tab === 'story' && <StoryTab key={session} words={reviewWords} />}
          {tab === 'cards' && (
            <FlashcardTab key={session} words={reviewWords} onReview={reviewWord} />
          )}
          {tab === 'quiz' && <QuizTab key={session} words={reviewWords} onReview={reviewWord} />}
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 2,
  },
  streakChip: {
    backgroundColor: 'rgba(255,107,53,0.16)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  streakText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 12.5,
    color: colors.orange,
  },
  contextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.25)',
    borderRadius: radius.card,
    padding: 11,
  },
  contextIcon: { fontSize: 15 },
  contextText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
  },
  contextWords: {
    fontFamily: fonts.bodyExtra,
    color: colors.redLight,
  },
  tabSelector: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 14,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: {
    backgroundColor: 'rgba(255,229,102,0.1)',
    borderColor: 'rgba(255,229,102,0.4)',
  },
  tabIcon: { fontSize: 13, color: colors.yellow },
  tabLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 12.5,
    color: colors.textMuted,
  },
});
