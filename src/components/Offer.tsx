import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { Button } from './Button';
import { CardPress } from './CardPress';

/** Something the player might like, and can wave away for good. */
export function Offer({
  icon,
  title,
  body,
  action,
  onPress,
  onDismiss,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  action: string;
  onPress: () => void;
  onDismiss?: () => void;
}) {
  return (
    <CardPress onPress={onPress} style={styles.card}>
      <Ionicons name={icon} size={22} color={colors.textMuted} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
      </View>
      <Button small variant="secondary" label={action} onPress={onPress} />
      {onDismiss && (
        <Pressable onPress={onDismiss} hitSlop={12} accessibilityRole="button" accessibilityLabel="Not now">
          <Ionicons name="close" size={20} color={colors.textMuted} />
        </Pressable>
      )}
    </CardPress>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 14,
    marginBottom: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginTop: 1 },
});
