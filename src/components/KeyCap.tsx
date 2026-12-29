import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { HAS_KEYBOARD } from '@/theme/platform';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** The key that does the same as what it sits beside, where there is a keyboard. */
export function KeyCap({ name }: { name: string }) {
  if (!HAS_KEYBOARD) return null;
  return (
    <View style={styles.cap} aria-hidden>
      <Text style={styles.text}>{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cap: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontFamily: fonts.bodyExtra, fontSize: 12, color: colors.textMuted },
});
