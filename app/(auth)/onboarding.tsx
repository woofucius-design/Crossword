import React, { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ScreenBackground } from '@/components/ScreenBackground';
import { Button } from '@/components/Button';
import { Avatar, avatarEmoji, avatarOrder } from '@/components/Avatar';
import { colors, column, maxContentWidth, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { closeTo } from '@/navigation';
import { useAndroidBack } from '@/hooks/useAndroidBack';
import type {
  Avatar as AvatarType,
  Goal,
  TestDate,
} from '@/types/models';

const GOALS: { key: Goal; color: string }[] = [
  { key: '1200+', color: colors.masteryNew },
  { key: '1400+', color: colors.mint },
  { key: '1500+', color: colors.masteryFamiliar },
  { key: '1600', color: colors.masteryMastered },
];

const TEST_DATES: { key: TestDate; label: string }[] = [
  { key: '1month', label: '1 month' },
  { key: '3months', label: '3 months' },
  { key: '6months', label: '6 months' },
  { key: '1year', label: '1 year' },
  { key: 'unsure', label: 'Not sure' },
];

export default function Onboarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { completeOnboarding, profile } = useApp();

  // The app opens on a puzzle, not on this, so there is no splash or pitch
  // here: people arrive having already played.
  const [step, setStep] = useState(1);
  const [avatar, setAvatar] = useState<AvatarType>(profile.avatar);
  const [username, setUsername] = useState(
    profile.username === 'Player' ? '' : profile.username,
  );
  const [goal, setGoal] = useState<Goal>(profile.goal);
  const [testDate, setTestDate] = useState<TestDate>(profile.testDate);
  const finish = () => {
    completeOnboarding({
      username: username.trim() || 'Player',
      avatar,
      goal,
      testDate,
    });
    // Back to Home or Profile, whichever sent them.
    if (router.canGoBack()) router.back();
    else closeTo(router, '/(tabs)/home');
  };

  // Android back walks the steps instead of popping the route, which would
  // lose everything the student just entered.
  const onAndroidBack = useCallback(() => {
    if (step === 1) return false; // let it close
    setStep((s) => s - 1);
    return true;
  }, [step]);

  useAndroidBack(onAndroidBack);

  return (
    <ScreenBackground floatingOpacity={0.3}>
      <View style={{ flex: 1, paddingTop: insets.top + 12 }}>
        <View style={styles.dots}>
          {[1, 2].map((s) => (
            <View
              key={s}
              style={[
                styles.dot,
                { backgroundColor: s <= step ? colors.yellow : colors.track },
              ]}
            />
          ))}
        </View>

        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
          hitSlop={12}
          style={[styles.close, { top: insets.top + 6, right: 16 + Math.max(0, (width - maxContentWidth) / 2) }]}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={24} color={colors.textMuted} />
        </Pressable>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
        <ScrollView
          contentContainerStyle={{
            ...column,
            flexGrow: 1,
            paddingHorizontal: 24,
            paddingBottom: insets.bottom + 24,
            justifyContent: 'center',
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View key={step} entering={FadeIn.duration(260)} exiting={FadeOut.duration(120)}>
            {/* Step 1: who you are */}
            {step === 1 && (
              <View>
                <Text style={styles.stepTitle}>Make it yours</Text>
                <View style={styles.avatarPreview}>
                  <Avatar avatar={avatar} size={80} glow />
                </View>
                <View style={styles.avatarGrid}>
                  {avatarOrder.map((a) => (
                    <Pressable
                      key={a}
                      onPress={() => setAvatar(a)}
                      style={[
                        styles.avatarOption,
                        avatar === a && styles.avatarOptionActive,
                      ]}
                    >
                      <Text style={{ fontSize: 28 }}>{avatarEmoji[a]}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  style={styles.usernameInput}
                  value={username}
                  onChangeText={setUsername}
                  placeholder="Your name"
                  placeholderTextColor={colors.textDim}
                  selectionColor={colors.yellow}
                  maxLength={16}
                  textAlign="center"
                  // iOS defaults to a light keyboard, which flashes white
                  // against this dark theme.
                  keyboardAppearance="dark"
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="done"
                  textContentType="nickname"
                  onSubmitEditing={() => username.trim() && setStep(2)}
                />
                <Button
                  label={username.trim() ? `Looks good, ${username.trim()}!` : 'Choose a name'}
                  onPress={() => setStep(2)}
                  disabled={!username.trim()}
                  style={{ marginTop: 24 }}
                />
              </View>
            )}

            {/* Step 2: what you're aiming for */}
            {step === 2 && (
              <View>
                <Text style={styles.stepTitle}>What's your target?</Text>
                <View style={styles.goalGrid}>
                  {GOALS.map((g) => (
                    <Pressable
                      key={g.key}
                      onPress={() => setGoal(g.key)}
                      style={[
                        styles.goalTile,
                        {
                          borderColor: goal === g.key ? g.color : colors.border,
                          backgroundColor: goal === g.key ? g.color + '1A' : colors.surface,
                        },
                      ]}
                    >
                      <Text style={[styles.goalScore, { color: g.color }]}>{g.key}</Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.subLabel}>When's your test?</Text>
                <View style={styles.dateRow}>
                  {TEST_DATES.map((d) => (
                    <Pressable
                      key={d.key}
                      onPress={() => setTestDate(d.key)}
                      style={[
                        styles.dateChip,
                        testDate === d.key && styles.dateChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dateChipText,
                          testDate === d.key && { color: colors.yellow },
                        ]}
                      >
                        {d.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.insight}>
                  <Text style={styles.insightText}>
                    A puzzle a day brings about{' '}
                    <Text style={styles.insightBold}>11 SAT words</Text>. Reviewing them the
                    next day is what makes them stick.
                  </Text>
                </View>

                <Button label="Done" onPress={finish} style={{ marginTop: 22 }} />
              </View>
            )}

          </Animated.View>
        </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  close: { position: 'absolute', zIndex: 1 },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  dot: {
    width: 22,
    height: 5,
    borderRadius: 3,
  },
  stepTitle: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.text,
    textAlign: 'center',
  },
  avatarPreview: {
    alignItems: 'center',
    marginVertical: 18,
  },
  avatarGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  avatarOption: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarOptionActive: {
    borderColor: colors.yellow,
    backgroundColor: colors.goldFill,
  },
  usernameInput: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.text,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.border,
    paddingVertical: 12,
    marginTop: 28,
  },
  goalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 20,
  },
  goalTile: {
    width: '47.5%',
    borderRadius: radius.card,
    borderWidth: 1.5,
    paddingVertical: 22,
    alignItems: 'center',
  },
  goalScore: {
    fontFamily: fonts.display,
    fontSize: 22,
  },
  subLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 13,
    color: colors.textMuted,
    letterSpacing: 0.6,
    marginTop: 22,
    marginBottom: 10,
  },
  dateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  dateChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateChipActive: {
    backgroundColor: colors.goldFill,
    borderColor: colors.goldLine,
  },
  dateChipText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 13,
    color: colors.textMuted,
  },
  insight: {
    backgroundColor: colors.mintFill,
    borderWidth: 1,
    borderColor: colors.mintLine,
    borderRadius: radius.card,
    padding: 12,
    marginTop: 18,
  },
  insightText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
  },
  insightBold: {
    fontFamily: fonts.bodyExtra,
    color: colors.mint,
  },
});
