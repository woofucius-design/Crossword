/** Where players can write to, if the owner has given an address. Anyone can read it. */
const address = (process.env.EXPO_PUBLIC_CONTACT ?? '').trim();

/** The section every page of ours ends with. */
export const CONTACT: [string, string][] = address ? [['Contact', `Write to us at ${address}.`]] : [];
