import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { HERE } from '@/here';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * For someone who has logged in on this device and isn't now. Logging out clears the
 * progress here, so without this they would look like a newcomer to themselves, and might
 * start over. `playing` is when there is something here again, which isn't being saved.
 */
export function WelcomeBack({ playing, onLogin }: { playing: boolean; onLogin: () => void }) {
  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">{playing ? "You're logged out" : 'Welcome back'}</Text>
      <Text style={styles.body}>
        {playing
          ? `What you play now is only ${HERE}. Log in to save it with the rest.`
          : 'Log in to get your words and streak back, and pick up where you left off.'}
      </Text>
      <Button label="Log in" variant={playing ? 'secondary' : 'primary'} onPress={onLogin} style={{ marginTop: 12 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 14,
    padding: 16,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.goldFill,
  },
  title: { fontFamily: fonts.display, fontSize: 19, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.textSoft, marginTop: 4 },
});
