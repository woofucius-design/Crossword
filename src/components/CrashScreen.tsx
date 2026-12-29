import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import type { ErrorBoundaryProps } from 'expo-router';
import { feedbackAvailable } from '@/reports/config';
import { colors, column } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { Button } from './Button';
import { FeedbackForm } from './Feedback';

const onWeb = Platform.OS === 'web';

/** In place of a blank page when the app breaks. It asks nothing of the app, which may
 *  be what is broken. */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const [telling, setTelling] = useState(false);
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => {});
  }, []);
  const again = () => (onWeb ? window.location.reload() : void retry());
  const home = () => (onWeb ? window.location.assign(`${process.env.EXPO_BASE_URL ?? ''}/`) : void retry());
  const where = onWeb ? window.location.pathname : '';
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[column, styles.page]}>
      {telling ? (
        <FeedbackForm
          place={{ from: 'crash', error: `${where} ${error.name}: ${error.message}\n${error.stack ?? ''}` }}
          onDone={home}
        />
      ) : (
        <View style={{ gap: 12 }}>
          <Text style={styles.title}>Well, that wasn't in the grid.</Text>
          <Text style={styles.body}>
            Something in Dexword broke. The words and puzzles saved on this device are still here.
          </Text>
          <Button label="Try again" icon="refresh" onPress={again} />
          {onWeb && <Button label="Go to Home" variant="secondary" onPress={home} />}
          {feedbackAvailable() && <Button label="Tell us what happened" variant="ghost" onPress={() => setTelling(true)} />}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 35, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25, color: colors.textSoft, marginBottom: 6 },
});
