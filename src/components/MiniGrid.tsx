import React from 'react';
import { View } from 'react-native';
import { colors } from '@/theme/tokens';

/** A real grid in small, without its letters: the first `show` rows and columns, or all of it. */
export function MiniGrid({ solution, size = 54, show }: { solution: string[][]; size?: number; show?: number }) {
  const rows = solution.slice(0, show).map((row) => row.slice(0, show));
  const gap = size > 80 ? 3 : 2;
  const cell = Math.floor((size - gap * (rows.length - 1)) / rows.length);
  return (
    <View style={{ gap }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap }}>
          {row.map((ch, c) => (
            <View
              key={c}
              style={{ width: cell, height: cell, borderRadius: cell / 6, backgroundColor: ch === '#' ? 'transparent' : size > 80 ? colors.yellow : colors.goldLine }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
