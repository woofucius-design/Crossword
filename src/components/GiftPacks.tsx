import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import { Difficulty } from '@/components/Difficulty';
import { useGifts, type Gift } from '@/shop/gifts';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** What each level is about, in a few words. In full behind a level's name in a puzzle. */
const ABOUT: Record<Gift['level'], string> = {
  Easy: 'Mostly common and uncommon words',
  Medium: 'Adds ✦ rare words',
  Hard: 'Adds answers that are phrases',
  Expert: 'Adds ❖ arcane words',
};

const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

/**
 * The thank-you to beta testers: one free pack, of the level they choose. There is no
 * hurry, and it says so: someone who plays a few first chooses better, and what they
 * choose then says more. It asks once before it is final. Gone the next time they come
 * after choosing; the pack itself is in the list below it.
 */
export function GiftPacks({ onLogin, onPlay }: { onLogin: () => void; onPlay: (key: string) => void }) {
  const { gifts, chosen, locked, take } = useGifts();
  const [asking, setAsking] = useState<Gift>();
  /** When the card last changed. The second of a double tap would land on what is there
   *  now: Yes, for Choose, and Play, for Yes. */
  const changedAt = useRef(0);
  const tooSoon = () => Date.now() - changedAt.current < 700;
  const [taking, setTaking] = useState(false);
  const [trouble, setTrouble] = useState<string>();
  // Choosing shouldn't pull the card out from under their finger.
  const seen = useRef(false);
  if (gifts.length > 0 && !chosen) seen.current = true;
  if (!seen.current) return null;

  const get = async (g: Gift) => {
    if (taking || tooSoon()) return;
    setTaking(true);
    const says = await take(g.key);
    setTaking(false);
    changedAt.current = Date.now();
    setAsking(undefined);
    setTrouble(says);
  };

  const { mix } = chosen ?? gifts[0];
  const size = Object.values(mix).reduce((a, b) => a + b);
  const sizes = Object.entries(mix).map(([n, k]) => `${COUNTS[k] ?? k} ${n}×${n}`);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="gift" size={22} color={colors.yellow} />
        <Text style={styles.title} accessibilityRole="header">
          {chosen ? (
            <>
              Your <Difficulty of={{ difficulty: chosen.level }} /> pack is here
            </>
          ) : asking ? (
            <>
              Take the <Difficulty of={{ difficulty: asking.level }} /> pack?
            </>
          ) : (
            'A gift for beta testers'
          )}
        </Text>
      </View>

      {chosen ? (
        <>
          <Text style={styles.body}>{size} new puzzles, yours to keep. They're just below.</Text>
          <Button label="Play the first one" icon="play" onPress={() => !tooSoon() && onPlay(chosen.key)} style={{ marginTop: 12 }} />
        </>
      ) : asking ? (
        <>
          <Text style={styles.body}>
            You only get one free pack, and can't swap it later. This one has {sizes.slice(0, -1).join(', ')} and{' '}
            {sizes.at(-1)}.
          </Text>
          <Button
            label={taking ? 'Getting it…' : `Yes, take ${asking.level}`}
            disabled={taking}
            onPress={() => void get(asking)}
            style={{ marginTop: 12 }}
          />
          <Button label="Not yet" variant="ghost" disabled={taking} onPress={() => !tooSoon() && setAsking(undefined)} style={{ marginTop: 4 }} />
        </>
      ) : (
        <>
          <Text style={styles.body}>
            Thank you for testing Dexword! You get one free pack of {size} new puzzles, at any level. No rush: play a
            few puzzles first to find yours.
          </Text>
          <View style={styles.rows}>
            {gifts.map((g) => (
              <View key={g.key} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.level}>
                    <Difficulty of={{ difficulty: g.level }} />
                  </Text>
                  <Text style={styles.about}>{ABOUT[g.level]}</Text>
                </View>
                {!locked && (
                  <Button
                    small
                    variant="secondary"
                    label="Choose"
                    accessibilityLabel={`Choose the ${g.level} pack`}
                    onPress={() => {
                      setTrouble(undefined);
                      changedAt.current = Date.now();
                      setAsking(g);
                    }}
                  />
                )}
              </View>
            ))}
          </View>
          {locked && <Button label="Log in to choose yours" onPress={onLogin} style={{ marginTop: 14 }} />}
        </>
      )}
      {(!!trouble || (locked && !chosen)) && (
        <Text style={[styles.note, !!trouble && { color: colors.text }]} accessibilityLiveRegion="polite">
          {trouble ?? "Free, and yours on every device you log in on."}
        </Text>
      )}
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
  note: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center', marginTop: 10 },
});
