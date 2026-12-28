import React, { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { Avatar } from '@/components/Avatar';
import { colors, column, masteryColor, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import type { MasteryTier } from '@/types/models';
import { aiAvailable } from '@/data/ai';
import { hourLabel } from '@/data/reminders';
import { allowReminders, remindersSupported } from '@/notifications';
import { useAccount } from '@/account/AccountProvider';
import { accountsAvailable } from '@/account/config';
import { ShareSolvesSetting } from '@/components/ShareSolvesSetting';
import { reportsAvailable } from '@/reports/config';
import { StatTiles } from '@/components/StatTiles';
import { StreakStrip } from '@/components/StreakStrip';
import Ionicons from '@expo/vector-icons/Ionicons';

const appVersion = Constants.expoConfig?.version ?? '1.0.0';

/** Before school, after school, evening. */
const REMINDER_HOURS = [7, 16, 19];

const TIERS: { key: MasteryTier; label: string }[] = [
  { key: 'new', label: 'Untested' },
  { key: 'learning', label: 'Learning' },
  { key: 'familiar', label: 'Familiar' },
  { key: 'strong', label: 'Strong' },
  { key: 'mastered', label: 'Mastered' },
];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile, collectedWords, submissions, completions, streak, onboarded, settings, updateSettings } =
    useApp();
  const account = useAccount();
  const [reminderDenied, setReminderDenied] = useState(false);

  // The hour offered after a solve can be any hour, so keep it choosable.
  const hours = [...new Set([...REMINDER_HOURS, settings.reminderHour ?? 16])].sort((a, b) => a - b);

  // Only record a reminder the system actually agreed to.
  const setReminder = async (hour: number | null) => {
    const ok = hour === null || (await allowReminders());
    setReminderDenied(!ok);
    updateSettings({ reminderHour: ok ? hour : null, reminderAsked: true });
  };

  const tierCounts = useMemo(() => {
    const counts: Record<MasteryTier, number> = {
      new: 0,
      learning: 0,
      familiar: 0,
      strong: 0,
      mastered: 0,
    };
    for (const w of collectedWords) counts[w.mastery] += 1;
    return counts;
  }, [collectedWords]);

  const maxTier = Math.max(1, ...Object.values(tierCounts));

  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
          ...column,
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Identity */}
        <View style={styles.identity}>
          <Avatar avatar={profile.avatar} size={72} glow />
          <Text style={styles.username}>{profile.username}</Text>
          <Text style={styles.meta}>
            {onboarded ? `Goal ${profile.goal}` : 'Add your name and score goal below'}
          </Text>
        </View>

        <StatTiles />

        <Text style={styles.sectionLabel}>STREAK</Text>
        <View style={styles.masteryCard}>
          <StreakStrip />
          {streak.best > streak.count && (
            <Text style={styles.settingValue}>Longest streak: {streak.best} days</Text>
          )}
        </View>

        {/* Mastery breakdown */}
        <Text style={styles.sectionLabel}>WORDS BY LEVEL</Text>
        <View style={styles.masteryCard}>
          {TIERS.map((tier) => (
            <View key={tier.key} style={styles.masteryRow}>
              <Text style={styles.masteryLabel}>{tier.label}</Text>
              <View style={styles.masteryTrack}>
                <View
                  style={[
                    styles.masteryFill,
                    {
                      width: `${(tierCounts[tier.key] / maxTier) * 100}%`,
                      backgroundColor: masteryColor[tier.key],
                    },
                  ]}
                />
              </View>
              <Text style={styles.masteryCount}>{tierCounts[tier.key]}</Text>
            </View>
          ))}
        </View>

        {/* Settings */}
        <Text style={styles.sectionLabel}>SETTINGS</Text>
        <View style={styles.settingsCard}>
          <Pressable
            style={styles.settingRow}
            onPress={() => router.push('/(auth)/onboarding')}
            accessibilityRole="button"
          >
            <Text style={styles.settingLabel}>Name, avatar and goal</Text>
            <Chevron />
          </Pressable>
          {accountsAvailable && (
            <Pressable
              style={styles.settingRow}
              onPress={() => router.push('/account')}
              accessibilityRole="button"
            >
              <Text style={styles.settingLabel}>
                {account.status === 'in' ? 'Account' : 'Save my progress'}
              </Text>
              <Text style={[styles.settingValue, styles.settingEnd]} numberOfLines={1}>
                {account.status === 'in' ? account.email : 'Log in'}
              </Text>
              <Chevron />
            </Pressable>
          )}
          {remindersSupported && (
            <View style={[styles.settingRow, { flexWrap: 'wrap', gap: 10 }]}>
              <Text style={styles.settingLabel}>Daily reminder</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {[null, ...hours].map((h) => {
                  const on = settings.reminderHour === h;
                  return (
                    <Pressable
                      key={String(h)}
                      onPress={() => void setReminder(h)}
                      style={[styles.choice, on && styles.choiceOn]}
                      accessibilityRole="radio"
                      aria-checked={on}
                    >
                      <Text style={[styles.choiceText, on && { color: colors.yellow }]}>
                        {h === null ? 'Off' : hourLabel(h)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {reminderDenied && (
                <Text style={styles.settingNote}>
                  Notifications are off for LEXICON. Turn them on in your device settings first.
                </Text>
              )}
            </View>
          )}
          <View style={styles.settingRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.settingLabel}>Confirm words as I go</Text>
              <Text style={styles.settingValue}>
                Off: words are confirmed and collected when you solve the puzzle.
              </Text>
            </View>
            <Switch
              value={settings.confirmWords}
              onValueChange={(confirmWords) => updateSettings({ confirmWords })}
              trackColor={{ true: colors.yellowDark, false: colors.track }}
              accessibilityLabel="Confirm words as I go"
            />
          </View>
          {remindersSupported && (
            <View style={styles.settingRow}>
              <Text style={styles.settingLabel}>Vibration</Text>
              <Switch
                value={settings.haptics}
                onValueChange={(haptics) => updateSettings({ haptics })}
                trackColor={{ true: colors.yellowDark, false: colors.track }}
                accessibilityLabel="Vibration"
              />
            </View>
          )}
          <ShareSolvesSetting />
          <Pressable
            style={[styles.settingRow, { borderBottomWidth: 0 }]}
            onPress={() => router.push('/privacy')}
            accessibilityRole="button"
          >
            <Text style={styles.settingLabel}>Privacy</Text>
            <Text style={[styles.settingValue, styles.settingEnd]}>
              {accountsAvailable || reportsAvailable() ? 'What we keep' : 'No data collected'}
            </Text>
            <Chevron />
          </Pressable>
        </View>

        <Text style={styles.legal}>
          LEXICON v{appVersion}
          {'\n'}SAT® is a trademark of the College Board, which is not affiliated with and does
          not endorse this app.
        </Text>
      </ScrollView>
    </ScreenBackground>
  );
}

const Chevron = () => <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />;

const styles = StyleSheet.create({
  settingEnd: { flex: 1, textAlign: 'right', marginRight: 6 },
  identity: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  username: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.text,
    marginTop: 10,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 3,
  },
  sectionLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.9,
    marginTop: 20,
    marginBottom: 8,
  },
  masteryCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  masteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  masteryLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.textMuted,
    width: 60,
  },
  masteryTrack: {
    flex: 1,
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  masteryFill: {
    height: 8,
    borderRadius: 4,
    minWidth: 4,
  },
  masteryCount: {
    fontFamily: fonts.display,
    fontSize: 13,
    color: colors.text,
    width: 22,
    textAlign: 'right',
  },
  settingsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  settingLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.text,
  },
  settingValue: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
  },
  settingNote: {
    width: '100%',
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.orange,
  },
  choice: {
    minWidth: 48,
    minHeight: 36,
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  choiceOn: { borderColor: colors.goldLine, backgroundColor: colors.goldFill },
  choiceText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
  legal: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 24,
    lineHeight: 17,
  },
});
