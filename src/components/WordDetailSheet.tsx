import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FitWord } from '@/components/FitWord';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './Button';
import { ExampleSentence } from './ExampleSentence';
import { LevelMeter } from './LevelMeter';
import { RarityLabel } from './RarityLabel';
import { CloseWords, LikeWords } from './Synonyms';
import { Relatives } from './Relatives';
import { TierBadge } from './TierBadge';
import { select } from '@/theme/haptics';
import { colors, maxContentWidth, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { useLearnedHere } from '@/hooks/useLearnedHere';
import type { CollectedWord } from '@/types/models';
import { daysSince, nextStep } from '@/data/retention';

interface WordDetailSheetProps {
  word: CollectedWord | null;
  onClose: () => void;
}

export function WordDetailSheet({ word: opened, onClose }: WordDetailSheetProps) {
  const insets = useSafeAreaInsets();
  // Relatives followed from the word it opened on, the latest last.
  const [trail, setTrail] = useState<CollectedWord[]>([]);
  useEffect(() => {
    setTrail([]);
    setWas({});
    setBefore(undefined);
  }, [opened]);
  const shown = opened && (trail[trail.length - 1] ?? opened);
  const { lookedAt, sayKnew, markKnown, markUnsure, undoMark, collectedWords } = useApp();
  // As it is now: what they say here changes it.
  const word = shown && (collectedWords.find((w) => w.word === shown.word) ?? shown);
  /** The word as it was before the last thing they said of its level, to take that back. */
  const [before, setBefore] = useState<CollectedWord>();
  const moved = before && word && before.word === word.word ? word.mastery : undefined;
  const say = (what: (w: string) => void) => {
    if (!word) return;
    select();
    setBefore(word);
    what(word.word);
  };
  // Seen from the moment it opens until it closes.
  const learned = useLearnedHere();
  /** How a word was when they first changed it here, so changing it back leaves no trace. */
  const [was, setWas] = useState<Record<string, { learned: boolean; yes: boolean | null }>>({});
  const showing = word?.word;
  useEffect(() => {
    if (!showing) return;
    lookedAt(showing);
    return () => lookedAt(showing);
  }, [showing, lookedAt]);
  const isLearned = !!word && learned.has(word.word);
  const setLearned = (to: boolean) => {
    if (!word) return;
    const yes = collectedWords.find((w) => w.word === word.word)?.knew?.yes ?? null;
    const first = was[word.word] ?? { learned: isLearned, yes };
    setWas({ ...was, [word.word]: first });
    select();
    sayKnew(word.word, to === first.learned ? first.yes : !to);
  };
  const from = trail.length > 0 ? (trail[trail.length - 2] ?? opened) : null;
  return (
    <Modal
      visible={word !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
      />
      {word && (
        <View
          style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}
          accessibilityViewIsModal
        >
          <View style={styles.handle} />

          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 4 }}
          >
          {from && (
            <Pressable
              onPress={() => setTrail((t) => t.slice(0, -1))}
              hitSlop={10}
              style={styles.back}
              accessibilityRole="button"
              accessibilityLabel={`Back to ${from.word}`}
            >
              <Text style={styles.backText}>‹ {from.word.toLowerCase()}</Text>
            </Pressable>
          )}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <FitWord word={word.word} style={styles.word} />
              {/* About the word. How well they know it goes with the meter, below. */}
              <View style={{ marginTop: 3 }}>
                <RarityLabel word={word.word} size={14} about />
              </View>
            </View>
          </View>

          <View style={styles.level}>
            <TierBadge tier={word.mastery} learned={isLearned} />
            <LevelMeter tier={word.mastery} thick={6} />
          </View>

          <Text style={styles.definition}>{word.definition}</Text>
          <LikeWords word={word.word} under={word.definition} style={styles.like} />
          <ExampleSentence word={word} style={styles.example} />
          <Relatives
            word={word.word}
            style={styles.family}
            onOpen={(w) => setTrail((t) => [...t, w])}
          />
          <CloseWords word={word.word} style={styles.family} onOpen={(w) => setTrail((t) => [...t, w])} />

          {word.mastery === 'new' && (
            <Text style={styles.beyond}>
              Its crossings filled it in, so we don't know yet if you know it.
            </Text>
          )}
          <Text style={styles.history}>{history(word)}</Text>
          </ScrollView>

          {before && moved && (
            <View style={styles.moved} accessibilityLiveRegion="polite">
              <Text style={styles.movedText}>
                {moved === 'strong'
                  ? "Moved up to Strong. From tomorrow, a puzzle can test you on it. Get it there and it's Mastered."
                  : "Moved to Familiar. It's back in your cards and quizzes."}
              </Text>
              <Pressable
                onPress={() => {
                  undoMark(before);
                  setBefore(undefined);
                }}
                hitSlop={12}
                accessibilityRole="button"
              >
                <Text style={styles.undo}>Undo</Text>
              </Pressable>
            </View>
          )}
          {/* The line above has just said it. */}
          {moved !== 'strong' && <Text style={styles.next}>{nextStep(word, Date.now(), true)}</Text>}
          <View style={styles.actions}>
            {/* Only they can say for sure, whatever it looked like to us. */}
            {!moved && word.mastery !== 'mastered' && (
              <Button
                label={word.mastery === 'strong' ? "I don't know it well" : 'I already knew it'}
                variant="secondary"
                onPress={() => say(word.mastery === 'strong' ? markUnsure : markKnown)}
                style={styles.wider}
              />
            )}
            {word.mastery === 'mastered' && (
              <Button
                label={isLearned ? 'I already knew it' : 'I learned it here'}
                variant="secondary"
                onPress={() => setLearned(!isLearned)}
                style={styles.wider}
              />
            )}
            {/* No practice from here: the meaning is on screen. */}
            <Button label="Close" variant="secondary" onPress={onClose} style={styles.half} />
          </View>
        </View>
      )}
    </Modal>
  );
}

const ago = (iso: string): string => {
  const days = daysSince(iso);
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};

/** "Collected 3 days ago · 2 reviews, the last yesterday" */
function history(w: CollectedWord): string {
  const got = `Collected ${ago(w.collectedAt)}`;
  if (w.reviewCount === 0 || !w.lastReviewAt) return got;
  // Dated by what they said of it, which is no review.
  if (w.knew?.at === w.lastReviewAt) return `${got} · ${w.reviewCount} ${w.reviewCount === 1 ? 'review' : 'reviews'}`;
  return w.reviewCount === 1
    ? `${got} · reviewed ${ago(w.lastReviewAt)}`
    : `${got} · ${w.reviewCount} reviews, the last ${ago(w.lastReviewAt)}`;
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    marginTop: 'auto',
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.modal,
    borderTopRightRadius: radius.modal,
    padding: 20,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: colors.border,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  word: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.text,
    letterSpacing: 0.5,
  },
  definition: {
    fontFamily: fonts.serif,
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
    marginTop: 18,
  },
  back: { alignSelf: 'flex-start', paddingBottom: 10 },
  backText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textMuted },
  history: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 14 },
  level: { gap: 8, marginTop: 18 },
  beyond: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 6 },
  example: { marginTop: 8 },
  family: { marginTop: 8 },
  like: { marginTop: 4 },
  moved: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  movedText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 20, color: colors.text },
  undo: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.yellow },
  next: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.masteryMasteredLight,
    marginTop: 14,
  },
  // Side by side where there is room for both.
  half: { flexGrow: 1, flexBasis: 90 },
  wider: { flexGrow: 2, flexBasis: 172 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 18,
  },
});
