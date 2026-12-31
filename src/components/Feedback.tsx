import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { feedbackAvailable } from '@/reports/config';
import { giveFeedback, KINDS, LONGEST, type Kind, type Place } from '@/reports/feedback';
import { colors, maxContentWidth, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { recallAge, type Age } from '@/account/age';
import { useAccount } from '@/account/AccountProvider';
import { useApp } from '@/stores/AppStore';
import { AskAge, YOUNG } from './AskAge';
import { Button } from './Button';

/** The form itself. After a crash it stands on its own, so it needs nothing from the app. */
export function FeedbackForm({ place, onDone, grown }: { place: Place; onDone: () => void; /** Already known to be 13 or over. */ grown?: boolean }) {
  const crash = place.from === 'crash';
  const [kind, setKind] = useState<Kind>(crash ? 'broken' : place.clue ? 'clue' : 'other');
  const [text, setText] = useState('');
  const [age, setAge] = useState<Age>(() => recallAge());
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'later'>('writing');
  if (age === 'young') {
    return (
      <View style={styles.form}>
        <Text style={styles.title}>Ask a parent to tell us</Text>
        <Text style={styles.body}>
          Found something odd? A parent can send it from their own phone or computer, at the bottom of Profile. We'd love to know.
        </Text>
        <Text style={styles.body}>{YOUNG}</Text>
        <Button label={crash ? 'Back to Dexword' : 'OK'} onPress={onDone} />
      </View>
    );
  }
  if (age === 'unknown' && !grown) return <AskAge onAnswer={setAge} onCancel={onDone} />;
  if (state === 'sent' || state === 'later') {
    return (
      <View style={styles.form}>
        <Text style={styles.title}>Thank you!</Text>
        <Text style={styles.body}>
          {state === 'sent'
            ? 'We read every one of these.'
            : "We couldn't connect just now. It's saved, and will send itself the next time you open Dexword."}
        </Text>
        <Button label={crash ? 'Back to Dexword' : 'Done'} onPress={onDone} />
      </View>
    );
  }
  const send = async () => {
    setState('sending');
    setState((await giveFeedback(kind, text, place)) ? 'sent' : 'later');
  };
  return (
    <View style={styles.form}>
      <Text style={styles.title}>{crash ? 'What were you doing?' : 'Tell us'}</Text>
      {!crash && (
        <View style={styles.kinds} accessibilityRole="radiogroup">
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <Pressable
              key={k}
              onPress={() => setKind(k)}
              style={[styles.kind, kind === k && styles.kindOn]}
              accessibilityRole="radio"
              aria-checked={kind === k}
            >
              <Text style={[styles.kindText, kind === k && { color: colors.yellow }]}>{KINDS[k]}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {kind === 'clue' && !!place.clue && <Text style={styles.about}>About {place.clue}</Text>}
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        maxLength={LONGEST}
        placeholder={crash ? 'Anything you remember helps. You can also leave this empty.' : 'What happened, or what would you change?'}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        accessibilityLabel="Your message"
      />
      <Text style={styles.note}>
        Sent along with it: the kind of device
        {crash ? ', the app version and what went wrong' : place.puzzle ? ', the app version and which puzzle this is' : ' and the app version'}
        . Not your name. Please don't write anything private.
      </Text>
      <Button
        label={state === 'sending' ? 'Sending…' : 'Send'}
        disabled={state === 'sending' || (!crash && text.trim().length < 3)}
        onPress={() => void send()}
      />
    </View>
  );
}

/** The form in a sheet. Shown inside whatever sheet is open: iOS won't put two side by side. */
export function FeedbackSheet({ place, onClose, grown }: { place?: Place; onClose: () => void; grown?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!place} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.lift} pointerEvents="box-none">
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            {place && <FeedbackForm place={place} onDone={onClose} grown={grown} />}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A quiet way to it, for the end of a list. Nothing where there is nowhere to send it. */
export function FeedbackLink({ label, place }: { label: string; place: Place }) {
  const [open, setOpen] = useState(false);
  const { settings } = useApp();
  const { status } = useAccount();
  if (!feedbackAvailable()) return null;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={8} style={styles.link} accessibilityRole="button">
        <Text style={styles.linkText}>{label}</Text>
      </Pressable>
      <FeedbackSheet place={open ? place : undefined} onClose={() => setOpen(false)} grown={status === 'in' || settings.shareSolves === true} />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,10,18,0.72)' },
  lift: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%', maxWidth: maxContentWidth, maxHeight: '92%', alignSelf: 'center',
    backgroundColor: colors.card, borderTopLeftRadius: radius.modal, borderTopRightRadius: radius.modal,
    borderWidth: 1, borderColor: colors.border, paddingHorizontal: 20, paddingTop: 10,
  },
  handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.track, marginBottom: 10 },
  form: { gap: 12 },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textSoft },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kind: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  kindOn: { borderColor: colors.goldLine, backgroundColor: colors.goldFill },
  kindText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textSoft },
  about: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textSoft },
  // 16 or more, or iPhones zoom in on the box.
  input: {
    minHeight: 110, maxHeight: 220, padding: 13, textAlignVertical: 'top', borderRadius: radius.card, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, fontFamily: fonts.body, fontSize: 17, lineHeight: 23,
  },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  link: { alignSelf: 'center', paddingVertical: 12 },
  linkText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textMuted },
});
