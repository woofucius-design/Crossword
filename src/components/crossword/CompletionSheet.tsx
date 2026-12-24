import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import { colors, maxContentWidth, radius, shadows } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { easing } from '@/theme/animations';
import { buildShareText, challengeLink } from '@/data/share';
import { ReminderOffer } from '@/components/ReminderOffer';
import { StreakStrip } from '@/components/StreakStrip';
import { useApp } from '@/stores/AppStore';
import { select } from '@/theme/haptics';

export interface RecapWord {
  word: string;
  definition: string;
  /** Collected for the first time in this solve, rather than already owned. */
  isNew: boolean;
}

/** Definitions shown before "Show all", so the rest of the sheet stays in
 *  reach. Theme words come first. */
const FEW = 4;

interface CompletionSheetProps {
  visible: boolean;
  puzzleId: string;
  name: string;
  durationSeconds: number;
  hints: number;
  assisted: boolean;
  words: RecapWord[];
  streak: number;
  /** How it went against the friend whose link opened this puzzle. */
  result?: string;
  /** What to play after this, if anything is waiting. */
  next?: { label: string; onPress: () => void };
  /** Offer the daily reminder here. */
  offerReminder?: boolean;
  /** When the next daily arrives, once there is none left to play today. */
  tomorrow?: string;
  onReview: () => void;
  onDone: () => void;
  onDismiss: () => void;
}

function fmtDuration(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

/**
 * Post-solve summary.
 *
 * Solving is the app's emotional peak and, for a vocabulary game, its only
 * guaranteed teaching moment: a student can fill a SAT word purely from
 * crossings without ever reading its clue. So the celebration is the frame,
 * and the definition recap is the substance — this is the screen that has to
 * leave them knowing what the words mean.
 *
 * Dismissible rather than blocking. Backdrop or hardware back returns to the
 * finished grid, which solvers usually want to look at, and the header keeps
 * a way back in.
 */
export function CompletionSheet({
  visible,
  puzzleId,
  name,
  durationSeconds,
  hints,
  assisted,
  words,
  streak,
  result,
  next,
  tomorrow,
  offerReminder,
  onReview,
  onDone,
  onDismiss,
}: CompletionSheetProps) {
  const insets = useSafeAreaInsets();
  const { earnedToday } = useApp().streak;
  const [copied, setCopied] = useState(false);
  const [all, setAll] = useState(false);
  const reduceMotion = useReducedMotion();
  const mark = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (!visible) {
      mark.value = reduceMotion ? 1 : 0;
      return;
    }
    AccessibilityInfo.announceForAccessibility?.(
      `Puzzle solved in ${fmtDuration(durationSeconds)}. ${words.length} vocabulary words to review.`,
    );
    if (reduceMotion) {
      mark.value = 1;
      return;
    }
    // Overshoot and settle: the badge should feel stamped on, not faded in.
    mark.value = withDelay(
      90,
      withSequence(
        withTiming(1.12, { duration: 260, easing: easing.swift }),
        withTiming(1, { duration: 160, easing: easing.swift }),
      ),
    );
  }, [visible, reduceMotion, mark, durationSeconds, words.length]);

  const markStyle = useAnimatedStyle(() => ({
    transform: [{ scale: mark.value }],
    opacity: mark.value === 0 ? 0 : 1,
  }));

  const newCount = words.filter((w) => w.isNew).length;

  const onShare = async () => {
    select();
    const message = buildShareText({
      name, durationSeconds, hints, assisted, words, streak,
      link: challengeLink(puzzleId, durationSeconds),
    });
    if (Platform.OS !== 'web') {
      // Dismissing the sheet rejects on some versions; that is not an error.
      await Share.share({ message }).catch(() => {});
      return;
    }
    try {
      await navigator.share({ text: message });
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
      // No share sheet, as in most desktop browsers: copy instead.
      const ok = await navigator.clipboard?.writeText(message).then(
        () => true,
        () => false,
      );
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDismiss}
      supportedOrientations={['portrait']}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Close summary"
      />
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}
        accessibilityViewIsModal
      >
        <View style={styles.handle} />

        <ScrollView
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 6 }}
        >
          <View style={styles.hero}>
            <Animated.View style={[styles.badge, shadows.gold, markStyle]}>
              <Text style={styles.badgeMark}>◆</Text>
            </Animated.View>
            <Text style={styles.title}>Solved</Text>
            <Text style={styles.subtitle}>
              {name}
              {hints === 0 && !assisted ? ' · no hints' : ''}
            </Text>
          </View>

          {result && <Text style={styles.versus}>{result}</Text>}
          {earnedToday && (
            <Text style={[styles.versus, { color: colors.masteryNew }]}>
              {streak} days! You earned a streak saver.
            </Text>
          )}

          <View style={styles.statsRow}>
            <Stat value={fmtDuration(durationSeconds)} label="Time" tint={colors.text} />
            <Stat value={String(words.length)} label="SAT words" tint={colors.yellow} />
            <Stat value={`${streak}`} label="Day streak" tint={colors.orange} />
          </View>




          <View style={styles.pills}>
            <Pressable
              style={({ pressed }) => [styles.pill, styles.sharePill, pressed && { opacity: 0.8 }]}
              onPress={onShare}
              accessibilityRole="button"
              accessibilityLabel="Share your result"
            >
              <Ionicons name="share-outline" size={17} color={colors.yellow} />
              <Text style={styles.shareText}>{copied ? 'Copied' : 'Share'}</Text>
            </Pressable>
            {next && (
              <Pressable
                style={({ pressed }) => [styles.pill, styles.nextPill, pressed && { opacity: 0.8 }]}
                onPress={next.onPress}
                accessibilityRole="button"
              >
                <Ionicons name="play" size={15} color={colors.mint} />
                <Text style={styles.nextText} numberOfLines={1}>{next.label}</Text>
              </Pressable>
            )}
          </View>

          {/* Shown once ever, so it can afford the good spot. */}
          {offerReminder && <ReminderOffer />}

          {words.length > 0 && (
            <>
              <View style={styles.recapHeader}>
                <Text style={styles.sectionLabel}>WORDS FROM THIS PUZZLE</Text>
                {newCount > 0 && (
                  <Text style={styles.newSummary}>
                    {newCount} new to your collection
                  </Text>
                )}
              </View>

              {(all ? words : words.slice(0, FEW)).map((w, i) => (
                <Animated.View
                  key={w.word}
                  entering={FadeInDown.delay(300 + Math.min(i, 8) * 90).duration(320)}
                  style={styles.wordCard}
                >
                  <View style={styles.wordRow}>
                    <Text style={styles.word}>{w.word}</Text>
                    {w.isNew && (
                      <View style={styles.newChip}>
                        <Text style={styles.newChipText}>NEW</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.definition}>{w.definition}</Text>
                </Animated.View>
              ))}
              {!all && words.length > FEW && (
                <Pressable
                  onPress={() => setAll(true)}
                  style={styles.more}
                  accessibilityRole="button"
                >
                  <Text style={styles.moreText}>Show all {words.length} words</Text>
                </Pressable>
              )}
            </>
          )}

          <View style={styles.week}>
            <StreakStrip />
          </View>
          {tomorrow && <Text style={styles.tomorrow}>{tomorrow}</Text>}
        </ScrollView>

        <View style={styles.actions}>
          {words.length > 0 && (
            <Button label="Review These Words" onPress={onReview} style={{ flex: 1 }} />
          )}
          <Button
            label="Done"
            variant={words.length > 0 ? 'secondary' : 'primary'}
            onPress={onDone}
            style={words.length > 0 ? undefined : { flex: 1 }}
          />
        </View>
      </View>
    </Modal>
  );
}

