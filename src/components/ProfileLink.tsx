import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useGuest } from '@/account/useGuest';
import { useApp } from '@/stores/AppStore';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { Avatar } from './Avatar';

/**
 * The way to the profile and settings, in the same corner of every tab, and beside it for
 * a guest the way to log in: its being there is how they can tell that they aren't. The
 * picture is the avatar they chose, never one from Google, whose name and photo we have
 * promised not to use.
 */
export function ProfileLink() {
  const router = useRouter();
  const { profile } = useApp();
  const guest = useGuest();
  return (
    <View style={styles.corner}>
      {guest && (
        <Pressable
          onPress={() => router.push('/account')}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.login, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.loginText} numberOfLines={1}>Log in</Text>
        </Pressable>
      )}
      <Pressable
        onPress={() => router.push('/profile')}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Profile and settings"
      >
        <Avatar avatar={profile.avatar} size={38} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  corner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  login: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.goldFill,
  },
  loginText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.text },
});
