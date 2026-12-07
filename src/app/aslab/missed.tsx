import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { SearchablePicker } from '@/components/ui/SearchablePicker';
import { normalizeCourseName } from '@/constants/courses';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { StatusBadge } from '@/features/sessions/components/StatusBadge';
import { subscribeAllClasses } from '@/services/admin';
import { subscribeAllSessions } from '@/services/sessions';
import { isSessionMissed } from '@/store/rules';
import { PracticalClass, PracticalSession } from '@/types/attendance';
import { formatDateIndonesian } from '@/utils/formatTime';
import { safeBack } from '@/utils/navigation';

interface MissedClassSummary {
  key: string;
  courseName: string;
  classCode: string;
  room: string;
  assistantName: string;
  missedCount: number;
  latestDate: string;
}

/**
 * Halaman khusus Aslab untuk memantau seluruh kelas dan sesi yang terlewat
 * (berstatus Belum Dimulai tetapi tanggal jadwalnya sudah lewat).
 */
export default function AslabMissedSessionsScreen() {
  const [sessions, setSessions] = useState<PracticalSession[]>([]);
  const [classes, setClasses] = useState<PracticalClass[]>([]);
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const unsubSessions = subscribeAllSessions((list) => setSessions(list));
    const unsubClasses = subscribeAllClasses((list) => setClasses(list));
    return () => {
      unsubSessions();
      unsubClasses();
    };
  }, []);

  const allMissedSessions = useMemo(
    () =>
      sessions
        .filter((s) => isSessionMissed(s))
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [sessions]
  );

  const courseOptions = useMemo(() => {
    const unique = Array.from(
      new Set(
        allMissedSessions
          .map((s) => normalizeCourseName(s.courseName || ''))
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));
    return [
      {
        value: 'ALL',
        label: `Semua Mata Kuliah (${allMissedSessions.length})`,
      },
      ...unique.map((course) => ({
        value: course,
        label: course,
        subtitle: `${
          allMissedSessions.filter(
            (s) => normalizeCourseName(s.courseName || '') === course
          ).length
        } sesi terlewat`,
      })),
    ];
  }, [allMissedSessions]);

  const filteredMissed = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMissedSessions.filter((s) => {
      if (
        courseFilter !== 'ALL' &&
        normalizeCourseName(s.courseName || '').toLowerCase() !==
          courseFilter.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const text = `${s.courseName || ''} ${s.classCode || ''} ${s.room || ''} ${s.assistantName || ''} ${s.date || ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [allMissedSessions, courseFilter, searchQuery]);

  const missedClassSummaries = useMemo<MissedClassSummary[]>(() => {
    const map = new Map<string, MissedClassSummary>();
    filteredMissed.forEach((s) => {
      const course = normalizeCourseName(s.courseName || 'Praktikum');
      const code = (s.classCode || '-').trim().toUpperCase();
      const key = `${course}__${code}`;
      const matchedCls = classes.find(
        (c) =>
          normalizeCourseName(c.courseName || '').toLowerCase() ===
            course.toLowerCase() && c.classCode.trim().toUpperCase() === code
      );
      const existing = map.get(key);
      if (existing) {
        existing.missedCount += 1;
        if ((s.date || '') > existing.latestDate) {
          existing.latestDate = s.date || '';
        }
      } else {
        map.set(key, {
          key,
          courseName: course,
          classCode: code,
          room: s.room || matchedCls?.room || '-',
          assistantName: s.assistantName || matchedCls?.assistantName || '-',
          missedCount: 1,
          latestDate: s.date || '',
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.missedCount - a.missedCount);
  }, [filteredMissed, classes]);

  return (
    <Screen scroll withBottomNavPadding contentContainerStyle={styles.content}>
      {/* Header + Tombol Kembali */}
      <View style={styles.topNav}>
        <Pressable
          onPress={() => safeBack('/aslab')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Kembali ke dashboard aslab"
          style={styles.backBtn}
        >
          <Icon name="arrow-back" size={20} color={Colors.text} />
        </Pressable>
        <View style={styles.topNavTitleCol}>
          <AppText variant="caption" color={Colors.danger} weight="bold">
            PEMANTAUAN SESI TERLEWAT
          </AppText>
          <AppText variant="h2">Kelas & Sesi Terlewat</AppText>
        </View>
      </View>

      {/* Ringkasan */}
      <Card variant="default" padding="md" style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryBox}>
            <AppText variant="h1" color={Colors.danger}>
              {filteredMissed.length}
            </AppText>
            <AppText variant="caption" color={Colors.textMuted}>
              Sesi Terlewat
            </AppText>
          </View>
          <View style={styles.summaryBox}>
            <AppText variant="h1" color={Colors.primary}>
              {missedClassSummaries.length}
            </AppText>
            <AppText variant="caption" color={Colors.textMuted}>
              Kelas Terdampak
            </AppText>
          </View>
        </View>
      </Card>

      {/* Filter */}
      <Card variant="flat" padding="md" style={styles.filterCard}>
        <SearchablePicker
          label="FILTER MATA KULIAH"
          modalTitle="Filter Mata Kuliah Terlewat"
          searchPlaceholder="Cari mata kuliah..."
          value={courseFilter}
          options={courseOptions}
          onSelect={setCourseFilter}
        />

        <View style={styles.searchBox}>
          <Icon name="search-outline" size={16} color={Colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Cari kelas, asprak, ruang lab, atau tanggal..."
            placeholderTextColor={Colors.textLight}
            style={styles.searchInput}
          />
        </View>
      </Card>

      {filteredMissed.length === 0 ? (
        <EmptyState
          title="Tidak Ada Sesi Terlewat"
          message="Seluruh sesi terjadwal sudah dibuka tepat waktu atau berada di jadwal hari ini dan mendatang."
          iconName="checkmark-done-circle-outline"
        />
      ) : (
        <>
          {/* Ringkasan Per Kelas */}
          <View style={styles.sectionBlock}>
            <AppText variant="caption" weight="bold" color={Colors.textMuted}>
              KELAS DENGAN SESI TERLEWAT ({missedClassSummaries.length})
            </AppText>
            <View style={styles.stackList}>
              {missedClassSummaries.map((item) => (
                <Card key={item.key} variant="default" padding="md" style={styles.itemCard}>
                  <View style={styles.rowBetween}>
                    <View style={styles.titleCol}>
                      <AppText variant="bodySm" weight="bold">
                        {item.courseName} (Kelas {item.classCode})
                      </AppText>
                      <AppText variant="caption" color={Colors.textSecondary}>
                        {item.room} • Asprak: {item.assistantName}
                      </AppText>
                    </View>
                    <Badge
                      label={`${item.missedCount} Terlewat`}
                      variant="danger"
                      size="sm"
                      showDot
                    />
                  </View>
                </Card>
              ))}
            </View>
          </View>

          {/* Detail Sesi Terlewat */}
          <View style={styles.sectionBlock}>
            <AppText variant="caption" weight="bold" color={Colors.textMuted}>
              DAFTAR DETAIL SESI TERLEWAT ({filteredMissed.length})
            </AppText>
            <View style={styles.stackList}>
              {filteredMissed.map((session) => (
                <Card key={session.id} variant="flat" padding="md" style={styles.itemCard}>
                  <View style={styles.rowBetween}>
                    <View style={styles.titleCol}>
                      <AppText variant="bodySm" weight="bold">
                        {session.courseName} (Kelas {session.classCode})
                      </AppText>
                      <AppText variant="caption" color={Colors.textSecondary}>
                        Asprak: {session.assistantName}
                      </AppText>
                    </View>
                    <StatusBadge
                      status={session.status}
                      sessionDate={session.date}
                      size="sm"
                    />
                  </View>

                  <View style={styles.metaRowWrap}>
                    <View style={styles.inlineMeta}>
                      <Icon name="location-outline" size={14} color={Colors.danger} />
                      <AppText variant="caption" color={Colors.textSecondary}>
                        {session.deliveryMode === 'ONLINE'
                          ? 'Daring (Online)'
                          : session.room}
                      </AppText>
                    </View>
                    <View style={styles.inlineMeta}>
                      <Icon name="calendar-outline" size={14} color={Colors.danger} />
                      <AppText variant="caption" color={Colors.textSecondary}>
                        {formatDateIndonesian(session.date)} • {session.timeSlot}
                      </AppText>
                    </View>
                  </View>
                </Card>
              ))}
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.md,
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topNavTitleCol: {
    flex: 1,
    gap: 1,
  },
  summaryCard: {
    gap: Spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  summaryBox: {
    flex: 1,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 2,
  },
  filterCard: {
    gap: Spacing.sm,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm + 2,
    minHeight: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
    paddingVertical: 0,
  },
  sectionBlock: {
    gap: Spacing.xs + 2,
  },
  stackList: {
    gap: Spacing.xs + 2,
  },
  itemCard: {
    gap: Spacing.xs + 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  metaRowWrap: {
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
