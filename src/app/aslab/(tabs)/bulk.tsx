import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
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
import { FeedbackModal, FeedbackType } from '@/components/ui/FeedbackModal';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { SearchablePicker } from '@/components/ui/SearchablePicker';
import { OFFICIAL_COURSES } from '@/constants/courses';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { BulkInsertStagingList } from '@/features/labs/components/BulkInsertStagingList';
import { subscribeAllClasses } from '@/services/admin';
import {
  bulkInsertLabsForCourse,
  filterClassesForBulkTarget,
  insertAssistantsToClass,
  insertAssistantsToClasses,
  insertStudentsToClass,
  insertStudentsToClasses,
} from '@/services/labs';
import { useCurrentUser } from '@/store/hooks';
import { PracticalClass } from '@/types/attendance';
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

const ALL_CLASSES_TARGET = 'ALL_CLASSES';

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
      'Tambahkan satu atau banyak praktikan ke kelas target tertentu atau ke Semua Kelas dengan filter.',
  },
  {
    key: 'ASSISTANTS',
    title: '3. Asprak',
    subtitle:
      'Tambahkan satu atau banyak asprak ke kelas target tertentu atau ke Semua Kelas dengan filter.',
  },
];

export default function AslabBulkInsertScreen() {
  const { currentUser } = useCurrentUser();
  const [activeKind, setActiveKind] = useState<BulkInsertKind>('LABS');
  const [classes, setClasses] = useState<PracticalClass[]>([]);

  // Target per opsi terpisah
  const [selectedCourse, setSelectedCourse] = useState<string>(OFFICIAL_COURSES[5]);
  const [selectedClassIdForStudents, setSelectedClassIdForStudents] = useState<string>('');
  const [selectedClassIdForAssistants, setSelectedClassIdForAssistants] = useState<string>('');

  // Filterisasi target saat mode "Semua Kelas" aktif
  const [allClassesCourseFilter, setAllClassesCourseFilter] = useState<string>('ALL');
  const [allClassesOnlyOpen, setAllClassesOnlyOpen] = useState<boolean>(false);
  const [allClassesSearchQuery, setAllClassesSearchQuery] = useState<string>('');
  const [requireRowClassMatch, setRequireRowClassMatch] = useState<boolean>(false);

  // Staging list terpisah per opsi
  const [stagingByKind, setStagingByKind] = useState<
    Record<BulkInsertKind, BulkStagingRow<Record<string, string>>[]>
  >({
    LABS: [],
    STUDENTS: [],
    ASSISTANTS: [],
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
    const unsub = subscribeAllClasses((list) => {
      setClasses(list);
      if (list.length > 0) {
        setSelectedClassIdForStudents((prev) =>
          prev && (prev === ALL_CLASSES_TARGET || list.some((c) => c.id === prev))
            ? prev
            : list[0].id
        );
        setSelectedClassIdForAssistants((prev) =>
          prev && (prev === ALL_CLASSES_TARGET || list.some((c) => c.id === prev))
            ? prev
            : list[0].id
        );
      }
    });
    return () => unsub();
  }, []);

  const currentClassTargetId =
    activeKind === 'STUDENTS'
      ? selectedClassIdForStudents
      : selectedClassIdForAssistants;
  const isAllClassesTarget =
    (activeKind === 'STUDENTS' || activeKind === 'ASSISTANTS') &&
    currentClassTargetId === ALL_CLASSES_TARGET;

  const availableCourseFilters = useMemo(() => {
    const uniqueCourses = Array.from(
      new Set(
        classes
          .map((c) => c.courseName)
          .filter((course): course is string => Boolean(course))
      )
    ).sort((a, b) => a.localeCompare(b));
    return uniqueCourses;
  }, [classes]);

  const filteredTargetClasses = useMemo(
    () =>
      filterClassesForBulkTarget(classes, {
        courseFilter: allClassesCourseFilter,
        onlyOpen: allClassesOnlyOpen,
        searchQuery: allClassesSearchQuery,
      }),
    [classes, allClassesCourseFilter, allClassesOnlyOpen, allClassesSearchQuery]
  );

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
      const csv = generateBulkCsvTemplate(activeKind, isAllClassesTarget);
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
    const sampleCsv = generateBulkCsvTemplate(activeKind, isAllClassesTarget);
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
        const studentRows = acceptedRows.map((r) => ({
          studentName: r.data.studentName,
          studentNim: r.data.studentNim,
          email: r.data.email,
          courseName: r.data.courseName,
          classCode: r.data.classCode,
        }));

        if (selectedClassIdForStudents === ALL_CLASSES_TARGET) {
          if (filteredTargetClasses.length === 0) {
            throw new Error(
              'Tidak ada kelas yang lolos filter. Sesuaikan filter kelas terlebih dahulu.'
            );
          }
          const res = await insertStudentsToClasses(
            filteredTargetClasses,
            studentRows,
            currentUser.name,
            { requireRowClassMatch }
          );
          if (res.addedCount === 0 && res.skippedCount > 0) {
            throw new Error(
              `${res.skippedCount} baris dilewati karena courseName/classCode tidak cocok dengan kelas hasil filter.`
            );
          }

          setRowsForActiveKind((prev) =>
            prev.filter((r) => r.decision !== 'ACCEPTED')
          );
          setFeedback({
            visible: true,
            type: 'success',
            title: 'Praktikan Didistribusikan ke Semua Kelas!',
            message: `${res.addedCount} praktikan berhasil masuk ke ${res.updatedClassesCount} kelas${res.createdUsersCount > 0 ? ` (${res.createdUsersCount} profil baru dibuat)` : ''}${res.skippedCount > 0 ? `. ${res.skippedCount} baris dilewati karena tidak cocok filter.` : '.'}`,
          });
        } else {
          const targetClass = classes.find((c) => c.id === selectedClassIdForStudents);
          if (!targetClass) {
            throw new Error('Pilih kelas tujuan terlebih dahulu.');
          }
          const res = await insertStudentsToClass(
            targetClass,
            studentRows,
            currentUser.name
          );

          setRowsForActiveKind((prev) =>
            prev.filter((r) => r.decision !== 'ACCEPTED')
          );
          setFeedback({
            visible: true,
            type: 'success',
            title: 'Praktikan Ditambahkan ke Kelas!',
            message: `${res.addedCount} praktikan berhasil dimasukkan ke ${targetClass.courseName} (${targetClass.classCode})${res.createdUsersCount > 0 ? ` (${res.createdUsersCount} profil baru dibuat)` : ''}.`,
          });
        }
      } else {
        const assistantRows = acceptedRows.map((r) => ({
          assistantName: r.data.assistantName,
          assistantCode: r.data.assistantCode,
          email: r.data.email,
          courseName: r.data.courseName,
          classCode: r.data.classCode,
        }));

        if (selectedClassIdForAssistants === ALL_CLASSES_TARGET) {
          if (filteredTargetClasses.length === 0) {
            throw new Error(
              'Tidak ada kelas yang lolos filter. Sesuaikan filter kelas terlebih dahulu.'
            );
          }
          const res = await insertAssistantsToClasses(
            filteredTargetClasses,
            assistantRows,
            currentUser.name,
            { requireRowClassMatch }
          );
          if (res.addedCount === 0 && res.skippedCount > 0) {
            throw new Error(
              `${res.skippedCount} baris dilewati karena courseName/classCode tidak cocok dengan kelas hasil filter.`
            );
          }

          setRowsForActiveKind((prev) =>
            prev.filter((r) => r.decision !== 'ACCEPTED')
          );
          setFeedback({
            visible: true,
            type: 'success',
            title: 'Asprak Didistribusikan ke Semua Kelas!',
            message: `${res.addedCount} asprak berhasil masuk ke ${res.updatedClassesCount} kelas${res.createdUsersCount > 0 ? ` (${res.createdUsersCount} profil baru dibuat)` : ''}${res.skippedCount > 0 ? `. ${res.skippedCount} baris dilewati karena tidak cocok filter.` : '.'}`,
          });
        } else {
          const targetClass = classes.find((c) => c.id === selectedClassIdForAssistants);
          if (!targetClass) {
            throw new Error('Pilih kelas tujuan terlebih dahulu.');
          }
          const res = await insertAssistantsToClass(
            targetClass,
            assistantRows,
            currentUser.name
          );

          setRowsForActiveKind((prev) =>
            prev.filter((r) => r.decision !== 'ACCEPTED')
          );
          setFeedback({
            visible: true,
            type: 'success',
            title: 'Asprak Ditambahkan ke Kelas!',
            message: `${res.addedCount} asprak berhasil dimasukkan ke ${targetClass.courseName} (${targetClass.classCode})${res.createdUsersCount > 0 ? ` (${res.createdUsersCount} profil baru dibuat)` : ''}.`,
          });
        }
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
          Pilih salah satu dari 3 menu input terpisah di bawah ini, unduh template CSV, lalu tinjau tiap baris sebelum disimpan.
        </AppText>
      </View>

      {/* 3 Menu/Tab Terpisah (SRS-S4-01) */}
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
          <SearchablePicker
            label="PILIH 1 MATA KULIAH TARGET *"
            modalTitle="Pilih Mata Kuliah Target"
            placeholder="Pilih mata kuliah..."
            searchPlaceholder="Cari nama mata kuliah..."
            value={selectedCourse}
            options={OFFICIAL_COURSES.map((course) => ({
              value: course,
              label: course,
            }))}
            onSelect={setSelectedCourse}
          />
        ) : (
          <View style={styles.filterSection}>
            <SearchablePicker
              label="PILIH KELAS TARGET *"
              modalTitle="Pilih Kelas Target"
              placeholder="Pilih kelas praktikum..."
              searchPlaceholder="Cari mata kuliah, kode kelas, atau semua kelas..."
              value={currentClassTargetId}
              options={[
                {
                  value: ALL_CLASSES_TARGET,
                  label: 'Semua Kelas',
                  subtitle: `Distribusi & filter ke ${filteredTargetClasses.length} kelas aktif (otomatis atau sesuai CSV)`,
                },
                ...classes.map((cls) => ({
                  value: cls.id,
                  label: `${cls.courseName} (${cls.classCode})`,
                  subtitle: `${cls.room} • ${cls.studentIds?.length ?? 0} praktikan • Asprak: ${
                    cls.assistantNames?.join(', ') || cls.assistantName || '-'
                  }`,
                })),
              ]}
              onSelect={(classId) => {
                if (activeKind === 'STUDENTS') {
                  setSelectedClassIdForStudents(classId);
                } else {
                  setSelectedClassIdForAssistants(classId);
                }
              }}
            />

            {isAllClassesTarget ? (
              <View style={styles.allClassesFilterBox}>
                <View style={styles.filterHeaderRow}>
                  <AppText variant="caption" weight="bold" color={Colors.primaryDark}>
                    FILTERISASI TARGET SEMUA KELAS
                  </AppText>
                  <Badge
                    label={`${filteredTargetClasses.length} Kelas Cocok`}
                    variant={filteredTargetClasses.length > 0 ? 'primary' : 'danger'}
                    size="sm"
                  />
                </View>

                <SearchablePicker
                  label="FILTER MATA KULIAH"
                  modalTitle="Filter Mata Kuliah Target"
                  placeholder="Semua mata kuliah..."
                  searchPlaceholder="Cari nama mata kuliah..."
                  value={allClassesCourseFilter}
                  options={[
                    {
                      value: 'ALL',
                      label: 'Semua Mata Kuliah',
                      subtitle: `Mencakup ${availableCourseFilters.length} mata kuliah terdaftar`,
                    },
                    ...availableCourseFilters.map((course) => ({
                      value: course,
                      label: course,
                      subtitle: `${
                        classes.filter((c) => c.courseName === course).length
                      } kelas tersedia`,
                    })),
                  ]}
                  onSelect={setAllClassesCourseFilter}
                />

                <TextInput
                  value={allClassesSearchQuery}
                  onChangeText={setAllClassesSearchQuery}
                  placeholder="Filter cepat kode kelas / ruang (mis: A1, B2, Lab D)..."
                  placeholderTextColor={Colors.textLight}
                  style={styles.filterInput}
                />

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  <Pressable
                    onPress={() => setAllClassesOnlyOpen((prev) => !prev)}
                    style={[
                      styles.filterChip,
                      allClassesOnlyOpen && styles.filterChipActive,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight="semibold"
                      color={allClassesOnlyOpen ? Colors.textWhite : Colors.textSecondary}
                    >
                      {allClassesOnlyOpen
                        ? 'Hanya Kelas Terbuka ✓'
                        : 'Semua Status Kelas'}
                    </AppText>
                  </Pressable>

                  <Pressable
                    onPress={() => setRequireRowClassMatch((prev) => !prev)}
                    style={[
                      styles.filterChip,
                      requireRowClassMatch && styles.filterChipActive,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight="semibold"
                      color={
                        requireRowClassMatch ? Colors.textWhite : Colors.textSecondary
                      }
                    >
                      {requireRowClassMatch
                        ? 'Wajib Cocok Kolom CSV ✓'
                        : 'Sebar Merata jika Kolom Kosong'}
                    </AppText>
                  </Pressable>
                </ScrollView>

                <AppText variant="caption" color={Colors.textMuted}>
                  {filteredTargetClasses.length > 0
                    ? `Target aktif: ${filteredTargetClasses
                        .slice(0, 4)
                        .map((c) => `${c.courseName} (${c.classCode})`)
                        .join(', ')}${
                        filteredTargetClasses.length > 4
                          ? `, +${filteredTargetClasses.length - 4} kelas lainnya`
                          : ''
                      }`
                    : 'Tidak ada kelas yang memenuhi kombinasi filter saat ini.'}
                </AppText>
              </View>
            ) : null}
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
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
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
  filterSection: {
    gap: Spacing.sm,
  },
  allClassesFilterBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    padding: Spacing.sm + 2,
    gap: Spacing.xs + 2,
  },
  filterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  filterInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 2,
    color: Colors.text,
    fontSize: 13,
  },
  chipsRow: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  filterChip: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm + 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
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
