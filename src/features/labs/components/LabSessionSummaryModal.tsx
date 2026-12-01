import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';
import { PracticalSession } from '@/types/attendance';
import { formatDateIndonesian, formatTime } from '@/utils/formatTime';

type SummaryTab = 'OPEN' | 'NOT_STARTED' | 'CLOSED';

export interface LabSessionSummaryModalProps {
  visible: boolean;
  onClose: () => void;
  ongoingSessions: PracticalSession[];
  upcomingSessions: PracticalSession[];
  closedSessions: PracticalSession[];
  rangeLabel: string;
}

/**
 * Layar mengambang (Modal) Ringkasan Sesi Praktikum yang dibuka dari satu tombol kecil
 * pada Dashboard Aslab agar halaman utama tetap ringkas dan tidak memakan banyak ruang.
 */
export function LabSessionSummaryModal({
  visible,
  onClose,
  ongoingSessions,
  upcomingSessions,
  closedSessions,
  rangeLabel,
}: LabSessionSummaryModalProps) {
  const [activeTab, setActiveTab] = useState<SummaryTab>('OPEN');

  const currentList =
    activeTab === 'OPEN'
      ? ongoingSessions
      : activeTab === 'NOT_STARTED'
      ? upcomingSessions
      : closedSessions;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={styles.backdropDismiss}
          onPress={onClose}
          accessibilityLabel="Tutup ringkasan sesi"
        />

        <View style={styles.modalCard}>
          <View style={styles.headerRow}>
            <View style={styles.headerCol}>
              <View style={styles.titleRow}>
                <Icon name="pulse-outline" size={19} color={Colors.primary} />
                <AppText variant="title" weight="bold">
                  Ringkasan Sesi Praktikum
                </AppText>
              </View>
              <AppText variant="caption" color={Colors.textMuted}>
                Cakupan waktu: {rangeLabel}
              </AppText>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Tutup modal ringkasan sesi"
              style={styles.closeBtn}
            >
              <Icon name="close" size={18} color={Colors.textSecondary} />
            </Pressable>
          </View>

          {/* Tab Kategori Status Sesi */}
          <View style={styles.tabRow}>
            <Pressable
              onPress={() => setActiveTab('OPEN')}
              style={[styles.tabBtn, activeTab === 'OPEN' && styles.tabBtnActive]}
            >
              <AppText
                variant="caption"
                weight="bold"
                color={
                  activeTab === 'OPEN' ? Colors.textWhite : Colors.textSecondary
                }
              >
                Berlangsung ({ongoingSessions.length})
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => setActiveTab('NOT_STARTED')}
              style={[
                styles.tabBtn,
                activeTab === 'NOT_STARTED' && styles.tabBtnActive,
              ]}
            >
              <AppText
                variant="caption"
                weight="bold"
                color={
                  activeTab === 'NOT_STARTED'
                    ? Colors.textWhite
                    : Colors.textSecondary
                }
              >
                Akan Datang ({upcomingSessions.length})
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => setActiveTab('CLOSED')}
              style={[
                styles.tabBtn,
                activeTab === 'CLOSED' && styles.tabBtnActive,
              ]}
            >
              <AppText
                variant="caption"
                weight="bold"
                color={
                  activeTab === 'CLOSED'
                    ? Colors.textWhite
                    : Colors.textSecondary
                }
              >
                Ditutup ({closedSessions.length})
              </AppText>
            </Pressable>
          </View>

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {currentList.length === 0 ? (
              <EmptyState
                title="Tidak Ada Sesi"
                message={`Belum ada sesi berstatus ${
                  activeTab === 'OPEN'
                    ? 'sedang berlangsung'
                    : activeTab === 'NOT_STARTED'
                    ? 'akan datang'
                    : 'sudah ditutup'
                } untuk filter aktif.`}
                iconName="calendar-outline"
              />
            ) : (
              currentList.map((session) => (
                <Card
                  key={session.id}
                  variant={session.status === 'OPEN' ? 'accent' : 'flat'}
                  padding="md"
                  style={styles.sessionCard}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.titleCol}>
                      <AppText variant="bodySm" weight="bold">
                        {session.courseName} (Kelas {session.classCode})
                      </AppText>
                      <AppText variant="caption" color={Colors.textSecondary}>
                        Asprak: {session.assistantName}
                      </AppText>
                    </View>
                    <Badge
                      label={
                        session.status === 'OPEN'
                          ? 'Berlangsung'
                          : session.status === 'NOT_STARTED'
                          ? 'Belum Mulai'
                          : 'Ditutup'
                      }
                      variant={
                        session.status === 'OPEN'
                          ? 'open'
                          : session.status === 'NOT_STARTED'
                          ? 'waiting'
                          : 'closed'
                      }
                      size="sm"
                      showDot={session.status !== 'CLOSED'}
                    />
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.inlineMeta}>
                      <Icon
                        name="location-outline"
                        size={13}
                        color={Colors.primary}
                      />
                      <AppText variant="caption" color={Colors.textMuted}>
                        {session.deliveryMode === 'ONLINE'
                          ? 'Daring'
                          : session.room}
                      </AppText>
                    </View>
                    <View style={styles.inlineMeta}>
                      <Icon
                        name="time-outline"
                        size={13}
                        color={Colors.primary}
                      />
                      <AppText variant="caption" color={Colors.textMuted}>
                        {formatDateIndonesian(session.date)} •{' '}
                        {session.timeSlot ||
                          (session.openedAt ? formatTime(session.openedAt) : '-')}
                      </AppText>
                    </View>
                  </View>
                </Card>
              ))
            )}
          </ScrollView>

          <CustomButton
            title="Tutup"
            variant="outline"
            size="sm"
            onPress={onClose}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  backdropDismiss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.midnight,
    opacity: 0.45,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '84%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.sm,
    ...Shadows.floatingNav,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  headerCol: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
  },
  tabBtnActive: {
    backgroundColor: Colors.primary,
  },
  listScroll: {
    flexGrow: 0,
  },
  listContent: {
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  sessionCard: {
    gap: Spacing.xs,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
