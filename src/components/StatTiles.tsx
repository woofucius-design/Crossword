import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '@/stores/AppStore';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** The four numbers that sum a player up, and the way to what is behind them. */
export function StatTiles() {
  const router = useRouter();
  const { streak, collectedWords, completions } = useApp();
  const mastered = collectedWords.filter((w) => w.mastery === 'mastered').length;
  return (
    <Pressable
      onPress={() => router.navigate('/(tabs)/progress')}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`${streak.count}-day streak, ${collectedWords.length} words collected, ${mastered} mastered, ${completions.length} puzzles solved. See your progress`}
    >
      <Tile icon={<Ionicons name="flame" size={17} color={colors.orange} />} value={streak.count} label="Streak" tint={colors.orange} />
      <Tile icon={<Ionicons name="library" size={17} color={colors.yellow} />} value={collectedWords.length} label="Collected" tint={colors.yellow} />
      <Tile icon={<Ionicons name="diamond" size={17} color={colors.masteryMasteredLight} />} value={mastered} label="Mastered" tint={colors.masteryMasteredLight} />
      <Tile icon={<TinyCrossword />} value={completions.length} label="Solved" tint={colors.mint} />
    </Pressable>
  );
}

function Tile({ icon, value, label, tint }: { icon: React.ReactNode; value: number; label: string; tint: string }) {
  return (
    <View style={styles.tile}>
      <View style={styles.icon}>{icon}</View>
      <Text style={[styles.value, { color: tint }]}>{value}</Text>
      <Text style={styles.label} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** A crossword the size of an icon. */
function TinyCrossword() {
  return (
    <View style={styles.tiny}>
      {[...'..#...#..'].map((cell, i) => (
        <View key={i} style={[styles.cell, cell === '#' && { backgroundColor: '#05090F' }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 11,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // The same height for a drawn icon as for one from the font.
  icon: { height: 20, justifyContent: 'center' },
  tiny: { flexDirection: 'row', flexWrap: 'wrap', width: 17, height: 17, gap: 1 },
  cell: { width: 5, height: 5, borderRadius: 1, backgroundColor: colors.cellBg },
  value: { fontFamily: fonts.display, fontSize: 20, lineHeight: 25 },
  label: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.textMuted },
});
