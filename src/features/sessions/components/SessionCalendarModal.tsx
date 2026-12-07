import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';
import { StatusBadge } from '@/features/sessions/components/StatusBadge';
import { EffectiveSessionStatus, getEffectiveSessionStatus } from '@/store/rules';
import { PracticalSession } from '@/types/attendance';
import { PermitStatus } from '@/types/permit';
import { formatDateIndonesian } from '@/utils/formatTime';
import {
  buildCalendarMonthCells,
  formatMonthYearIndonesian,
  getSessionDateKey,
  getTodayDateKey,
  groupSessionsByDate,
} from '@/utils/labCalendar';

export interface SessionCalendarModalProps {
  visible: boolean;
  title?: string;
  sessions: PracticalSession[];
  onClose: () => void;
  onSelectSession: (session: PracticalSession) => void;
  isSessionAttended?: (sessionId: string) => boolean;
  getPermitStatus?: (sessionId: string) => PermitStatus | undefined;
  actionLabel?: string;
}

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const STATUS_FILTER_OPTIONS: { key: 'ALL' | EffectiveSessionStatus; label: string }[] = [
  { key: 'ALL', label: 'Semua' },
  { key: 'OPEN', label: 'Dibuka' },
  { key: 'NOT_STARTED', label: 'Belum Mulai' },
  { key: 'MISSED', label: 'Terlewat' },
  { key: 'CLOSED', label: 'Ditutup' },
];

/**
 * Kalender bulanan ala Gentayu dengan bottom-sheet daftar sesi per tanggal (tanpa nested Modal iOS).
 */
