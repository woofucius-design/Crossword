import React from 'react';
import { Platform, Text, TextStyle } from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';

interface GradientTextProps {
  children: string;
  style?: TextStyle;
  colors?: [string, string, ...string[]];
}

/** Text filled with a gradient — used for the LEXICON wordmark. */
export function GradientText({
  children,
  style,
  colors = ['#FFFFFF', '#FFE566'],
}: GradientTextProps) {
  if (Platform.OS === 'web') {
    // MaskedView has no web version; CSS clips a gradient to text natively.
    const clip = {
      backgroundImage: `linear-gradient(135deg, ${colors.join(', ')})`,
      backgroundClip: 'text',
      WebkitBackgroundClip: 'text',
      color: 'transparent',
      alignSelf: 'flex-start',
    } as unknown as TextStyle;
    return <Text style={[style, clip]}>{children}</Text>;
  }
  return (
    <MaskedView
      maskElement={
        <Text style={[style, { backgroundColor: 'transparent' }]}>{children}</Text>
      }
    >
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
        <Text style={[style, { opacity: 0 }]}>{children}</Text>
      </LinearGradient>
    </MaskedView>
  );
}
