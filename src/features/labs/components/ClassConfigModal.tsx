import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { CustomButton } from '@/components/ui/CustomButton';
import { Icon } from '@/components/ui/Icon';
import { SearchablePicker } from '@/components/ui/SearchablePicker';
import { OFFICIAL_COURSES } from '@/constants/courses';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { AuthUser } from '@/services/auth';
import { upsertClassesBulk } from '@/services/labs';
import { PracticalClass } from '@/types/attendance';
import { LabLocation } from '@/types/lab';

export interface ClassConfigModalProps {
  visible: boolean;
  onClose: () => void;
  existingClasses: PracticalClass[];
  labs: LabLocation[];
  assistants: AuthUser[];
  aslabName?: string;
  onSuccess?: (result: {
    cls: PracticalClass;
    isUpdate: boolean;
  }) => void;
}

const DEFAULT_ROOMS = ['Lab A', 'Lab B', 'Lab C', 'Lab D'];

/**
 * Modal form Single Insert Kelas Praktikum untuk Aslab.
 */
export function ClassConfigModal({
  visible,
  onClose,
  existingClasses,
  labs,
  assistants,
  aslabName,
  onSuccess,
}: ClassConfigModalProps) {
  const insets = useSafeAreaInsets();
  const [courseName, setCourseName] = useState<string>(
    OFFICIAL_COURSES[5] || OFFICIAL_COURSES[0]
  );
  const [classCode, setClassCode] = useState('');
  const [room, setRoom] = useState(labs[0]?.name || 'Lab D');
  const [assistantId, setAssistantId] = useState('');
  const [isOpen, setIsOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resetFormAndClose = () => {
    setCourseName(OFFICIAL_COURSES[5] || OFFICIAL_COURSES[0]);
    setClassCode('');
    setRoom(labs[0]?.name || 'Lab D');
    setAssistantId('');
    setIsOpen(true);
    setErrorMsg(null);
    onClose();
  };

  const roomOptions = useMemo(() => {
    const uniqueNames = new Set<string>(DEFAULT_ROOMS);
    labs.forEach((lab) => {
      if (lab.name?.trim()) uniqueNames.add(lab.name.trim());
    });
    return Array.from(uniqueNames).map((name) => {
      const matched = labs.find(
        (l) => l.name.trim().toLowerCase() === name.toLowerCase()
      );
      return {
        value: name,
        label: name,
        subtitle: matched ? matched.building : 'Laboratorium Informatika',
      };
    });
  }, [labs]);

  const handleSave = async () => {
    setErrorMsg(null);
    const cleanCode = classCode.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg('Kode kelas wajib diisi (contoh: A1, B2, C1).');
      return;
    }
    if (!room.trim()) {
      setErrorMsg('Ruangan laboratorium wajib dipilih.');
      return;
    }

    const selectedAst = assistants.find((a) => a.uid === assistantId);

    setSaving(true);
    try {
      const res = await upsertClassesBulk({
        existingClasses,
        updatedBy: aslabName,
        rows: [
          {
            courseName,
            classCode: cleanCode,
            room: room.trim(),
            assistantId: assistantId ? assistantId : '',
            assistantName: selectedAst?.name || '',
            isOpen,
          },
        ],
      });

      const savedClass = res.classes[0];
      if (savedClass) {
        onSuccess?.({
          cls: savedClass,
          isUpdate: res.updatedCount > 0 && res.insertedCount === 0,
        });
      }
      resetFormAndClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan kelas praktikum.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={resetFormAndClose}
    >
      <Pressable style={styles.backdrop} onPress={resetFormAndClose} />
      <View
        style={[
          styles.sheet,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.md },
        ]}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTextCol}>
            <AppText variant="caption" color={Colors.primary} weight="bold">
              SINGLE INSERT KELAS
            </AppText>
            <AppText variant="h2">Tambah Kelas Praktikum</AppText>
          </View>
          <Pressable onPress={resetFormAndClose} style={styles.closeBtn}>
            <Icon name="close" size={20} color={Colors.textSecondary} />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollBody}
        >
          {errorMsg ? (
            <View style={styles.errorBox}>
              <Icon name="alert-circle" size={16} color={Colors.danger} />
              <AppText variant="caption" color={Colors.danger} style={styles.flexText}>
                {errorMsg}
              </AppText>
            </View>
          ) : null}

          <SearchablePicker
            label="MATA KULIAH RESMI *"
            modalTitle="Pilih Mata Kuliah"
            placeholder="Pilih mata kuliah..."
            searchPlaceholder="Cari nama mata kuliah..."
            value={courseName}
            options={OFFICIAL_COURSES.map((course) => ({
              value: course,
              label: course,
            }))}
            onSelect={setCourseName}
          />

          <View style={styles.fieldGroup}>
            <AppText variant="caption" weight="bold" color={Colors.textMuted}>
              KODE KELAS *
            </AppText>
            <TextInput
              value={classCode}
              onChangeText={setClassCode}
              placeholder="Contoh: A1, B2, C1"
              placeholderTextColor={Colors.textLight}
              autoCapitalize="characters"
              style={styles.input}
            />
          </View>

          <SearchablePicker
            label="RUANGAN LABORATORIUM *"
            modalTitle="Pilih Ruangan Lab"
            placeholder="Pilih ruangan lab..."
            searchPlaceholder="Cari nama lab..."
            value={room}
            options={roomOptions}
            onSelect={setRoom}
          />

          <SearchablePicker
            label="ASPRAK PENANGGUNG JAWAB (OPSIONAL)"
            modalTitle="Pilih Asprak Kelas"
            placeholder="Belum Ditugaskan"
            searchPlaceholder="Cari nama atau kode asprak..."
            value={assistantId}
            options={[
              {
                value: '',
                label: 'Belum Ditugaskan',
                subtitle: 'Dapat diatur nanti di menu Atur Asprak',
              },
              ...assistants.map((ast) => ({
                value: ast.uid,
                label: `${ast.name} (${ast.identifier})`,
                subtitle: ast.email || '',
              })),
            ]}
            onSelect={setAssistantId}
          />

          <View style={styles.fieldGroup}>
            <AppText variant="caption" weight="bold" color={Colors.textMuted}>
              STATUS PENDAFTARAN KELAS
            </AppText>
            <View style={styles.statusRow}>
              <Pressable
                onPress={() => setIsOpen(true)}
                style={[styles.statusChip, isOpen && styles.statusChipActive]}
              >
                <AppText
                  variant="bodySm"
                  weight="semibold"
                  color={isOpen ? Colors.textWhite : Colors.textSecondary}
                >
                  Terbuka
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => setIsOpen(false)}
                style={[styles.statusChip, !isOpen && styles.statusChipActive]}
              >
                <AppText
                  variant="bodySm"
                  weight="semibold"
                  color={!isOpen ? Colors.textWhite : Colors.textSecondary}
                >
                  Ditutup
                </AppText>
              </Pressable>
            </View>
          </View>
        </ScrollView>

        <View style={styles.footerRow}>
          <CustomButton
            title="Batal"
            variant="outline"
            size="md"
            onPress={resetFormAndClose}
            style={styles.footerBtn}
          />
          <CustomButton
            title={saving ? 'Menyimpan...' : 'Simpan Kelas'}
            variant="primary"
            size="md"
            loading={saving}
            onPress={handleSave}
            style={styles.footerBtn}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.midnightBorder,
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.md,
    maxHeight: '88%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  headerTextCol: {
    flex: 1,
    gap: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    gap: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    borderRadius: Radius.md,
    padding: Spacing.sm,
  },
  flexText: {
    flex: 1,
  },
  fieldGroup: {
    gap: Spacing.xs,
  },
  input: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    fontSize: 14,
    color: Colors.text,
  },
  statusRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statusChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  footerRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  footerBtn: {
    flex: 1,
  },
});
