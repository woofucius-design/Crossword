import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { ProfileLink } from './ProfileLink';

/** The top of a tab: its name, as on the tab, and one line about right now. */
export function ScreenTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={styles.wrap}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {sub && <Text style={styles.sub}>{sub}</Text>}
      </View>
      <ProfileLink />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, marginBottom: 14 },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  sub: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted, marginTop: 2 },
});
