import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useAcademicPeriod } from '@/store/academicPeriod';

export interface AcademicPeriodBannerProps {
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Menampilkan indikator aktif Interface Periode Semester (Ganjil: Agu-Des / Smt 1,3,5
 * vs Genap: Feb-Jun / Smt 2,4,6) yang dikontrol secara real-time oleh Admin.
 */
export function AcademicPeriodBanner({
  compact = false,
  style,
}: AcademicPeriodBannerProps) {
  const { settings, effectivePeriod, periodTheme, semesters } =
    useAcademicPeriod();

  return (
    <View
      style={[
        styles.banner,
        compact && styles.bannerCompact,
        {
          backgroundColor: periodTheme.accentBg,
          borderColor: periodTheme.accentBorder,
        },
        style,
      ]}
    >
      <View
        style={[styles.iconBox, { backgroundColor: periodTheme.accentColor }]}
      >
        <Icon
          name={periodTheme.iconName}
          size={compact ? 15 : 17}
          color={Colors.textWhite}
        />
      </View>

      <View style={styles.textCol}>
        <View style={styles.topRow}>
          <AppText
            variant="caption"
            weight="bold"
            color={periodTheme.accentDark}
          >
            INTERFACE {periodTheme.title.toUpperCase()} ({periodTheme.monthsLabel})
          </AppText>
          <View
            style={[
              styles.modePill,
              {
                backgroundColor: Colors.surface,
                borderColor: periodTheme.accentBorder,
              },
            ]}
          >
            <AppText
              variant="caption"
              weight="bold"
              color={periodTheme.accentDark}
            >
              {settings.mode === 'AUTO' ? 'Otomatis' : 'Kontrol Admin'}
            </AppText>
          </View>
        </View>

        {!compact ? (
          <AppText variant="caption" color={Colors.textSecondary}>
            Semester aktif:{' '}
            <AppText
              variant="caption"
              weight="bold"
              color={periodTheme.accentDark}
            >
              {semesters.map((s) => `Smt ${s}`).join(', ')}
            </AppText>{' '}
            • Periode {effectivePeriod === 'GANJIL' ? 'Ganjil' : 'Genap'}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  bannerCompact: {
    paddingVertical: Spacing.xs + 2,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  modePill: {
    paddingHorizontal: Spacing.xs + 4,
    paddingVertical: 1,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
});
