import React, { useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRootNavigationState, useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PackGoal } from '@/components/PackCard';
import { ScreenBackground } from '@/components/ScreenBackground';
import { ScreenTitle } from '@/components/ScreenTitle';
import { colors, column, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { fmtClock, untilTomorrow } from '@/data/dates';
import { Difficulty } from '@/components/Difficulty';
import { poolId, type PackedPool } from '@/data/corpus';
import { dailyId, expertIds, extraPack, getPuzzle, packs as allPacks, pools, dims, sizeLabel, starterIds, vocabIn } from '@/data/puzzles';
import { packsLeft, puzzlesHad } from '@/data/draw';
import type { DrawnPack, Puzzle } from '@/types/models';
import { Button } from '@/components/Button';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useGamesInProgress } from '@/hooks/useGamesInProgress';
import { useApp } from '@/stores/AppStore';
import { useAccount } from '@/account/AccountProvider';
import { price, useShop, type Shelf } from '@/shop/ShopProvider';

const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

/** Digits beside sizes are hard to read: "2 9×9, 6 11×11". */
const LEVELS = ['Easy', 'Medium', 'Hard', 'Expert'];
const levelOf = (pool: PackedPool) => LEVELS.indexOf(pool.name);

const COUNTS: Record<number, string> = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight' };

/** What a bought pack holds: "12 new hard puzzles, separate from your dailies and earned
 *  packs. Two 9×9, eight 11×11 and two 15×15." It promises new puzzles, not new words. */
const inPack = (size: number, level: string, mix: string[]): string => {
  const sizes = `${mix.slice(0, -1).join(', ')} and ${mix.at(-1)}`;
  return `${size} new ${level.toLowerCase()} puzzles, separate from your dailies and earned packs. ${sizes[0].toUpperCase()}${sizes.slice(1)}.`;
};

interface Group {
  key: string;
  title: string;
  ids: string[];
  about?: string;
}

/**
 * Everything this player can play: today's puzzle, how close the next pack is, the
 * packs they earned by mastering words, any extra ones they got, the Expert shelf,
 * and the dailies they showed up for. Earned and extra packs never mix: one is a
 * reward and the other, one day, something paid for.
 */
