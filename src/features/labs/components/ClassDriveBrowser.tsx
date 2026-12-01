import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import {
  AcademicSemesterNumber,
  ClassGroupLetter,
  getBranchesForClassLetter,
  getClassGroupLetter,
  getClassLettersForSemester,
  getCoursesForSemester,
  getCourseSemester,
  getSemestersForPeriod,
  normalizeCourseName,
  PERIOD_INFO,
  SEMESTER_CURRICULUM,
} from '@/constants/courses';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAcademicPeriod } from '@/store/academicPeriod';
import { PracticalClass, PracticalSession } from '@/types/attendance';
import { LabLocation } from '@/types/lab';

export interface ClassDriveBrowserProps {
  classes: PracticalClass[];
  sessions: PracticalSession[];
  labs: LabLocation[];
  creatingBranchKey?: string | null;
  onToggleClassOpen: (cls: PracticalClass) => void;
  onAssignAssistant: (cls: PracticalClass) => void;
  onCreateBranchClass: (params: {
    semester: AcademicSemesterNumber;
    courseName: string;
    branchCode: string;
    defaultRoom: string;
  }) => void;
}

/**
 * Browser Kelas bergaya Google Drive (drill-down berjenjang):
 * Semester (1,3,5 / 2,4,6) -> Mata Kuliah -> Kelas (A..E) -> Cabang Kelas (A1, A2, ...).
 */
