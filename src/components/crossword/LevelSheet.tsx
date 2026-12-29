import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Difficulty } from '@/components/Difficulty';
import { ADDS, LEVELS } from '@/data/levels';
import type { Puzzle } from '@/types/models';
import { colors, maxContentWidth, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** What each difficulty adds, for whenever they wonder. Opened from the level's name at
 *  the top of a puzzle, where it is always at hand. */
export function LevelSheet({
  visible,
  level,
  onClose,
}: {
  visible: boolean;
  /** The one this puzzle has. */
  level: Puzzle['difficulty'];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close levels" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]} accessibilityViewIsModal>
        <View style={styles.handle} />
        <View style={{ gap: 2 }}>
          <Text style={styles.title} accessibilityRole="header">What each level adds</Text>
          <Text style={styles.sub}>The clues get trickier at every level, too.</Text>
        </View>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
          {LEVELS.map((d) => (
            <View key={d} style={[styles.row, d === level && styles.here]}>
              <View style={styles.head}>
                <Text style={styles.name}><Difficulty of={{ difficulty: d }} /></Text>
                {d === level && <Text style={styles.this}>This puzzle</Text>}
              </View>
              <Text style={styles.body}>{ADDS[d]}</Text>
            </View>
          ))}
        </ScrollView>
        <Button label="Got it" onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,10,18,0.6)' },
  sheet: {
    marginTop: 'auto',
    maxHeight: '88%',
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.modal,
    borderTopRightRadius: radius.modal,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 10,
  },
  handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.track },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text, marginVertical: 2 },
  row: {
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  here: { borderColor: colors.goldLine, backgroundColor: colors.goldFill },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15 },
  this: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.text },
  sub: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted },
});
