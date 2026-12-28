import React from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { rippleLight } from '@/theme/platform';

/**
 * A card that can be tapped anywhere, around a button that does the same. Only the
 * button is offered to a keyboard or a screen reader, which would otherwise find two.
 */
export function CardPress({
  onPress,
  style,
  children,
}: {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessible={false}
      focusable={false}
      tabIndex={-1}
      android_ripple={rippleLight()}
      style={({ pressed }) => [style, pressed && { opacity: 0.9 }]}
    >
      {children}
    </Pressable>
  );
}
