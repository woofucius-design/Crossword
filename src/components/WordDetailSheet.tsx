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
import type { CollectedWord } from '@/types/models';
import { daysSince, nextStep } from '@/data/retention';

interface WordDetailSheetProps {
  word: CollectedWord | null;
  onClose: () => void;
}

const HOW_IT_STANDS: Record<CollectedWord['mastery'], string> = {
  new: "Its crossings filled it in, so we don't know yet if you know it.",
  learning: 'Still settling in.',
  familiar: 'Getting there.',
  strong: 'You know this well.',
  mastered: 'Locked in.',
};

export function WordDetailSheet({ word: opened, onClose }: WordDetailSheetProps) {
  const insets = useSafeAreaInsets();
  // Relatives followed from the word it opened on, the latest last.
  const [trail, setTrail] = useState<CollectedWord[]>([]);
  useEffect(() => setTrail([]), [opened]);
  const word = opened && (trail[trail.length - 1] ?? opened);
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
              </View>
            </View>
          </View>

          <View style={{ marginTop: 12 }}>
            <LevelMeter tier={word.mastery} thick={6} />
          </View>

          <Text style={styles.definition}>{word.definition}</Text>
          {rarityOf(word.word) === 'Arcane' && (
            <Text style={styles.beyond}>Beyond the SAT. You collect it because it's a good one.</Text>
          )}
          <ExampleSentence word={word} style={styles.example} />
          <Relatives
            word={word.word}
            style={styles.family}
            onOpen={(w) => setTrail((t) => [...t, w])}
          />

          <View style={styles.insight}>
            <Text style={styles.insightIcon}>🧠</Text>
            <Text style={styles.insightText}>
              {HOW_IT_STANDS[word.mastery]}{' '}
              {word.reviewCount === 0
                ? 'Not reviewed yet.'
                : `Reviewed ${word.reviewCount} ${word.reviewCount === 1 ? 'time' : 'times'} so far.`}
            </Text>
          </View>

          <View style={styles.statsRow}>
            <Stat label="Collected" value={`${daysSince(word.collectedAt)}d ago`} />
            <Stat label="Reviews" value={String(word.reviewCount)} />
            <Stat
              label="Last seen"
              value={
                word.lastReviewAt ? `${daysSince(word.lastReviewAt)}d ago` : 'Never'
              }
            />
          </View>
          </ScrollView>

          <Text style={styles.next}>{nextStep(word)}</Text>
          <View style={styles.actions}>
            {/* No practice from here: the meaning is on screen. */}
            <Button label="Close" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          </View>
        </View>
      )}
    </Modal>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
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
    fontSize: 30,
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
  beyond: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 6 },
  example: { marginTop: 8 },
  family: { marginTop: 8 },
  insight: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: 12,
    marginTop: 14,
  },
  insightIcon: { fontSize: 15 },
  insightText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
    lineHeight: 17,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    paddingVertical: 12,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 14,
    color: colors.text,
  },
  statLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginTop: 3,
  },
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
