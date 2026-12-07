import React, { useMemo } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { PickerOption, SearchablePicker } from '@/components/ui/SearchablePicker';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { EffectiveSessionStatus } from '@/store/rules';

export interface LabFilterBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  courseFilter: string;
  availableCourses: string[];
  onCourseChange: (course: string) => void;
  classFilter: string;
  availableClasses: string[];
  onClassChange: (classCode: string) => void;
  statusFilter: 'ALL' | EffectiveSessionStatus;
  onStatusChange: (status: 'ALL' | EffectiveSessionStatus) => void;
  onReset: () => void;
}

const STATUS_OPTIONS: PickerOption[] = [
  { value: 'ALL', label: 'Semua Status' },
  { value: 'OPEN', label: 'Berlangsung' },
  { value: 'NOT_STARTED', label: 'Belum Mulai' },
  { value: 'MISSED', label: 'Terlewat' },
  { value: 'CLOSED', label: 'Sudah Ditutup' },
];

/**
 * Bilah filter ringkas untuk Dashboard Aslab: 1 search bar + 3 dropdown pill sejajar.
 */
export function LabFilterBar({
  searchQuery,
  onSearchChange,
  courseFilter,
  availableCourses,
  onCourseChange,
  classFilter,
  availableClasses,
  onClassChange,
  statusFilter,
  onStatusChange,
  onReset,
}: LabFilterBarProps) {
  const courseOptions = useMemo<PickerOption[]>(
    () => [
      { value: 'ALL', label: 'Semua Praktikum' },
      ...availableCourses.map((course) => ({
        value: course,
        label: course,
      })),
    ],
    [availableCourses]
  );

  const classOptions = useMemo<PickerOption[]>(
    () => [
      { value: 'ALL', label: `Semua Kelas (${availableClasses.length})` },
      ...availableClasses.map((code) => ({
        value: code,
        label: `Kelas ${code}`,
      })),
    ],
    [availableClasses]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    courseFilter !== 'ALL' ||
    classFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  return (
    <Card variant="flat" padding="sm" style={styles.card}>
      {/* Baris 1: Search bar + tombol reset bila ada filter */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Icon name="search-outline" size={17} color={Colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={onSearchChange}
            placeholder="Cari praktikum, kelas, lab, atau asprak..."
            placeholderTextColor={Colors.textLight}
            style={styles.searchInput}
            autoCorrect={false}
          />
          {searchQuery.length > 0 ? (
            <Pressable
              onPress={() => onSearchChange('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Hapus kata kunci pencarian"
            >
              <Icon name="close-circle" size={17} color={Colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {hasActiveFilters ? (
          <Pressable
            onPress={onReset}
            accessibilityRole="button"
            accessibilityLabel="Reset semua filter"
            style={({ pressed }) => [styles.resetBtn, pressed && styles.resetBtnPressed]}
          >
            <AppText variant="caption" weight="bold" color={Colors.danger}>
              Reset
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {/* Baris 2: 3 Dropdown pill sejajar */}
      <View style={styles.dropdownRow}>
        <SearchablePicker
          variant="pill"
          presentation="sheet"
          modalTitle="Filter Praktikum / Mata Kuliah"
          searchPlaceholder="Cari nama mata kuliah..."
          placeholder="Praktikum"
          value={courseFilter === 'ALL' ? '' : courseFilter}
          active={courseFilter !== 'ALL'}
          options={courseOptions}
          onSelect={(val) => onCourseChange(val || 'ALL')}
          style={styles.pillItem}
        />

        <SearchablePicker
          variant="pill"
          presentation="sheet"
          modalTitle="Filter Kelas Praktikum"
          searchPlaceholder="Cari kode kelas..."
          placeholder="Kelas"
          value={classFilter === 'ALL' ? '' : classFilter}
          active={classFilter !== 'ALL'}
          options={classOptions}
          onSelect={(val) => onClassChange(val || 'ALL')}
          style={styles.pillItem}
        />

        <SearchablePicker
          variant="pill"
          presentation="sheet"
          searchable={false}
          modalTitle="Filter Status Pelaksanaan"
          placeholder="Status"
          value={statusFilter === 'ALL' ? '' : statusFilter}
          active={statusFilter !== 'ALL'}
          options={STATUS_OPTIONS}
          onSelect={(val) =>
            onStatusChange((val as 'ALL' | EffectiveSessionStatus) || 'ALL')
          }
          style={styles.pillItem}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.xs + 2,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.surfaceSecondary,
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
    paddingVertical: Spacing.xs,
  },
  resetBtn: {
    paddingHorizontal: Spacing.sm + 2,
    minHeight: 42,
    borderRadius: Radius.md,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBtnPressed: {
    opacity: 0.85,
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  pillItem: {
    flex: 1,
    minWidth: 0,
  },
});
