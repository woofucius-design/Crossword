import React from 'react';
import { TextPage } from '@/components/TextPage';
import { CONTACT } from '@/contact';

/** Written for players. A lawyer should read it before the first sale. */
const SECTIONS: [string, string][] = [
  [
    'Playing',
    "Dexword is free to play, and you don't need an account. We work to keep it running and correct, but we can't promise that it always will be, or that it will raise a test score.",
  ],
  [
    'Extra packs',
    "A pack is a set of puzzles you pay for once. There's no subscription, and nothing renews. It belongs to your account and is for you to play, on any device you log in on, not to sell or copy. We pick the puzzles and lean towards words that are new to you, so two packs of the same kind hold different puzzles.",
  ],
  [
    'If you are under 18',
    'Ask a parent before you buy anything. Accounts are for people 13 and over.',
  ],
  [
    'Refunds',
    "Packs in the Android app are bought from Google Play. Within 48 hours you can ask Google for your money back, at play.google.com/store/account or in the Play Store app. After that, or if a pack is broken or never arrived, write to us. When a pack is refunded, it leaves your account. If we can't fill a pack you paid for, the money goes back without your asking. None of this limits the rights you have by law.",
  ],
  [
    'Your account',
    'You can delete it at any time under Profile, then Account. Your extra packs go with it, and deleting is not a refund.',
  ],
  [
    'The SAT',
    'SAT® is a trademark of the College Board, which is not affiliated with and does not endorse Dexword.',
  ],
];

export default function TermsScreen() {
  return <TextPage title="Terms and refunds" sections={[...SECTIONS, ...CONTACT]} />;
}
