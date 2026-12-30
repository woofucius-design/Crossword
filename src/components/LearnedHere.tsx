import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { learnedWords } from '@/game/remembered';
import { useApp } from '@/stores/AppStore';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { select } from '@/theme/haptics';

/**
 * Where the "words learned here" of a puzzle's results is counted, and which they are. A
 * number that turns up once and nowhere else looks made up. It is something to show
 * people, so any word on it that they knew all along can be taken off.
 */
export function LearnedHere({ show = false }: { /** Come for from a puzzle's results, so open. */ show?: boolean }) {
  const { collectedWords, completions, sayKnew } = useApp();
  const [open, setOpen] = useState(false);
  /** The last one taken off, to put back. */
  const [off, setOff] = useState<string>();
  useEffect(() => {
    if (show) setOpen(true);
  }, [show]);
  const words = useMemo(
    () => learnedWords(collectedWords, completions).map((w) => w.word).sort(),
    [collectedWords, completions],
  );
  // Not gone from under them with the last word, or there would be no undoing it.
  if (words.length === 0 && !off) return null;
  const one = words.length === 1;
  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Ionicons name="bulb" size={20} color={colors.mint} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{words.length} {one ? 'word' : 'words'} learned here</Text>
          {words.length > 0 && (
            <Text style={styles.sub}>
              You didn't know {one ? 'it' : 'them'} when you first met. Now {one ? "it's" : "they're"} mastered.
            </Text>
          )}
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
      </Pressable>
      {open && (
        <>
          {words.length > 0 && <Text style={styles.how}>Knew one already? Tap ✕ to take it off this list.</Text>}
          {off && (
            <View style={styles.off} accessibilityLiveRegion="polite">
              <Text style={styles.offText}>{off} is off the list. It's still in your collection.</Text>
              <Pressable
                onPress={() => {
                  sayKnew(off, false);
                  setOff(undefined);
                }}
                hitSlop={12}
                accessibilityRole="button"
              >
                <Text style={styles.undo}>Undo</Text>
              </Pressable>
            </View>
          )}
          <View style={styles.words}>
            {words.map((w) => (
              <View key={w} style={styles.word}>
                <Text style={styles.name}>{w}</Text>
                <Pressable
                  onPress={() => {
                    select();
                    sayKnew(w, true);
                    setOff(w);
                  }}
                  style={({ pressed }) => [styles.x, pressed && { opacity: 0.5 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`I knew ${w} already. Take it off this list`}
                >
                  <Ionicons name="close" size={16} color={colors.textMuted} />
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 10, padding: 14, borderRadius: radius.card, borderWidth: 1, borderColor: colors.mintLine, backgroundColor: colors.mintFill },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  title: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textSoft, marginTop: 2 },
  how: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 12 },
  off: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.surface },
  offText: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.text },
  undo: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.yellow },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  word: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  name: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.text, letterSpacing: 0.3 },
  // As big as a finger, though it looks small.
  x: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
