import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { addDays } from '@/data/corpus';
import { rescueOffer, rescueRequest, RESCUE_DAYS, weekday } from '@/data/rescue';
import { shareMessage } from '@/shareMessage';
import { useApp } from '@/stores/AppStore';

/** Shown for the few days a lost streak can still be won back with a friend's
 *  help, and never otherwise. */
export function RescueCard() {
  const { completions } = useApp();
  const [copied, setCopied] = useState(false);
  const offer = rescueOffer(completions);
  if (!offer) return null;
  const names = [...offer.days].sort().map(weekday);
  // The one that runs out first, so there is time for the rest.
  const day = [...offer.days].sort()[0];
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Ionicons name="people" size={22} color={colors.orange} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.title}>A friend can save your streak</Text>
          <Text style={styles.body}>
            You missed {names.join(' and ')}. Ask a friend to share {names.length > 1 ? 'their results' : 'their result'},
            and solve {names.length > 1 ? 'those puzzles' : 'the puzzle'} from their{' '}
            {names.length > 1 ? 'links' : 'link'} by {weekday(addDays(day, RESCUE_DAYS))}. Your streak goes back to{' '}
            {offer.count} days.
          </Text>
        </View>
      </View>
      <Pressable
        onPress={() => void shareMessage(rescueRequest(day, offer.count - offer.days.length)).then(setCopied)}
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>
          {copied ? 'Copied. Paste it to a friend' : names.length > 1 ? `Ask about ${weekday(day)} first` : 'Ask a friend'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 14,
    marginBottom: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(255,107,53,0.4)',
    backgroundColor: 'rgba(255,107,53,0.12)',
  },
  row: { flexDirection: 'row', gap: 12 },
  title: { fontFamily: fonts.bodyExtra, fontSize: 15.5, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.8)' },
  button: {
    minHeight: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.orange,
  },
  buttonText: { fontFamily: fonts.bodyExtra, fontSize: 14.5, color: '#2A1000' },
});
