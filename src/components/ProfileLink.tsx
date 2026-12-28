import React from 'react';
import { Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '@/stores/AppStore';
import { Avatar } from './Avatar';

/** The way to the profile and settings, in the same corner of every tab. */
export function ProfileLink() {
  const router = useRouter();
  const { profile } = useApp();
  return (
    <Pressable
      onPress={() => router.push('/profile')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Profile and settings"
    >
      <Avatar avatar={profile.avatar} size={38} />
    </Pressable>
  );
}
