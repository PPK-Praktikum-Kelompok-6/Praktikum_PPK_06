import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { Colors, Radius, Spacing } from '@/constants/theme';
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
  sessions: PracticalSession[];
  selectedDateKey: string | null;
  onSelectDateKey: (dateKey: string | null) => void;
  onSelectSession?: (session: PracticalSession) => void;
}

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function LabScheduleCalendar({
  sessions,
  selectedDateKey,
  onSelectDateKey,
  onSelectSession,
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

  const displayedSessions = useMemo(() => {
    if (selectedDateKey) {
      return sessionsByDate[selectedDateKey] ?? [];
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
  }, [selectedDateKey, sessionsByDate, sessions, activeMonthPrefix]);

  const handlePrevMonth = () => {
    setViewCursor((prev) => {
      if (prev.month === 0) {
        return { year: prev.year - 1, month: 11 };
      }
      return { year: prev.year, month: prev.month - 1 };
    });
  };

  const handleNextMonth = () => {
    setViewCursor((prev) => {
      if (prev.month === 11) {
        return { year: prev.year + 1, month: 0 };
      }
      return { year: prev.year, month: prev.month + 1 };
    });
  };

  const handleJumpToday = () => {
    const now = new Date();
    setViewCursor({ year: now.getFullYear(), month: now.getMonth() });
    onSelectDateKey(todayKey);
  };

  return (
    <Card variant="default" padding="md" style={styles.container}>
      {/* Header Kalender */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <BoxIcon name="calendar" size={18} color={Colors.primary} />
          <AppText variant="title" weight="bold">
            Kalender Jadwal Praktikum
          </AppText>
        </View>
        <Pressable onPress={handleJumpToday} style={styles.todayBtn}>
          <AppText variant="caption" weight="bold" color={Colors.primary}>
            Hari Ini
          </AppText>
        </Pressable>
      </View>

      {/* Kontrol Bulan */}
      <View style={styles.monthNavRow}>
        <Pressable
          onPress={handlePrevMonth}
          style={styles.navIconBtn}
          accessibilityRole="button"
          accessibilityLabel="Bulan sebelumnya"
        >
          <Icon name="chevron-back" size={18} color={Colors.text} />
        </Pressable>

        <AppText variant="body" weight="bold">
          {formatMonthYearIndonesian(viewCursor.year, viewCursor.month)}
        </AppText>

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
          const hasUpcoming = daySessions.some((s) => s.status === 'NOT_STARTED');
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
                weight={isSelected || isToday || daySessions.length > 0 ? 'bold' : 'regular'}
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

              {/* Indikator titik jadwal terisi */}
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
            Selesai
          </AppText>
        </View>
      </View>

      {/* Daftar Jadwal pada Tanggal / Bulan Terpilih */}
      <View style={styles.scheduleListBox}>
        <View style={styles.scheduleListHeader}>
          <AppText variant="bodySm" weight="bold" style={styles.flexText}>
            {selectedDateKey
              ? `Jadwal Terisi — ${formatDateIndonesian(selectedDateKey)}`
              : `Jadwal Terisi — ${formatMonthYearIndonesian(
                  viewCursor.year,
                  viewCursor.month
                )}`}
          </AppText>
          {selectedDateKey ? (
            <Pressable
              onPress={() => onSelectDateKey(null)}
              style={styles.resetDateChip}
            >
              <AppText variant="caption" weight="semibold" color={Colors.primary}>
                Semua Bulan Ini
              </AppText>
            </Pressable>
          ) : (
            <Badge
              label={`${displayedSessions.length} Sesi`}
              variant="primary"
              size="sm"
            />
          )}
        </View>

        {displayedSessions.length === 0 ? (
          <View style={styles.emptyScheduleBox}>
            <AppText variant="caption" color={Colors.textMuted}>
              {selectedDateKey
                ? 'Tidak ada jadwal praktikum yang diisi pada tanggal ini sesuai filter aktif.'
                : 'Belum ada jadwal praktikum terisi di bulan ini sesuai filter aktif.'}
            </AppText>
          </View>
        ) : (
          <View style={styles.scheduleItemsStack}>
            {displayedSessions.map((session) => {
              const badgeVariant =
                session.status === 'OPEN'
                  ? 'open'
                  : session.status === 'NOT_STARTED'
                  ? 'waiting'
                  : 'closed';
              const badgeLabel =
                session.status === 'OPEN'
                  ? 'Berlangsung'
                  : session.status === 'NOT_STARTED'
                  ? 'Terjadwal'
                  : 'Ditutup';

              return (
                <Pressable
                  key={session.id}
                  onPress={onSelectSession ? () => onSelectSession(session) : undefined}
                  style={styles.scheduleItem}
                >
                  <View style={styles.scheduleItemTop}>
                    <AppText variant="bodySm" weight="bold" style={styles.flexText}>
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
                    {session.deliveryMode === 'ONLINE' ? 'Daring (Online)' : session.room} •{' '}
                    {formatDateIndonesian(session.date)} • {session.timeSlot}
                  </AppText>
                  <AppText variant="caption" color={Colors.textMuted}>
                    Asprak: {session.assistantName}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flex: 1,
  },
  todayBtn: {
    paddingVertical: Spacing.xxs + 2,
    paddingHorizontal: Spacing.sm + 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
  },
  monthNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    padding: Spacing.xs,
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
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    paddingVertical: 4,
    gap: 3,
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
    paddingTop: 2,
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
});
