import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius, shadows } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /** Gold is the one thing to do on a screen. Everything beside it is secondary. */
  variant?: 'primary' | 'secondary' | 'ghost';
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  style?: ViewStyle;
  /** For the end of a row in a card. */
  small?: boolean;
  /** When the label alone wouldn't make sense read aloud. */
  accessibilityLabel?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  style,
  small = false,
  accessibilityLabel,
}: ButtonProps) {
  const primary = variant === 'primary';
  const ink = primary ? colors.onGold : colors.text;
  const inside = (
    <>
      {icon && <Ionicons name={icon} size={small ? 15 : 17} color={ink} />}
      <Text style={[styles.label, { color: ink, fontSize: small ? 14 : 15 }]} numberOfLines={1}>
        {label}
      </Text>
    </>
  );
  const shape = [styles.base, small ? styles.small : styles.full];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        // The radius has to be on the shadow-casting view too: Android derives the
        // elevation shadow from this view's outline, and without it every rounded
        // button casts a square one.
        { opacity: disabled ? 0.45 : pressed ? 0.85 : 1, borderRadius: radius.button },
        primary && !disabled && !small && shadows.gold,
        style,
      ]}
    >
      {primary ? (
        <LinearGradient
          colors={[colors.yellow, colors.yellowDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={shape}
        >
          {inside}
        </LinearGradient>
      ) : (
        <View style={[shape, variant === 'secondary' && styles.secondary]}>{inside}</View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    gap: 7,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  full: { minHeight: 50, paddingHorizontal: 20 },
  small: { minHeight: 40, paddingHorizontal: 15 },
  secondary: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.07)' },
  label: { fontFamily: fonts.bodyExtra, letterSpacing: 0.2 },
});
