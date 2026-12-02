import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { FeedbackModal, FeedbackType } from '@/components/ui/FeedbackModal';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import {
  AcademicSemesterNumber,
  getBranchesForClassLetter,
  getClassLettersForSemester,
  getCoursesForSemester,
  OFFICIAL_COURSES,
} from '@/constants/courses';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { BulkInsertStagingList } from '@/features/labs/components/BulkInsertStagingList';
import {
  bulkInsertLabsForCourse,
  DistributionBranchTarget,
  insertAslabsBatch,
  insertAssistantsToLab,
  insertStudentsToLab,
  subscribeLabs,
} from '@/services/labs';
import { useAcademicPeriod } from '@/store/academicPeriod';
import { useCurrentUser } from '@/store/hooks';
import { LabLocation } from '@/types/lab';
import {
  BulkInsertKind,
  BulkRowDecision,
  BulkStagingRow,
  createEmptyStagingRow,
  generateBulkCsvTemplate,
  getBulkTemplateFilename,
  parseBulkCsv,
  validateStagingRowData,
} from '@/utils/bulkTemplate';

type DistributionMode = 'CSV_OR_LAB' | 'AUTO_PERIOD';

const BULK_TABS: { key: BulkInsertKind; title: string; subtitle: string }[] = [
  {
    key: 'LABS',
    title: '1. Lab (per MK)',
    subtitle: 'Tambahkan satu atau banyak laboratorium untuk 1 mata kuliah pilihan.',
  },
  {
    key: 'STUDENTS',
    title: '2. Praktikan',
    subtitle:
      'Masukkan praktikan beserta persebaran semester, mata kuliah, & cabang kelas (atau sebar otomatis).',
  },
  {
    key: 'ASSISTANTS',
    title: '3. Asprak',
    subtitle:
      'Masukkan asprak penanggung jawab beserta persebaran mata kuliah & cabang kelas.',
  },
  {
    key: 'ASLABS',
    title: '4. Aslab',
    subtitle:
      'Tambahkan asisten laboratorium (Aslab) pengelola ruang lab dan cakupan periode.',
  },
];

