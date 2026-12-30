import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { dailyId, nextStarter } from '@/data/puzzles';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ScreenTitle } from '@/components/ScreenTitle';
import { StoryTab } from '@/components/review/StoryTab';
import { FlashcardTab } from '@/components/review/FlashcardTab';
import { useQuizClock } from '@/components/QuizStatus';
import { BuildTab } from '@/components/review/BuildTab';
import { QuizTab } from '@/components/review/QuizTab';
import { colors, column, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { canRefresh, nWords, pickCards, pickQuiz, pickRefresh, quizReady, recallFirst, toStudy } from '@/data/retention';
import { aiAvailable } from '@/data/ai';
import type { CollectedWord } from '@/types/models';

type Tab = 'story' | 'cards' | 'quiz' | 'build';

const TABS: { key: Tab; icon: React.ComponentProps<typeof Ionicons>['name']; label: string }[] = [
  { key: 'quiz', icon: 'school', label: 'Quiz' },
  { key: 'cards', icon: 'albums', label: 'Cards' },
  { key: 'build', icon: 'grid', label: 'Puzzle' },
  ...(aiAvailable ? [{ key: 'story' as const, icon: 'book' as const, label: 'Story' }] : []),
];

const SESSION = 8;
/** A refresher is an extra, so it stays short. */
const REFRESH = 5;

export default function ReviewScreen() {
  const insets = useSafeAreaInsets();
  const { collectedWords, solvedIds, reviewWord, recallWord, studyWord, hydrated } = useApp();
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const play = () => openPuzzle(nextStarter(solvedIds) ?? dailyId());
  // "quiz" or "build" to land there, whichever tab was left open.
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const [tab, setTab] = useState<Tab>('quiz');
  // Screen-scoped, not router.setParams: the latter dispatches without a
  // source, so it lands on the root navigator's focused route rather than
  // this screen's own params, and the mode would never clear.
  const navigation = useNavigation();
  useEffect(() => {
    if (!mode) return;
    setTab(mode === 'build' ? 'build' : 'quiz');
    // Consume it: the param lives on the tab's route, so leaving it set
    // would apply again on every later visit. Cleared to '' rather than
    // undefined: expo-router runs values through decodeURIComponent, which
    // turns undefined into the literal string "undefined" and stays truthy.
    navigation.setParams({ mode: '' } as never);
  }, [mode, navigation]);

  /** Cards gone through on this visit. Ones not known yet are still to study, but
   *  not again straight away. */
  const dealt = useRef(new Set<string>());
  useFocusEffect(useCallback(() => () => dealt.current.clear(), []));

  // Cards are for studying the words that need it. A quiz only asks what has had
  // time to be forgotten.
  const pick = () =>
    tab === 'quiz'
      ? pickQuiz(collectedWords.filter((w) => quizReady(w)))
      : pickCards(collectedWords.filter((w) => !dealt.current.has(w.word)), SESSION);
  const studying = collectedWords.filter((w) => toStudy(w));

  // A session is a fixed list, dealt when the screen gains focus or the mode
  // changes. It must not follow `collectedWords` live: every answer changes a
  // word's retention, and re-sorting under a running quiz or card deck swaps
  // the current question and skips others.
  const [reviewWords, setDealt] = useState<CollectedWord[]>([]);
  const latestPick = useRef(pick);
  latestPick.current = pick;
  const [session, setSession] = useState(0);
  /** The cards are a refresher of older words, not ones to study. */
  const [refreshing, setRefreshing] = useState(false);
  const deal = useCallback(() => {
    setDealt(latestPick.current());
    setRefreshing(false);
    setSession((n) => n + 1);
  }, []);
  const refresh = () => {
    setDealt(pickRefresh(collectedWords, REFRESH));
    setRefreshing(true);
    setSession((n) => n + 1);
  };
  useFocusEffect(deal);
  useEffect(deal, [deal, tab, hydrated]);

  // Follows every answer, unlike the session.
  const quizClock = useQuizClock();

  const scroller = useRef<ScrollView>(null);

  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{
          ...column,
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenTitle
          title="Review"
          sub={
            tab === 'build'
              ? 'A puzzle from your own words'
              : tab === 'quiz'
              ? quizClock.ready > 0 ? `${nWords(quizClock.ready)} ready to quiz` : 'Nothing ready to quiz yet'
              : refreshing ? 'Going over older words'
              : studying.length > 0 ? `${nWords(studying.length)} to study` : 'Nothing to study right now'
          }
        />

        {/* Tab selector */}
        <View style={styles.tabSelector}>
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[styles.tab, active && styles.tabActive]}
                accessibilityRole="tab"
                aria-selected={active}
              >
                <Ionicons name={t.icon} size={16} color={active ? colors.yellow : colors.textMuted} />
                <Text style={[styles.tabLabel, active && { color: colors.yellow }]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ marginTop: 16 }}>
          {tab === 'build' && <BuildTab onPlay={play} />}
          {tab === 'story' && <StoryTab key={session} words={reviewWords} />}
          {tab === 'cards' && (
            <FlashcardTab
              key={session}
              words={reviewWords}
              empty={collectedWords.length === 0}
              left={studying.filter((w) => !dealt.current.has(w.word)).length}
              recallable={collectedWords.filter((w) => recallFirst(w)).length}
              refreshing={refreshing}
              refreshable={Math.min(REFRESH, collectedWords.filter((w) => canRefresh(w)).length)}
              onRefresh={refresh}
              onReview={(word, knew) => {
                // Going again, knowing it proves nothing: it was just read.
                if (!knew || !dealt.current.has(word)) studyWord(word, knew);
                dealt.current.add(word);
              }}
              onNext={deal}
              onPlay={play}
              // The same cards: they are no longer words to study.
              onAgain={() => setSession((n) => n + 1)}
            />
          )}
          {tab === 'quiz' && (
            <QuizTab
              key={session}
              words={reviewWords}
              clock={quizClock}
              onPlay={play}
              onPlayPack={(id) => {
                // Its pack behind it, not an old quiz.
                router.navigate('/(tabs)/puzzles');
                openPuzzle(id);
              }}
              onReview={reviewWord}
              onRecall={recallWord}
              onAgain={deal}
              onStudy={() => setTab('cards')}
              onBuild={() => setTab('build')}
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
  // One control, not two buttons.
  tabSelector: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.button,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    minHeight: 40,
    borderRadius: 10,
  },
  tabActive: { backgroundColor: colors.track },
  tabLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 13,
    color: colors.textMuted,
  },
});
