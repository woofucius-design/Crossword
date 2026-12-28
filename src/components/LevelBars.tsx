import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '@/stores/AppStore';
import { TIER_NAME, TIERS } from '@/data/retention';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** How many words are at each level. */
export function LevelBars() {
  const { collectedWords } = useApp();
  const counts = TIERS.map((tier) => ({ tier, n: collectedWords.filter((w) => w.mastery === tier).length }));
  const most = Math.max(1, ...counts.map((c) => c.n));
  return (
    <View style={styles.card}>
      {counts.map(({ tier, n }) => (
        <View key={tier} style={styles.row} accessible accessibilityLabel={`${TIER_NAME[tier]}: ${n}`}>
          <Text style={styles.label}>{TIER_NAME[tier]}</Text>
          <View style={styles.track}>
            {n > 0 && <View style={[styles.fill, { width: `${(n / most) * 100}%`, backgroundColor: masteryColor[tier] }]} />}
          </View>
          <Text style={styles.count}>{n}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 10,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { width: 64, fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textSoft },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.track },
  fill: { height: 8, borderRadius: 4, minWidth: 4 },
  count: { minWidth: 26, textAlign: 'right', fontFamily: fonts.display, fontSize: 14, color: colors.text },
});
