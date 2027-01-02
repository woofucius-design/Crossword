import React, { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { dailyId, nextStarter } from '@/data/puzzles';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import { ScreenTitle } from '@/components/ScreenTitle';
import { StoryTab } from '@/components/review/StoryTab';
import { FlashcardTab } from '@/components/review/FlashcardTab';
import { useQuizClock, useToMaster } from '@/components/QuizStatus';
import { MasteryPath } from '@/components/review/MasteryPath';
import { QuizTab } from '@/components/review/QuizTab';
import { colors, column, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { canRefresh, nWords, pickCards, pickQuiz, pickRefresh, quizReady, toStudy } from '@/data/retention';
import { aiAvailable } from '@/data/ai';
import type { CollectedWord } from '@/types/models';

/** `steps` is where Review opens, and the rest are gone to from there. */
type ViewName = 'steps' | 'quiz' | 'cards' | 'story';

const SESSION = 8;
/** A refresher is an extra, so it stays short. */
const REFRESH = 5;

export default function ReviewScreen() {
  const insets = useSafeAreaInsets();
  const { collectedWords, solvedIds, reviewWord, studyWord, hydrated } = useApp();
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const play = () => openPuzzle(nextStarter(solvedIds) ?? dailyId());
  // "quiz" to land in one, "go" to have a puzzle built at once, anything else for the steps.
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const [view, setView] = useState<ViewName>('steps');
  const [auto, setAuto] = useState(false);
  // Screen-scoped, not router.setParams: the latter dispatches without a
  // source, so it lands on the root navigator's focused route rather than
  // this screen's own params, and the mode would never clear.
  const navigation = useNavigation();
  useEffect(() => {
    if (!mode) return;
    setView(mode === 'quiz' ? 'quiz' : 'steps');
    setAuto(mode === 'go');
    // Consume it: the param lives on the tab's route, so leaving it set
    // would apply again on every later visit. Cleared to '' rather than
    // undefined: expo-router runs values through decodeURIComponent, which
    // turns undefined into the literal string "undefined" and stays truthy.
    navigation.setParams({ mode: '' } as never);
  }, [mode, navigation]);

  const back = useCallback(() => setView('steps'), []);
  // Android's own back button goes to the steps before it leaves.
  useFocusEffect(
    useCallback(() => {
      if (view === 'steps') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => (back(), true));
      return () => sub.remove();
    }, [view, back]),
  );
  // Coming back later is a fresh start, not the middle of an old quiz.
  useFocusEffect(useCallback(() => back, [back]));

  /** Cards gone through on this visit. Ones not known yet are still to study, but
   *  not again straight away. */
  const dealt = useRef(new Set<string>());
  useFocusEffect(useCallback(() => () => dealt.current.clear(), []));

  // Cards are for studying the words that need it. A quiz only asks what has had
  // time to be forgotten.
  const pick = () =>
    view === 'quiz'
      ? pickQuiz(collectedWords.filter((w) => quizReady(w)))
      : pickCards(collectedWords.filter((w) => !dealt.current.has(w.word)), SESSION);
  const studying = collectedWords.filter(toStudy);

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
  useEffect(deal, [deal, view, hydrated]);

  // Follows every answer, unlike the session.
  const quizClock = useQuizClock();
  const toMaster = useToMaster();

  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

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
            view === 'quiz'
              ? quizClock.ready > 0 ? `${nWords(quizClock.ready)} ready to quiz` : 'Nothing ready to quiz yet'
              : view === 'cards'
              ? refreshing ? 'Going over older words' : studying.length > 0 ? `${nWords(studying.length)} to study` : 'Nothing to study right now'
              : toMaster > 0
              ? `${nWords(toMaster)} ready to master`
              : quizClock.ready > 0
              ? `${nWords(quizClock.ready)} ready to quiz`
              : collectedWords.length > 0 ? 'Nothing waiting right now' : 'Where your words get mastered'
          }
        />

        {view !== 'steps' && (
          <Pressable onPress={back} hitSlop={10} style={styles.back} accessibilityRole="button" accessibilityLabel="Back to all steps">
            <Ionicons name="chevron-back" size={18} color={colors.textSoft} />
            <Text style={styles.backText}>All steps</Text>
          </Pressable>
        )}

        <View>
          {view === 'steps' && (
            <MasteryPath
              words={collectedWords.length}
              clock={quizClock}
              studying={studying.length}
              auto={auto && hydrated}
              onAuto={() => setAuto(false)}
              onPlay={play}
              onQuiz={() => setView('quiz')}
              onCards={() => setView('cards')}
            />
          )}
          {view === 'steps' && aiAvailable && collectedWords.length > 0 && (
            <Button label="Write with your words" icon="book" variant="secondary" onPress={() => setView('story')} style={{ marginTop: 12 }} />
          )}
          {view === 'story' && <StoryTab key={session} words={reviewWords} />}
          {view === 'cards' && (
            <FlashcardTab
              key={session}
              words={reviewWords}
              empty={collectedWords.length === 0}
              left={studying.filter((w) => !dealt.current.has(w.word)).length}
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
          {view === 'quiz' && (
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
              onAgain={deal}
              onStudy={() => setView('cards')}
              onBuild={() => {
                setAuto(true);
                back();
              }}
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
  back: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 32, marginBottom: 12 },
  backText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.textSoft },
});
