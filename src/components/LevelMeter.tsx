import React from 'react';
import { StyleSheet, View } from 'react-native';
import { masteryColor } from '@/theme/tokens';
import { TIERS } from '@/data/retention';
import type { MasteryTier } from '@/types/models';

/** Five steps from new to mastered. When a word will be asked again is our
 *  business, not the player's: this is the only measure they see. */
export function LevelMeter({ tier, thick = 4 }: { tier: MasteryTier; thick?: number }) {
  const step = TIERS.indexOf(tier) + 1;
  return (
    <View
      style={styles.row}
      accessibilityRole="image"
      accessibilityLabel={`Level ${step} of ${TIERS.length}: ${tier}`}
    >
      {TIERS.map((t, i) => (
        <View
          key={t}
          style={[
            styles.step,
            { height: thick, borderRadius: thick / 2 },
            i < step && { backgroundColor: masteryColor[tier] },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  step: { flex: 1, backgroundColor: 'rgba(255,255,255,0.1)' },
});
