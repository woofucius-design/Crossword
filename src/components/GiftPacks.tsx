import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import { Difficulty } from '@/components/Difficulty';
import { useGifts, type Gift } from '@/shop/gifts';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** What each level is about, in a few words. In full behind a level's name in a puzzle. */
const ABOUT: Record<Gift['level'], string> = {
  Easy: 'Common and uncommon words',
  Medium: 'Adds ✦ rare words',
  Hard: 'Adds answers that are phrases',
  Expert: 'Adds ❖ arcane words',
};

const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

/**
 * The thank-you to beta testers: one free pack of each level, taken one at a time. It says
 * what a pack is, since this is also how people first hear that there are any. Gone the
 * next time they come once all are taken; the packs themselves are in the list below it.
 */
export function GiftPacks({ onLogin, onPlay }: { onLogin: () => void; onPlay: (key: string) => void }) {
  const { gifts, locked, take } = useGifts();
  const [taking, setTaking] = useState<string>();
  const [trouble, setTrouble] = useState<string>();
  /** Just taken. For a moment its button only says so: a double tap would press Play. */
  const [fresh, setFresh] = useState<string>();
  useEffect(() => {
    if (!fresh) return;
    const id = setTimeout(() => setFresh(undefined), 1200);
    return () => clearTimeout(id);
  }, [fresh]);
  // Taking the last one shouldn't pull the card out from under their finger.
  const seen = useRef(false);
  if (gifts.some((g) => !g.taken)) seen.current = true;
  if (!seen.current) return null;

  const get = async (key: string) => {
    // A double tap takes one.
    if (taking) return;
    setTrouble(undefined);
    setTaking(key);
    const says = await take(key);
    setTaking(undefined);
    if (says) setTrouble(says);
    else setFresh(key);
  };

  const size = Object.values(gifts[0].mix).reduce((a, b) => a + b);
  const mix = Object.entries(gifts[0].mix).map(([n, k]) => `${COUNTS[k] ?? k} ${n}×${n}`);
  const left = gifts.filter((g) => !g.taken).length;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="gift" size={22} color={colors.yellow} />
        <Text style={styles.title} accessibilityRole="header">A gift for beta testers</Text>
      </View>
      <Text style={styles.body}>
        Thank you for testing Dexword! You get one free pack of each level: {size} new puzzles, separate from
        your dailies and earned packs.
      </Text>
      <View style={styles.rows}>
        {gifts.map((g) => (
          <View key={g.key} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.level}>
                <Difficulty of={{ difficulty: g.level }} /> pack
              </Text>
              {g.taken ? (
                <Text style={[styles.about, styles.yours]}>✓ Yours, just below</Text>
              ) : (
                <Text style={styles.about}>{ABOUT[g.level]}</Text>
              )}
            </View>
            {g.taken && fresh === g.key ? (
              <Text style={[styles.level, styles.yours]}>Got it!</Text>
            ) : g.taken ? (
              <Button small variant="secondary" icon="play" label="Play" accessibilityLabel={`Play your ${g.level} pack`} onPress={() => onPlay(g.key)} />
            ) : locked ? null : (
              <Button
                small
                variant="secondary"
                label={taking === g.key ? 'Getting it…' : 'Get it free'}
                accessibilityLabel={`Get your free ${g.level} pack`}
                disabled={!!taking}
                onPress={() => void get(g.key)}
              />
            )}
          </View>
        ))}
      </View>
      {locked && <Button label="Log in to get them" onPress={onLogin} style={{ marginTop: 14 }} />}
      <Text style={[styles.note, !!trouble && { color: colors.text }]} accessibilityLiveRegion="polite">
        {trouble ??
          (locked
            ? "Free, and yours on every device you log in on."
            : `Each has ${mix.slice(0, -1).join(', ')} and ${mix.at(-1)}. ${left === gifts.length ? 'Take them all now, or one at a time.' : left > 0 ? `${left} still to get.` : 'Enjoy!'}`)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
    padding: 16,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.goldFill,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 19, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.textSoft, marginTop: 6 },
  rows: { marginTop: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 60,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  level: { fontFamily: fonts.display, fontSize: 16, color: colors.text },
  about: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginTop: 1 },
  yours: { fontFamily: fonts.bodyBold, color: colors.mint },
  note: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center', marginTop: 10 },
});
