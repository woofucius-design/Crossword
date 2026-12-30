import React, { useCallback, useEffect } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import { colors, maxContentWidth, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * In a built puzzle, once every one of their own words is right. Those were the point, and
 * filling in the rest after that felt like a chore to the first person who played one. So
 * they can stop here, or go on for the fun of it and their streak.
 */
export function WordsDone({
  visible, count, up, streakWaits, onFinish, onGoOn,
}: {
  visible: boolean;
  count: number;
  /** Whether any of them will move up. */
  up: boolean;
  /** Nothing solved yet today. */
  streakWaits: boolean;
  onFinish: () => void;
  onGoOn: () => void;
}) {
  const insets = useSafeAreaInsets();
  const go = useCallback(() => onGoOn(), [onGoOn]);
  // Enter goes on, as in a quiz. Not at once: they may still be typing.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    const since = Date.now();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || Date.now() - since < 600) return;
      // Unless they have moved to the other button. What is behind the sheet has the focus
      // when it opens, and Enter there would mean going on.
      if (document.activeElement?.textContent?.includes('Solve the rest')) return;
      e.preventDefault();
      e.stopPropagation();
      onFinish();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [visible, onFinish]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={go}>
      <Pressable style={styles.backdrop} onPress={go} accessibilityRole="button" accessibilityLabel="Go on with the puzzle" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]} accessibilityViewIsModal>
        <View style={styles.handle} />
        <View style={styles.badge}>
          <Ionicons name="star" size={26} color={colors.yellow} />
        </View>
        <Text style={styles.title} accessibilityRole="header">{count === 1 ? 'Your word is in!' : `All ${count} of your words are in!`}</Text>
        <Text style={styles.body}>
          That's what this puzzle was for, so you can stop here.
          {streakWaits ? ' Or solve the rest, and it counts for your streak today.' : ' Or solve the rest, just for fun.'}
        </Text>
        <Button label={up ? `Level up my word${count === 1 ? '' : 's'}` : `See how ${count === 1 ? 'it' : 'they'} went`} hint="Enter" onPress={onFinish} style={{ marginTop: 18, alignSelf: 'stretch' }} />
        <Button label="Solve the rest" variant="ghost" onPress={go} style={{ marginTop: 6, alignSelf: 'stretch' }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,10,18,0.6)' },
  sheet: {
    marginTop: 'auto',
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.modal,
    borderTopRightRadius: radius.modal,
    borderWidth: 1,
    borderColor: colors.goldLine,
  },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: colors.track, marginBottom: 16 },
  badge: {
    width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.goldFill, borderWidth: 1, borderColor: colors.goldLine,
  },
  title: { fontFamily: fonts.display, fontSize: 23, color: colors.text, textAlign: 'center', marginTop: 12 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textSoft, textAlign: 'center', marginTop: 6, maxWidth: 360 },
});
