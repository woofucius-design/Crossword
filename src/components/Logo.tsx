import React, { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  interpolate,
  makeMutable,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { select } from '@/theme/haptics';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** DEX down and XWORD across, sharing the X: the name is a crossword. In the order it
 *  is filled in. */
const TILES = [
  ['D', 0, 0], ['E', 1, 0], ['X', 2, 0], ['W', 2, 1], ['O', 2, 2], ['R', 2, 3], ['D', 2, 4],
] as const;
const X = 2;

/** When things happen, in ms. Everything runs off one clock. */
const STEP = 75;
const GOLD = TILES.length * STEP + 130;
const WAVE = GOLD + 140;
const DONE = WAVE + (TILES.length - 1) * 55 + 300;

const gapOf = (size: number) => size * 0.08;
const widthOf = (size: number) => size * 5 + gapOf(size) * 4;
const heightOf = (size: number) => size * 3 + gapOf(size) * 2;

function clamp(n: number): number {
  'worklet';
  return Math.min(1, Math.max(0, n));
}

function Tile({ i, size, clock }: { i: number; size: number; clock: SharedValue<number> }) {
  const [letter, row, col] = TILES[i];
  const at = size + gapOf(size);
  const style = useAnimatedStyle(() => {
    const t = clock.value;
    // Dropped in with a little too much force, then a wave along the word.
    const a = clamp((t - i * STEP) / 230);
    const wave = Math.sin(Math.PI * clamp((t - WAVE - i * 55) / 300));
    const cheer = i === X ? Math.sin(Math.PI * clamp((t - GOLD) / 300)) : 0;
    return {
      opacity: clamp(a * 3),
      transform: [
        { translateY: -size * 0.3 * wave - size * 0.5 * (1 - a) },
        { scale: (a < 0.7 ? 0.4 + (a / 0.7) * 0.72 : 1.12 - ((a - 0.7) / 0.3) * 0.12) + cheer * 0.3 },
      ],
    };
  });
  const gold = useAnimatedStyle(() => ({ opacity: clamp((clock.value - GOLD) / 130) }));
  const box = { borderRadius: size * 0.14 };
  return (
    <Animated.View
      style={[
        styles.tile, box,
        // The X in front, for when it grows.
        { width: size, height: size, left: col * at, top: row * at, zIndex: i === X ? 1 : 0 },
        style,
      ]}
    >
      {i === X && (
        <Animated.View style={[StyleSheet.absoluteFill, gold]}>
          <LinearGradient colors={['#FFE566', '#F5A623']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, box]} />
        </Animated.View>
      )}
      <Text allowFontScaling={false} style={[styles.letter, { fontSize: size * 0.68, lineHeight: size }]}>{letter}</Text>
    </Animated.View>
  );
}

function Tiles({ size, clock }: { size: number; clock: SharedValue<number> }) {
  return (
    <View style={{ width: widthOf(size), height: heightOf(size) }}>
      {TILES.map((_, i) => (
        <Tile key={i} i={i} size={size} clock={clock} />
      ))}
    </View>
  );
}

const run = (ms: number) => ({ duration: ms, easing: Easing.linear });

const SMALL = 17;
/** Where the logo on Home is, for the opening to land on. */
let spot: { x: number; y: number } | undefined;
/** 0 while the opening's logo is still on its way there, so that there is only one. */
const landed = makeMutable(1);

/** The logo at the top of Home, with the day in the corner it leaves free. A tap sends
 *  a wave through it. */
export function HomeLogo({ note }: { note: string }) {
  const still = useReducedMotion();
  const clock = useSharedValue(DONE);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const shown = useAnimatedStyle(() => ({ opacity: landed.value }));
  return (
    <Pressable
      onPress={() => {
        if (still) return;
        select();
        clock.value = GOLD;
        clock.value = withTiming(DONE, run(DONE - GOLD));
      }}
      hitSlop={8}
      accessibilityRole="image"
      accessibilityLabel={`Dexword. ${note}`}
    >
      <View
        ref={ref}
        onLayout={() => ref.current?.measureInWindow((x, y) => (spot = { x, y }))}
        style={{ width: widthOf(SMALL) }}
      >
        <Animated.View style={shown}>
          <Tiles size={SMALL} clock={clock} />
        </Animated.View>
        {/* Wider than the logo, which would otherwise cut it short. */}
        <View style={styles.note} pointerEvents="none">
          <Text style={styles.noteText}>{note}</Text>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * The first opening of the day: the logo fills itself in like a crossword, then flies
 * up to its place on Home. About two seconds, and a tap skips the rest.
 */
export function Opening({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(66, (width - 64) / 5.4);
  const clock = useSharedValue(0);
  const away = useSharedValue(0);
  const left = useRef(false);

  const leave = () => {
    if (left.current) return;
    left.current = true;
    away.value = withTiming(1, { duration: 380, easing: Easing.inOut(Easing.cubic) }, (ended) => {
      if (!ended) return;
      landed.value = 1;
      runOnJS(onDone)();
    });
  };
  useEffect(() => {
    landed.value = 0;
    clock.value = withDelay(60, withTiming(DONE, run(DONE)));
    const id = setTimeout(leave, 60 + DONE + 380);
    return () => {
      clearTimeout(id);
      landed.value = 1;
    };
    // Once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const back = useAnimatedStyle(() => ({ opacity: 1 - clamp((away.value - 0.35) / 0.65) }));
  const logo = useAnimatedStyle(() => {
    const to = spot ?? { x: width / 2 - widthOf(SMALL) / 2, y: 24 };
    const dx = to.x + widthOf(SMALL) / 2 - width / 2;
    const dy = to.y + heightOf(SMALL) / 2 - height / 2;
    return {
      transform: [
        { translateX: dx * away.value },
        { translateY: dy * away.value },
        { scale: interpolate(away.value, [0, 1], [1, SMALL / size]) },
      ],
    };
  });
  const words = useAnimatedStyle(() => ({
    opacity: clamp((clock.value - WAVE) / 260) * (1 - clamp(away.value * 4)),
    transform: [{ translateY: interpolate(clamp((clock.value - WAVE) / 260), [0, 1], [10, 0]) }],
  }));

  return (
    <Pressable
      style={[StyleSheet.absoluteFill, styles.center, { zIndex: 10 }]}
      onPress={leave}
      accessibilityRole="button"
      accessibilityLabel="Dexword. Tap to go on"
    >
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }, back]} />
      <Animated.View style={logo}>
        <Tiles size={size} clock={clock} />
      </Animated.View>
      <Animated.View style={[styles.words, { top: height / 2 + heightOf(size) / 2 + 26 }, words]} pointerEvents="none">
        <Text style={styles.line}>The crossword that knows{'\n'}which words you know.</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { position: 'absolute', backgroundColor: colors.cellBg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  letter: { fontFamily: fonts.display, color: '#111', textAlign: 'center' },
  // Beside the D and E, above the word.
  note: { position: 'absolute', left: SMALL + 11, top: 8, width: 240 },
  noteText: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted },
  center: { alignItems: 'center', justifyContent: 'center' },
  words: { position: 'absolute', left: 24, right: 24 },
  line: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25, color: colors.textSoft, textAlign: 'center' },
});
