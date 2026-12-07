import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { CustomButton } from '@/components/ui/CustomButton';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { Colors, Radius, Shadows, Spacing, StatusLabel } from '@/constants/theme';
import { getEffectiveSessionStatus } from '@/store/rules';
import { PracticalSession } from '@/types/attendance';
import { formatDateIndonesian } from '@/utils/formatTime';
import {
  buildCalendarMonthCells,
  formatMonthYearIndonesian,
  getSessionDateKey,
  getTodayDateKey,
  groupSessionsByDate,
} from '@/utils/labCalendar';

export interface LabScheduleCalendarProps {
  visible: boolean;
  onClose: () => void;
  sessions: PracticalSession[];
  selectedDateKey: string | null;
  onSelectDateKey: (dateKey: string | null) => void;
}

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function LabScheduleCalendar({
  visible,
  onClose,
  sessions,
  selectedDateKey,
  onSelectDateKey,
}: LabScheduleCalendarProps) {
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const [viewCursor, setViewCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const cells = useMemo(
    () => buildCalendarMonthCells(viewCursor.year, viewCursor.month),
    [viewCursor.year, viewCursor.month]
  );

  const sessionsByDate = useMemo(() => groupSessionsByDate(sessions), [sessions]);

  const activeMonthPrefix = `${viewCursor.year}-${String(
    viewCursor.month + 1
  ).padStart(2, '0')}`;

  const activePreviewDateKey = selectedDateKey;

  const displayedSessions = useMemo(() => {
    if (activePreviewDateKey) {
      return sessionsByDate[activePreviewDateKey] ?? [];
    }
    return sessions
      .filter((s) => {
        const key = getSessionDateKey(s.date);
        return key ? key.startsWith(activeMonthPrefix) : false;
      })
      .sort((a, b) => {
        const keyA = getSessionDateKey(a.date) || '';
        const keyB = getSessionDateKey(b.date) || '';
        if (keyA !== keyB) return keyA.localeCompare(keyB);
        return (a.timeSlot || '').localeCompare(b.timeSlot || '');
      });
  }, [activePreviewDateKey, sessionsByDate, sessions, activeMonthPrefix]);

  const openOnPreview = displayedSessions.filter((s) => s.status === 'OPEN').length;
  const upcomingOnPreview = displayedSessions.filter(
    (s) => getEffectiveSessionStatus(s) === 'NOT_STARTED'
  ).length;
  const closedOnPreview = displayedSessions.filter(
    (s) => s.status === 'CLOSED'
  ).length;

  const handlePrevMonth = () => {
    setViewCursor((prev) =>
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setViewCursor((prev) =>
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    );
  };

  const handleJumpToday = () => {
    const now = new Date();
    setViewCursor({ year: now.getFullYear(), month: now.getMonth() });
    onSelectDateKey(todayKey);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissLayer} onPress={onClose} />

        <View style={styles.floatingCard}>
          {/* Header Modal + Close Button */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIconCircle}>
                <BoxIcon name="calendar" size={18} color={Colors.primary} />
              </View>
              <View style={styles.flexText}>
                <AppText variant="title" weight="bold">
                  Kalender Jadwal & Kondisi Lab
                </AppText>
                <AppText variant="caption" color={Colors.textMuted}>
                  Tekan tanggal untuk memantau kondisi dan memfilter dashboard
                </AppText>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Tutup kalender"
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Icon name="close" size={20} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Kontrol Bulan + Tombol Hari Ini */}
            <View style={styles.monthNavRow}>
              <Pressable
                onPress={handlePrevMonth}
                style={styles.navIconBtn}
                accessibilityRole="button"
                accessibilityLabel="Bulan sebelumnya"
              >
                <Icon name="chevron-back" size={18} color={Colors.text} />
              </Pressable>

              <View style={styles.monthTitleWrap}>
                <AppText variant="body" weight="bold">
                  {formatMonthYearIndonesian(viewCursor.year, viewCursor.month)}
                </AppText>
                <Pressable onPress={handleJumpToday} style={styles.todayBtn}>
                  <AppText variant="caption" weight="bold" color={Colors.primary}>
                    Hari Ini
                  </AppText>
                </Pressable>
              </View>

              <Pressable
                onPress={handleNextMonth}
                style={styles.navIconBtn}
                accessibilityRole="button"
                accessibilityLabel="Bulan berikutnya"
              >
                <Icon name="chevron-forward" size={18} color={Colors.text} />
              </Pressable>
            </View>

            {/* Nama Hari */}
            <View style={styles.weekHeaderRow}>
              {WEEKDAY_HEADERS.map((dayName) => (
                <View key={dayName} style={styles.weekHeaderCell}>
                  <AppText variant="caption" weight="bold" color={Colors.textMuted}>
                    {dayName}
                  </AppText>
                </View>
              ))}
            </View>

            {/* Grid Tanggal 6x7 */}
            <View style={styles.daysGrid}>
              {cells.map((cell) => {
                const daySessions = sessionsByDate[cell.dateKey] ?? [];
                const hasOpen = daySessions.some((s) => s.status === 'OPEN');
                const hasUpcoming = daySessions.some(
                  (s) => getEffectiveSessionStatus(s) === 'NOT_STARTED'
                );
                const hasClosed = daySessions.some((s) => s.status === 'CLOSED');

                const isSelected = selectedDateKey === cell.dateKey;
                const isToday = cell.dateKey === todayKey;

                return (
                  <Pressable
                    key={cell.dateKey}
                    onPress={() =>
                      onSelectDateKey(isSelected ? null : cell.dateKey)
                    }
                    style={[
                      styles.dayCell,
                      !cell.isCurrentMonth && styles.dayCellOutside,
                      isToday && !isSelected && styles.dayCellToday,
                      isSelected && styles.dayCellSelected,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight={
                        isSelected || isToday || daySessions.length > 0
                          ? 'bold'
                          : 'regular'
                      }
                      color={
                        isSelected
                          ? Colors.textWhite
                          : isToday
                          ? Colors.primary
                          : Colors.text
                      }
                    >
                      {cell.day}
                    </AppText>

                    <View style={styles.dotsRow}>
                      {hasOpen ? (
                        <View
                          style={[
                            styles.dot,
                            {
                              backgroundColor: isSelected
                                ? Colors.textWhite
                                : Colors.success,
                            },
                          ]}
                        />
                      ) : null}
                      {hasUpcoming ? (
                        <View
                          style={[
                            styles.dot,
                            {
                              backgroundColor: isSelected
                                ? Colors.textWhite
                                : Colors.warning,
                            },
                          ]}
                        />
                      ) : null}
                      {hasClosed ? (
                        <View
                          style={[
                            styles.dot,
                            {
                              backgroundColor: isSelected
                                ? Colors.textWhiteMuted
                                : Colors.textMuted,
                            },
                          ]}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* Legenda Status */}
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: Colors.success }]} />
                <AppText variant="caption" color={Colors.textMuted}>
                  Berlangsung
                </AppText>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: Colors.warning }]} />
                <AppText variant="caption" color={Colors.textMuted}>
                  Terjadwal
                </AppText>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: Colors.textMuted }]} />
                <AppText variant="caption" color={Colors.textMuted}>
                  Ditutup
                </AppText>
              </View>
            </View>

            {/* Kondisi & Jadwal pada Tanggal yang Ditekan */}
            <View style={styles.scheduleListBox}>
              <View style={styles.scheduleListHeader}>
                <AppText variant="bodySm" weight="bold" style={styles.flexText}>
                  {activePreviewDateKey
                    ? `Kondisi Tanggal — ${formatDateIndonesian(activePreviewDateKey)}`
                    : `Kondisi Bulan — ${formatMonthYearIndonesian(
                        viewCursor.year,
                        viewCursor.month
                      )}`}
                </AppText>
                {activePreviewDateKey ? (
                  <Pressable
                    onPress={() => onSelectDateKey(null)}
                    style={styles.resetDateChip}
                  >
                    <AppText variant="caption" weight="semibold" color={Colors.primary}>
                      Reset Tanggal
                    </AppText>
                  </Pressable>
                ) : null}
              </View>

              {/* Ringkasan Kondisi 3 Status */}
              <View style={styles.conditionBadgesRow}>
                <Badge
                  label={`${openOnPreview} Berlangsung`}
                  variant={openOnPreview > 0 ? 'open' : 'closed'}
                  size="sm"
                />
                <Badge
                  label={`${upcomingOnPreview} Terjadwal`}
                  variant={upcomingOnPreview > 0 ? 'waiting' : 'closed'}
                  size="sm"
                />
                <Badge
                  label={`${closedOnPreview} Ditutup`}
                  variant="closed"
                  size="sm"
                />
              </View>

              {displayedSessions.length === 0 ? (
                <View style={styles.emptyScheduleBox}>
                  <AppText variant="caption" color={Colors.textMuted}>
                    {activePreviewDateKey
                      ? 'Tidak ada jadwal praktikum terisi pada tanggal ini sesuai filter aktif.'
                      : 'Belum ada jadwal praktikum terisi pada bulan ini.'}
                  </AppText>
                </View>
              ) : (
                <View style={styles.scheduleItemsStack}>
                  {displayedSessions.map((session) => {
                    const effectiveStatus = getEffectiveSessionStatus(session);
                    const badgeVariant =
                      effectiveStatus === 'OPEN'
                        ? 'open'
                        : effectiveStatus === 'MISSED'
                        ? 'danger'
                        : effectiveStatus === 'NOT_STARTED'
                        ? 'waiting'
                        : 'closed';
                    const badgeLabel =
                      effectiveStatus === 'OPEN'
                        ? 'Berlangsung'
                        : effectiveStatus === 'MISSED'
                        ? StatusLabel.missed
                        : effectiveStatus === 'NOT_STARTED'
                        ? 'Terjadwal'
                        : 'Ditutup';

                    return (
                      <View key={session.id} style={styles.scheduleItem}>
                        <View style={styles.scheduleItemTop}>
                          <AppText
                            variant="bodySm"
                            weight="bold"
                            style={styles.flexText}
                          >
                            {session.courseName} (Kelas {session.classCode})
                          </AppText>
                          <Badge
                            label={badgeLabel}
                            variant={badgeVariant}
                            size="sm"
                            showDot
                          />
                        </View>
                        <AppText variant="caption" color={Colors.textSecondary}>
                          {session.deliveryMode === 'ONLINE'
                            ? 'Daring (Online)'
                            : session.room}{' '}
                          • {formatDateIndonesian(session.date)} • {session.timeSlot}
                        </AppText>
                        <AppText variant="caption" color={Colors.textMuted}>
                          Asprak: {session.assistantName}
                        </AppText>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <CustomButton
              title={
                selectedDateKey
                  ? 'Terapkan Tanggal & Tutup'
                  : 'Tutup Kalender'
              }
              variant="primary"
              size="md"
              onPress={onClose}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.midnightBorder,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  dismissLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  floatingCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    ...Shadows.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  headerIconCircle: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  btnPressed: {
    opacity: 0.75,
  },
  modalScroll: {
    paddingHorizontal: Spacing.md,
  },
  modalScrollContent: {
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  monthNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    padding: Spacing.xs,
  },
  monthTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  todayBtn: {
    paddingVertical: 3,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
  },
  navIconBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  weekHeaderRow: {
    flexDirection: 'row',
  },
  weekHeaderCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    paddingVertical: 3,
    gap: 2,
  },
  dayCellOutside: {
    opacity: 0.35,
  },
  dayCellToday: {
    borderWidth: 1.5,
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryBg,
  },
  dayCellSelected: {
    backgroundColor: Colors.primary,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 6,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  scheduleListBox: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: Spacing.sm,
    gap: Spacing.xs,
  },
  scheduleListHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  flexText: {
    flex: 1,
  },
  resetDateChip: {
    paddingVertical: 3,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
  },
  conditionBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  emptyScheduleBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    padding: Spacing.sm,
  },
  scheduleItemsStack: {
    gap: Spacing.xs,
  },
  scheduleItem: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    gap: 3,
  },
  scheduleItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  footer: {
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
});