export function SessionCalendarModal({
  visible,
  title = 'Kalender Jadwal',
  sessions,
  onClose,
  onSelectSession,
  isSessionAttended,
  getPermitStatus,
  actionLabel = 'Buka Detail',
}: SessionCalendarModalProps) {
  const insets = useSafeAreaInsets();
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const [statusFilter, setStatusFilter] = useState<'ALL' | EffectiveSessionStatus>('ALL');
  const [sheetDateKey, setSheetDateKey] = useState<string | null>(null);
  const [viewCursor, setViewCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const handleCloseModal = () => {
    const now = new Date();
    setViewCursor({ year: now.getFullYear(), month: now.getMonth() });
    setSheetDateKey(null);
    onClose();
  };

  const filteredSessions = useMemo(() => {
    if (statusFilter === 'ALL') return sessions;
    return sessions.filter((s) => getEffectiveSessionStatus(s) === statusFilter);
  }, [sessions, statusFilter]);

  const sessionsByDate = useMemo(
    () => groupSessionsByDate(filteredSessions),
    [filteredSessions]
  );

  const cells = useMemo(
    () => buildCalendarMonthCells(viewCursor.year, viewCursor.month),
    [viewCursor.year, viewCursor.month]
  );

  const activeMonthPrefix = `${viewCursor.year}-${String(
    viewCursor.month + 1
  ).padStart(2, '0')}`;

  const monthSessionCount = useMemo(
    () =>
      filteredSessions.filter((s) => {
        const key = getSessionDateKey(s.date);
        return key ? key.startsWith(activeMonthPrefix) : false;
      }).length,
    [filteredSessions, activeMonthPrefix]
  );

  const sheetSessions = useMemo(
    () => (sheetDateKey ? sessionsByDate[sheetDateKey] ?? [] : []),
    [sessionsByDate, sheetDateKey]
  );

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
    setSheetDateKey(todayKey);
  };

  const handlePickSession = (session: PracticalSession) => {
    handleCloseModal();
    onSelectSession(session);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={() => {
        if (sheetDateKey) {
          setSheetDateKey(null);
        } else {
          handleCloseModal();
        }
      }}
    >
      <View style={styles.screenRoot}>
        {/* Top Midnight Header Bar ala Gentayu */}
        <View
          style={[
            styles.topBar,
            { paddingTop: Math.max(insets.top, Spacing.sm) + Spacing.xs },
          ]}
        >
          <Pressable
            onPress={handleCloseModal}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Tutup kalender jadwal"
            style={styles.topIconBtn}
          >
            <Icon name="chevron-back" size={22} color={Colors.textWhite} />
          </Pressable>

          <AppText variant="title" weight="bold" color={Colors.textWhite} numberOfLines={1}>
            {title}
          </AppText>

          <Pressable
            onPress={handleJumpToday}
            accessibilityRole="button"
            accessibilityLabel="Lompat ke hari ini"
            style={styles.todayPill}
          >
            <AppText variant="caption" weight="bold" color={Colors.textWhite}>
              Hari Ini
            </AppText>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.lg },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Filter Status Cepat */}
          <View style={styles.filterRow}>
            {STATUS_FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setStatusFilter(opt.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <AppText
                    variant="caption"
                    weight={active ? 'bold' : 'medium'}
                    color={active ? Colors.textWhite : Colors.textSecondary}
                  >
                    {opt.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {/* Navigasi Bulan */}
          <View style={styles.monthNavRow}>
            <Pressable
              onPress={handlePrevMonth}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Bulan sebelumnya"
              style={styles.monthArrowBtn}
            >
              <Icon name="chevron-back" size={20} color={Colors.midnight} />
            </Pressable>

            <View style={styles.monthLabelWrap}>
              <AppText variant="h2" weight="bold" color={Colors.midnight}>
                {formatMonthYearIndonesian(viewCursor.year, viewCursor.month)}
              </AppText>
              <AppText variant="caption" color={Colors.textMuted}>
                {monthSessionCount} sesi pada bulan ini
              </AppText>
            </View>

            <Pressable
              onPress={handleNextMonth}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Bulan berikutnya"
              style={styles.monthArrowBtn}
            >
              <Icon name="chevron-forward" size={20} color={Colors.midnight} />
            </Pressable>
          </View>

          {/* Header Nama Hari */}
          <View style={styles.weekdayRow}>
            {WEEKDAY_HEADERS.map((dayLabel) => (
              <View key={dayLabel} style={styles.weekdayCell}>
                <AppText variant="caption" weight="semibold" color={Colors.textMuted}>
                  {dayLabel}
                </AppText>
              </View>
            ))}
          </View>

          {/* Grid Kalender 7 Kolom x 6 Baris */}
          <View style={styles.calendarGrid}>
            {cells.map((cell) => {
              const daySessions = sessionsByDate[cell.dateKey] ?? [];
              const hasSessions = daySessions.length > 0;
              const hasOpen = daySessions.some((s) => s.status === 'OPEN');
              const hasUpcoming = daySessions.some((s) => s.status === 'NOT_STARTED');
              const isSelected = sheetDateKey === cell.dateKey;
              const isToday = cell.dateKey === todayKey;

              const dotColor = isSelected
                ? Colors.textWhite
                : hasOpen
                ? Colors.success
                : hasUpcoming
                ? Colors.warning
                : Colors.midnight;

              return (
                <Pressable
                  key={cell.dateKey}
                  onPress={() => {
                    if (!cell.isCurrentMonth) {
                      setViewCursor({ year: cell.year, month: cell.month });
                    }
                    setSheetDateKey(cell.dateKey);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Tanggal ${cell.day}, ${daySessions.length} sesi`}
                  style={({ pressed }) => [
                    styles.dayCell,
                    hasSessions && !isSelected && styles.dayCellWithSessions,
                    isToday && !isSelected && styles.dayCellToday,
                    isSelected && styles.dayCellSelected,
                    pressed && styles.dayCellPressed,
                  ]}
                >
                  <AppText
                    variant="bodySm"
                    weight={isSelected || isToday || hasSessions ? 'bold' : 'medium'}
                    color={
                      isSelected
                        ? Colors.textWhite
                        : !cell.isCurrentMonth
                        ? Colors.textLight
                        : Colors.text
                    }
                  >
                    {cell.day}
                  </AppText>

                  <View style={styles.dotSlot}>
                    {hasSessions ? (
                      <View
                        style={[styles.sessionDot, { backgroundColor: dotColor }]}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Legenda Status */}
          <View style={styles.legendCard}>
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.dotOpen]} />
                <AppText variant="caption" color={Colors.textSecondary}>
                  Dibuka
                </AppText>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.dotUpcoming]} />
                <AppText variant="caption" color={Colors.textSecondary}>
                  Belum Mulai
                </AppText>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.dotClosed]} />
                <AppText variant="caption" color={Colors.textSecondary}>
                  Ditutup
                </AppText>
              </View>
            </View>
            <AppText variant="caption" color={Colors.textMuted} align="center">
              Ketuk tanggal mana saja untuk melihat daftar jadwal di tanggal tersebut.
            </AppText>
          </View>
        </ScrollView>

        {/* Bottom-Sheet Daftar Sesi Tanggal Terpilih (Overlay dalam Modal yang sama) */}
        {sheetDateKey ? (
          <View style={styles.sheetOverlay}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setSheetDateKey(null)}
            />
            <View
              style={[
                styles.sheetContainer,
                { paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.sm },
              ]}
            >
              <View style={styles.sheetHandle} />

              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleCol}>
                  <AppText variant="title" weight="bold">
                    Sesi untuk {formatDateIndonesian(sheetDateKey)}
                  </AppText>
                  <AppText variant="caption" color={Colors.textMuted}>
                    {sheetSessions.length > 0
                      ? `${sheetSessions.length} jadwal praktikum terdaftar`
                      : 'Tidak ada jadwal pada tanggal ini'}
                  </AppText>
                </View>
                <Pressable
                  onPress={() => setSheetDateKey(null)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Tutup daftar sesi tanggal"
                  style={styles.sheetCloseBtn}
                >
                  <Icon name="close" size={18} color={Colors.textSecondary} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.sheetListContent}
              >
                {sheetSessions.length === 0 ? (
                  <View style={styles.sheetEmptyBox}>
                    <Icon name="calendar-clear-outline" size={26} color={Colors.textMuted} />
                    <AppText variant="bodySm" color={Colors.textMuted} align="center">
                      Tidak ada jadwal praktikum pada tanggal ini.
                    </AppText>
                  </View>
                ) : (
                  sheetSessions.map((session) => {
                    const attended = isSessionAttended?.(session.id) ?? false;
                    const permitStatus = getPermitStatus?.(session.id);

                    return (
                      <Pressable
                        key={session.id}
                        onPress={() => handlePickSession(session)}
                        accessibilityRole="button"
                        accessibilityLabel={`Buka ${session.courseName} Kelas ${session.classCode}`}
                        style={({ pressed }) => [
                          styles.sheetSessionCard,
                          session.status === 'OPEN' && styles.sheetSessionCardOpen,
                          pressed && styles.sheetSessionPressed,
                        ]}
                      >
                        <View style={styles.sheetCardTop}>
                          <View style={styles.sheetCardTitleCol}>
                            <AppText variant="bodySm" weight="bold">
                              {session.courseName} (Kelas {session.classCode})
                            </AppText>
                            <AppText variant="caption" color={Colors.primaryDark} weight="semibold">
                              Asprak: {session.assistantName}
                            </AppText>
                          </View>

                          {attended ? (
                            <Badge label="Sudah Hadir" variant="attended" size="sm" showDot />
                          ) : permitStatus === 'APPROVED' ? (
                            <Badge label="Izin Disetujui" variant="attended" size="sm" />
                          ) : permitStatus === 'PENDING' ? (
                            <Badge label="Izin Diproses" variant="waiting" size="sm" />
                          ) : (
                            <StatusBadge
                              status={session.status}
                              sessionDate={session.date}
                              size="sm"
                            />
                          )}
                        </View>

                        <View style={styles.sheetMetaRow}>
                          <View style={styles.inlineMeta}>
                            <BoxIcon
                              name={session.deliveryMode === 'ONLINE' ? 'globe' : 'location'}
                              size={13}
                              color={Colors.textMuted}
                            />
                            <AppText variant="caption" color={Colors.textSecondary}>
                              {session.deliveryMode === 'ONLINE'
                                ? 'Daring (Online)'
                                : session.room}
                            </AppText>
                          </View>
                          <View style={styles.inlineMeta}>
                            <BoxIcon name="clock" size={13} color={Colors.textMuted} />
                            <AppText variant="caption" color={Colors.textSecondary}>
                              {session.timeSlot}
                            </AppText>
                          </View>
                        </View>

                        <View style={styles.sheetCardFooter}>
                          <AppText variant="caption" weight="bold" color={Colors.primary}>
                            {actionLabel} →
                          </AppText>
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  topBar: {
    backgroundColor: Colors.midnight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm + 4,
    gap: Spacing.sm,
  },
  topIconBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayPill: {
    backgroundColor: Colors.glassOverlay,
    borderWidth: 1,
    borderColor: Colors.midnightBorder,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    gap: Spacing.md,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  filterChip: {
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  monthNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xs,
  },
  monthArrowBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabelWrap: {
    alignItems: 'center',
    gap: 2,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weekdayCell: {
    width: '13.5%',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: Spacing.xs + 2,
  },
  dayCell: {
    width: '13.5%',
    aspectRatio: 1,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  dayCellWithSessions: {
    backgroundColor: Colors.primaryBg,
  },
  dayCellToday: {
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  dayCellSelected: {
    backgroundColor: Colors.midnight,
  },
  dayCellPressed: {
    opacity: 0.8,
  },
  dotSlot: {
    height: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  legendCard: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    padding: Spacing.sm + 2,
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotOpen: {
    backgroundColor: Colors.success,
  },
  dotUpcoming: {
    backgroundColor: Colors.warning,
  },
  dotClosed: {
    backgroundColor: Colors.midnight,
  },
  sheetOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheetContainer: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    maxHeight: '64%',
    gap: Spacing.sm,
    ...Shadows.lg,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
    alignSelf: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  sheetTitleCol: {
    flex: 1,
    gap: 2,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetListContent: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  sheetEmptyBox: {
    paddingVertical: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  sheetSessionCard: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.sm + 4,
    gap: Spacing.xs + 2,
  },
  sheetSessionCardOpen: {
    backgroundColor: Colors.primaryGhost,
    borderColor: Colors.primaryBorder,
  },
  sheetSessionPressed: {
    opacity: 0.85,
  },
  sheetCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  sheetCardTitleCol: {
    flex: 1,
    gap: 2,
  },
  sheetMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sheetCardFooter: {
    alignItems: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: Spacing.xs,
  },
});
