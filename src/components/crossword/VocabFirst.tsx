import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { colors, maxContentWidth, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

interface VocabFirstProps {
  on: boolean;
  /** A puzzle built from their own words, which are the ones marked. */
  built: boolean;
  /** They have been told what it does. */
  known: boolean;
  onChange: (on: boolean) => void;
  onKnown: () => void;
  /** So that typing doesn't go into the grid behind the sheet. */
  onSheet: (open: boolean) => void;
  /** On a phone, where every bit of the line counts. */
  tight: boolean;
}

/**
 * Always at the top, on or off: it changes where the next clue is, which would be baffling
 * to someone who had forgotten switching it on. The box switches it, and says what it does
 * the first time. The name says so any time.
 */
export function VocabFirst({ on, built, known, onChange, onKnown, onSheet, tight }: VocabFirstProps) {
  const [sheet, setSheet] = useState<'box' | 'name' | null>(null);
  const insets = useSafeAreaInsets();
  const open = (from: 'box' | 'name') => {
    setSheet(from);
    onSheet(true);
    onKnown();
  };
  const close = () => {
    setSheet(null);
    onSheet(false);
  };
  const toggle = () => {
    onChange(!on);
    if (!known) open('box');
  };
  // From the box they have just decided. From the name they may want to.
  const offer = sheet === 'name' && !on;
  return (
    <View style={styles.row}>
      <Pressable
        onPress={toggle}
        hitSlop={{ top: 8, bottom: 8, left: 12, right: 4 }}
        style={styles.box}
        accessibilityRole="checkbox"
        aria-checked={on}
        accessibilityLabel="Vocab first"
      >
        <Ionicons name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? colors.yellow : colors.textMuted} />
      </Pressable>
      <Pressable
        onPress={() => open('name')}
        hitSlop={{ top: 8, bottom: 8, right: 12 }}
        style={styles.name}
        accessibilityRole="button"
        accessibilityLabel="What Vocab first does"
      >
        <Text style={[styles.label, on && { color: colors.text }]}>Vocab first</Text>
        {!tight && <Ionicons name="information-circle-outline" size={15} color={colors.textMuted} />}
      </Pressable>

      <Modal visible={sheet !== null} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={styles.backdrop} onPress={close} accessibilityRole="button" accessibilityLabel="Close Vocab first" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <Text style={styles.title} accessibilityRole="header">Vocab first</Text>
          <Text style={styles.body}>
            Try {built ? 'your own words' : 'the vocab words'}, marked <Text style={styles.star}>★</Text>, before the rest
            of the puzzle gives them away.
          </Text>
          <Point icon="star-outline">
            Finish a word or go to the next clue, and you land on a ★ word you haven't tried.
          </Point>
          <Point icon="git-merge-outline">
            Then come clues that cross them. You go back to a ★ word when it has new letters worth another try.
          </Point>
          <Point icon="hand-left-outline">
            Tap any square to go your own way. Where it takes you never gives away whether a letter is right.
          </Point>
          {sheet === 'box' && <Text style={styles.again}>To see this again, tap the words Vocab first.</Text>}
          <Button
            label={offer ? 'Turn it on' : 'Got it'}
            onPress={() => {
              if (offer) onChange(true);
              close();
            }}
            style={{ marginTop: 10 }}
          />
          {offer && <Button label="Not now" variant="ghost" onPress={close} />}
        </View>
      </Modal>
    </View>
  );
}

function Point({ icon, children }: { icon: React.ComponentProps<typeof Ionicons>['name']; children: React.ReactNode }) {
  return (
    <View style={styles.point}>
      <Ionicons name={icon} size={20} color={colors.yellow} style={{ marginTop: 1 }} />
      <Text style={styles.pointText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 30 },
  box: { paddingRight: 6, height: 30, justifyContent: 'center' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 30 },
  label: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textMuted },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,10,18,0.6)' },
  sheet: {
    marginTop: 'auto',
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.modal,
    borderTopRightRadius: radius.modal,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 10,
  },
  handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.track },
  title: { fontFamily: fonts.display, fontSize: 19, color: colors.text, marginTop: 4 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textSoft },
  star: { color: colors.yellow },
  point: { flexDirection: 'row', gap: 12 },
  again: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  pointText: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.text },
});
