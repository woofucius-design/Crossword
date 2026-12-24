/** Each name is an exact cut. Never add fontStyle or fontWeight on top:
 *  Android would synthesise the style a second time over the real glyphs. */
export const fonts = {
  display: 'SpaceGrotesk-Bold',
  displayMedium: 'SpaceGrotesk-Medium',
  body: 'Nunito-Regular',
  bodyBold: 'Nunito-Bold',
  bodyExtra: 'Nunito-ExtraBold',
  serif: 'Lora-Regular',
  serifItalic: 'Lora-Italic',
} as const;
