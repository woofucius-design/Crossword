import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '@/stores/AppStore';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** How much of a pack is solved, a mark for each puzzle. Mint, for solved: the bar
 *  towards the next pack counts words mastered, and that is purple. */
export function SolvedPips({ ids, label = true }: { ids: string[]; label?: boolean }) {
  const { solvedIds } = useApp();
  const solved = ids.filter((id) => solvedIds.has(id)).length;
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${solved} of ${ids.length} puzzles solved`}>
      {label && (
        <View style={styles.row}>
          <Ionicons name="grid" size={13} color={colors.mint} />
          <Text style={[styles.text, { flex: 1 }]}>Puzzles</Text>
          <Text style={styles.text}>{solved} of {ids.length} solved</Text>
        </View>
      )}
      <View style={styles.pips}>
        {ids.map((id) => (
          <View key={id} style={[styles.pip, solvedIds.has(id) && { backgroundColor: colors.mint }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
  pips: { flexDirection: 'row', gap: 4 },
  pip: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.track },
});
