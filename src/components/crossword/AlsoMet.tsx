import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { RarityLabel } from '@/components/RarityLabel';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * Vocabulary in a built puzzle that wasn't the player's. Nothing said so while they
 * solved: a word marked and then not given would feel like being cheated of it.
 */
export function AlsoMet({ words }: { words: { word: string; definition: string }[] }) {
  const [open, setOpen] = useState<string>();
  return (
    <View style={styles.box}>
      <Text style={styles.title} accessibilityRole="header">You also met</Text>
      <Text style={styles.why}>
        {words.length === 1 ? "It isn't" : "They aren't"} in your collection yet. Look out for {words.length === 1 ? 'it' : 'them'} in your dailies and packs.
      </Text>
      {words.map((w) => (
        <View key={w.word}>
          <Pressable
            onPress={() => setOpen(open === w.word ? undefined : w.word)}
            style={styles.row}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityState={{ expanded: open === w.word }}
            accessibilityLabel={`${w.word}, what it means`}
          >
            <Text style={styles.star}>☆</Text>
            <Text style={styles.word}>{w.word}</Text>
            <RarityLabel word={w.word} size={13} />
            <View style={{ flex: 1 }} />
            <Ionicons name={open === w.word ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
          </Pressable>
          {open === w.word && <Text style={styles.definition}>{w.definition}</Text>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 14, padding: 14, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.text },
  why: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 3, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  star: { fontSize: 17, color: colors.yellow },
  word: { fontFamily: fonts.display, fontSize: 16, color: colors.text, letterSpacing: 0.4 },
  definition: { fontFamily: fonts.serif, fontSize: 15, lineHeight: 21, color: colors.textSoft, marginLeft: 25, marginBottom: 8 },
});
