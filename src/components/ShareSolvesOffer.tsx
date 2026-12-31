import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { recallAge, type Age } from '@/account/age';
import { codeOf, reportsAvailable } from '@/reports/config';
import { playerId, sendReports } from '@/reports/store';
import { useApp } from '@/stores/AppStore';
import { AskAge, YOUNG } from './AskAge';

/**
 * Asks once whether the player will share how they solve: after a solve, or when they leave a
 * puzzle unfinished, as whoever gives up never sees any results. Nothing is sent before a yes,
 * and both answers are equally easy.
 */
export function ShareSolvesOffer({ left }: { /** The puzzle they have just left. */ left?: string }) {
  const { settings, updateSettings } = useApp();
  const [said, setSaid] = useState<boolean>();
  const [age, setAge] = useState<Age>(() => recallAge());
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState('');
  useEffect(() => {
    if (said) void playerId().then((id) => setCode(codeOf(id)));
  }, [said]);
  if (!reportsAvailable()) return null;
  if (said) return <Text style={styles.done}>Thank you!{code ? ` Your code is ${code}, if you want to tell us which solves are yours.` : ''} Change this any time in Profile.</Text>;
  if (asking && age === 'young') return <Text style={styles.done}>Thanks for wanting to help! Sharing isn't for you just yet. {YOUNG}</Text>;
  if (settings.shareSolves !== null || age === 'young') return null;

  const answer = (yes: boolean) => {
    setSaid(yes);
    updateSettings({ shareSolves: yes });
    if (yes) void sendReports(true);
  };
  if (asking) {
    return (
      <View style={styles.card}>
        <AskAge
          onAnswer={(is) => {
            setAge(is);
            if (is === 'ok') answer(true);
            else updateSettings({ shareSolves: false });
          }}
          onCancel={() => answer(false)}
        />
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{left ? `Was ${left} too hard?` : 'Help make the puzzles better?'}</Text>
      <Text style={styles.body}>
        {left ? 'Share it, finished or not, and help us make these better. We see' : 'Share how you solve:'} which squares you fill, in what order, how long it takes, the hints
        you use, and the words you tell us you knew or guessed. Never your name or who you are.
      </Text>
      <View style={styles.row}>
        {[true, false].map((yes) => (
          <Pressable
            key={String(yes)}
            onPress={() => (yes && age !== 'ok' ? setAsking(true) : answer(yes))}
            style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>{yes ? 'Yes, share' : 'No thanks'}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 12,
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  title: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  body: {
    marginTop: 4,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 19,
    color: colors.textSoft,
  },
  row: { flexDirection: 'row', gap: 10, marginTop: 11 },
  button: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  buttonText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.text },
  done: { marginTop: 12, textAlign: 'center', fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
});
