import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, maxContentWidth, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { FeedbackLink } from '@/components/Feedback';
import type { Place } from '@/reports/feedback';
import { ripple } from '@/theme/platform';

export type Hint = 'reclue' | 'check' | 'letter' | 'word';

const OPTIONS: {
  key: Hint;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
}[] = [
  {
    key: 'reclue',
    icon: 'chatbubble-ellipses-outline',
    title: 'Another clue',
    body: 'A second angle on this word. Free.',
  },
  {
    key: 'check',
    icon: 'checkmark-done-outline',
    title: 'Check my letters',
    body: 'Marks mistakes and confirms finished words.',
  },
  {
    key: 'letter',
    icon: 'text-outline',
    title: 'Reveal this letter',
    body: 'Fills in the selected square.',
  },
  {
    key: 'word',
    icon: 'eye-outline',
    title: 'Reveal this word',
    body: 'Fills in the whole answer.',
  },
];

/** Behind every Expert clue is a plainer one, not only for SAT words. */
const EASIER = {
  title: 'Easier clue',
  body: 'Adds a plainer clue for this word. Counts as a hint.',
};

/** Said before it happens, not after. */
const STREAK = {
  last: "More than half the answers would be revealed, so this puzzle won't count for your streak.",
  gone: "More than half the answers are revealed, so this puzzle doesn't count for your streak.",
};

interface HintSheetProps {
  visible: boolean;
  /** The other clue is easier, and counts as a hint. */
  costs: boolean;
  /** The puzzle and clue on screen, should they want to tell us about it. */
  place: Place;
  /** Seeing one more answer would be the one too many for a streak, or already was. */
  streak?: 'last' | 'gone';
  /** Whether the starred words come first. It has no mark at the top, as it takes the finding out of
   *  finding a way in: whoever wants it comes across it here, or in a puzzle of their own words. */
  vocabFirst?: boolean;
  onVocabFirst: (on: boolean) => void;
  canReclue: boolean;
  canCheck: boolean;
  confirmWords: boolean;
  onConfirmWords: (on: boolean) => void;
  onPick: (hint: Hint) => void;
  onClose: () => void;
}

/** Ordered gentlest first, so the help that teaches comes before the help
 *  that just answers. */
export function HintSheet({
  visible,
  costs,
  place,
  streak,
  vocabFirst,
  onVocabFirst,
  canReclue,
  canCheck,
  confirmWords,
  onConfirmWords,
  onPick,
  onClose,
}: HintSheetProps) {
  const insets = useSafeAreaInsets();
  const offered = (key: Hint) =>
    key === 'reclue'
      ? canReclue
      : key === 'check'
      ? canCheck
      : true;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close hints"
      />
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}
        accessibilityViewIsModal
      >
        <View style={styles.handle} />
        <Text style={styles.title}>Need a hand?</Text>
        {/* On the smallest phones it is taller than the screen. */}
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}>
        {OPTIONS.filter((o) => offered(o.key))
          .map((o) => (costs && o.key === 'reclue' ? { ...o, ...EASIER } : o))
          .map((o) => (streak && (o.key === 'letter' || o.key === 'word') ? { ...o, body: `${o.body} ${STREAK[streak]}` } : o))
          .map((o) => (
          <Pressable
            key={o.key}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}
            android_ripple={ripple()}
            onPress={() => onPick(o.key)}
            accessibilityRole="button"
          >
            <Ionicons name={o.icon} size={22} color={colors.yellow} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{o.title}</Text>
              <Text style={styles.rowBody}>{o.body}</Text>
            </View>
          </Pressable>
        ))}
        <View style={styles.toggle}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Confirm words as I go</Text>
            <Text style={styles.rowBody}>
              Tells you right away when a word is correct. Solves won't count as no-hint.
            </Text>
          </View>
          <Switch
            value={confirmWords}
            onValueChange={onConfirmWords}
            trackColor={{ true: colors.yellowDark, false: colors.track }}
            accessibilityLabel="Confirm words as I go"
          />
        </View>
        {vocabFirst !== undefined && (
          <View style={styles.toggle}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Vocab first</Text>
              <Text style={styles.rowBody}>
                Takes you to the ★ words before their crossings give them away, then back when new letters make one worth another try.
              </Text>
            </View>
            <Switch
              value={vocabFirst}
              onValueChange={onVocabFirst}
              trackColor={{ true: colors.yellowDark, false: colors.track }}
              accessibilityLabel="Vocab first"
            />
          </View>
        )}
        <FeedbackLink label="Something wrong with this clue?" place={place} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,10,18,0.6)' },
  sheet: {
    marginTop: 'auto',
    maxHeight: '92%',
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
    gap: 8,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.track,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 17,
    color: colors.text,
    marginVertical: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowTitle: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  rowBody: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 1,
  },
});
