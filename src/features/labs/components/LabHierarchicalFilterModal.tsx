import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { CustomButton } from '@/components/ui/CustomButton';
import { Icon } from '@/components/ui/Icon';
import {
  AcademicSemesterNumber,
  ClassGroupLetter,
  getAllBranchesForSemester,
  getBranchesForClassLetter,
  getClassLettersForSemester,
  getCoursesForPeriod,
  getCoursesForSemester,
  getSemestersForPeriod,
  PERIOD_INFO,
} from '@/constants/courses';
import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';
import { SessionStatus } from '@/types/attendance';
import { AslabHierarchyFilter } from '@/utils/labCalendar';

export interface LabHierarchicalFilterModalProps {
  visible: boolean;
  onClose: () => void;
  value: AslabHierarchyFilter;
  onChange: (next: AslabHierarchyFilter) => void;
  onReset: () => void;
}

const STATUS_OPTIONS: { key: 'ALL' | SessionStatus; label: string }[] = [
  { key: 'ALL', label: 'Semua Status' },
  { key: 'OPEN', label: 'Berlangsung' },
  { key: 'NOT_STARTED', label: 'Belum Mulai' },
  { key: 'CLOSED', label: 'Sudah Ditutup' },
];

/**
 * Layar mengambang (Modal) untuk filter bertingkat Dashboard Aslab:
 * 1. Semester -> 2. Mata Kuliah -> 3. Kelas (A..E) -> 4. Cabang Kelas (A1..E2) -> 5. Status.
 */
