import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const accountConfig = url && key ? { url, key } : undefined;

/**
 * Accounts exist only where they are set up, and for now only on the web. The
 * phone apps need Sign in with Apple beside Google before they can have them. The database
 * may also be there only for solve reports, so login has its own switch: `email` for
 * codes by email alone, `on` for Google as well.
 */
const login = process.env.EXPO_PUBLIC_LOGIN;
export const accountsAvailable =
  Platform.OS === 'web' && !!accountConfig && (login === 'on' || login === 'email');
export const googleAvailable = accountsAvailable && login === 'on';

/** Where Supabase keeps the session in this browser. */
export const SESSION_KEY = 'lexicon.auth';
