import type { UserProfile } from '@/types/models';

/**
 * The profile a player has before they tell us anything about themselves.
 * Onboarding is optional and comes after a first solve, so every screen has
 * to render against this.
 */
export function guestProfile(): UserProfile {
  return {
    id: 'local',
    username: 'Player',
    avatar: 'owl',
    goal: '1400+',
    testDate: 'unsure',
    level: 'Beginner',
    streak: 0,
    classId: undefined,
    createdAt: new Date().toISOString(),
  };
}
