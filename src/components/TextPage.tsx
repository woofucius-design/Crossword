import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, column, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { ScreenBackground } from './ScreenBackground';

/** A page to read: headings, each with its text. */
export function TextPage({ title, sections, children }: {
  title: string;
  sections: [string, string][];
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
          ...column,
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: insets.bottom + 32,
        }}
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          hitSlop={12}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {sections.map(([heading, body]) => (
          <React.Fragment key={heading}>
            <Text style={styles.heading}>{heading}</Text>
            <Text style={styles.body} selectable>{body}</Text>
          </React.Fragment>
        ))}
        {children}
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  back: { width: 36, height: 36, justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 28, color: colors.text, marginTop: 6 },
  heading: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.yellow, marginTop: 22, marginBottom: 4 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textSoft },
});
