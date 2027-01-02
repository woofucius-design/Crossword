import React, { useEffect, useMemo } from 'react';
import { Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Button } from '@/components/Button';
import { Difficulty } from '@/components/Difficulty';
import { getPuzzle, packs } from '@/data/puzzles';
import { packUnlocked } from '@/theme/haptics';
import { packGoal } from '@/data/packs';
import { useApp } from '@/stores/AppStore';
import { colors, column, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** When things happen, in ms from opening. */
const POP = 950;
const DEAL = POP + 380;
const WORDS = DEAL + 620;

const SPARKS = 28;
const SPARK_COLORS = [colors.yellow, colors.masteryMasteredLight, colors.mint, colors.cellBg, colors.orange];

/**
 * A pack opening: it drops in locked, the lock gives way, and its puzzles are dealt
 * out. Shown once for each pack, wherever `ready` says the player has stopped doing
 * something else: the end of a quiz or a puzzle, or Home. Never in the middle.
 */
export function PackUnlocked({ ready, onPlay }: { ready: boolean; onPlay: (id: string) => void }) {
  const { packs: open, settings, updateSettings } = useApp();
  const seen = settings.packCelebrated ?? 0;
  const show = ready && open > seen;
  // The numbers stay while it fades out, when nothing is new any more.
  const last = useSharedPack(show ? open : undefined, seen);
  if (!last) return null;
  const close = () => updateSettings({ packCelebrated: open, packSeen: Math.max(open, settings.packSeen) });
  return (
    <Modal visible={show} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <Scene
        key={last.pack}
        pack={last.pack}
        many={last.many}
        onClose={close}
        onPlay={() => {
          close();
          onPlay(packs()[last.pack - 1][0]);
        }}
      />
    </Modal>
  );
}

function useSharedPack(open: number | undefined, seen: number) {
  const kept = React.useRef<{ pack: number; many: number }>(undefined);
  if (open !== undefined && kept.current?.pack !== open) kept.current = { pack: open, many: open - seen };
  return kept.current;
}

function Scene({ pack, many, onClose, onPlay }: { pack: number; many: number; onClose: () => void; onPlay: () => void }) {
  const still = useReducedMotion();
  const end = still ? 1 : 0;
  const drop = useSharedValue(end);
  const shake = useSharedValue(0);
  const pop = useSharedValue(end);
  const deal = useSharedValue(end);
  const words = useSharedValue(end);
  const ids = packs()[pack - 1];
  // On the shortest phones the pack is smaller, so that the buttons fit.
  const short = useWindowDimensions().height < 660;

  useEffect(() => {
    if (still) {
      packUnlocked();
      return;
    }
    drop.value = withSpring(1, { damping: 11, stiffness: 120 });
    shake.value = withDelay(
      480,
      withSequence(...[1, -1, 1, -1, 0].map((x) => withTiming(x, { duration: 75 }))),
    );
    pop.value = withDelay(POP, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
    deal.value = withDelay(DEAL, withTiming(1, { duration: 900, easing: Easing.linear }));
    words.value = withDelay(WORDS, withTiming(1, { duration: 350 }));
    const id = setTimeout(packUnlocked, POP);
    return () => clearTimeout(id);
    // Once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const box = useAnimatedStyle(() => ({
    opacity: Math.min(1, drop.value * 2),
    transform: [
      { translateY: interpolate(drop.value, [0, 1], [-160, 0]) },
      { rotate: `${shake.value * 5}deg` },
      { scale: interpolate(pop.value, [0, 0.12, 0.4, 1], [1, 1.14, 1, 1]) },
    ],
  }));
  const closed = useAnimatedStyle(() => ({ opacity: pop.value > 0 ? 0 : 1 }));
  const opened = useAnimatedStyle(() => ({
    opacity: pop.value > 0 ? 1 : 0,
    transform: [{ scale: interpolate(pop.value, [0, 0.2, 0.5, 1], [0.6, 1.35, 1, 1]) }],
  }));
  const glow = useAnimatedStyle(() => ({
    opacity: interpolate(pop.value, [0, 0.15, 1], [0, 0.9, 0.28]),
    transform: [{ scale: interpolate(pop.value, [0, 0.3, 1], [0.4, 1.25, 1.1]) }],
  }));
  const text = useAnimatedStyle(() => ({
    opacity: words.value,
    transform: [{ translateY: interpolate(words.value, [0, 1], [14, 0]) }],
  }));

  return (
    <View style={styles.back} accessibilityViewIsModal>
      <View style={[column, styles.scene]}>
        <View style={[styles.stage, short && { height: 128, transform: [{ scale: 0.72 }] }]}>
          <Animated.View style={[styles.center, styles.halo, glow]}>
            {/* Rings of the same light, since a blur isn't to be had everywhere. */}
            {[300, 250, 200, 155].map((d) => (
              <View key={d} style={[styles.ring, { width: d, height: d, borderRadius: d / 2 }]} />
            ))}
          </Animated.View>
          {!still && Array.from({ length: SPARKS }, (_, i) => <Spark key={i} i={i} at={pop} />)}
          <Animated.View style={box}>
            <LinearGradient colors={['#A855F7', '#5B21B6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.box}>
              {/* The strip a pack is torn along. */}
              <View style={styles.strip} />
              <View style={styles.lock}>
                <Animated.View style={[StyleSheet.absoluteFill, styles.center, closed]}>
                  <Ionicons name="lock-closed" size={34} color="#fff" />
                </Animated.View>
                <Animated.View style={[StyleSheet.absoluteFill, styles.center, opened]}>
                  <Ionicons name="lock-open" size={34} color={colors.yellow} />
                </Animated.View>
              </View>
              <Text style={styles.boxText}>PACK</Text>
              <Text style={styles.boxNumber}>{pack}</Text>
            </LinearGradient>
          </Animated.View>
        </View>

        <View style={[styles.tiles, short && { marginTop: 8 }]}>
          {ids.map((id, i) => (
            <Dealt key={id} id={id} i={i} of={ids.length} at={deal} />
          ))}
        </View>

        <Animated.View style={[styles.words, short && { marginTop: 12 }, text]}>
          <Text style={styles.title} accessibilityRole="header">
            {many > 1 ? `Packs ${pack - many + 1} to ${pack} unlocked!` : `Pack ${pack} unlocked!`}
          </Text>
          <Text style={styles.body}>
            {packGoal(pack - 1)} words mastered. {ids.length * many} new puzzles are yours.
          </Text>
          <Button label={`Play Pack ${pack}`} icon="play" onPress={onPlay} style={{ alignSelf: 'stretch', marginTop: 18 }} />
          <Button label="Later" variant="ghost" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </Animated.View>
      </View>
    </View>
  );
}

/** One of the pack's puzzles, dealt from the pack to its place. */
function Dealt({ id, i, of, at }: { id: string; i: number; of: number; at: SharedValue<number> }) {
  const puzzle = getPuzzle(id);
  const from = (i / of) * 0.55;
  const style = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (at.value - from) / 0.45));
    // Past its place and back, like a card thrown on a table.
    const e = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
    return {
      opacity: Math.min(1, t * 4),
      transform: [
        { translateY: (1 - e) * -(120 + 60 * Math.floor(i / 3)) },
        { translateX: (1 - e) * (1 - (i % 3)) * 100 },
        { rotate: `${(1 - e) * (i % 2 ? 24 : -24)}deg` },
        { scale: 0.4 + 0.6 * e },
      ],
    };
  });
  return (
    <Animated.View style={[styles.tile, style]}>
      <Text style={styles.size}>{puzzle.size.cols}×{puzzle.size.rows}</Text>
      <Text style={styles.level}><Difficulty of={puzzle} /></Text>
    </Animated.View>
  );
}

