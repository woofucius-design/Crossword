import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { StoryTab } from '@/components/review/StoryTab';
import { FlashcardTab } from '@/components/review/FlashcardTab';
import { MasteryTab } from '@/components/review/MasteryTab';
import { useQuizClock } from '@/components/QuizStatus';
import { QuizTab } from '@/components/review/QuizTab';
import { colors, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { localISODate } from '@/data/dates';
import { nWords, pickMastery, pickSession, quizReady, readyTomorrow } from '@/data/retention';
import { aiAvailable } from '@/data/ai';
import type { CollectedWord } from '@/types/models';

type Tab = 'story' | 'cards' | 'quiz' | 'master';

function parseFocus(raw?: string): string[] {
  return raw ? raw.split(',').filter(Boolean) : [];
}

const TABS: { key: Tab; icon: string; label: string }[] = [
  { key: 'cards', icon: '⟳', label: 'Cards' },
  { key: 'quiz', icon: '◉', label: 'Quiz' },
  { key: 'master', icon: '◆', label: 'Master' },
  ...(aiAvailable ? [{ key: 'story' as const, icon: '✨', label: 'Story' }] : []),
];

const SESSION = 8;

export default function ReviewScreen() {
  const insets = useSafeAreaInsets();
  const { collectedWords, profile, reviewWord, proveWord, proofMisses, hydrated } = useApp();
  // Set when arriving from tapping a word to practise it.
  const { focus, mode } = useLocalSearchParams<{ focus?: string; mode?: string }>();
  const [tab, setTab] = useState<Tab>(
    mode === 'master' || mode === 'quiz' ? mode : 'cards',
  );
  // Screen-scoped, not router.setParams: the latter dispatches without a
  // source, so it lands on the root navigator's focused route rather than
  // this screen's own params, and the focus string would never clear.
  const navigation = useNavigation();

  // Captured into state rather than read straight from the param. Lazily
  // initialising covers a fresh mount (no frame of unpinned order), and the
  // effect covers arriving at an already-mounted tab with new params.
  const [pinned, setPinned] = useState(() => ({ words: parseFocus(focus), at: Date.now() }));
  useEffect(() => {
    if (!focus && !mode) return;
    setPinned({ words: parseFocus(focus), at: Date.now() });
    // Reviewing words means cards or a quiz, whichever was open last.
    setTab((t) =>
      mode === 'master' || mode === 'quiz' || mode === 'cards' ? mode : t === 'master' ? 'cards' : t,
    );
    // Consume it: the param lives on the tab's route, so leaving it set
    // would re-pin these words every later visit. Cleared to '' rather than
    // undefined — expo-router runs values through decodeURIComponent, which
    // turns undefined into the literal string "undefined" and stays truthy.
    navigation.setParams({ focus: '', mode: '' } as never);
  }, [focus, mode, navigation]);

  // The pin belongs to the session the student arrived in. Coming back to
  // Review later should give the normal ordering.
  useFocusEffect(useCallback(() => () => setPinned({ words: [], at: 0 }), []));

  const pick = () => ({
    // Cards are for studying, so any word will do. A quiz only asks what has
    // had time to be forgotten.
    review: pickSession(
      tab === 'quiz' ? collectedWords.filter((w) => quizReady(w)) : collectedWords,
      SESSION, pinned.words, pinned.at,
    ),
    master: pickMastery(collectedWords, proofMisses, localISODate(), pinned.words),
  });

  // A session is a fixed list, dealt when the screen gains focus or the mode
  // changes. It must not follow `collectedWords` live: every answer changes a
  // word's retention, and re-sorting under a running quiz or card deck swaps
  // the current question and skips others.
  const [dealt, setDealt] = useState<{ review: CollectedWord[]; master: CollectedWord[] }>({
    review: [],
    master: [],
  });
  const reviewWords = dealt.review;
  const latestPick = useRef(pick);
  latestPick.current = pick;
  const [session, setSession] = useState(0);
  const deal = useCallback(() => {
    setDealt(latestPick.current());
    setSession((n) => n + 1);
  }, []);
  useFocusEffect(deal);
  useEffect(deal, [deal, tab, pinned, hydrated]);

  // Follows every answer, unlike the session.
  const quizClock = useQuizClock();

  const scroller = useRef<ScrollView>(null);
  const highlight = reviewWords.slice(0, 2).map((w) => w.word);

  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        ref={scroller}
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
              {tab === 'master'
                ? "Name the word and it's mastered"
                : tab === 'quiz'
                ? quizClock.ready > 0 ? `${nWords(quizClock.ready)} ready to quiz` : 'Nothing ready to quiz yet'
                : `${nWords(reviewWords.length)}, trickiest first`}
            </Text>
          </View>
          <View style={styles.streakChip}>
            <Text style={styles.streakText}>🔥 {profile.streak}</Text>
          </View>
        </View>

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

        {/* Only over the cards: above a quiz it would name the answers. */}
        {tab === 'cards' && highlight.length > 0 && (
          <View style={styles.contextBanner}>
            <Text style={styles.contextIcon}>🧠</Text>
            <Text style={styles.contextText}>
              Up next:{' '}
              <Text style={styles.contextWords}>{highlight.join(', ')}</Text>
            </Text>
          </View>
        )}

        <View style={{ marginTop: 16 }}>
          {tab === 'story' && <StoryTab key={session} words={reviewWords} />}
          {tab === 'cards' && (
            <FlashcardTab key={session} words={reviewWords} onReview={reviewWord} onAgain={deal} />
          )}
          {tab === 'master' && (
            <MasteryTab
              key={session}
              words={dealt.master}
              tomorrow={readyTomorrow(collectedWords, proofMisses, localISODate())}
              onProve={proveWord}
              onAgain={deal}
              onNeedRoom={() => scroller.current?.scrollToEnd()}
            />
          )}
          {tab === 'quiz' && (
            <QuizTab
              key={session}
              words={reviewWords}
              clock={quizClock}
              onReview={reviewWord}
              onAgain={deal}
              // On a small phone the button to go on starts below the screen.
              onNeedRoom={() => scroller.current?.scrollToEnd()}
            />
          )}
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
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(96,165,250,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.3)',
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
    color: colors.text,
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