export default function PuzzlesScreen() {
  const openPuzzle = useOpenPuzzle();
  const { bank, solvedIds, completionFor, packs, drawn, completions, getPack, collectedWords } = useApp();
  const mastered = useMemo(
    () => new Set(collectedWords.filter((w) => w.mastery === 'mastered').map((w) => w.word)),
    [collectedWords],
  );
  const masteredIn = (p: Puzzle) => vocabIn(p).filter((w) => mastered.has(w)).length;
  const insets = useSafeAreaInsets();
  /** For a moment after a pack is drawn, so that a double tap gets one. */
  const [justGot, setJustGot] = useState<string>();
  useEffect(() => {
    if (!justGot) return;
    const id = setTimeout(() => setJustGot(undefined), 1500);
    return () => clearTimeout(id);
  }, [justGot]);
  const started = useGamesInProgress();
  const router = useRouter();
  const account = useAccount();
  const shop = useShop();
  const { look, expect } = shop;
  const { bought } = useLocalSearchParams<{ bought?: string }>();
  useFocusEffect(look);
  // Coming from another site this is the first page, and until the app has started the
  // address can't be changed.
  const booted = !!useRootNavigationState()?.key;
  useEffect(() => {
    if (!bought || !booted) return;
    // Back from paying. Out of the address, so that a reload doesn't wait again.
    expect(bought);
    router.setParams({ bought: '' });
  }, [bought, booted, expect, router]);
  const [buying, setBuying] = useState<string>();
  const [trouble, setTrouble] = useState<{ key: string; says: string }>();
  const purchase = async (key: string) => {
    if (account.status !== 'in') {
      router.push('/account');
      return;
    }
    setTrouble(undefined);
    setBuying(key);
    const says = await shop.buy(key);
    // When it works the page is already on its way out, so the button stays as it is.
    if (says) {
      setTrouble({ key, says });
      setBuying(undefined);
    }
  };
  /** Packs the player folded or unfolded by hand, on this visit. */
  const [unfolded, setUnfolded] = useState<Record<string, boolean>>({});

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
          <Text style={[styles.numberText, isToday && { color: colors.onGold }]}>#{puzzle.number}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{isToday ? "Today's puzzle" : dayLabel(id)}</Text>
          <Text style={styles.cardMeta}>
            <Difficulty of={puzzle} /> · {sizeLabel(puzzle)}
            {done && !started.has(id) ? '' : ` · ${vocabIn(puzzle).length} words`}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text
            style={[
              styles.status,
              done && { color: colors.mint },
              started.has(id) && { color: colors.yellow },
            ]}
          >
            {started.has(id) ? 'Resume' : done ? `✓ ${fmtClock(done.durationSeconds)}` : 'Play'}
          </Text>
          {done && !started.has(id) && (
            <Text style={[styles.tileState, styles.mastered]}>◆ {masteredIn(puzzle)} of {vocabIn(puzzle).length}</Text>
          )}
        </View>
        <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
      </Pressable>
    );
  };

  /** `said`: whatever is above them already gives their difficulty. */
  const tiles = (ids: string[], said = false) => (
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
              open ? 'in progress' : done ? `solved, ${masteredIn(puzzle)} of ${vocabIn(puzzle).length} words mastered` : 'not solved yet'
            }`}
          >
            <View style={styles.tileTop}>
              <Text style={styles.tileSize}>{dims(puzzle)}</Text>
              <Text style={styles.tileNumber}>#{puzzle.number}</Text>
            </View>
            {puzzle.kind !== 'expert' && !said && (
              <Text style={styles.tileState}><Difficulty of={puzzle} /></Text>
            )}
            <Text style={[styles.tileState, done && { color: colors.mint }, open && { color: colors.yellow }]}>
              {open ? 'Resume' : done ? `✓ ${fmtClock(done.durationSeconds)}` : `${vocabIn(puzzle).length} words`}
            </Text>
            {/* How well it went, then what it has left to teach. This one still moves. */}
            {done && (
              <Text style={[styles.tileState, styles.mastered]}>◆ {masteredIn(puzzle)} of {vocabIn(puzzle).length}</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );

  const finished = (ids: string[]) => ids.every((id) => solvedIds.has(id));
  const earned: Group[] = [
    { key: 'starters', title: 'Starter pack', ids: starters },
    ...packIds.slice(0, packs).map((ids, i) => ({ key: `pack-${i + 1}`, title: `Pack ${i + 1}`, ids })),
  ];

  /** A pack, folded once it is finished: there is more to play elsewhere. */
  const group = ({ key, title, ids, about }: Group, from: 'earned' | 'extra') => {
    const solved = ids.filter((id) => solvedIds.has(id)).length;
    const all = solved === ids.length;
    const open = unfolded[key] ?? !all;
    // A bought pack is all one difficulty, so its title says it once.
    const level = getPuzzle(ids[0]);
    const said = from === 'extra' && ids.every((id) => getPuzzle(id).difficulty === level.difficulty);
    return (
      <View key={key} style={[styles.pack, from === 'extra' && styles.packExtra]}>
        <Pressable
          onPress={() => setUnfolded((u) => ({ ...u, [key]: !open }))}
          style={({ pressed }) => [styles.packHead, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${title}, ${solved} of ${ids.length} solved`}
        >
          <Text style={styles.packTitle}>
            {said && title.startsWith(level.difficulty) ? (
              <>
                <Difficulty of={level} />
                {title.slice(level.difficulty.length)}
              </>
            ) : (
              title
            )}
          </Text>
          {all ? (
            <Text style={[styles.packCount, { color: colors.mint }]}>✓ All {ids.length} solved</Text>
          ) : (
            <Text style={styles.packCount}>
              {solved} of {ids.length} solved
            </Text>
          )}
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
        </Pressable>
        {open && about && <Text style={styles.about}>{about}</Text>}
        {open && tiles(ids, said)}
      </View>
    );
  };

  const onSale = [...pools()].sort((a, b) => levelOf(a) - levelOf(b));

  /** The way to get a pack of one difficulty, and the ones they have. */
  const forSale = (pool: PackedPool) => {
    const mine = drawn.filter((d) => d.pool === pool.key);
    const more = packsLeft(pool, puzzlesHad(drawn, completions));
    const mix = Object.entries(pool.mix).map(([n, k]) => `${COUNTS[k] ?? k} ${n}×${n}`);
    const size = Object.values(pool.mix).reduce((a, b) => a + b);
    return (
      <React.Fragment key={pool.key}>
        <View style={styles.offer}>
          <Text style={styles.offerTitle}>
            {mine.length > 0 && 'Another '}
            <Difficulty of={getPuzzle(poolId(pool.key, 0))} /> pack
          </Text>
          <Text style={styles.offerBody}>
            {more > 0
              ? inPack(size, pool.name, mix)
              : `You've had every ${pool.name.toLowerCase()} puzzle we can fill a pack with. More are on the way.`}
          </Text>
          {more > 0 && (
            <Button
              label={justGot === pool.key ? '✓ Added below' : mine.length === 0 ? `Get ${/^[AEIOU]/.test(pool.name) ? 'an' : 'a'} ${pool.name} pack` : 'Get another'}
              disabled={!!justGot}
              onPress={() => setJustGot(getPack(pool.key) ? pool.key : undefined)}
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
          .map((d, i) => group({ key: d.at, title: `${pool.name} pack ${i + 1}`, ids: d.ids }, 'extra'))
          .reverse()}
      </React.Fragment>
    );
  };

  /** The same for packs that cost money. What is in one is up to the server. */
  const inShop = (shelf: Shelf) => {
    const mine = drawn.filter((d) => d.pool === shelf.key);
    const size = Object.values(shelf.mix).reduce((a, b) => a + b);
    const mix = Object.entries(shelf.mix).map(([n, k]) => `${COUNTS[k] ?? k} ${n}×${n}`);
    return (
      <React.Fragment key={shelf.key}>
        <View style={styles.offer}>
          <Text style={styles.offerTitle}>
            {mine.length > 0 && 'Another '}
            <Difficulty of={{ difficulty: shelf.name as Puzzle['difficulty'] }} /> pack
          </Text>
          <Text style={styles.offerBody}>
            {shelf.left > 0
              ? inPack(size, shelf.name, mix)
              : `You have every ${shelf.name.toLowerCase()} puzzle we can fill a pack with. More are on the way.`}
          </Text>
          {shelf.left > 0 && (
            <>
              <Button
                label={buying === shelf.key ? 'Opening payment…' : `${mine.length > 0 ? 'Get another' : 'Get it'} for ${price(shelf)}`}
                disabled={!!buying}
                onPress={() => void purchase(shelf.key)}
                style={{ marginTop: 12 }}
              />
              <Text style={styles.offerNote}>
                {trouble?.key === shelf.key
                  ? trouble.says
                  : account.status === 'in'
                  ? 'Pay once, keep it for good. Under 18? Ask a parent first.'
                  : "You'll log in first, so it's yours on every device. Under 18? Ask a parent."}
              </Text>
            </>
          )}
        </View>
        {mine
          .map((d, i) => group({ key: d.at, title: `${shelf.name} pack ${i + 1}`, ids: d.ids }, 'extra'))
          .reverse()}
      </React.Fragment>
    );
  };
  /** Packs they own of a kind that is no longer sold, or while we can't ask what is. */
  const kept = (drawn as (DrawnPack & { name?: string })[]).filter(
    (d) => d.name && !shop.shelves.some((s) => s.key === d.pool),
  );

  const header = (
    <>
      <ScreenTitle
        title="Puzzles"
        sub={
          solvedIds.has(today)
            ? `Next daily in ${untilTomorrow()}. Replay anything below.`
            : 'Everyone gets the same puzzle each day.'
        }
      />
      {/* At the top: someone who has just paid mustn't have to look for it. */}
      {shop.arriving && (
        <View style={[styles.offer, styles.arrival]} accessibilityLiveRegion="polite">
          <Text style={styles.offerTitle}>
            {typeof shop.arriving === 'object' ? `Your ${shop.arriving.name} pack is here` : 'Thank you!'}
          </Text>
          <Text style={styles.offerBody}>
            {typeof shop.arriving === 'object'
              ? `${shop.arriving.ids.length} new puzzles, yours to keep. They're under Extra packs, below.`
              : shop.arriving === 'waiting'
              ? 'Picking your puzzles…'
              : "Your pack is taking longer than usual. It will show up here by itself, and if it can't, you get your money back."}
          </Text>
          {typeof shop.arriving === 'object' && !solvedIds.has(shop.arriving.ids[0]) && (
            <Button label="Play the first one" icon="play" onPress={() => openPuzzle((shop.arriving as DrawnPack).ids[0])} style={{ marginTop: 12 }} />
          )}
        </View>
      )}
      {daily(today)}

      <View style={{ marginTop: 6 }}>
        <PackGoal />
      </View>

      <GroupTitle
        icon="ribbon"
        tint={colors.masteryMasteredLight}
        title="Earned packs"
        note={packs === packIds.length ? 'All open' : undefined}
      />
      {completions.length > 0 && (
        <Text style={styles.legend}>
          Solved: <Text style={{ color: colors.mint }}>✓ your time</Text>,{' '}
          <Text style={styles.mastered}>◆ words mastered</Text>
        </Text>
      )}
      {[...earned.filter((g) => !finished(g.ids)), ...earned.filter((g) => finished(g.ids)).reverse()].map((g) =>
        group(g, 'earned'),
      )}

      {(kept.length > 0 || (shop.shelves.length > 0 && (packs > 0 || drawn.length > 0))) && (
        <>
          <GroupTitle icon="bag-handle" tint={colors.yellow} title="Extra packs" note="Any time you want more" />
          {shop.shelves.map(inShop)}
          {kept.map((d) =>
            group({ key: d.at, title: `${d.name} pack ${drawn.filter((x) => x.pool === d.pool).indexOf(d) + 1}`, ids: d.ids }, 'extra'),
          )}
        </>
      )}

      {/* Not before the first pack is earned: more is no use to someone just starting. */}
      {(extra || pools().length > 0) && (packs > 0 || drawn.length > 0) && (
        <>
          <GroupTitle icon="bag-handle" tint={colors.yellow} title="Extra packs" note="Any time you want more" />
          {/* Easy to Expert. Hard is one fixed pack for now, not drawn from a pool. */}
          {onSale.filter((pool) => levelOf(pool) <= 2).map(forSale)}
          {extra && group({ key: 'extra', title: extra.name, ids: extra.ids, about: extra.about }, 'extra')}
          {onSale.filter((pool) => levelOf(pool) > 2).map(forSale)}
        </>
      )}

      {experts.length > 0 && (
        <>
          <GroupTitle icon="flash" tint={colors.orange} title="For experts" note="Tricky clues, whole phrases" />
          {tiles(experts)}
        </>
      )}

      <GroupTitle
        icon="calendar"
        tint={colors.mint}
        title="Your dailies"
        note={earlier.length > 0 ? `${earlier.length} to keep` : undefined}
      />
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

function GroupTitle({
  icon,
  tint,
  title,
  note,
}: {
  icon: 'ribbon' | 'bag-handle' | 'flash' | 'calendar';
  tint: string;
  title: string;
  note?: string;
}) {
  return (
    <View style={styles.sectionRow}>
      <Ionicons name={icon} size={18} color={tint} />
      <Text style={styles.section} accessibilityRole="header">{title}</Text>
      {note && <Text style={styles.sectionNote}>{note}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  offer: {
    marginBottom: 10,
    padding: 16,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.goldFill,
  },
  offerTitle: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  offerBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.textSoft, marginTop: 4 },
  arrival: { borderColor: colors.mint, marginBottom: 12 },
  offerNote: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 9 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 20, marginBottom: 10 },
  section: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  sectionNote: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted, textAlign: 'right' },
  pack: {
    padding: 8,
    marginBottom: 10,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.purpleLine,
    backgroundColor: colors.purpleFill,
  },
  packExtra: { borderColor: colors.goldLine, backgroundColor: colors.goldFill },
  packHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34, paddingHorizontal: 4 },
  packTitle: { flex: 1, fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  packCount: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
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
    paddingVertical: 11,
    paddingHorizontal: 10,
  },
  tileDone: { borderColor: colors.mintLine, backgroundColor: colors.mintFill },
  tileOpen: { borderColor: colors.goldLine },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tileSize: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  tileNumber: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.textMuted },
  tileState: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 1 },
  mastered: { color: colors.masteryMasteredLight },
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
  cardToday: { borderColor: colors.goldLine },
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
  cardMeta: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  status: { fontFamily: fonts.bodyExtra, fontSize: 13, color: colors.text },
  about: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginBottom: 10, paddingHorizontal: 4 },
  legend: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginBottom: 10, paddingHorizontal: 4 },
  empty: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
  },
});
