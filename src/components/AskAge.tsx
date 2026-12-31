import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { oldEnough, parseYear, rememberAge, type Age } from '@/account/age';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { Button } from './Button';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Asked before anything about a player leaves their device: an account, how they solve, what
 * they write to us. Never to play. Asked plainly, without hinting which answer opens the door.
 */
export function AskAge({ onAnswer, onCancel }: { onAnswer: (age: Age) => void; onCancel?: () => void }) {
  const [month, setMonth] = useState<number>();
  const [text, setText] = useState('');
  const year = parseYear(text);
  const answer = () => {
    const age = oldEnough(month!, year!) ? 'ok' : 'young';
    rememberAge(age);
    onAnswer(age);
  };
  return (
    <View style={styles.form}>
      <Text style={styles.title}>When were you born?</Text>
      <View style={styles.months}>
        {MONTHS.map((label, i) => {
          const on = month === i + 1;
          return (
            <Pressable
              key={label}
              onPress={() => setMonth(i + 1)}
              style={[styles.month, on && styles.monthOn]}
              accessibilityRole="radio"
              aria-checked={on}
            >
              <Text style={[styles.monthText, on && { color: colors.yellow }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder="Year"
        placeholderTextColor={colors.textDim}
        inputMode="numeric"
        maxLength={4}
        accessibilityLabel="Year of birth"
      />
      <Button label="Continue" disabled={!month || !year} onPress={answer} />
      {onCancel && <Button label="Never mind" variant="ghost" onPress={onCancel} />}
      <Text style={styles.small}>We don't store your birthday.</Text>
    </View>
  );
}

/** For players under 13, wherever they are told something isn't for them yet. */
export const YOUNG =
  "You can play everything here. It's even better with a parent: some of these words are tricky for grown-ups too!";

const styles = StyleSheet.create({
  form: { gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  month: {
    flexBasis: '22%',
    flexGrow: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.track,
  },
  monthOn: { borderColor: colors.yellow, backgroundColor: colors.goldFill },
  monthText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.text },
  input: {
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: colors.bg,
    fontFamily: fonts.bodyBold,
    fontSize: 17,
    color: colors.text,
  },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
});
