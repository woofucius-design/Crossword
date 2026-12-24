import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, shadows } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { durations, easing } from '@/theme/animations';
import type { PuzzleWord } from '@/types/models';

interface CollectionToastProps {
  /** Usually one; several when a check confirms more than one at a time. */
  words: PuzzleWord[];
  onDismiss: () => void;
}

const HIDDEN = -120;

/**
 * Announces newly collected SAT words mid-puzzle. It must never get in the way: it slides over the header, away from both grid
 * and keyboard, and lets touches through.
 */
export function CollectionToast({ words: [word, ...more], onDismiss }: CollectionToastProps) {
  const insets = useSafeAreaInsets();
  const y = useSharedValue(HIDDEN);

  useEffect(() => {
    y.value = withSequence(
      withTiming(0, { duration: durations.toastIn, easing: easing.swift }),
      withDelay(
        durations.toastDismiss,
        withTiming(HIDDEN, { duration: 240 }, (done) => {
          if (done) runOnJS(onDismiss)();
        }),
      ),
    );
  }, [y, onDismiss]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.toast, shadows.toast, { top: insets.top + 2 }, slide]}
    >
      <Text style={styles.star}>⭐</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.word}>
          {word.answer} <Text style={styles.added}>
            {more.length > 0 ? `and ${more.length} more collected` : 'collected'}
          </Text>
        </Text>
        <Text style={styles.definition} numberOfLines={1}>
          {word.definition}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.4)',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  star: { fontSize: 18 },
  word: { fontFamily: fonts.display, fontSize: 16, color: colors.yellow },
  added: { fontFamily: fonts.bodyBold, fontSize: 12.5, color: colors.textMuted },
  definition: {
    fontFamily: fonts.serifItalic,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.8)',
  },
});
