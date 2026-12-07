import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
  upsertClassesBulk,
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

/**
 * Membaca konten teks CSV secara aman lintas platform (Android SAF/content://, Expo Go cache, iOS, & Web).
 */
async function readPickedCsvText(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  const webFile = (asset as { file?: { text?: () => Promise<string> } }).file;
  if (webFile && typeof webFile.text === 'function') {
    return webFile.text();
  }

  if (Platform.OS === 'web') {
    const resp = await fetch(asset.uri);
    return resp.text();
  }

  // Pada Android/iOS, coba Legacy readAsStringAsync terlebih dahulu karena mendukung content:// & cache Expo Go
  try {
    return await LegacyFileSystem.readAsStringAsync(asset.uri);
  } catch {
    // Jika provider menolak baca langsung, salin ke direktori cache internal lalu baca salinannya
    if (LegacyFileSystem.cacheDirectory) {
      const tempUri = `${LegacyFileSystem.cacheDirectory}bulk-import-${Date.now()}.csv`;
      try {
        await LegacyFileSystem.copyAsync({ from: asset.uri, to: tempUri });
        const content = await LegacyFileSystem.readAsStringAsync(tempUri);
        LegacyFileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => {});
        return content;
      } catch {
        // Lanjut ke fallback berikutnya
      }
    }

    try {
      const pickedFile = new File(asset.uri);
      return await pickedFile.text();
    } catch {
      const resp = await fetch(asset.uri);
      return resp.text();
    }
  }
}

const BULK_TABS: { key: BulkInsertKind; title: string; subtitle: string }[] = [
  {
    key: 'LABS',
    title: '1. Lab (per MK)',
    subtitle: 'Tambahkan satu atau banyak laboratorium untuk 1 mata kuliah pilihan.',
  },
  {
    key: 'CLASSES',
    title: '2. Kelas',
    subtitle:
      'Tambahkan satu atau banyak kelas praktikum (mata kuliah resmi, kode kelas, ruangan lab, & kode asprak opsional).',
  },
  {
    key: 'STUDENTS',
    title: '3. Praktikan',
    subtitle:
      'Tambahkan satu atau banyak praktikan ke kelas target tertentu atau ke Semua Kelas dengan filter.',
  },
  {
    key: 'ASSISTANTS',
    title: '4. Asprak',
    subtitle:
      'Tambahkan satu atau banyak asprak ke kelas target tertentu atau ke Semua Kelas dengan filter.',
  },
];

