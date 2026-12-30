import React, { useEffect, useState, useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { Button } from '@/components/Button';
import { GoogleButton } from '@/components/GoogleButton';
import { colors, column, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useAccount, type SyncState } from '@/account/AccountProvider';
import { oldEnough, parseYear, recallAge, rememberAge, type Age } from '@/account/age';
import { accountsAvailable, googleAvailable } from '@/account/config';
import { shopAvailable } from '@/shop/config';
import { useApp } from '@/stores/AppStore';

/** Google refuses to log in inside the browsers built into other apps, which
 *  is where links shared in a chat often open. */
const IN_APP_BROWSER =
  typeof navigator !== 'undefined' &&
  /FBAN|FBAV|Instagram|Snapchat|TikTok|musical_ly|Line\/|Twitter|MicroMessenger/i.test(
    navigator.userAgent ?? '',
  );

export default function AccountRoute() {
  return accountsAvailable ? <AccountScreen /> : <Redirect href="/(tabs)/home" />;
}

function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { status } = useAccount();
  // Google's reply has been read by now. Don't leave it in the address, where
  // it would be bookmarked or shared.
  const { code, error } = useLocalSearchParams<{ code?: string; error?: string }>();
  useEffect(() => {
    if ((code || error) && status !== 'loading') router.replace('/account');
  }, [code, error, status, router]);
  // Logged out, or the account deleted: back to the profile. This page has turned into the
  // one for logging in by then, which would ask for their birthday on the way out.
  const wasIn = useRef(false);
  if (status === 'in') wasIn.current = true;
  const leaving = wasIn.current && status === 'out';
  useEffect(() => {
    if (leaving) router.dismissTo('/profile');
  }, [leaving, router]);
  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
          ...column,
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen + 4,
          paddingBottom: insets.bottom + 32,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
          hitSlop={12}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        {status === 'loading' || leaving ? (
          <ActivityIndicator color={colors.yellow} style={{ marginTop: 80 }} />
        ) : status === 'in' ? (
          <LoggedIn />
        ) : (
          <LoggedOut />
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

// ── Logging in ────────────────────────────────────────────────
function LoggedOut() {
  const { streak, collectedWords, owner } = useApp();
  const [age, setAge] = useState<Age>(() => recallAge());
  const answer = (next: Age) => {
    setAge(next);
    rememberAge(next);
  };

  const have = [
    streak.count > 0 && `your ${streak.count}-day streak`,
    collectedWords.length > 0 &&
      `${collectedWords.length} ${collectedWords.length === 1 ? 'word' : 'words'}`,
  ].filter(Boolean);

  if (age === 'young') {
    return (
      <>
        <Text style={styles.title}>You're all set as you are</Text>
        <Text style={styles.body}>
          Accounts aren't available for you yet, but you don't need one to play. Everything you
          collect is saved in this browser.
        </Text>
      </>
    );
  }
  return (
    <>
      <Text style={styles.title}>{owner ? 'Log back in' : 'Save your progress'}</Text>
      {owner && (
        <Text style={styles.body}>
          You've been logged out. Your progress is still here, and saves again once you're back in
          the same account.
        </Text>
      )}
      <Text style={styles.body}>
        {have.length > 0 ? `Keep ${have.join(' and ')}, and play` : 'Play'} on any device. An
        account is free and optional.
      </Text>
      {age === 'unknown' ? <AskAge onAnswer={answer} /> : <ChooseLogin />}
    </>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Asked plainly, without hinting which answer opens the door. */
function AskAge({ onAnswer }: { onAnswer: (age: Age) => void }) {
  const [month, setMonth] = useState<number>();
  const [text, setText] = useState('');
  const year = parseYear(text);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>When were you born?</Text>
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
      <Button
        label="Continue"
        disabled={!month || !year}
        onPress={() => onAnswer(oldEnough(month!, year!) ? 'ok' : 'young')}
      />
      <Text style={styles.small}>We don't store your birthday.</Text>
    </View>
  );
}

function ChooseLogin() {
  const { google, sendCode, verifyCode, loginError } = useAccount();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (job: () => Promise<string | undefined>, done?: () => void) => {
    setBusy(true);
    setError(undefined);
    const failed = await job();
    setBusy(false);
    if (failed) setError(failed);
    else done?.();
  };
  const address = email.trim().toLowerCase();
  const problem = error ?? loginError;

  if (sentTo) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Check your email</Text>
        <Text style={styles.cardBody}>We sent a code to {sentTo}. Not there in a minute? Look in your spam folder.</Text>
        <TextInput
          style={[styles.input, styles.code]}
          value={code}
          onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
          placeholder="Code"
          placeholderTextColor={colors.textDim}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={10}
          autoFocus
          accessibilityLabel="Code from the email"
          onSubmitEditing={() => code.length >= 6 && void run(() => verifyCode(sentTo, code))}
        />
        {problem && <Text style={styles.error}>{problem}</Text>}
        <Button
          label={busy ? 'Checking…' : 'Log in'}
          disabled={busy || code.length < 6}
          onPress={() => void run(() => verifyCode(sentTo, code))}
        />
        <View style={styles.links}>
          <TextLink label="Send a new code" onPress={() => void run(() => sendCode(sentTo))} />
          <TextLink
            label="Use a different email"
            onPress={() => {
              setSentTo(undefined);
              setCode('');
              setError(undefined);
            }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 14, marginTop: 20 }}>
      {!googleAvailable ? null : IN_APP_BROWSER ? (
        <Text style={styles.small}>
          To use Google, open this page in your phone's own browser. An email code works right here.
        </Text>
      ) : (
        <>
          <GoogleButton disabled={busy} onPress={() => void run(google)} />
          <Text style={styles.small}>
            School account blocked? Choose a personal one, or use an email code.
          </Text>
        </>
      )}
      {googleAvailable && (
        <View style={styles.or}>
          <View style={styles.line} />
          <Text style={styles.orText}>or</Text>
          <View style={styles.line} />
        </View>
      )}
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="Email address"
        placeholderTextColor={colors.textDim}
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        accessibilityLabel="Email address"
        onSubmitEditing={() =>
          /\S+@\S+\.\S+/.test(address) && void run(() => sendCode(address), () => setSentTo(address))
        }
      />
      <Button
        label={busy ? 'One moment…' : 'Email me a code'}
        variant={googleAvailable ? 'secondary' : 'primary'}
        disabled={busy || !/\S+@\S+\.\S+/.test(address)}
        onPress={() => void run(() => sendCode(address), () => setSentTo(address))}
      />
      {problem && <Text style={styles.error}>{problem}</Text>}
      <Text style={styles.small}>
        We use your email only to log you in and save your progress. No marketing, ever.
      </Text>
    </View>
  );
}

// ── Logged in ─────────────────────────────────────────────────
const SYNC_TEXT: Record<SyncState, string> = {
  idle: 'Checking your progress…',
  saving: 'Saving…',
  saved: 'Your progress is saved.',
  offline: "Not saved yet. We'll try again when you're back online.",
};

function LoggedIn() {
  const { email, sync, conflict, resolve, logOut, deleteAccount } = useAccount();
  const { collectedWords } = useApp();
  const [ask, setAsk] = useState<'unsaved' | 'delete'>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const leave = async (force: boolean) => {
    setBusy(true);
    const done = await logOut(force);
    setBusy(false);
    if (!done) setAsk('unsaved');
  };
  const remove = async () => {
    setBusy(true);
    const failed = await deleteAccount();
    setBusy(false);
    if (failed) setError(failed);
  };

  return (
    <>
      <Text style={styles.title}>Your account</Text>
      <Text style={styles.body}>{email}</Text>
      {conflict ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Whose progress is this?</Text>
          <Text style={styles.cardBody}>
            This browser has {collectedWords.length}{' '}
            {collectedWords.length === 1 ? 'word' : 'words'} from a different account. If that was
            you, add it to this one. If someone else plays here, leave it out.
          </Text>
          <Button label="It's mine, add it" onPress={() => resolve(true)} />
          <TextLink label="Not mine, use only my account" onPress={() => resolve(false)} />
        </View>
      ) : (
      <View style={[styles.card, { flexDirection: 'row', alignItems: 'center' }]}>
        <Ionicons
          name={sync === 'offline' ? 'cloud-offline-outline' : 'cloud-done-outline'}
          size={24}
          color={sync === 'offline' ? colors.orange : colors.mint}
        />
        <Text style={[styles.cardBody, { flex: 1 }]} accessibilityLiveRegion="polite">
          {SYNC_TEXT[sync]}
        </Text>
      </View>
      )}

      {ask === 'delete' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Delete your account?</Text>
          <Text style={styles.cardBody}>
            This erases your email and saved progress from our servers for good. The copy in this
            browser stays, so you can keep playing here without an account.
            {shopAvailable && ' Your extra packs go with the account, and can’t be brought back.'}
          </Text>
          {error && <Text style={styles.error}>{error}</Text>}
          <Button label="Keep my account" onPress={() => setAsk(undefined)} disabled={busy} />
          <TextLink
            label={busy ? 'Deleting…' : 'Delete it for good'}
            danger
            onPress={() => void remove()}
          />
        </View>
      ) : ask === 'unsaved' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your latest progress isn't saved</Text>
          <Text style={styles.cardBody}>
            We can't reach the server right now. Logging out clears this browser, so anything new
            since the last save would be lost.
          </Text>
          <Button label="Stay logged in" onPress={() => setAsk(undefined)} disabled={busy} />
          <TextLink label="Log out anyway" danger onPress={() => void leave(true)} />
        </View>
      ) : (
        <View style={{ gap: 6, marginTop: 20 }}>
          <Button
            label={busy ? 'Logging out…' : 'Log out'}
            variant="secondary"
            disabled={busy}
            onPress={() => void leave(false)}
          />
          <Text style={styles.small}>
            Logging out clears your progress from this browser. It's waiting when you log back in.
          </Text>
          <TextLink label="Delete my account" danger onPress={() => setAsk('delete')} />
        </View>
      )}
    </>
  );
}

function TextLink({
  label,
  onPress,
  danger,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={styles.link} accessibilityRole="button">
      <Text style={[styles.linkText, danger && { color: colors.redLight }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: { width: 36, height: 36, justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 28, color: colors.text, marginTop: 10 },
  body: {
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 23,
    color: colors.textSoft,
    marginTop: 8,
  },
  card: {
    gap: 14,
    marginTop: 20,
    padding: 18,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  cardBody: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textSoft,
  },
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
  code: { fontFamily: fonts.display, fontSize: 22, letterSpacing: 6, textAlign: 'center' },
  small: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
    textAlign: 'center',
  },
  error: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 19, color: colors.redLight },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: 1, backgroundColor: colors.track },
  orText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
  links: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.yellow },
});
