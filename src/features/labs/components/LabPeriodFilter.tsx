import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BoxIcon, Icon } from '@/components/ui/Icon';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { DashboardPeriod } from '@/services/labs';
import { formatDateIndonesian } from '@/utils/formatTime';

export interface LabPeriodFilterProps {
  value: DashboardPeriod;
  selectedDateKey: string | null;
  onChange: (period: DashboardPeriod) => void;
  onOpenCalendar: () => void;
  onClearDate: () => void;
  style?: StyleProp<ViewStyle>;
}

const PERIOD_OPTIONS: { key: DashboardPeriod; label: string }[] = [
  { key: 'day', label: 'Hari Ini' },
  { key: 'week', label: 'Minggu Ini' },
  { key: 'month', label: 'Bulan Ini' },
];

export function LabPeriodFilter({
  value,
  selectedDateKey,
  onChange,
  onOpenCalendar,
  onClearDate,
  style,
}: LabPeriodFilterProps) {
  const isCalendarActive = Boolean(selectedDateKey);

  return (
    <View style={[styles.wrapper, style]}>
      <View style={styles.row}>
        <View style={styles.pillContainer} accessibilityRole="tablist">
          {PERIOD_OPTIONS.map((opt) => {
            const active = !isCalendarActive && value === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => onChange(opt.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.tab,
                  active && styles.tabActive,
                  pressed && styles.tabPressed,
                ]}
              >
                <AppText
                  variant="caption"
                  weight={active ? 'bold' : 'semibold'}
                  color={active ? Colors.textWhite : Colors.textSecondary}
                  numberOfLines={1}
                >
                  {opt.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {/* Tombol Ikon Kalender Ngambang */}
        <Pressable
          onPress={onOpenCalendar}
          accessibilityRole="button"
          accessibilityLabel="Buka filter kalender jadwal"
          style={({ pressed }) => [
            styles.calendarBtn,
            isCalendarActive && styles.calendarBtnActive,
            pressed && styles.tabPressed,
          ]}
        >
          <BoxIcon
            name="calendar"
            size={20}
            color={isCalendarActive ? Colors.textWhite : Colors.primary}
          />
        </Pressable>
      </View>

      {selectedDateKey ? (
        <View style={styles.activeDateBanner}>
          <View style={styles.activeDateLeft}>
            <Icon name="calendar-outline" size={14} color={Colors.primaryDark} />
            <AppText variant="caption" weight="bold" color={Colors.primaryDark}>
              Filter Tanggal: {formatDateIndonesian(selectedDateKey)}
            </AppText>
          </View>
          <Pressable
            onPress={onClearDate}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Hapus filter tanggal kalender"
            style={styles.clearDateBtn}
          >
            <Icon name="close-circle" size={16} color={Colors.primaryDark} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  pillContainer: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.full,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.xs,
  },
  tabActive: {
    backgroundColor: Colors.primary,
  },
  tabPressed: {
    opacity: 0.85,
  },
  calendarBtn: {
    width: 46,
    height: 46,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    borderWidth: 1.5,
    borderColor: Colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  activeDateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.primaryBg,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
  },
  activeDateLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clearDateBtn: {
    padding: 2,
  },
});
