import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PackGoal } from '@/components/PackCard';
import { ScreenBackground } from '@/components/ScreenBackground';
import { colors, column, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { fmtClock, untilTomorrow } from '@/data/dates';
import { Difficulty } from '@/components/Difficulty';
import { dailyId, expertIds, extraPack, getPuzzle, hasExpert, packs as allPacks, pools, satCount, dims, sizeLabel, starterIds } from '@/data/puzzles';
import { packsLeft, puzzlesHad } from '@/data/draw';
import { Button } from '@/components/Button';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useGamesInProgress } from '@/hooks/useGamesInProgress';
import { useApp } from '@/stores/AppStore';

const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

/** Digits beside sizes are hard to read: "2 9×9, 6 11×11". */
const COUNTS: Record<number, string> = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight' };

/** Everything this player can play: today's puzzle, the starter pack, the
 *  bonus packs they've opened, and the dailies they showed up for. */
export default function PuzzlesScreen() {
  const openPuzzle = useOpenPuzzle();
  const { bank, solvedIds, completionFor, packs, drawn, completions, getPack } = useApp();
  const insets = useSafeAreaInsets();
  /** For a moment after a pack is drawn, so that a double tap gets one. */
  const [justGot, setJustGot] = useState(false);
  useEffect(() => {
    if (!justGot) return;
    const id = setTimeout(() => setJustGot(false), 1500);
    return () => clearTimeout(id);
  }, [justGot]);
  const started = useGamesInProgress();

  const today = dailyId();
  const starters = starterIds();
  const packIds = allPacks();
  const experts = expertIds();
  const extra = extraPack();
  const earlier = bank.filter((id) => id < today).sort().reverse();

  const daily = (id: string) => {
    const puzzle = getPuzzle(id);
    const isToday = id === today;
    const done = completionFor(id);
    return (
      <Pressable
        style={({ pressed }) => [
          styles.card,
          isToday && styles.cardToday,
          pressed && { opacity: 0.85 },
        ]}
        onPress={() => openPuzzle(id)}
        accessibilityRole="button"
      >
        <View style={[styles.numberBox, isToday && { backgroundColor: colors.yellow }]}>
          <Text style={[styles.numberText, isToday && { color: '#3A2A00' }]}>#{puzzle.number}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{isToday ? "Today's puzzle" : dayLabel(id)}</Text>
          <Text style={styles.cardMeta}>
            <Difficulty of={puzzle} /> · {sizeLabel(puzzle)} · {satCount(puzzle)} SAT words
            {hasExpert(puzzle) ? ' · Expert' : ''}
          </Text>
        </View>
        <Text
          style={[
            styles.status,
            done && { color: colors.mint },
            started.has(id) && { color: colors.yellow },
          ]}
        >
          {started.has(id) ? 'Resume →' : done ? `✓ ${fmtClock(done.durationSeconds)}` : 'Play →'}
        </Text>
      </Pressable>
    );
  };

  const tiles = (ids: string[]) => (
    <View style={styles.tiles}>
      {ids.map((id) => {
        const puzzle = getPuzzle(id);
        const done = completionFor(id);
        const open = started.has(id);
        return (
          <Pressable
            key={id}
            style={({ pressed }) => [
              styles.tile,
              done && styles.tileDone,
              open && styles.tileOpen,
              pressed && { opacity: 0.8 },
            ]}
            onPress={() => openPuzzle(id)}
            accessibilityRole="button"
            accessibilityLabel={`${puzzle.name}, ${sizeLabel(puzzle)}, ${puzzle.difficulty}, ${
              open ? 'in progress' : done ? 'solved' : 'not solved yet'
            }`}
          >
            <View style={styles.tileTop}>
              <Text style={styles.tileSize}>{dims(puzzle)}</Text>
              <View style={styles.tileCorner}>
                <Text style={styles.tileNumber}>#{puzzle.number}</Text>
                {done && <Ionicons name="checkmark-circle" size={17} color={colors.mint} />}
              </View>
            </View>
            {puzzle.kind !== 'expert' && (
              <Text style={styles.tileState}><Difficulty of={puzzle} /></Text>
            )}
            {hasExpert(puzzle) && (
              <Text style={[styles.expert, !!done?.expertSeconds && styles.expertDone]}>
                {done?.expertSeconds ? `Expert ✓ ${fmtClock(done.expertSeconds)}` : 'Expert clues'}
              </Text>
            )}
            {/* Not the same time twice, when the only solve was an Expert one. */}
            {(open || done?.expertSeconds !== done?.durationSeconds || !done) && (
              <Text style={[styles.tileState, open && { color: colors.yellow }]}>
                {open ? 'Resume' : done ? fmtClock(done.durationSeconds) : `${satCount(puzzle)} SAT words`}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );

  const header = (
    <>
      <Text style={styles.title}>My Puzzles</Text>
      <Text style={styles.subtitle}>
        {solvedIds.has(today)
          ? `Next daily in ${untilTomorrow()}. Replay anything below.`
          : 'Everyone gets the same puzzle each day.'}
      </Text>
      {daily(today)}

      {extra && (
        <>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>{extra.name}</Text>
            <Text style={styles.sectionNote}>
              {extra.ids.filter((id) => solvedIds.has(id)).length} of {extra.ids.length} solved
            </Text>
          </View>
          <Text style={styles.about}>{extra.about}</Text>
          {tiles(extra.ids)}
        </>
      )}

      {pools().map((pool) => {
        const mine = drawn.filter((d) => d.pool === pool.key);
        const more = packsLeft(pool, puzzlesHad(drawn, completions));
        const mix = Object.entries(pool.mix).map(([n, k]) => `${COUNTS[k] ?? k} ${n}×${n}`);
        const size = Object.values(pool.mix).reduce((a, b) => a + b);
        return (
          <React.Fragment key={pool.key}>
            <View style={styles.offer}>
              <Text style={styles.offerTitle}>
                {mine.length === 0 ? `${pool.name} pack` : `Another ${pool.name} pack`}
              </Text>
              <Text style={styles.offerBody}>
                {more > 0
                  ? `${size} ${pool.name.toLowerCase()} puzzles picked for you, never one you've had: ${mix.slice(0, -1).join(', ')} and ${mix.at(-1)}.`
                  : `You've had every ${pool.name.toLowerCase()} puzzle we can fill a pack with. More are on the way.`}
              </Text>
              {more > 0 && (
                <Button
                  label={justGot ? '✓ Added below' : mine.length === 0 ? `Get a ${pool.name} pack` : 'Get another'}
                  disabled={justGot}
                  onPress={() => setJustGot(getPack(pool.key))}
                  style={{ marginTop: 12 }}
                />
              )}
              {more > 0 && (
                <Text style={styles.offerNote}>Free while we try it out · {more} left for you</Text>
              )}
            </View>
            {/* The newest first. Under the button, which mustn't move: a second tap
                would open whatever took its place. */}
            {mine
              .map((d, i) => (
                <React.Fragment key={d.at}>
                  <View style={styles.sectionRow}>
                    <Text style={styles.section}>{pool.name} pack {i + 1}</Text>
                    <Text style={styles.sectionNote}>
                      {d.ids.filter((id) => solvedIds.has(id)).length} of {d.ids.length} solved
                    </Text>
                  </View>
                  {tiles(d.ids)}
                </React.Fragment>
              ))
              .reverse()}
          </React.Fragment>
        );
      })}

      <View style={styles.sectionRow}>
        <Text style={styles.section}>Starter pack</Text>
        <Text style={styles.sectionNote}>
          {starters.filter((id) => solvedIds.has(id)).length} of {starters.length} solved
        </Text>
      </View>
      {tiles(starters)}

      {packIds.slice(0, packs).map((ids, i) => (
        <React.Fragment key={i}>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>Pack {i + 1}</Text>
            <Text style={styles.sectionNote}>
              {ids.filter((id) => solvedIds.has(id)).length} of {ids.length} solved
            </Text>
          </View>
          {tiles(ids)}
        </React.Fragment>
      ))}
      {packs < packIds.length && (
        <>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>{packs === 0 ? 'Bonus packs' : 'Next pack'}</Text>
            <Text style={styles.sectionNote}>{packIds.length - packs} to open</Text>
          </View>
          <PackGoal />
        </>
      )}

      {experts.length > 0 && (
        <>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>For experts</Text>
            <Text style={styles.sectionNote}>Tricky clues, whole phrases</Text>
          </View>
          {tiles(experts)}
        </>
      )}

      <View style={styles.sectionRow}>
        <Text style={styles.section}>Your dailies</Text>
        {earlier.length > 0 && <Text style={styles.sectionNote}>{earlier.length} to keep</Text>}
      </View>
      {earlier.length === 0 && (
        <Text style={styles.empty}>
          Every day you open the app, that day's puzzle is yours to keep. Come back tomorrow and
          today's will be here.
        </Text>
      )}
    </>
  );

  return (
    <ScreenBackground floatingWords={false}>
      <FlatList
        data={earlier}
        keyExtractor={(id) => id}
        renderItem={({ item }) => daily(item)}
        ListHeaderComponent={header}
        contentContainerStyle={{
          ...column,
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: 28,
        }}
        showsVerticalScrollIndicator={false}
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 13.5,
    color: colors.textMuted,
    marginTop: 2,
    marginBottom: 14,
  },
  offer: {
    marginTop: 18,
    padding: 16,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.35)',
    backgroundColor: colors.card,
  },
  offerTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  offerBody: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: 'rgba(255,255,255,0.8)', marginTop: 4 },
  offerNote: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 9 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  section: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  sectionNote: { fontFamily: fonts.bodyBold, fontSize: 12.5, color: colors.textMuted },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    // Three to a row, and no stretching for one left over.
    maxWidth: '32.4%',
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  tileDone: { borderColor: 'rgba(52,211,153,0.35)', backgroundColor: 'rgba(52,211,153,0.08)' },
  tileOpen: { borderColor: 'rgba(255,229,102,0.45)' },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tileSize: { fontFamily: fonts.display, fontSize: 19, color: colors.text },
  tileCorner: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  tileNumber: { fontFamily: fonts.bodyBold, fontSize: 12.5, color: colors.textMuted },
  expert: {
    fontFamily: fonts.bodyBold,
    fontSize: 12.5,
    color: colors.masteryMasteredLight,
    marginTop: 1,
  },
  expertDone: { color: colors.mint },
  tileState: { fontFamily: fonts.body, fontSize: 12.5, color: colors.textMuted, marginTop: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 8,
  },
  cardToday: { borderColor: 'rgba(255,229,102,0.4)' },
  numberBox: {
    width: 46,
    height: 46,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  numberText: { fontFamily: fonts.display, fontSize: 13, color: colors.textMuted },
  cardTitle: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  cardMeta: { fontFamily: fonts.body, fontSize: 12.5, color: colors.textMuted, marginTop: 2 },
  status: { fontFamily: fonts.bodyExtra, fontSize: 13, color: colors.text },
  about: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.textMuted, marginTop: -4, marginBottom: 10 },
  empty: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
  },
});
