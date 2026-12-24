import { Platform, Share } from 'react-native';

/**
 * Opens the share sheet, or copies where there isn't one, as in most desktop
 * browsers. Resolves to true only when the text was copied, so the caller can
 * say so. Closing the sheet is not an error.
 */
export async function shareMessage(message: string): Promise<boolean> {
  if (Platform.OS !== 'web') {
    await Share.share({ message }).catch(() => {});
    return false;
  }
  try {
    await navigator.share({ text: message });
    return false;
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return false;
    return (
      navigator.clipboard?.writeText(message).then(
        () => true,
        () => false,
      ) ?? false
    );
  }
}
