import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAccount } from '@/account/AccountProvider';
import { recallAge } from '@/account/age';
import { askToSave } from '@/account/ask';
import { accountsAvailable } from '@/account/config';
import { localISODate } from '@/data/dates';
import { HERE } from '@/here';
import { useApp } from '@/stores/AppStore';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { Button } from './Button';

/** Whether now is a time to suggest an account. Never to someone too young for one. */
export function useSaveAsk(): boolean {
  const { status } = useAccount();
  const { hydrated, settings, collectedWords, completions, streak } = useApp();
  if (!accountsAvailable || !hydrated || status !== 'out' || recallAge() === 'young') return false;
  return askToSave(
    {
      declined: settings.saveDeclined ?? 0, declinedOn: settings.saveDeclinedOn,
      solves: completions.length, words: collectedWords.length, streak: streak.count,
    },
    localISODate(),
  );
}

/** Safari on an iPhone or iPad, in a tab. On the home screen it leaves things alone. */
const SAFARI_TAB =
  typeof navigator !== 'undefined' &&
  /iPhone|iPad/.test(navigator.userAgent ?? '') &&
  !(navigator as { standalone?: boolean }).standalone;

/** Says plainly what an account is for. */
export function SaveOffer({ onSave }: { onSave: () => void }) {
  const { settings, updateSettings, collectedWords, streak } = useApp();
  const words = collectedWords.length;
  const have = `${words > 0 ? `${words} ${words === 1 ? 'word' : 'words'}` : 'progress'}${streak.count >= 3 ? ` and ${streak.count}-day streak` : ''}`;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="cloud-upload-outline" size={22} color={colors.yellow} />
        <Text style={styles.title}>Don't lose your {have}</Text>
      </View>
      <Text style={styles.body}>
        Right now {words === 1 ? 'it lives' : 'they live'} only {HERE}
        {Platform.OS !== 'web' ? '' : SAFARI_TAB ? ', and Safari can clear it after a week away' : ', which can be cleared without warning'}. A
        free account keeps your progress safe, on any device.
      </Text>
      <View style={styles.row}>
        <Button label="Not now" variant="ghost" small onPress={() =>
          updateSettings({ saveDeclined: (settings.saveDeclined ?? 0) + 1, saveDeclinedOn: localISODate() })
        } />
        <Button label="Save my progress" variant="secondary" small onPress={onSave} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 14, marginBottom: 12, padding: 14, gap: 8, borderRadius: radius.card, borderWidth: 1,
    borderColor: colors.goldLine, backgroundColor: colors.goldFill,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontFamily: fonts.bodyExtra, fontSize: 17, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
});