export function LabHierarchicalFilterModal({
  visible,
  onClose,
  value,
  onChange,
  onReset,
}: LabHierarchicalFilterModalProps) {
  const periodInfo = PERIOD_INFO[value.period];
  const semesters = useMemo(
    () => getSemestersForPeriod(value.period),
    [value.period]
  );

  const courseOptions = useMemo(() => {
    if (value.semester !== 'ALL') {
      return getCoursesForSemester(value.semester);
    }
    return getCoursesForPeriod(value.period);
  }, [value.semester, value.period]);

  const classLetters = useMemo<ClassGroupLetter[]>(() => {
    if (value.semester !== 'ALL') {
      return getClassLettersForSemester(value.semester);
    }
    // Periode Ganjil (Smt 3 punya E) & Genap (Smt 4 punya E) keduanya mencakup A..E
    return ['A', 'B', 'C', 'D', 'E'];
  }, [value.semester]);

  const branchOptions = useMemo(() => {
    if (value.classLetter !== 'ALL') {
      return getBranchesForClassLetter(value.classLetter);
    }
    if (value.semester !== 'ALL') {
      return getAllBranchesForSemester(value.semester);
    }
    return classLetters.flatMap((letter) => getBranchesForClassLetter(letter));
  }, [value.classLetter, value.semester, classLetters]);

  const handleSelectSemester = (semester: 'ALL' | AcademicSemesterNumber) => {
    onChange({
      ...value,
      semester,
      course: 'ALL',
      classLetter: 'ALL',
      branchCode: 'ALL',
    });
  };

  const handleSelectCourse = (course: 'ALL' | string) => {
    onChange({
      ...value,
      course,
    });
  };

  const handleSelectClassLetter = (classLetter: 'ALL' | ClassGroupLetter) => {
    onChange({
      ...value,
      classLetter,
      branchCode: 'ALL',
    });
  };

  const handleSelectBranch = (branchCode: 'ALL' | string) => {
    onChange({
      ...value,
      branchCode,
    });
  };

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
          accessibilityLabel="Tutup filter bertingkat"
        />

        <View style={styles.modalCard}>
          {/* Header Modal */}
          <View style={styles.headerRow}>
            <View style={styles.headerCol}>
              <View style={styles.titleRow}>
                <Icon name="funnel-outline" size={18} color={Colors.primary} />
                <AppText variant="title" weight="bold">
                  Filter Bertingkat Praktikum
                </AppText>
              </View>
              <AppText variant="caption" color={Colors.textMuted}>
                {periodInfo.title} ({periodInfo.monthsLabel}) • Saring dari Semester hingga Cabang Kelas
              </AppText>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Tutup modal filter"
              style={styles.closeBtn}
            >
              <Icon name="close" size={18} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Tingkat 1: Semester */}
            <View style={styles.tierBlock}>
              <AppText variant="caption" weight="bold" color={Colors.primaryDark}>
                1. PILIH SEMESTER ({periodInfo.shortTitle.toUpperCase()})
              </AppText>
              <View style={styles.wrapRow}>
                <Pressable
                  onPress={() => handleSelectSemester('ALL')}
                  style={[
                    styles.chip,
                    value.semester === 'ALL' && styles.chipActive,
                  ]}
                >
                  <AppText
                    variant="caption"
                    weight="semibold"
                    color={
                      value.semester === 'ALL'
                        ? Colors.textWhite
                        : Colors.textSecondary
                    }
                  >
                    Semua Smt ({semesters.join(', ')})
                  </AppText>
                </Pressable>
                {semesters.map((smt) => {
                  const active = value.semester === smt;
                  return (
                    <Pressable
                      key={smt}
                      onPress={() => handleSelectSemester(smt)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <AppText
                        variant="caption"
                        weight="semibold"
                        color={active ? Colors.textWhite : Colors.textSecondary}
                      >
                        Semester {smt}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Tingkat 2: Mata Kuliah */}
            <View style={styles.tierBlock}>
              <AppText variant="caption" weight="bold" color={Colors.primaryDark}>
                2. MATA KULIAH
              </AppText>
              <View style={styles.wrapRow}>
                <Pressable
                  onPress={() => handleSelectCourse('ALL')}
                  style={[
                    styles.chip,
                    value.course === 'ALL' && styles.chipActive,
                  ]}
                >
                  <AppText
                    variant="caption"
                    weight="semibold"
                    color={
                      value.course === 'ALL'
                        ? Colors.textWhite
                        : Colors.textSecondary
                    }
                  >
                    Semua Mata Kuliah
                  </AppText>
                </Pressable>
                {courseOptions.map((course) => {
                  const active = value.course === course;
                  return (
                    <Pressable
                      key={course}
                      onPress={() => handleSelectCourse(course)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <AppText
                        variant="caption"
                        weight="semibold"
                        color={active ? Colors.textWhite : Colors.textSecondary}
                      >
                        {course}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Tingkat 3: Kelas (A..E) */}
            <View style={styles.tierBlock}>
              <AppText variant="caption" weight="bold" color={Colors.primaryDark}>
                3. KELAS ({classLetters.join(', ')})
              </AppText>
              <View style={styles.wrapRow}>
                <Pressable
                  onPress={() => handleSelectClassLetter('ALL')}
                  style={[
                    styles.chip,
                    value.classLetter === 'ALL' && styles.chipActive,
                  ]}
                >
                  <AppText
                    variant="caption"
                    weight="semibold"
                    color={
                      value.classLetter === 'ALL'
                        ? Colors.textWhite
                        : Colors.textSecondary
                    }
                  >
                    Semua Kelas
                  </AppText>
                </Pressable>
                {classLetters.map((letter) => {
                  const active = value.classLetter === letter;
                  return (
                    <Pressable
                      key={letter}
                      onPress={() => handleSelectClassLetter(letter)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <AppText
                        variant="caption"
                        weight="semibold"
                        color={active ? Colors.textWhite : Colors.textSecondary}
                      >
                        Kelas {letter}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Tingkat 4: Cabang Kelas (A1, A2, B1, B2...) */}
            <View style={styles.tierBlock}>
              <AppText variant="caption" weight="bold" color={Colors.primaryDark}>
                4. CABANG KELAS
              </AppText>
              <View style={styles.wrapRow}>
                <Pressable
                  onPress={() => handleSelectBranch('ALL')}
                  style={[
                    styles.chip,
                    value.branchCode === 'ALL' && styles.chipActive,
                  ]}
                >
                  <AppText
                    variant="caption"
                    weight="semibold"
                    color={
                      value.branchCode === 'ALL'
                        ? Colors.textWhite
                        : Colors.textSecondary
                    }
                  >
                    Semua Cabang
                  </AppText>
                </Pressable>
                {branchOptions.map((branch) => {
                  const active = value.branchCode === branch;
                  return (
                    <Pressable
                      key={branch}
                      onPress={() => handleSelectBranch(branch)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <AppText
                        variant="caption"
                        weight="semibold"
                        color={active ? Colors.textWhite : Colors.textSecondary}
                      >
                        {branch}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Tingkat 5: Status Pelaksanaan */}
            <View style={styles.tierBlock}>
              <AppText variant="caption" weight="bold" color={Colors.primaryDark}>
                5. STATUS PELAKSANAAN SESI
              </AppText>
              <View style={styles.wrapRow}>
                {STATUS_OPTIONS.map((opt) => {
                  const active = value.status === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => onChange({ ...value, status: opt.key })}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <AppText
                        variant="caption"
                        weight="semibold"
                        color={active ? Colors.textWhite : Colors.textSecondary}
                      >
                        {opt.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <View style={styles.footerRow}>
            <CustomButton
              title="Reset"
              variant="outline"
              size="sm"
              fullWidth={false}
              style={styles.footerBtn}
              onPress={onReset}
            />
            <CustomButton
              title="Terapkan Filter"
              variant="primary"
              size="sm"
              fullWidth={false}
              style={styles.footerBtnPrimary}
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
  scrollBody: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  tierBlock: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: Spacing.sm + 2,
    gap: Spacing.xs + 2,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 1,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  footerRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  footerBtn: {
    flex: 1,
  },
  footerBtnPrimary: {
    flex: 2,
  },
});
