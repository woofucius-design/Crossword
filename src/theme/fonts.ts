/**
 * Font files for expo-font, keyed by the family names in typography.ts.
 *
 * Imported file by file on purpose: the packages' index modules require every
 * weight and italic, which bundles all 29 files for the 7 in use.
 */
export const fontAssets = {
  'Nunito-Regular': require('@expo-google-fonts/nunito/Nunito_400Regular.ttf'),
  'Nunito-Bold': require('@expo-google-fonts/nunito/Nunito_700Bold.ttf'),
  'Nunito-ExtraBold': require('@expo-google-fonts/nunito/Nunito_800ExtraBold.ttf'),
  'SpaceGrotesk-Medium': require('@expo-google-fonts/space-grotesk/SpaceGrotesk_500Medium.ttf'),
  'SpaceGrotesk-Bold': require('@expo-google-fonts/space-grotesk/SpaceGrotesk_700Bold.ttf'),
  'Lora-Regular': require('@expo-google-fonts/lora/Lora_400Regular.ttf'),
  'Lora-Italic': require('@expo-google-fonts/lora/Lora_400Regular_Italic.ttf'),
};
