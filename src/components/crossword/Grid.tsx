import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Cell } from './Cell';
import { colors } from '@/theme/tokens';

export interface CellRenderState {
  letter: string;
  isBlack: boolean;
  isSelected: boolean;
  isWordHighlight: boolean;
  isWrong: boolean;
  isRevealed: boolean;
  /** The whole grid is solved. */
  isDone: boolean;
  number?: number;
  popKey: number;
  rippleKey: number;
  rippleDelay: number;
  rippleVocab: boolean;
}

/** Big grids give up their gutters: on a phone every point goes to the cells. */
const gapFor = (cols: number) => (cols > 11 ? 1 : 2);
const padFor = (cols: number) => (cols > 11 ? 2 : 5);
const BORDER = 1;

interface GridProps {
  rows: number;
  cols: number;
  cellSize: number;
  states: Record<string, CellRenderState>;
  onCellPress: (row: number, col: number) => void;
}

export const Grid = React.memo(function Grid({
  rows,
  cols,
  cellSize,
  states,
  onCellPress,
}: GridProps) {
  const gap = gapFor(cols);
  return (
    <View style={[styles.container, { gap, padding: padFor(cols) }]}>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={[styles.row, { gap }]}>
          {Array.from({ length: cols }, (_, c) => (
            <Cell
              key={c}
              row={r}
              col={c}
              size={cellSize}
              onPress={onCellPress}
              {...states[`${r},${c}`]}
            />
          ))}
        </View>
      ))}
    </View>
  );
});

export function computeCellSize(containerWidth: number, cols: number): number {
  const chrome = (padFor(cols) + BORDER) * 2 + gapFor(cols) * (cols - 1);
  // Half-point steps keep cell edges on the pixel grid of 2x and 3x screens.
  return Math.floor(((containerWidth - chrome) / cols) * 2) / 2;
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
    backgroundColor: '#0A1420',
    borderRadius: 8,
    borderWidth: BORDER,
    borderColor: colors.border,
  },
  row: { flexDirection: 'row' },
});
