import React, { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

/** Width of a capital in the display font, as a share of its size. */
const CAPITAL = 0.66;

/**
 * A word on one line, smaller if it has to be. Answers run to fifteen letters,
 * and a word cut off or split in two can't be learned. (adjustsFontSizeToFit
 * does nothing on the web.)
 */
export function FitWord({ word, style }: { word: string; style: StyleProp<TextStyle> }) {
  const [room, setRoom] = useState(0);
  const { fontSize = 16, letterSpacing = 0, ...rest } = StyleSheet.flatten(style) ?? {};
  const fit = room / word.length / CAPITAL;
  const small = room > 0 && fit < fontSize;
  return (
    <View style={styles.room} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <Text
        numberOfLines={1}
        style={[
          rest,
          { fontSize: small ? fit : fontSize, letterSpacing: small ? 0 : letterSpacing },
          // Until it has been measured, only a long one could be wrong.
          room === 0 && word.length > 9 && { opacity: 0 },
        ]}
      >
        {word}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ room: { alignSelf: 'stretch' } });
