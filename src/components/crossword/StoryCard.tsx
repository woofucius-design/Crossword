import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { blankFor, type Story } from '@/game/story';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * A few lines with the puzzle's words at work in them, once it is solved. A tap on a word says
 * what it means. With the words hidden they have to come from the story, which is what makes
 * them stay, so that is how it opens for someone who comes back to it.
 */
export function StoryCard({
  story,
  meanings,
  trouble,
  hidden: startsHidden = false,
}: {
  story: Story;
  meanings: Map<string, string>;
  /** Words that gave them trouble. */
  trouble: string[];
  hidden?: boolean;
}) {
  const [hidden, setHidden] = useState(startsHidden);
  /** By place in the story, as a word may come twice. */
  const [shown, setShown] = useState<number[]>([]);
  const [open, setOpen] = useState<string>();
  const words = story.paragraphs.flat().filter((p) => p.word);
  const total = words.length;
  const all = shown.length === total;
  const hard = (w: string) => trouble.includes(w);

  const press = (i: number, word: string) => {
    if (hidden && !shown.includes(i)) {
      setShown((s) => [...s, i]);
      setOpen(word);
      return;
    }
    setOpen((o) => (o === word ? undefined : word));
  };

  return (
    <View style={styles.card}>
      <Text style={styles.scene}>THIS PUZZLE'S SCENE: {story.scene.toUpperCase()}</Text>
      <Text style={styles.title}>{story.title}</Text>
      {story.paragraphs.map((paragraph, n) => (
        <Text key={n} style={styles.text}>
          {paragraph.map(({ at: i, ...p }) =>
            p.word ? (
              <Text
                key={i}
                onPress={() => press(i, p.word!)}
                accessibilityRole="button"
                accessibilityLabel={hidden && !shown.includes(i) ? `Hidden word, starts with ${p.text[0]}. Show it` : `${p.text}, show its meaning`}
                style={[styles.word, hard(p.word) && !hidden && styles.hard, open === p.word && (!hidden || shown.includes(i)) && styles.open]}
              >
                {hidden && !shown.includes(i) ? blankFor(p.text) : p.text}
              </Text>
            ) : (
              p.text
            ),
          )}
        </Text>
      ))}
      {open && meanings.has(open) && (
        <Text style={styles.meaning} accessibilityLiveRegion="polite">
          <Text style={styles.meaningWord}>{open}</Text>  {meanings.get(open)}
        </Text>
      )}
      <Text style={styles.note}>
        {hidden
          ? all
            ? 'That was all of them.'
            : 'Think of each word, then tap it to check.'
          : trouble.some((w) => words.some((p) => p.word === w))
          ? 'Tap a word for its meaning. The orange ones gave you trouble.'
          : 'Tap a word for its meaning.'}
      </Text>
      <Pressable
        onPress={() => {
          setHidden(!hidden);
          setShown([]);
          setOpen(undefined);
        }}
        hitSlop={8}
        style={styles.toggle}
        accessibilityRole="button"
      >
        <Text style={styles.toggleText}>{hidden ? 'Show the words' : 'Hide the words and test yourself'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.goldFill,
    borderColor: colors.goldLine,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 15,
    marginTop: 16,
  },
  scene: { fontFamily: fonts.bodyExtra, fontSize: 11, letterSpacing: 0.6, color: colors.textMuted },
  title: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: colors.text, marginTop: 4 },
  text: { fontFamily: fonts.serif, fontSize: 16, lineHeight: 26, color: colors.text, marginTop: 8 },
  word: { color: colors.yellow, fontFamily: fonts.serif, fontWeight: '700' },
  hard: { color: colors.orange },
  open: { textDecorationLine: 'underline' },
  meaning: { fontFamily: fonts.serif, fontSize: 14, lineHeight: 20, color: colors.textSoft, marginTop: 10 },
  meaningWord: { fontFamily: fonts.bodyExtra, fontSize: 13, color: colors.text },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 10 },
  toggle: { alignSelf: 'flex-start', marginTop: 8 },
  toggleText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.yellow, textDecorationLine: 'underline' },
});