export function ClassDriveBrowser({
  classes,
  sessions,
  labs,
  creatingBranchKey = null,
  onToggleClassOpen,
  onAssignAssistant,
  onCreateBranchClass,
}: ClassDriveBrowserProps) {
  const { effectivePeriod, periodTheme } = useAcademicPeriod();
  const [showAllSemesters, setShowAllSemesters] = useState(false);
  const [selectedSemesterState, setSelectedSemesterState] =
    useState<AcademicSemesterNumber | null>(null);
  const [selectedCourseState, setSelectedCourseState] = useState<string | null>(null);
  const [selectedClassLetterState, setSelectedClassLetterState] =
    useState<ClassGroupLetter | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Otomatis reset posisi folder jika Admin mengganti periode (Ganjil <-> Genap) tanpa setState dalam effect
  const selectedSemester =
    selectedSemesterState &&
    (showAllSemesters ||
      SEMESTER_CURRICULUM[selectedSemesterState].period === effectivePeriod)
      ? selectedSemesterState
      : null;
  const selectedCourse = selectedSemester ? selectedCourseState : null;
  const selectedClassLetter = selectedCourse ? selectedClassLetterState : null;

  const semesterList = useMemo<AcademicSemesterNumber[]>(() => {
    if (showAllSemesters) {
      return [1, 2, 3, 4, 5, 6];
    }
    return getSemestersForPeriod(effectivePeriod);
  }, [showAllSemesters, effectivePeriod]);

  const findClassForCourseAndBranch = (
    courseName: string,
    branchCode: string
  ): PracticalClass | undefined => {
    const normCourse = normalizeCourseName(courseName).toLowerCase();
    const normBranch = branchCode.trim().toUpperCase();

    const exact = classes.find(
      (c) =>
        (c.classCode || '').trim().toUpperCase() === normBranch &&
        normalizeCourseName(c.courseName || '').toLowerCase() === normCourse
    );
    if (exact) return exact;

    return classes.find(
      (c) =>
        (c.classCode || '').trim().toUpperCase() === normBranch &&
        !c.courseName
    );
  };

  const findDefaultRoomForCourse = (courseName: string): string => {
    const norm = normalizeCourseName(courseName).toLowerCase();
    const matchedLab = labs.find(
      (l) => normalizeCourseName(l.courseName || '').toLowerCase() === norm
    );
    return matchedLab?.building || matchedLab?.name || 'Lab Praktikum';
  };

  const countClassesInSemester = (semester: AcademicSemesterNumber) => {
    return classes.filter((c) => getCourseSemester(c.courseName) === semester)
      .length;
  };

  const coursesInSelectedSemester = useMemo(() => {
    if (!selectedSemester) return [];
    const baseCourses = getCoursesForSemester(selectedSemester);
    const extraCourses = classes
      .filter((c) => getCourseSemester(c.courseName) === selectedSemester)
      .map((c) => normalizeCourseName(c.courseName))
      .filter((name) => name && !baseCourses.includes(name));
    const merged = Array.from(new Set([...baseCourses, ...extraCourses]));
    const q = searchQuery.trim().toLowerCase();
    return q ? merged.filter((c) => c.toLowerCase().includes(q)) : merged;
  }, [selectedSemester, classes, searchQuery]);

  const classLettersInSelectedSemester = useMemo(() => {
    if (!selectedSemester) return [];
    const letters = getClassLettersForSemester(selectedSemester);
    const q = searchQuery.trim().toUpperCase();
    if (!q) return letters;
    return letters.filter(
      (l) =>
        `KELAS ${l}`.includes(q) ||
        `${l}1`.includes(q) ||
        `${l}2`.includes(q)
    );
  }, [selectedSemester, searchQuery]);

  const branchesInSelectedClass = useMemo(() => {
    if (!selectedClassLetter || !selectedCourse) return [];
    const standardBranches = getBranchesForClassLetter(selectedClassLetter);
    const normCourse = normalizeCourseName(selectedCourse).toLowerCase();
    const extraBranches = classes
      .filter(
        (c) =>
          normalizeCourseName(c.courseName || '').toLowerCase() === normCourse &&
          getClassGroupLetter(c.classCode) === selectedClassLetter
      )
      .map((c) => (c.classCode || '').trim().toUpperCase())
      .filter((code) => Boolean(code) && !standardBranches.includes(code));

    const allBranches = Array.from(
      new Set([...standardBranches, ...extraBranches])
    );
    const q = searchQuery.trim().toUpperCase();
    return q ? allBranches.filter((b) => b.includes(q)) : allBranches;
  }, [selectedClassLetter, selectedCourse, classes, searchQuery]);

  const handleBack = () => {
    setSearchQuery('');
    if (selectedClassLetter) {
      setSelectedClassLetterState(null);
    } else if (selectedCourse) {
      setSelectedCourseState(null);
    } else if (selectedSemester) {
      setSelectedSemesterState(null);
    }
  };

  const currentLevelTitle = selectedClassLetter
    ? `Cabang Kelas ${selectedClassLetter} — ${selectedCourse}`
    : selectedCourse
    ? `Pilih Kelas — ${selectedCourse}`
    : selectedSemester
    ? `Mata Kuliah Semester ${selectedSemester}`
    : 'Pilih Semester Praktikum';

  return (
    <View style={styles.container}>
      {/* Drive Toolbar & Breadcrumb */}
      <Card variant="flat" padding="md" style={styles.driveToolbar}>
        <View style={styles.toolbarTopRow}>
          <View style={styles.inlineMeta}>
            <Icon
              name="folder-open-outline"
              size={18}
              color={periodTheme.accentColor}
            />
            <AppText variant="bodySm" weight="bold">
              Drive Struktur Kelas
            </AppText>
          </View>

          <Pressable
            onPress={() => {
              setShowAllSemesters((prev) => !prev);
              setSelectedSemesterState(null);
              setSelectedCourseState(null);
              setSelectedClassLetterState(null);
            }}
            style={[
              styles.scopeChip,
              showAllSemesters && {
                backgroundColor: periodTheme.accentBg,
                borderColor: periodTheme.accentBorder,
              },
            ]}
          >
            <AppText
              variant="caption"
              weight="bold"
              color={
                showAllSemesters ? periodTheme.accentDark : Colors.textSecondary
              }
            >
              {showAllSemesters
                ? 'Semua Smt (1–6)'
                : `Periode ${periodTheme.shortTitle} (${PERIOD_INFO[effectivePeriod].semesters.join(',')})`}
            </AppText>
          </Pressable>
        </View>

        {/* Breadcrumb Google Drive Style */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.breadcrumbRow}
        >
          <Pressable
            onPress={() => {
              setSelectedSemesterState(null);
              setSelectedCourseState(null);
              setSelectedClassLetterState(null);
              setSearchQuery('');
            }}
            style={[
              styles.crumbItem,
              !selectedSemester && {
                backgroundColor: periodTheme.accentBg,
                borderColor: periodTheme.accentBorder,
              },
            ]}
          >
            <Icon name="home-outline" size={13} color={periodTheme.accentColor} />
            <AppText
              variant="caption"
              weight={!selectedSemester ? 'bold' : 'semibold'}
              color={
                !selectedSemester
                  ? periodTheme.accentDark
                  : Colors.textSecondary
              }
            >
              Drive Kelas
            </AppText>
          </Pressable>

          {selectedSemester ? (
            <>
              <Icon name="chevron-forward" size={14} color={Colors.textLight} />
              <Pressable
                onPress={() => {
                  setSelectedCourseState(null);
                  setSelectedClassLetterState(null);
                  setSearchQuery('');
                }}
                style={[
                  styles.crumbItem,
                  !selectedCourse && {
                    backgroundColor: periodTheme.accentBg,
                    borderColor: periodTheme.accentBorder,
                  },
                ]}
              >
                <AppText
                  variant="caption"
                  weight={!selectedCourse ? 'bold' : 'semibold'}
                  color={
                    !selectedCourse
                      ? periodTheme.accentDark
                      : Colors.textSecondary
                  }
                >
                  Semester {selectedSemester}
                </AppText>
              </Pressable>
            </>
          ) : null}

          {selectedCourse ? (
            <>
              <Icon name="chevron-forward" size={14} color={Colors.textLight} />
              <Pressable
                onPress={() => {
                  setSelectedClassLetterState(null);
                  setSearchQuery('');
                }}
                style={[
                  styles.crumbItem,
                  !selectedClassLetter && {
                    backgroundColor: periodTheme.accentBg,
                    borderColor: periodTheme.accentBorder,
                  },
                ]}
              >
                <AppText
                  variant="caption"
                  weight={!selectedClassLetter ? 'bold' : 'semibold'}
                  color={
                    !selectedClassLetter
                      ? periodTheme.accentDark
                      : Colors.textSecondary
                  }
                >
                  {selectedCourse}
                </AppText>
              </Pressable>
            </>
          ) : null}

          {selectedClassLetter ? (
            <>
              <Icon name="chevron-forward" size={14} color={Colors.textLight} />
              <View
                style={[
                  styles.crumbItem,
                  {
                    backgroundColor: periodTheme.accentBg,
                    borderColor: periodTheme.accentBorder,
                  },
                ]}
              >
                <AppText
                  variant="caption"
                  weight="bold"
                  color={periodTheme.accentDark}
                >
                  Kelas {selectedClassLetter}
                </AppText>
              </View>
            </>
          ) : null}
        </ScrollView>

        {/* Baris Pencarian & Tombol Kembali */}
        <View style={styles.searchActionRow}>
          {selectedSemester ? (
            <Pressable onPress={handleBack} style={styles.backBtn}>
              <Icon name="arrow-back" size={15} color={Colors.text} />
              <AppText variant="caption" weight="bold">
                Kembali
              </AppText>
            </Pressable>
          ) : null}

          <View style={styles.searchBox}>
            <Icon name="search-outline" size={15} color={Colors.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Cari di folder ini..."
              placeholderTextColor={Colors.textLight}
              style={styles.searchInput}
            />
            {searchQuery ? (
              <Pressable onPress={() => setSearchQuery('')}>
                <Icon name="close-circle" size={15} color={Colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </Card>

      <View style={styles.levelTitleRow}>
        <AppText variant="title" weight="bold">
          {currentLevelTitle}
        </AppText>
      </View>

      {/* LEVEL 0: PILIHAN SEMESTER */}
      {!selectedSemester ? (
        <View style={styles.folderList}>
          {semesterList.map((smt) => {
            const spec = SEMESTER_CURRICULUM[smt];
            const isGenap = spec.period === 'GENAP';
            const folderAccent = isGenap ? Colors.genapPrimary : Colors.primary;
            const folderBg = isGenap ? Colors.genapBg : Colors.primaryBg;
            const activeCount = countClassesInSemester(smt);

            return (
              <Pressable
                key={smt}
                onPress={() => {
                  setSelectedSemesterState(smt);
                  setSearchQuery('');
                }}
                style={({ pressed }) => [
                  styles.folderCard,
                  pressed && styles.folderCardPressed,
                ]}
              >
                <View
                  style={[styles.folderIconBox, { backgroundColor: folderBg }]}
                >
                  <Icon name="folder" size={24} color={folderAccent} />
                </View>

                <View style={styles.folderTextCol}>
                  <View style={styles.folderTopRow}>
                    <AppText variant="title" weight="bold">
                      {spec.label}
                    </AppText>
                    <Badge
                      label={isGenap ? 'Genap' : 'Ganjil'}
                      variant={isGenap ? 'open' : 'primary'}
                      size="sm"
                    />
                  </View>
                  <AppText variant="caption" color={Colors.textSecondary}>
                    {spec.courses.length} Mata Kuliah • Kelas{' '}
                    {spec.classLetters.join(', ')} • {activeCount} Cabang Aktif
                  </AppText>
                  <AppText
                    variant="caption"
                    color={Colors.textMuted}
                    numberOfLines={1}
                  >
                    {spec.courses.join(', ')}
                  </AppText>
                </View>

                <Icon
                  name="chevron-forward"
                  size={18}
                  color={Colors.textMuted}
                />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* LEVEL 1: PILIHAN MATA KULIAH DALAM SEMESTER */}
      {selectedSemester && !selectedCourse ? (
        coursesInSelectedSemester.length === 0 ? (
          <EmptyState
            title="Mata Kuliah Tidak Ditemukan"
            message="Tidak ada mata kuliah yang cocok dengan kata kunci pencarian Anda."
            iconName="folder-outline"
          />
        ) : (
          <View style={styles.folderList}>
            {coursesInSelectedSemester.map((courseName) => {
              const norm = normalizeCourseName(courseName).toLowerCase();
              const courseClasses = classes.filter(
                (c) =>
                  normalizeCourseName(c.courseName || '').toLowerCase() === norm
              );
              const totalStudents = courseClasses.reduce(
                (sum, c) => sum + (c.studentIds?.length || 0),
                0
              );
              const classLetters = getClassLettersForSemester(selectedSemester);

              return (
                <Pressable
                  key={courseName}
                  onPress={() => {
                    setSelectedCourseState(courseName);
                    setSearchQuery('');
                  }}
                  style={({ pressed }) => [
                    styles.folderCard,
                    pressed && styles.folderCardPressed,
                  ]}
                >
                  <View
                    style={[
                      styles.folderIconBox,
                      { backgroundColor: periodTheme.accentBg },
                    ]}
                  >
                    <Icon
                      name="folder-open"
                      size={22}
                      color={periodTheme.accentColor}
                    />
                  </View>

                  <View style={styles.folderTextCol}>
                    <AppText variant="bodySm" weight="bold">
                      {courseName}
                    </AppText>
                    <AppText variant="caption" color={Colors.textSecondary}>
                      Kelas {classLetters.join(', ')} • {courseClasses.length}{' '}
                      Cabang Terdaftar
                    </AppText>
                    <AppText variant="caption" color={Colors.textMuted}>
                      {totalStudents} Praktikan terdaftar di database
                    </AppText>
                  </View>

                  <Icon
                    name="chevron-forward"
                    size={18}
                    color={Colors.textMuted}
                  />
                </Pressable>
              );
            })}
          </View>
        )
      ) : null}

      {/* LEVEL 2: PILIHAN KELAS (A, B, C, D [, E]) */}
      {selectedSemester && selectedCourse && !selectedClassLetter ? (
        <View style={styles.folderList}>
          {classLettersInSelectedSemester.map((letter) => {
            const branchCodes = getBranchesForClassLetter(letter);
            const activeBranches = branchCodes
              .map((code) => findClassForCourseAndBranch(selectedCourse, code))
              .filter(Boolean) as PracticalClass[];
            const totalStudents = activeBranches.reduce(
              (sum, c) => sum + (c.studentIds?.length || 0),
              0
            );

            return (
              <Pressable
                key={letter}
                onPress={() => {
                  setSelectedClassLetterState(letter);
                  setSearchQuery('');
                }}
                style={({ pressed }) => [
                  styles.folderCard,
                  pressed && styles.folderCardPressed,
                ]}
              >
                <View
                  style={[
                    styles.letterBadge,
                    { backgroundColor: periodTheme.accentBg },
                  ]}
                >
                  <AppText
                    variant="h2"
                    weight="bold"
                    color={periodTheme.accentColor}
                  >
                    {letter}
                  </AppText>
                </View>

                <View style={styles.folderTextCol}>
                  <View style={styles.folderTopRow}>
                    <AppText variant="title" weight="bold">
                      Kelas {letter}
                    </AppText>
                    <Badge
                      label={`${activeBranches.length}/${branchCodes.length} Cabang Aktif`}
                      variant={activeBranches.length > 0 ? 'primary' : 'closed'}
                      size="sm"
                    />
                  </View>
                  <AppText variant="caption" color={Colors.textSecondary}>
                    Cabang: {branchCodes.join(', ')} • {totalStudents} Praktikan
                  </AppText>
                </View>

                <Icon
                  name="chevron-forward"
                  size={18}
                  color={Colors.textMuted}
                />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* LEVEL 3: DAFTAR CABANG KELAS (A1, A2, B1, B2, ...) */}
      {selectedSemester && selectedCourse && selectedClassLetter ? (
        <View style={styles.folderList}>
          {branchesInSelectedClass.map((branchCode) => {
            const cls = findClassForCourseAndBranch(selectedCourse, branchCode);
            const defaultRoom = findDefaultRoomForCourse(selectedCourse);
            const branchKey = `${selectedCourse}::${branchCode}`;
            const isCreating = creatingBranchKey === branchKey;

            const relatedSessions = sessions.filter(
              (s) =>
                (s.classCode || '').trim().toUpperCase() === branchCode &&
                normalizeCourseName(s.courseName || '').toLowerCase() ===
                  normalizeCourseName(selectedCourse).toLowerCase()
            );
            const openSessionCount = relatedSessions.filter(
              (s) => s.status === 'OPEN'
            ).length;

            if (!cls) {
              return (
                <Card
                  key={branchCode}
                  variant="flat"
                  padding="md"
                  style={styles.branchCard}
                >
                  <View style={styles.branchHeader}>
                    <View style={styles.branchBadgeMuted}>
                      <AppText
                        variant="title"
                        weight="bold"
                        color={Colors.textMuted}
                      >
                        {branchCode}
                      </AppText>
                    </View>
                    <View style={styles.folderTextCol}>
                      <AppText variant="bodySm" weight="bold">
                        {selectedCourse} — Cabang {branchCode}
                      </AppText>
                      <AppText variant="caption" color={Colors.textMuted}>
                        Semester {selectedSemester} • Belum diaktifkan di database
                      </AppText>
                    </View>
                    <Badge label="Belum Aktif" variant="closed" size="sm" />
                  </View>

                  <CustomButton
                    title={`+ Aktifkan Cabang ${branchCode}`}
                    variant="outline"
                    size="sm"
                    loading={isCreating}
                    onPress={() =>
                      onCreateBranchClass({
                        semester: selectedSemester,
                        courseName: selectedCourse,
                        branchCode,
                        defaultRoom,
                      })
                    }
                  />
                </Card>
              );
            }

            return (
              <Card
                key={cls.id}
                variant="default"
                padding="md"
                style={styles.branchCard}
              >
                <View style={styles.branchHeader}>
                  <View
                    style={[
                      styles.branchBadgeActive,
                      { backgroundColor: periodTheme.accentBg },
                    ]}
                  >
                    <AppText
                      variant="h2"
                      weight="bold"
                      color={periodTheme.accentColor}
                    >
                      {cls.classCode}
                    </AppText>
                  </View>

                  <View style={styles.folderTextCol}>
                    <View style={styles.folderTopRow}>
                      <AppText
                        variant="title"
                        weight="bold"
                        style={styles.flexText}
                      >
                        {cls.courseName || selectedCourse} ({cls.classCode})
                      </AppText>
                      <Badge
                        label={cls.isOpen !== false ? 'Terbuka' : 'Ditutup'}
                        variant={cls.isOpen !== false ? 'open' : 'closed'}
                        size="sm"
                        showDot
                      />
                    </View>

                    <AppText variant="caption" color={Colors.textMuted}>
                      Ruangan: {cls.room || defaultRoom} •{' '}
                      {cls.studentIds?.length || 0} Praktikan •{' '}
                      {relatedSessions.length} Sesi ({openSessionCount} Live)
                    </AppText>
                    <AppText variant="caption" color={Colors.textSecondary}>
                      Kode Praktikan: {cls.studentJoinCode || '-'} • Invite Asprak:{' '}
                      {cls.assistantInviteCode || '-'}
                    </AppText>
                    <View style={styles.inlineMeta}>
                      <Icon
                        name="people"
                        size={13}
                        color={periodTheme.accentColor}
                      />
                      <AppText
                        variant="caption"
                        weight="semibold"
                        color={periodTheme.accentDark}
                        style={styles.flexText}
                      >
                        Asprak:{' '}
                        {(cls.assistantNames && cls.assistantNames.length > 0
                          ? cls.assistantNames.join(', ')
                          : cls.assistantName) || 'Belum Ditugaskan'}
                      </AppText>
                    </View>
                  </View>
                </View>

                <View style={styles.branchActionRow}>
                  <CustomButton
                    title={cls.isOpen !== false ? 'Tutup Kelas' : 'Buka Kelas'}
                    variant="outline"
                    size="sm"
                    fullWidth={false}
                    style={styles.branchActionBtn}
                    onPress={() => onToggleClassOpen(cls)}
                  />
                  <CustomButton
                    title="Atur Asprak"
                    variant="primary"
                    size="sm"
                    fullWidth={false}
                    style={styles.branchActionBtn}
                    onPress={() => onAssignAssistant(cls)}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.sm + 2,
  },
  driveToolbar: {
    gap: Spacing.sm,
  },
  toolbarTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  scopeChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  breadcrumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  crumbItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  searchActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    minHeight: 38,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.sm,
    minHeight: 38,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.sm,
    color: Colors.text,
    paddingVertical: 0,
  },
  levelTitleRow: {
    paddingTop: Spacing.xxs,
  },
  folderList: {
    gap: Spacing.sm,
  },
  folderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: Spacing.sm + 4,
    ...Shadows.sm,
  },
  folderCardPressed: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryGhost,
  },
  folderIconBox: {
    width: 46,
    height: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterBadge: {
    width: 46,
    height: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderTextCol: {
    flex: 1,
    gap: 2,
  },
  folderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  flexText: {
    flex: 1,
  },
  branchCard: {
    gap: Spacing.sm,
  },
  branchHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm + 2,
  },
  branchBadgeActive: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  branchBadgeMuted: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  branchActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  branchActionBtn: {
    flex: 1,
  },
});
