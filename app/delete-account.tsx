import React from 'react';
import { useRouter } from 'expo-router';
import { accountsAvailable } from '@/account/config';
import { Button } from '@/components/Button';
import { TextPage } from '@/components/TextPage';
import { CONTACT } from '@/contact';

/**
 * Google Play links here from the app's listing: how to delete an account, also for someone
 * who no longer has the app. What it promises is what `delete_own_account` does.
 */
const SECTIONS: [string, string][] = [
  [
    'How to delete it',
    '1. Log in, here or in the app, with the email address of the account.\n2. Open Profile, then Account.\n3. Tap Delete my account, then Delete it for good.\n\nIt happens at once. There is no waiting and nobody to write to.',
  ],
  [
    'What is deleted',
    'Your email address, your saved progress (words, solved puzzles, times and streak), your name, avatar, goal and test date, and your extra packs with the record of when you got them. None of it can be brought back.',
  ],
  [
    'What stays',
    "The copy of your progress on your own phone or browser, until you delete the app or clear the browser. If you bought a pack, the store that took the payment keeps its own record. Security logs at our provider can hold a record of logins for a short time.",
  ],
  [
    'Only how you solve',
    'If you agreed to share how you solve, you can delete just that, with or without an account: open Profile, and look under Share how I solve. Those reports carry no name or email, so they are not part of your account.',
  ],
];

export default function DeleteAccountScreen() {
  const router = useRouter();
  return (
    <TextPage title="Delete your Dexword account" sections={[...SECTIONS, ...CONTACT]}>
      {accountsAvailable && (
        <Button label="Go to my account" onPress={() => router.push('/account')} style={{ marginTop: 24 }} />
      )}
    </TextPage>
  );
}
