import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FitWord } from '@/components/FitWord';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './Button';
import { ExampleSentence } from './ExampleSentence';
import { LevelMeter } from './LevelMeter';
import { RarityLabel } from './RarityLabel';
import { rarityOf } from '@/data/rarity';
import { Relatives } from './Relatives';
import { TierBadge } from './TierBadge';
import { colors, maxContentWidth, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import type { CollectedWord } from '@/types/models';
import { daysSince, nextStep } from '@/data/retention';

interface WordDetailSheetProps {
  word: CollectedWord | null;
  onClose: () => void;
}

export function WordDetailSheet({ word: opened, onClose }: WordDetailSheetProps) {
  const insets = useSafeAreaInsets();
  // Relatives followed from the word it opened on, the latest last.
  const [trail, setTrail] = useState<CollectedWord[]>([]);
  useEffect(() => setTrail([]), [opened]);
  const word = opened && (trail[trail.length - 1] ?? opened);
  // Seen from the moment it opens until it closes.
  const { lookedAt } = useApp();
  const showing = word?.word;
  useEffect(() => {
    if (!showing) return;
    lookedAt(showing);
    return () => lookedAt(showing);
  }, [showing, lookedAt]);
  const from = trail.length > 0 ? (trail[trail.length - 2] ?? opened) : null;
  return (
    <Modal
      visible={word !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
      />
      {word && (
        <View
          style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}
          accessibilityViewIsModal
        >
          <View style={styles.handle} />

          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 4 }}
          >
          {from && (
            <Pressable
              onPress={() => setTrail((t) => t.slice(0, -1))}
              hitSlop={10}
              style={styles.back}
              accessibilityRole="button"
              accessibilityLabel={`Back to ${from.word}`}
            >
              <Text style={styles.backText}>‹ {from.word.toLowerCase()}</Text>
            </Pressable>
          )}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <FitWord word={word.word} style={styles.word} />
              <View style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <TierBadge tier={word.mastery} />
                <RarityLabel word={word.word} size={13} />
                {/* Beside the name it explains, not under the meaning as if part of it. */}
                {rarityOf(word.word) === 'Arcane' && <Text style={styles.arcane}>Beyond the SAT</Text>}
              </View>
            </View>
          </View>

          <View style={{ marginTop: 12 }}>
            <LevelMeter tier={word.mastery} thick={6} />
          </View>

          <Text style={styles.definition}>{word.definition}</Text>
          <ExampleSentence word={word} style={styles.example} />
          <Relatives
            word={word.word}
            style={styles.family}
            onOpen={(w) => setTrail((t) => [...t, w])}
          />

          {word.mastery === 'new' && (
            <Text style={styles.beyond}>
              Its crossings filled it in, so we don't know yet if you know it.
            </Text>
          )}
          <Text style={styles.history}>{history(word)}</Text>
          </ScrollView>

          <Text style={styles.next}>{nextStep(word, Date.now(), true)}</Text>
          <View style={styles.actions}>
            {/* No practice from here: the meaning is on screen. */}
            <Button label="Close" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          </View>
        </View>
      )}
    </Modal>
  );
}

const ago = (iso: string): string => {
  const days = daysSince(iso);
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};

/** "Collected 3 days ago · 2 reviews, the last yesterday" */
function history(w: CollectedWord): string {
  const got = `Collected ${ago(w.collectedAt)}`;
  if (w.reviewCount === 0 || !w.lastReviewAt) return got;
  return w.reviewCount === 1
    ? `${got} · reviewed ${ago(w.lastReviewAt)}`
    : `${got} · ${w.reviewCount} reviews, the last ${ago(w.lastReviewAt)}`;
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    marginTop: 'auto',
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.modal,
    borderTopRightRadius: radius.modal,
    padding: 20,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: colors.border,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  word: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.text,
    letterSpacing: 0.5,
  },
  definition: {
    fontFamily: fonts.serif,
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
    marginTop: 14,
  },
  back: { alignSelf: 'flex-start', paddingBottom: 10 },
  backText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textMuted },
  history: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 14 },
  arcane: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginLeft: -3 },
  beyond: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 6 },
  example: { marginTop: 8 },
  family: { marginTop: 8 },
  next: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.masteryMasteredLight,
    marginTop: 14,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
  },
});
