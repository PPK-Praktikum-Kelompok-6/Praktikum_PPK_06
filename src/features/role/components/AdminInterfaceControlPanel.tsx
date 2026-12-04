import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AcademicPeriodBanner } from '@/components/ui/AcademicPeriodBanner';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { Icon } from '@/components/ui/Icon';
import {
  AcademicPeriod,
  detectAcademicPeriodFromDate,
  getSemestersForPeriod,
  PERIOD_INFO,
  SEMESTER_CURRICULUM,
} from '@/constants/courses';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useAcademicPeriod } from '@/store/academicPeriod';
import { formatDateIndonesian, formatTime } from '@/utils/formatTime';

export interface AdminInterfaceControlPanelProps {
  adminName: string;
  onPeriodChanged?: (message: string) => void;
  onError?: (message: string) => void;
}

/**
 * Panel Kendali Admin untuk mengatur dua macam interface pengguna:
 * Interface Semester Ganjil (Agustus-Desember: Smt 1, 3, 5) vs
 * Interface Semester Genap (Februari-Juni: Smt 2, 4, 6), baik otomatis maupun manual.
 */
export function AdminInterfaceControlPanel({
  adminName,
  onPeriodChanged,
  onError,
}: AdminInterfaceControlPanelProps) {
  const { settings, effectivePeriod, updatePeriodSettings } =
    useAcademicPeriod();
  const [saving, setSaving] = useState(false);

  const autoDetected = detectAcademicPeriodFromDate();

  const applySetting = async (
    mode: 'AUTO' | 'MANUAL',
    selectedPeriod: AcademicPeriod
  ) => {
    setSaving(true);
    try {
      await updatePeriodSettings({
        mode,
        selectedPeriod,
        updatedBy: adminName || 'Administrator Sistem',
      });
      const targetPeriod = mode === 'AUTO' ? autoDetected : selectedPeriod;
      const info = PERIOD_INFO[targetPeriod];
      onPeriodChanged?.(
        mode === 'AUTO'
          ? `Mode Otomatis diaktifkan. Berdasarkan kalender saat ini, seluruh pengguna menampilkan Interface ${info.title} (${info.monthsLabel}).`
          : `Interface ${info.title} (${info.monthsLabel}) berhasil diterapkan secara manual ke seluruh pengguna.`
      );
    } catch (err: any) {
      onError?.(
        err?.message || 'Gagal menyimpan pengaturan interface periode semester.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card variant="default" padding="md" style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.titleCol}>
          <View style={styles.inlineRow}>
            <Icon
              name="color-palette-outline"
              size={18}
              color={Colors.primary}
            />
            <AppText variant="title" weight="bold">
              Pengaturan Interface Periode
            </AppText>
          </View>
          <AppText variant="caption" color={Colors.textSecondary}>
            Admin dapat mengatur interface seluruh pengguna (Ganjil / Genap) sesuai kehendak atau otomatis mengikuti kalender akademik.
          </AppText>
        </View>
      </View>

      <AcademicPeriodBanner />

      {/* Switch Mode Otomatis vs Manual */}
      <View style={styles.modeRow}>
        <Pressable
          disabled={saving}
          onPress={() => applySetting('AUTO', autoDetected)}
          style={[
            styles.modeBtn,
            settings.mode === 'AUTO' && styles.modeBtnActive,
          ]}
        >
          <Icon
            name="sync-outline"
            size={15}
            color={
              settings.mode === 'AUTO' ? Colors.textWhite : Colors.textSecondary
            }
          />
          <AppText
            variant="caption"
            weight="bold"
            color={
              settings.mode === 'AUTO' ? Colors.textWhite : Colors.textSecondary
            }
          >
            Otomatis ({autoDetected === 'GANJIL' ? 'Ganjil' : 'Genap'})
          </AppText>
        </Pressable>

        <Pressable
          disabled={saving}
          onPress={() => applySetting('MANUAL', effectivePeriod)}
          style={[
            styles.modeBtn,
            settings.mode === 'MANUAL' && styles.modeBtnActive,
          ]}
        >
          <Icon
            name="hand-left-outline"
            size={15}
            color={
              settings.mode === 'MANUAL'
                ? Colors.textWhite
                : Colors.textSecondary
            }
          />
          <AppText
            variant="caption"
            weight="bold"
            color={
              settings.mode === 'MANUAL'
                ? Colors.textWhite
                : Colors.textSecondary
            }
          >
            Kontrol Manual Admin
          </AppText>
        </Pressable>
      </View>

      {/* 2 Pilihan Interface (Ganjil vs Genap) */}
      <View style={styles.cardsStack}>
        {(['GANJIL', 'GENAP'] as AcademicPeriod[]).map((periodKey) => {
          const info = PERIOD_INFO[periodKey];
          const isCurrent = effectivePeriod === periodKey;
          const isGenap = periodKey === 'GENAP';
          const accent = isGenap ? Colors.genapPrimary : Colors.primary;
          const accentDark = isGenap ? Colors.genapDark : Colors.primaryDark;
          const accentBg = isGenap ? Colors.genapBg : Colors.primaryBg;
          const accentBorder = isGenap
            ? Colors.genapBorder
            : Colors.primaryBorder;
          const semesters = getSemestersForPeriod(periodKey);

          return (
            <View
              key={periodKey}
              style={[
                styles.interfaceCard,
                {
                  borderColor: isCurrent ? accent : Colors.border,
                  backgroundColor: isCurrent
                    ? accentBg
                    : Colors.surfaceSecondary,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <View style={styles.inlineRow}>
                  <View
                    style={[styles.periodDot, { backgroundColor: accent }]}
                  />
                  <View>
                    <AppText
                      variant="bodySm"
                      weight="bold"
                      color={isCurrent ? accentDark : Colors.text}
                    >
                      Interface {info.title}
                    </AppText>
                    <AppText variant="caption" color={Colors.textMuted}>
                      Periode {info.monthsLabel}
                    </AppText>
                  </View>
                </View>

                <Badge
                  label={isCurrent ? 'Aktif' : 'Nonaktif'}
                  variant={isCurrent ? 'open' : 'closed'}
                  size="sm"
                  showDot={isCurrent}
                />
              </View>

              {/* Ringkasan Struktur Semester & Mata Kuliah */}
              <View
                style={[
                  styles.curriculumBox,
                  { borderColor: isCurrent ? accentBorder : Colors.borderLight },
                ]}
              >
                {semesters.map((smt) => {
                  const spec = SEMESTER_CURRICULUM[smt];
                  return (
                    <View key={smt} style={styles.smtRow}>
                      <AppText
                        variant="caption"
                        weight="bold"
                        color={accentDark}
                      >
                        {spec.label} (Kelas {spec.classLetters.join(', ')}):
                      </AppText>
                      <AppText variant="caption" color={Colors.textSecondary}>
                        {spec.courses.join(' • ')}
                      </AppText>
                    </View>
                  );
                })}
              </View>

              <CustomButton
                title={
                  isCurrent && settings.mode === 'MANUAL'
                    ? `Sedang Menggunakan Interface ${info.shortTitle}`
                    : `Terapkan Interface ${info.shortTitle}`
                }
                variant={isCurrent ? 'secondary' : 'primary'}
                size="sm"
                loading={saving}
                disabled={saving || (isCurrent && settings.mode === 'MANUAL')}
                onPress={() => applySetting('MANUAL', periodKey)}
              />
            </View>
          );
        })}
      </View>

      {settings.updatedAt ? (
        <AppText variant="caption" color={Colors.textMuted}>
          Terakhir diperbarui: {formatDateIndonesian(settings.updatedAt)}{' '}
          {formatTime(settings.updatedAt)} oleh {settings.updatedBy || 'Admin'}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.sm + 2,
    marginBottom: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: Spacing.xs,
  },
  modeBtnActive: {
    backgroundColor: Colors.primary,
  },
  cardsStack: {
    gap: Spacing.sm,
  },
  interfaceCard: {
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    padding: Spacing.sm + 4,
    gap: Spacing.sm,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  periodDot: {
    width: 12,
    height: 12,
    borderRadius: Radius.full,
  },
  curriculumBox: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sm,
    gap: Spacing.xs + 2,
  },
  smtRow: {
    gap: 1,
  },
});
