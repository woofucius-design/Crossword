import React from 'react';
import { StyleSheet, View } from 'react-native';
import { masteryColor } from '@/theme/tokens';
import { TIER_NAME, TIERS } from '@/data/retention';
import type { MasteryTier } from '@/types/models';

/** Four steps from learning to mastered, none lit for an untested word. When a word will be asked again is our
 *  business, not the player's: this is the only measure they see. */
export function LevelMeter({ tier, thick = 4 }: { tier: MasteryTier; thick?: number }) {
  const steps = TIERS.slice(1);
  const step = steps.indexOf(tier) + 1;
  return (
    <View
      style={styles.row}
      accessibilityRole="image"
      accessibilityLabel={step ? `Level ${step} of ${steps.length}: ${TIER_NAME[tier]}` : 'Not tested yet'}
    >
      {steps.map((t, i) => (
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