export default function AslabBulkInsertScreen() {
  const { currentUser } = useCurrentUser();
  const { effectivePeriod, semesters: periodSemesters } = useAcademicPeriod();
  const [activeKind, setActiveKind] = useState<BulkInsertKind>('LABS');
  const [labs, setLabs] = useState<LabLocation[]>([]);

  // Target per opsi terpisah
  const [selectedCourse, setSelectedCourse] = useState<string>(OFFICIAL_COURSES[5]);
  const [selectedLabIdForStudents, setSelectedLabIdForStudents] = useState<string>('');
  const [selectedLabIdForAssistants, setSelectedLabIdForAssistants] = useState<string>('');
  const [selectedLabIdForAslabs, setSelectedLabIdForAslabs] = useState<string>('');

  // Mode persebaran untuk Praktikan & Asprak
  const [distributionMode, setDistributionMode] = useState<DistributionMode>('CSV_OR_LAB');
  const [targetSemesterFilter, setTargetSemesterFilter] = useState<
    'ALL' | AcademicSemesterNumber
  >('ALL');

  // Staging list terpisah per opsi
  const [stagingByKind, setStagingByKind] = useState<
    Record<BulkInsertKind, BulkStagingRow<Record<string, string>>[]>
  >({
    LABS: [],
    STUDENTS: [],
    ASSISTANTS: [],
    ASLABS: [],
  });

  const [downloading, setDownloading] = useState(false);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);

  const [feedback, setFeedback] = useState<{
    visible: boolean;
    type: FeedbackType;
    title: string;
    message: string;
  }>({
    visible: false,
    type: 'info',
    title: '',
    message: '',
  });

  useEffect(() => {
    const unsub = subscribeLabs((list) => {
      setLabs(list);
      if (list.length > 0) {
        setSelectedLabIdForStudents((prev) =>
          prev && list.some((l) => l.id === prev) ? prev : list[0].id
        );
        setSelectedLabIdForAssistants((prev) =>
          prev && list.some((l) => l.id === prev) ? prev : list[0].id
        );
        setSelectedLabIdForAslabs((prev) =>
          prev && list.some((l) => l.id === prev) ? prev : list[0].id
        );
      }
    });
    return () => unsub();
  }, []);

  const effectiveSemesterFilter: 'ALL' | AcademicSemesterNumber =
    targetSemesterFilter === 'ALL' || periodSemesters.includes(targetSemesterFilter)
      ? targetSemesterFilter
      : 'ALL';

  const autoDistributeTargets = useMemo<DistributionBranchTarget[]>(() => {
    const semestersToUse =
      effectiveSemesterFilter === 'ALL' ? periodSemesters : [effectiveSemesterFilter];
    const fallbackLab = labs[0];
    const list: DistributionBranchTarget[] = [];
    for (const sem of semestersToUse) {
      const courses = getCoursesForSemester(sem);
      const letters = getClassLettersForSemester(sem);
      for (const courseName of courses) {
        const matchedLab =
          labs.find(
            (l) => (l.courseName || '').toLowerCase() === courseName.toLowerCase()
          ) ?? fallbackLab;
        for (const letter of letters) {
          const branches = getBranchesForClassLetter(letter);
          for (const classCode of branches) {
            list.push({
              semester: sem,
              courseName,
              classCode,
              labId: matchedLab?.id,
              labRoom: matchedLab?.name,
            });
          }
        }
      }
    }
    return list;
  }, [effectiveSemesterFilter, labs, periodSemesters]);

  const activeRows = stagingByKind[activeKind];
  const activeTabMeta = BULK_TABS.find((t) => t.key === activeKind)!;

  const setRowsForActiveKind = (
    updater: (
      prev: BulkStagingRow<Record<string, string>>[]
    ) => BulkStagingRow<Record<string, string>>[]
  ) => {
    setStagingByKind((prev) => ({
      ...prev,
      [activeKind]: updater(prev[activeKind]),
    }));
  };

  /**
   * Unduh template CSV (SDK 58 File/Paths + Sharing di Native, Blob download di Web).
   */
  const handleDownloadTemplate = async () => {
    setDownloading(true);
    try {
      const includeDistributionCols = activeKind !== 'LABS';
      const csv = generateBulkCsvTemplate(activeKind, includeDistributionCols);
      const filename = getBulkTemplateFilename(activeKind);

      if (Platform.OS === 'web') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);

        setFeedback({
          visible: true,
          type: 'success',
          title: 'Template Diunduh',
          message: `Template "${filename}" berhasil diunduh ke folder Downloads browser Anda.`,
        });
        return;
      }

      const file = new File(Paths.cache, filename);
      file.create({ intermediates: true, overwrite: true });
      await file.write(csv);

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'text/csv',
          dialogTitle: `Simpan ${filename}`,
          UTI: 'public.comma-separated-values-text',
        });
      } else {
        setFeedback({
          visible: true,
          type: 'success',
          title: 'Template Tersimpan',
          message: `Template berhasil dibuat di ${file.uri}.`,
        });
      }
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Mengunduh Template',
        message: err?.message || 'Terjadi kesalahan saat membuat file CSV template.',
      });
    } finally {
      setDownloading(false);
    }
  };

  /**
   * Unggah & parse CSV menjadi baris staging interaktif di ScrollView.
   */
  const handlePickCsvFile = async () => {
    setPicking(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'application/csv', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      let csvText = '';

      if (Platform.OS === 'web') {
        const resp = await fetch(asset.uri);
        csvText = await resp.text();
      } else {
        const pickedFile = new File(asset.uri);
        csvText = await pickedFile.text();
      }

      const parsedRows = parseBulkCsv(activeKind, csvText);
      if (parsedRows.length === 0) {
        setFeedback({
          visible: true,
          type: 'warning',
          title: 'File CSV Kosong',
          message:
            'Tidak ditemukan baris data di dalam file yang diunggah. Pastikan format mengikuti template.',
        });
        return;
      }

      setRowsForActiveKind(() => parsedRows);
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Membaca File CSV',
        message: err?.message || 'Pastikan file yang dipilih berformat teks CSV yang valid.',
      });
    } finally {
      setPicking(false);
    }
  };

  const handleLoadSampleRows = () => {
    const sampleCsv = generateBulkCsvTemplate(activeKind, activeKind !== 'LABS');
    const parsed = parseBulkCsv(activeKind, sampleCsv);
    setRowsForActiveKind(() => parsed);
  };

  const handleAddSingleRow = () => {
    const prefill =
      activeKind === 'LABS'
        ? {
            building: 'Gedung E',
            latitude: '-7.048043',
            longitude: '110.440956',
            radiusMeters: '50',
            gracePeriodMinutes: '15',
            fineAmount: '10000',
          }
        : undefined;
    const blankRow = createEmptyStagingRow(activeKind, prefill);
    setRowsForActiveKind((prev) => [blankRow, ...prev]);
  };

  const handleUpdateRowField = (rowId: string, fieldKey: string, value: string) => {
    setRowsForActiveKind((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const nextData = { ...row.data, [fieldKey]: value };
        const nextMissing = validateStagingRowData(activeKind, nextData);
        const nextDecision: BulkRowDecision =
          row.decision === 'ACCEPTED' && nextMissing.length > 0
            ? 'PENDING'
            : row.decision;
        return {
          ...row,
          data: nextData,
          missingFields: nextMissing,
          decision: nextDecision,
        };
      })
    );
  };

  const handleSetRowDecision = (rowId: string, decision: BulkRowDecision) => {
    setRowsForActiveKind((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, decision } : row))
    );
  };

  const handleAcceptAllValid = () => {
    setRowsForActiveKind((prev) =>
      prev.map((row) =>
        row.missingFields.length === 0 ? { ...row, decision: 'ACCEPTED' } : row
      )
    );
  };

  const handleDenyAll = () => {
    setRowsForActiveKind((prev) =>
      prev.map((row) => ({ ...row, decision: 'DENIED' }))
    );
  };

  const handleRemoveRow = (rowId: string) => {
    setRowsForActiveKind((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const handleSaveAccepted = async () => {
    const acceptedRows = activeRows.filter(
      (r) => r.decision === 'ACCEPTED' && r.missingFields.length === 0
    );
    if (acceptedRows.length === 0) {
      setFeedback({
        visible: true,
        type: 'warning',
        title: 'Belum Ada Baris Disetujui',
        message: 'Setujui minimal 1 baris data yang lengkap sebelum menyimpan ke Firestore.',
      });
      return;
    }

    setSaving(true);
    try {
      if (activeKind === 'LABS') {
        if (!selectedCourse.trim()) {
          throw new Error('Pilih 1 mata kuliah terlebih dahulu.');
        }
        const res = await bulkInsertLabsForCourse(
          selectedCourse,
          acceptedRows.map((r) => ({
            name: r.data.name,
            building: r.data.building,
            latitude: Number(r.data.latitude),
            longitude: Number(r.data.longitude),
            radiusMeters: Number(r.data.radiusMeters),
            gracePeriodMinutes: Number(r.data.gracePeriodMinutes),
            fineAmount: Number(r.data.fineAmount),
          })),
          { uid: currentUser.id, name: currentUser.name }
        );

        setRowsForActiveKind((prev) =>
          prev.filter((r) => r.decision !== 'ACCEPTED')
        );
        setFeedback({
          visible: true,
          type: 'success',
          title: 'Laboratorium Berhasil Disimpan!',
          message: `${res.insertedCount} laboratorium untuk mata kuliah ${selectedCourse} telah disimpan ke Cloud Firestore.`,
        });
      } else if (activeKind === 'STUDENTS') {
        const hasCsvDistribution = acceptedRows.some(
          (r) =>
            Boolean(r.data.courseName?.trim()) && Boolean(r.data.classCode?.trim())
        );
        if (
          distributionMode === 'CSV_OR_LAB' &&
          !selectedLabIdForStudents &&
          !hasCsvDistribution
        ) {
          throw new Error(
            'Pilih laboratorium tujuan atau sertakan kolom courseName & classCode pada CSV.'
          );
        }
        const defaultSemester =
          effectiveSemesterFilter === 'ALL'
            ? periodSemesters[0]
            : effectiveSemesterFilter;
        const res = await insertStudentsToLab(
          selectedLabIdForStudents || labs[0]?.id || '',
          acceptedRows.map((r) => ({
            studentName: r.data.studentName,
            studentNim: r.data.studentNim,
            email: r.data.email,
            semester: r.data.semester,
            courseName: r.data.courseName,
            classCode: r.data.classCode,
            labRoom: r.data.labRoom,
          })),
          currentUser.name,
          {
            autoDistributeTargets:
              distributionMode === 'AUTO_PERIOD' ? autoDistributeTargets : undefined,
            defaultSemester,
          }
        );

        const targetLab = labs.find((l) => l.id === selectedLabIdForStudents);
        setRowsForActiveKind((prev) =>
          prev.filter((r) => r.decision !== 'ACCEPTED')
        );
        setFeedback({
          visible: true,
          type: 'success',
          title: 'Praktikan & Persebaran Tersimpan!',
          message: `${res.addedCount} praktikan berhasil disimpan${
            res.updatedClassesCount > 0
              ? ` ke ${res.updatedClassesCount} cabang kelas`
              : targetLab
                ? ` ke ${targetLab.name}`
                : ''
          }${res.createdUsersCount > 0 ? ` (${res.createdUsersCount} profil baru dibuat)` : ''}.`,
        });
      } else if (activeKind === 'ASSISTANTS') {
        const hasCsvDistribution = acceptedRows.some(
          (r) =>
            Boolean(r.data.courseName?.trim()) && Boolean(r.data.classCode?.trim())
        );
        if (
          distributionMode === 'CSV_OR_LAB' &&
          !selectedLabIdForAssistants &&
          !hasCsvDistribution
        ) {
          throw new Error(
            'Pilih laboratorium tujuan atau sertakan kolom courseName & classCode pada CSV.'
          );
        }
        const defaultSemester =
          effectiveSemesterFilter === 'ALL'
            ? periodSemesters[0]
            : effectiveSemesterFilter;
        const res = await insertAssistantsToLab(
          selectedLabIdForAssistants || labs[0]?.id || '',
          acceptedRows.map((r) => ({
            assistantName: r.data.assistantName,
            assistantCode: r.data.assistantCode,
            email: r.data.email,
            semester: r.data.semester,
            courseName: r.data.courseName,
            classCode: r.data.classCode,
            labRoom: r.data.labRoom,
          })),
          currentUser.name,
          {
            autoDistributeTargets:
              distributionMode === 'AUTO_PERIOD' ? autoDistributeTargets : undefined,
            defaultSemester,
          }
        );

        const targetLab = labs.find((l) => l.id === selectedLabIdForAssistants);
        setRowsForActiveKind((prev) =>
          prev.filter((r) => r.decision !== 'ACCEPTED')
        );
        setFeedback({
          visible: true,
          type: 'success',
          title: 'Asprak & Persebaran Tersimpan!',
          message: `${res.addedCount} asprak berhasil disimpan${
            res.updatedClassesCount > 0
              ? ` ke ${res.updatedClassesCount} cabang kelas`
              : targetLab
                ? ` ke ${targetLab.name}`
                : ''
          }${res.createdUsersCount > 0 ? ` (${res.createdUsersCount} profil baru dibuat)` : ''}.`,
        });
      } else {
        const res = await insertAslabsBatch(
          selectedLabIdForAslabs || labs[0]?.id || '',
          acceptedRows.map((r) => ({
            aslabName: r.data.aslabName,
            aslabCode: r.data.aslabCode,
            email: r.data.email,
            managedLab: r.data.managedLab,
            periodScope: r.data.periodScope,
          })),
          currentUser.name
        );

        setRowsForActiveKind((prev) =>
          prev.filter((r) => r.decision !== 'ACCEPTED')
        );
        setFeedback({
          visible: true,
          type: 'success',
          title: 'Aslab Berhasil Disimpan!',
          message: `${res.addedCount} aslab berhasil disimpan ke database${res.createdUsersCount > 0 ? ` (${res.createdUsersCount} profil baru dibuat)` : ''}.`,
        });
      }
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Menyimpan Data',
        message: err?.message || 'Terjadi kesalahan saat menyimpan ke Firestore.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll withBottomNavPadding contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <AppText variant="caption" color={Colors.primary} weight="bold">
          SINGLE & BULK INSERT TERPISAH
        </AppText>
        <AppText variant="h1" style={styles.title}>
          Input Data Massal & Satuan
        </AppText>
        <AppText variant="bodySm" color={Colors.textSecondary}>
          Pilih salah satu dari 4 menu input terpisah di bawah ini, unduh template CSV, lalu tinjau tiap baris sebelum disimpan.
        </AppText>
      </View>

      {/* 4 Menu/Tab Terpisah */}
      <View style={styles.tabsRow} accessibilityRole="tablist">
        {BULK_TABS.map((tab) => {
          const active = activeKind === tab.key;
          const count = stagingByKind[tab.key].length;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveKind(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
            >
              <AppText
                variant="caption"
                weight="bold"
                color={active ? Colors.textWhite : Colors.textSecondary}
                numberOfLines={1}
              >
                {tab.title}
              </AppText>
              {count > 0 ? (
                <AppText
                  variant="caption"
                  color={active ? Colors.textWhiteMuted : Colors.primary}
                >
                  {count} baris
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {/* Panel Target & Aksi untuk Tab Aktif */}
      <Card variant="default" padding="md" style={styles.targetCard}>
        <View style={styles.targetHeader}>
          <Badge label={activeTabMeta.title} variant="primary" size="sm" />
          <AppText variant="bodySm" color={Colors.textSecondary}>
            {activeTabMeta.subtitle}
          </AppText>
        </View>

        {activeKind === 'LABS' ? (
          <View style={styles.selectorGroup}>
            <AppText variant="caption" weight="bold" color={Colors.textMuted}>
              PILIH 1 MATA KULIAH TARGET *
            </AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {OFFICIAL_COURSES.map((course) => {
                const selected = course === selectedCourse;
                return (
                  <Pressable
                    key={course}
                    onPress={() => setSelectedCourse(course)}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <AppText
                      variant="caption"
                      weight={selected ? 'bold' : 'medium'}
                      color={selected ? Colors.textWhite : Colors.textSecondary}
                    >
                      {course}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : (
          <View style={styles.selectorGroup}>
            {(activeKind === 'STUDENTS' || activeKind === 'ASSISTANTS') && (
              <View style={styles.selectorGroup}>
                <AppText variant="caption" weight="bold" color={Colors.textMuted}>
                  MODE PERSEBARAN KELAS & MATA KULIAH
                </AppText>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsScroll}
                >
                  <Pressable
                    onPress={() => setDistributionMode('CSV_OR_LAB')}
                    style={[
                      styles.chip,
                      distributionMode === 'CSV_OR_LAB' && styles.chipSelected,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight={distributionMode === 'CSV_OR_LAB' ? 'bold' : 'medium'}
                      color={
                        distributionMode === 'CSV_OR_LAB'
                          ? Colors.textWhite
                          : Colors.text
                      }
                    >
                      Sesuai Kolom CSV / Lab Target
                    </AppText>
                    <AppText
                      variant="caption"
                      color={
                        distributionMode === 'CSV_OR_LAB'
                          ? Colors.textWhiteMuted
                          : Colors.textMuted
                      }
                    >
                      Pakai courseName & classCode di CSV
                    </AppText>
                  </Pressable>
                  <Pressable
                    onPress={() => setDistributionMode('AUTO_PERIOD')}
                    style={[
                      styles.chip,
                      distributionMode === 'AUTO_PERIOD' && styles.chipSelected,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight={distributionMode === 'AUTO_PERIOD' ? 'bold' : 'medium'}
                      color={
                        distributionMode === 'AUTO_PERIOD'
                          ? Colors.textWhite
                          : Colors.text
                      }
                    >
                      Sebar Merata ke Cabang ({effectivePeriod})
                    </AppText>
                    <AppText
                      variant="caption"
                      color={
                        distributionMode === 'AUTO_PERIOD'
                          ? Colors.textWhiteMuted
                          : Colors.textMuted
                      }
                    >
                      Bagi rata ke {autoDistributeTargets.length} cabang kelas
                    </AppText>
                  </Pressable>
                </ScrollView>

                {distributionMode === 'AUTO_PERIOD' ? (
                  <View style={styles.selectorGroup}>
                    <AppText variant="caption" weight="bold" color={Colors.textMuted}>
                      CAKUPAN SEMESTER PERSEBARAN ({effectivePeriod})
                    </AppText>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.chipsScroll}
                    >
                      <Pressable
                        onPress={() => setTargetSemesterFilter('ALL')}
                        style={[
                          styles.chip,
                          effectiveSemesterFilter === 'ALL' && styles.chipSelected,
                        ]}
                      >
                        <AppText
                          variant="caption"
                          weight={effectiveSemesterFilter === 'ALL' ? 'bold' : 'medium'}
                          color={
                            effectiveSemesterFilter === 'ALL'
                              ? Colors.textWhite
                              : Colors.text
                          }
                        >
                          Semua ({periodSemesters.join(', ')})
                        </AppText>
                      </Pressable>
                      {periodSemesters.map((sem) => {
                        const selected = effectiveSemesterFilter === sem;
                        return (
                          <Pressable
                            key={sem}
                            onPress={() => setTargetSemesterFilter(sem)}
                            style={[styles.chip, selected && styles.chipSelected]}
                          >
                            <AppText
                              variant="caption"
                              weight={selected ? 'bold' : 'medium'}
                              color={selected ? Colors.textWhite : Colors.text}
                            >
                              Semester {sem}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}
              </View>
            )}

            <AppText variant="caption" weight="bold" color={Colors.textMuted}>
              {activeKind === 'ASLABS'
                ? 'LABORATORIUM UTAMA FALLBACK (BILA KOLOM managedLab KOSONG)'
                : 'LABORATORIUM TARGET / FALLBACK *'}
            </AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {labs.map((lab) => {
                const currentTargetId =
                  activeKind === 'STUDENTS'
                    ? selectedLabIdForStudents
                    : activeKind === 'ASSISTANTS'
                      ? selectedLabIdForAssistants
                      : selectedLabIdForAslabs;
                const selected = lab.id === currentTargetId;
                return (
                  <Pressable
                    key={lab.id}
                    onPress={() => {
                      if (activeKind === 'STUDENTS') {
                        setSelectedLabIdForStudents(lab.id);
                      } else if (activeKind === 'ASSISTANTS') {
                        setSelectedLabIdForAssistants(lab.id);
                      } else {
                        setSelectedLabIdForAslabs(lab.id);
                      }
                    }}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <AppText
                      variant="caption"
                      weight={selected ? 'bold' : 'medium'}
                      color={selected ? Colors.textWhite : Colors.text}
                    >
                      {lab.name}
                    </AppText>
                    <AppText
                      variant="caption"
                      color={selected ? Colors.textWhiteMuted : Colors.textMuted}
                    >
                      {lab.courseName || lab.building}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Tombol Download Template, Upload CSV, & Single Insert Manual */}
        <View style={styles.actionsGrid}>
          <CustomButton
            title="Unduh Template CSV"
            variant="outline"
            size="sm"
            loading={downloading}
            icon={<Icon name="download-outline" size={16} color={Colors.primary} />}
            onPress={handleDownloadTemplate}
            style={styles.halfBtn}
          />
          <CustomButton
            title="Upload File CSV"
            variant="primary"
            size="sm"
            loading={picking}
            icon={<Icon name="document-attach-outline" size={16} color={Colors.textWhite} />}
            onPress={handlePickCsvFile}
            style={styles.halfBtn}
          />
        </View>

        <View style={styles.actionsGrid}>
          <CustomButton
            title="+ Tambah 1 Baris (Single)"
            variant="secondary"
            size="sm"
            icon={<Icon name="add-outline" size={16} color={Colors.primary} />}
            onPress={handleAddSingleRow}
            style={styles.halfBtn}
          />
          <CustomButton
            title="Muat Contoh Staging"
            variant="ghost"
            size="sm"
            icon={<Icon name="sparkles-outline" size={16} color={Colors.primary} />}
            onPress={handleLoadSampleRows}
            style={styles.halfBtn}
          />
        </View>
      </Card>

      {/* Staging Editor dalam ScrollView */}
      {activeRows.length === 0 ? (
        <EmptyState
          title="Staging Belum Terisi"
          message="Unduh template CSV lalu unggah file Anda, atau tekan '+ Tambah 1 Baris (Single)' untuk mengisi langsung di editor staging."
          iconName="document-text-outline"
        />
      ) : (
        <BulkInsertStagingList
          kind={activeKind}
          rows={activeRows}
          saving={saving}
          onUpdateRowField={handleUpdateRowField}
          onSetRowDecision={handleSetRowDecision}
          onAcceptAllValid={handleAcceptAllValid}
          onDenyAll={handleDenyAll}
          onAddBlankRow={handleAddSingleRow}
          onRemoveRow={handleRemoveRow}
          onSaveAccepted={handleSaveAccepted}
        />
      )}

      <FeedbackModal
        visible={feedback.visible}
        type={feedback.type}
        title={feedback.title}
        message={feedback.message}
        primaryLabel="Mengerti"
        onPrimary={() => setFeedback((prev) => ({ ...prev, visible: false }))}
        onClose={() => setFeedback((prev) => ({ ...prev, visible: false }))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.md,
  },
  header: {
    paddingTop: Spacing.xs,
    gap: 2,
  },
  title: {
    marginTop: 2,
  },
  tabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minWidth: '47%',
    minHeight: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  tabBtnActive: {
    backgroundColor: Colors.primary,
  },
  targetCard: {
    gap: Spacing.md,
  },
  targetHeader: {
    gap: Spacing.xs,
  },
  selectorGroup: {
    gap: Spacing.xs,
  },
  chipsScroll: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  chip: {
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 2,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  actionsGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  halfBtn: {
    flex: 1,
  },
});