export default function AslabBulkInsertScreen() {
  const { currentUser } = useCurrentUser();
  const insets = useSafeAreaInsets();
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
    CLASSES: [],
    STUDENTS: [],
    ASSISTANTS: [],
  });

  const [downloading, setDownloading] = useState(false);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pasteModalVisible, setPasteModalVisible] = useState(false);
  const [pastedCsvText, setPastedCsvText] = useState('');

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
      const csv = generateBulkCsvTemplate(
        activeKind,
        activeKind === 'CLASSES' ? true : isAllClassesTarget
      );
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

  const applyParsedCsvText = (csvText: string): boolean => {
    const parsedRows = parseBulkCsv(activeKind, csvText);
    if (parsedRows.length === 0) {
      setFeedback({
        visible: true,
        type: 'warning',
        title: 'File CSV Kosong',
        message:
          'Tidak ditemukan baris data yang valid. Pastikan format kolom sesuai template.',
      });
      return false;
    }

    // Jika CSV Praktikan/Asprak memuat lebih dari 1 kelas (misal file semua kelas 120 baris),
    // otomatis aktifkan target "Semua Kelas" agar tidak terlewat di 1 kelas saja.
    if (activeKind === 'STUDENTS' || activeKind === 'ASSISTANTS') {
      const distinctClassKeys = new Set<string>();
      parsedRows.forEach((row) => {
        const course = (row.data.courseName || '').trim().toLowerCase();
        const code = (row.data.classCode || '').trim().toUpperCase();
        if (course || code) {
          distinctClassKeys.add(`${course}__${code}`);
        }
      });

      if (distinctClassKeys.size > 1) {
        if (activeKind === 'STUDENTS') {
          setSelectedClassIdForStudents(ALL_CLASSES_TARGET);
        } else {
          setSelectedClassIdForAssistants(ALL_CLASSES_TARGET);
        }
        setAllClassesCourseFilter('ALL');
        setAllClassesOnlyOpen(false);
        setAllClassesSearchQuery('');
      }
    }

    setRowsForActiveKind(() => parsedRows);
    return true;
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
      const csvText = await readPickedCsvText(asset);
      applyParsedCsvText(csvText);
    } catch (err: any) {
      setFeedback({
        visible: true,
        type: 'error',
        title: 'Gagal Membaca File CSV',
        message: `${
          err?.message || 'Pastikan file yang dipilih berformat teks CSV yang valid.'
        }\n\nTips: Anda juga bisa menyalin isi CSV lalu memakai tombol "Tempel Teks CSV".`,
      });
    } finally {
      setPicking(false);
    }
  };

  const handleLoadSampleRows = () => {
    const sampleCsv = generateBulkCsvTemplate(
      activeKind,
      activeKind === 'CLASSES' ? true : isAllClassesTarget
    );
    applyParsedCsvText(sampleCsv);
  };

  const handleApplyPastedCsv = () => {
    if (!pastedCsvText.trim()) {
      setFeedback({
        visible: true,
        type: 'warning',
        title: 'Teks CSV Kosong',
        message: 'Tempelkan isi CSV terlebih dahulu sebelum memproses.',
      });
      return;
    }
    const ok = applyParsedCsvText(pastedCsvText);
    if (ok) {
      setPasteModalVisible(false);
      setPastedCsvText('');
    }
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
        : activeKind === 'CLASSES'
        ? {
            courseName: selectedCourse || OFFICIAL_COURSES[5],
            room: 'Lab D',
            isOpen: 'true',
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
      } else if (activeKind === 'CLASSES') {
        const res = await upsertClassesBulk({
          existingClasses: classes,
          updatedBy: currentUser.name,
          rows: acceptedRows.map((r) => ({
            courseName: r.data.courseName,
            classCode: r.data.classCode,
            room: r.data.room,
            assistantCode: r.data.assistantCode,
            isOpen: r.data.isOpen,
          })),
        });

        setRowsForActiveKind((prev) =>
          prev.filter((r) => r.decision !== 'ACCEPTED')
        );
        setFeedback({
          visible: true,
          type: 'success',
          title: 'Kelas Praktikum Disimpan!',
          message: `${res.insertedCount} kelas baru ditambahkan${
            res.updatedCount > 0 ? ` dan ${res.updatedCount} kelas diperbarui` : ''
          }. Total ${res.classes.length} kelas kini siap digunakan untuk presensi & plotting anggota.`,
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
          if (res.addedCount === 0 && res.skippedCount > 0) {
            throw new Error(
              `${res.skippedCount} baris dilewati karena courseName/classCode di CSV tidak cocok dengan "${targetClass.courseName} (${targetClass.classCode})". Pilih "Semua Kelas" pada target kelas untuk distribusi multi-kelas.`
            );
          }

          setRowsForActiveKind((prev) =>
            prev.filter((r) => r.decision !== 'ACCEPTED')
          );
          setFeedback({
            visible: true,
            type: 'success',
            title: 'Praktikan Ditambahkan ke Kelas!',
            message: `${res.addedCount} praktikan berhasil dimasukkan ke ${targetClass.courseName} (${targetClass.classCode})${res.createdUsersCount > 0 ? ` (${res.createdUsersCount} profil baru dibuat)` : ''}${res.skippedCount > 0 ? `. ${res.skippedCount} baris lainnya dilewati karena berbeda kelas.` : '.'}`,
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
          if (res.addedCount === 0 && res.skippedCount > 0) {
            throw new Error(
              `${res.skippedCount} baris dilewati karena courseName/classCode di CSV tidak cocok dengan "${targetClass.courseName} (${targetClass.classCode})". Pilih "Semua Kelas" pada target kelas untuk distribusi multi-kelas.`
            );
          }

          setRowsForActiveKind((prev) =>
            prev.filter((r) => r.decision !== 'ACCEPTED')
          );
          setFeedback({
            visible: true,
            type: 'success',
            title: 'Asprak Ditambahkan ke Kelas!',
            message: `${res.addedCount} asprak berhasil dimasukkan ke ${targetClass.courseName} (${targetClass.classCode})${res.createdUsersCount > 0 ? ` (${res.createdUsersCount} profil baru dibuat)` : ''}${res.skippedCount > 0 ? `. ${res.skippedCount} baris lainnya dilewati karena berbeda kelas.` : '.'}`,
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
          Pilih salah satu dari 4 menu input terpisah di bawah ini, unduh template CSV, atau tambah baris satuan sebelum disimpan.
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
        ) : activeKind === 'CLASSES' ? (
          <View style={styles.allClassesFilterBox}>
            <View style={styles.filterHeaderRow}>
              <AppText variant="caption" weight="bold" color={Colors.primaryDark}>
                FORMAT DATA KELAS PRAKTIKUM
              </AppText>
              <Badge
                label={`${classes.length} Kelas Aktif`}
                variant="primary"
                size="sm"
              />
            </View>
            <AppText variant="caption" color={Colors.textSecondary}>
              Kolom wajib: courseName (salah satu dari 12 mata kuliah resmi), classCode (contoh: A1, B2), dan room (contoh: Lab D). Kolom opsional: assistantCode & isOpen.
            </AppText>
          </View>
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
            title="Tempel Teks CSV"
            variant="outline"
            size="sm"
            icon={<Icon name="clipboard-outline" size={16} color={Colors.primary} />}
            onPress={() => setPasteModalVisible(true)}
            style={styles.halfBtn}
          />
        </View>

        <CustomButton
          title="Muat Contoh Staging"
          variant="ghost"
          size="sm"
          icon={<Icon name="sparkles-outline" size={16} color={Colors.primary} />}
          onPress={handleLoadSampleRows}
        />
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

      {/* Modal Tempel Teks CSV Langsung (Alternatif jika file manager HP dibatasi) */}
      <Modal
        visible={pasteModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPasteModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPasteModalVisible(false)}
        />
        <View
          style={[
            styles.pasteSheet,
            { paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.md },
          ]}
        >
          <View style={styles.filterHeaderRow}>
            <View style={styles.halfBtn}>
              <AppText variant="caption" color={Colors.primary} weight="bold">
                INPUT TEKS CSV LANGSUNG
              </AppText>
              <AppText variant="h2">Tempel Data CSV</AppText>
            </View>
            <Pressable
              onPress={() => setPasteModalVisible(false)}
              style={styles.closeModalBtn}
            >
              <Icon name="close" size={18} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <AppText variant="caption" color={Colors.textSecondary}>
            Tempelkan teks CSV (termasuk baris header maupun langsung baris data). Jika memuat banyak kelas, target otomatis diarahkan ke Semua Kelas.
          </AppText>

          <TextInput
            value={pastedCsvText}
            onChangeText={setPastedCsvText}
            multiline
            textAlignVertical="top"
            placeholder="Tempel isi CSV di sini..."
            placeholderTextColor={Colors.textLight}
            style={styles.pasteInput}
          />

          <View style={styles.actionsGrid}>
            <CustomButton
              title="Batal"
              variant="outline"
              size="md"
              onPress={() => setPasteModalVisible(false)}
              style={styles.halfBtn}
            />
            <CustomButton
              title="Proses ke Staging"
              variant="primary"
              size="md"
              onPress={handleApplyPastedCsv}
              style={styles.halfBtn}
            />
          </View>
        </View>
      </Modal>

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
    flexGrow: 1,
    minWidth: '47%',
    minHeight: 44,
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
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.midnightBorder,
  },
  pasteSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.sm + 2,
    maxHeight: '85%',
  },
  closeModalBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pasteInput: {
    minHeight: 180,
    maxHeight: 260,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.sm + 2,
    fontSize: 12,
    color: Colors.text,
  },
});
