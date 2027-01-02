import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const accountConfig = url && key ? { url, key } : undefined;

/**
 * Accounts exist only where they are set up. The database may also be there only for solve
 * reports, so login has its own switch: `email` for codes by email alone, `on` for Google as
 * well. Google is for the website only: in an app it needs a library of its own, and on
 * iPhones Sign in with Apple beside it.
 */
const login = process.env.EXPO_PUBLIC_LOGIN;
export const accountsAvailable = !!accountConfig && (login === 'on' || login === 'email');
export const googleAvailable = accountsAvailable && login === 'on' && Platform.OS === 'web';

/** Where Supabase keeps the session on this device. */
export const SESSION_KEY = 'lexicon.auth';
