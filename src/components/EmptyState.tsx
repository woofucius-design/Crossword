import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** Nothing here, or nothing left: says why, and always what to do about it. */
export function EmptyState({
  icon,
  tint = colors.textMuted,
  title,
  body,
  children,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tint?: string;
  title: string;
  body?: string;
  /** Buttons, the main one first. */
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.disc}>
        <Ionicons name={icon} size={30} color={tint} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {body && <Text style={styles.body}>{body}</Text>}
      {children && <View style={styles.actions}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 8, paddingVertical: 28, paddingHorizontal: 10 },
  disc: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { fontFamily: fonts.display, fontSize: 20, color: colors.text, textAlign: 'center' },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 14 },
});