/** A crossword square thrown out as the lock goes. */
function Spark({ i, at }: { i: number; at: SharedValue<number> }) {
  const way = useMemo(() => {
    const angle = (i / SPARKS) * 2 * Math.PI + (i % 3) * 0.13;
    const far = 125 + ((i * 37) % 85);
    return { x: Math.cos(angle) * far, y: Math.sin(angle) * far * 0.8 - 20, turn: ((i * 71) % 360) - 180, size: 8 + ((i * 5) % 9) };
  }, [i]);
  const style = useAnimatedStyle(() => ({
    opacity: at.value === 0 ? 0 : interpolate(at.value, [0, 0.55, 1], [1, 1, 0]),
    transform: [
      { translateX: way.x * at.value },
      // Out, then down a little.
      { translateY: way.y * at.value + 70 * at.value * at.value },
      { rotate: `${way.turn * at.value}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        styles.spark,
        { width: way.size, height: way.size, backgroundColor: SPARK_COLORS[i % SPARK_COLORS.length] },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(6,12,22,0.94)', justifyContent: 'center' },
  scene: { paddingHorizontal: spacing.screen + 8, alignItems: 'center' },
  stage: { height: 210, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 300, height: 300 },
  ring: { position: 'absolute', backgroundColor: 'rgba(168,85,247,0.17)' },
  spark: { position: 'absolute', borderRadius: 2 },
  box: {
    width: 124,
    height: 164,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    overflow: 'hidden',
  },
  strip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderBottomWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.45)',
  },
  lock: { width: 60, height: 46, marginTop: 14 },
  boxText: { fontFamily: fonts.bodyExtra, fontSize: 13, letterSpacing: 2, color: 'rgba(255,255,255,0.85)', marginTop: 4 },
  boxNumber: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, color: '#fff' },
  tiles: { alignSelf: 'center', width: '100%', maxWidth: 330, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16 },
  tile: {
    // Three to a row at any width.
    width: '30.5%',
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.purpleLine,
    backgroundColor: colors.card,
  },
  size: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  level: { fontFamily: fonts.bodyBold, fontSize: 13, marginTop: 1 },
  words: { alignSelf: 'stretch', alignItems: 'center', marginTop: 22 },
  title: { fontFamily: fonts.display, fontSize: 28, color: colors.text, textAlign: 'center' },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textSoft, textAlign: 'center', marginTop: 4 },
});
