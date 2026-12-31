export const colors = {
  bg: '#0D1B2A',
  surface: '#132236',
  card: '#16293D',
  border: 'rgba(255,255,255,0.07)',

  text: '#FFFFFF',
  /** Sentences, a step quieter than headings. */
  textSoft: 'rgba(255,255,255,0.8)',
  textMuted: 'rgba(255,255,255,0.62)',
  textDim: 'rgba(255,255,255,0.45)',

  /** Empty parts of bars, dots and counters. */
  track: 'rgba(255,255,255,0.12)',

  // A line and a fill of each, for a card that belongs to something: gold is the
  // main action and anything selected, purple packs earned and mastery, mint done,
  // blue rest and savers, orange the streak.
  goldLine: 'rgba(255,229,102,0.4)',
  goldFill: 'rgba(255,229,102,0.08)',
  purpleLine: 'rgba(168,85,247,0.4)',
  purpleFill: 'rgba(168,85,247,0.1)',
  mintLine: 'rgba(52,211,153,0.4)',
  mintFill: 'rgba(52,211,153,0.1)',
  blueLine: 'rgba(96,165,250,0.4)',
  blueFill: 'rgba(96,165,250,0.1)',
  orangeLine: 'rgba(255,107,53,0.4)',
  orangeFill: 'rgba(255,107,53,0.12)',
  /** Text on a gold button. */
  onGold: '#3A2A00',

  yellow: '#FFE566',
  yellowDark: '#F5A623',
  orange: '#FF6B35',
  mint: '#34D399',
  red: '#EF4444',
  redLight: '#FCA5A5',

  masteryNew: '#60A5FA',
  untested: '#A3B3C7',
  masteryLearning: '#F97316',
  masteryFamiliar: '#EAB308',
  masteryStrong: '#22C55E',
  masteryMastered: '#A855F7',
  masteryMasteredLight: '#D8B4FE',
  // A mastered word that was learned here: near enough to purple to belong to it.
  learnedHere: '#F0ABFC',

  cellBg: '#F8F5EE',
  cellSelected: '#FFD84C',
  cellSelectedBorder: '#E8A800',
  cellWordHighlight: '#C9E8FF',
  cellWordHighlightBorder: '#8DC8E8',
  cellDone: '#D8F3E5',
  cellBlack: '#1a1a1a',
  cellBorder: '#BBBBBB',
  cellNumberText: '#777',
  cellLetterText: '#111',
} as const;

/**
 * The layout is phone-first. On an iPad or a desktop browser, letting it
 * stretch to full width blows the crossword cells up to ~98pt and strands
 * text across the screen, so content is capped and centred while the
 * background art still fills the window.
 */
export const maxContentWidth = 520;

/**
 * That centred column, for what is inside a scroll view (its contentContainerStyle)
 * or beside one. Never the scroll view itself: it has to fill the window, or
 * scrolling with the pointer or a finger beside the column does nothing.
 */
export const column = { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' } as const;

export const spacing = {
  screen: 14,
  cardGap: 8,
  sectionGap: 12,
} as const;

export const radius = {
  cell: 2,
  pill: 6,
  button: 13,
  card: 14,
  cardLarge: 20,
  modal: 20,
} as const;

export const shadows = {
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  toast: {
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  gold: {
    shadowColor: '#F5A623',
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
} as const;

import type { MasteryTier } from '@/types/models';

export const masteryColor: Record<MasteryTier, string> = {
  new: colors.untested,
  learning: colors.masteryLearning,
  familiar: colors.masteryFamiliar,
  strong: colors.masteryStrong,
  mastered: colors.masteryMastered,
};