function Stat({ value, label, tint }: { value: string; label: string; tint: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: tint }]} maxFontSizeMultiplier={1.4}>
        {value}
      </Text>
      <Text style={styles.statLabel} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4,10,18,0.72)',
  },
  sheet: {
    marginTop: 'auto',
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.modal,
    borderTopRightRadius: radius.modal,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.22)',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginBottom: 14,
  },
  hero: {
    alignItems: 'center',
  },
  badge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(255,229,102,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeMark: {
    fontSize: 24,
    color: colors.yellow,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.text,
    marginTop: 12,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 2,
  },
  versus: {
    fontFamily: fonts.bodyExtra,
    fontSize: 16,
    color: colors.mint,
    textAlign: 'center',
    marginTop: 14,
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 19,
  },
  statLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.4,
    marginTop: 3,
  },
  shareText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 14,
    color: colors.yellow,
  },
  nextText: { flex: 1, fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.text },
  tomorrow: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 12,
  },
  pills: { flexDirection: 'row', gap: 8, marginTop: 14 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: radius.button,
    borderWidth: 1,
  },
  sharePill: {
    flexGrow: 1,
    borderColor: 'rgba(255,229,102,0.35)',
    backgroundColor: colors.surface,
  },
  nextPill: {
    flexGrow: 2,
    flexShrink: 1,
    borderColor: 'rgba(52,211,153,0.35)',
    backgroundColor: 'rgba(52,211,153,0.1)',
  },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.yellow },
  week: {
    marginTop: 14,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  recapHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 8,
  },
  sectionLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.6,
  },
  newSummary: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.mint,
  },
  wordCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 13,
    marginBottom: 8,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  word: {
    fontFamily: fonts.display,
    fontSize: 17,
    color: colors.yellow,
    letterSpacing: 0.4,
  },
  newChip: {
    backgroundColor: 'rgba(52,211,153,0.14)',
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  newChipText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.mint,
    letterSpacing: 0.5,
  },
  definition: {
    fontFamily: fonts.serifItalic,
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 5,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
