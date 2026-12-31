import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { mayShare, recallAge } from '@/account/age';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { codeOf, reportsAvailable } from '@/reports/config';
import { sendWaiting } from '@/reports/feedback';
import { deleteReports, playerId, sendReports } from '@/reports/store';
import { useApp } from '@/stores/AppStore';
import { AskAge } from './AskAge';

/** Tries again to send whatever an earlier visit couldn't. */
export function ReportSender() {
  const { hydrated, settings, updateSettings } = useApp();
  const on = hydrated && mayShare(settings.shareSolves);
  // Shared before we knew they were under 13: we keep none of it.
  const undo = hydrated && settings.shareSolves === true && !on;
  useEffect(() => {
    if (undo) void deleteReports().then((gone) => gone && updateSettings({ shareSolves: false }));
  }, [undo, updateSettings]);
  useEffect(() => {
    if (on) void sendReports();
  }, [on]);
  useEffect(() => {
    if (hydrated) void sendWaiting();
  }, [hydrated]);
  return null;
}

/** The choice to share, the player's code, and a way to take it all back. */
export function ShareSolvesSetting() {
  const { settings, updateSettings } = useApp();
  const [code, setCode] = useState('');
  const [deleted, setDeleted] = useState<'yes' | 'failed'>();
  const [asking, setAsking] = useState(false);
  const on = settings.shareSolves === true;
  useEffect(() => {
    if (on) void playerId().then((id) => setCode(codeOf(id)));
  }, [on, deleted]);
  if (!reportsAvailable() || recallAge() === 'young') return null;

  const remove = async () => {
    const ok = await deleteReports();
    if (ok) updateSettings({ shareSolves: false });
    setDeleted(ok ? 'yes' : 'failed');
  };
  return (
    <View style={styles.row}>
      <View style={styles.top}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={styles.label}>Share how I solve</Text>
          <Text style={styles.note}>Helps make the puzzles better. Never says who you are.</Text>
        </View>
        <Switch
          value={on}
          onValueChange={(yes) => {
            setDeleted(undefined);
            if (yes && recallAge() !== 'ok') setAsking(true);
            else updateSettings({ shareSolves: yes });
          }}
          trackColor={{ true: colors.yellowDark, false: colors.track }}
          accessibilityLabel="Share how I solve"
        />
      </View>
      {asking && (
        <AskAge
          onAnswer={(is) => {
            setAsking(false);
            updateSettings({ shareSolves: is === 'ok' });
          }}
          onCancel={() => setAsking(false)}
        />
      )}
      {on && !!code && <Text style={styles.note}>Your code is {code}, if you want to tell us which solves are yours.</Text>}
      {deleted ? (
        <Text style={styles.note}>
          {deleted === 'yes'
            ? 'Everything you shared is deleted, and sharing is off.'
            : "Couldn't reach the server. Try again when you're online."}
        </Text>
      ) : null}
      {(on || settings.shareSolves === false) && deleted !== 'yes' && (
        <Pressable onPress={() => void remove()} hitSlop={8} accessibilityRole="button">
          <Text style={styles.link}>Delete everything I've shared</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 14, paddingVertical: 12, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  top: { flexDirection: 'row', alignItems: 'center' },
  label: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.text },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  link: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.yellow, paddingVertical: 4 },
});
