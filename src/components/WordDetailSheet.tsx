import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './Button';
import { LevelMeter } from './LevelMeter';
import { TierBadge } from './TierBadge';
import { colors, maxContentWidth, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import type { CollectedWord } from '@/types/models';
import { localISODate } from '@/data/dates';
import { canProve, daysSince, readyTomorrow } from '@/data/retention';
import { useApp } from '@/stores/AppStore';

interface WordDetailSheetProps {
  word: CollectedWord | null;
  onClose: () => void;
  onPractice: (word: CollectedWord) => void;
  onProve: (word: CollectedWord) => void;
}

const HOW_IT_STANDS: Record<CollectedWord['mastery'], string> = {
  new: "Its crossings filled it in, so we don't know yet if you know it.",
  learning: 'Still settling in.',
  familiar: 'Getting there.',
  strong: 'You know this well.',
  mastered: 'Locked in.',
};

export function WordDetailSheet({ word, onClose, onPractice, onProve }: WordDetailSheetProps) {
  const { proofMisses } = useApp();
  const insets = useSafeAreaInsets();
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
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.word}>{word.word}</Text>
              <View style={{ marginTop: 6 }}>
                <TierBadge tier={word.mastery} />
              </View>
            </View>
          </View>

          <View style={{ marginTop: 12 }}>
            <LevelMeter tier={word.mastery} thick={6} />
          </View>

          <Text style={styles.definition}>{word.definition}</Text>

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

          {canProve(word, proofMisses, localISODate()) && (
            <Button
              label="Prove you know it"
              onPress={() => onProve(word)}
              style={{ marginTop: 14 }}
            />
          )}
          {readyTomorrow([word], proofMisses, localISODate()) > 0 && (
            <Text style={styles.tomorrow}>◆ You can master this one tomorrow.</Text>
          )}
          <View style={styles.actions}>
            <Button
              label="Practice Now"
              variant={canProve(word, proofMisses, localISODate()) ? 'secondary' : 'primary'}
              onPress={() => onPractice(word)}
              style={{ flex: 1 }}
            />
            <Button label="Close" variant="secondary" onPress={onClose} />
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
  tomorrow: {
    marginTop: 14,
    fontFamily: fonts.bodyBold,
    fontSize: 13.5,
    color: colors.masteryMasteredLight,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
  },
});
