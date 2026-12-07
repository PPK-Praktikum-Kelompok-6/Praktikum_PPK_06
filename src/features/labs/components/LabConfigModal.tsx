import * as Location from 'expo-location';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { CustomButton } from '@/components/ui/CustomButton';
import { Icon } from '@/components/ui/Icon';
import { SearchablePicker } from '@/components/ui/SearchablePicker';
import { OFFICIAL_COURSES } from '@/constants/courses';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { upsertLabLocation } from '@/services/labs';
import { LabLocation } from '@/types/lab';
import {
  DEFAULT_FINE_AMOUNT,
  DEFAULT_GRACE_PERIOD_MINUTES,
  formatRupiah,
} from '@/utils/lateness';

export interface LabConfigModalProps {
  visible: boolean;
  onClose: () => void;
  initialLab?: LabLocation | null;
  aslabId?: string;
  aslabName?: string;
  onSuccess?: (lab: LabLocation) => void;
}

const RADIUS_PRESETS = [30, 50, 60, 100];
const GRACE_PRESETS = [5, 10, 15, 30];
const FINE_PRESETS = [5000, 10000, 15000, 25000];

export function LabConfigModal({
  visible,
  onClose,
  initialLab,
  aslabId,
  aslabName,
  onSuccess,
}: LabConfigModalProps) {
  const [courseName, setCourseName] = useState<string>(OFFICIAL_COURSES[0]);
  const [labName, setLabName] = useState('');
  const [building, setBuilding] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radiusMeters, setRadiusMeters] = useState('50');
  const [gracePeriodMinutes, setGracePeriodMinutes] = useState(
    String(DEFAULT_GRACE_PERIOD_MINUTES)
  );
  const [fineAmount, setFineAmount] = useState(String(DEFAULT_FINE_AMOUNT));

  const [loadingGps, setLoadingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      setCourseName(initialLab?.courseName || OFFICIAL_COURSES[5]);
      setLabName(initialLab?.name || '');
      setBuilding(initialLab?.building || 'Gedung E');
      setLatitude(initialLab ? String(initialLab.latitude) : '-7.048043');
      setLongitude(initialLab ? String(initialLab.longitude) : '110.440956');
      setRadiusMeters(initialLab ? String(initialLab.radiusMeters) : '50');
      setGracePeriodMinutes(
        String(initialLab?.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES)
      );
      setFineAmount(String(initialLab?.fineAmount ?? DEFAULT_FINE_AMOUNT));
      setErrorMsg('');
      setGpsNotice(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [visible, initialLab]);

  const withTimeout = async <T,>(promise: Promise<T>, ms: number): Promise<T> => {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Waktu tunggu sinyal GPS habis.')),
        ms
      );
      promise
        .then((val) => {
          clearTimeout(timer);
          resolve(val);
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  };

  const handleUseCurrentLocation = async () => {
    setLoadingGps(true);
    setErrorMsg('');
    setGpsNotice(null);
    try {
      if (Platform.OS !== 'web') {
        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!servicesEnabled) {
          const msg =
            'Layanan Lokasi (GPS) perangkat belum aktif. Aktifkan GPS di pengaturan HP lalu coba lagi.';
          setErrorMsg(msg);
          setGpsNotice({ type: 'error', text: msg });
          return;
        }
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        const msg =
          'Izin lokasi ditolak. Aktifkan izin lokasi aplikasi di pengaturan perangkat Anda.';
        setErrorMsg(msg);
        setGpsNotice({ type: 'error', text: msg });
        return;
      }

      let loc: Location.LocationObject | null = null;
      try {
        loc = await withTimeout(
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          }),
          5000
        );
      } catch {
        try {
          loc = await withTimeout(
            Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            }),
            5000
          );
        } catch {
          loc = await Location.getLastKnownPositionAsync();
        }
      }

      if (!loc?.coords) {
        const msg =
          Platform.OS === 'web'
            ? 'Browser gagal membaca lokasi (pastikan memakai HTTPS/localhost dan izin lokasi diizinkan), atau isi koordinat manual.'
            : 'Gagal memperoleh sinyal GPS saat ini (coba pindah dekat jendela/luar ruangan atau aktifkan akurasi tinggi).';
        setErrorMsg(msg);
        setGpsNotice({ type: 'error', text: msg });
        return;
      }

      setLatitude(loc.coords.latitude.toFixed(6));
      setLongitude(loc.coords.longitude.toFixed(6));
      setGpsNotice({
        type: 'success',
        text: 'Koordinat berhasil diperbarui sesuai posisi Anda saat ini.',
      });
    } catch (err: any) {
      const msg =
        err?.message || 'Gagal memperoleh posisi GPS saat ini. Pastikan GPS aktif.';
      setErrorMsg(msg);
      setGpsNotice({ type: 'error', text: msg });
    } finally {
      setLoadingGps(false);
    }
  };

  const handleSave = async () => {
    const lat = parseFloat(latitude);
    const lon = parseFloat(longitude);
    const rad = parseInt(radiusMeters, 10);
    const grace = parseInt(gracePeriodMinutes, 10);
    const fine = parseInt(fineAmount, 10);

    if (!labName.trim()) {
      setErrorMsg('Nama laboratorium wajib diisi.');
      return;
    }
    if (!courseName.trim()) {
      setErrorMsg('Mata kuliah terkait wajib dipilih.');
      return;
    }
    if (isNaN(lat) || lat < -90 || lat > 90) {
      setErrorMsg('Nilai Latitude tidak valid (-90 s/d 90).');
      return;
    }
    if (isNaN(lon) || lon < -180 || lon > 180) {
      setErrorMsg('Nilai Longitude tidak valid (-180 s/d 180).');
      return;
    }
    if (isNaN(rad) || rad < 5 || rad > 1000) {
      setErrorMsg('Radius presensi harus antara 5 hingga 1000 meter.');
      return;
    }
    if (isNaN(grace) || grace < 0 || grace > 180) {
      setErrorMsg('Batas keterlambatan (grace period) harus 0 hingga 180 menit.');
      return;
    }
    if (isNaN(fine) || fine < 0) {
      setErrorMsg('Nominal denda tidak boleh negatif.');
      return;
    }

    setSaving(true);
    setErrorMsg('');

    try {
      const saved = await upsertLabLocation({
        id: initialLab?.id || '',
        name: labName.trim(),
        building: building.trim() || 'Gedung E',
        courseName: courseName.trim(),
        latitude: lat,
        longitude: lon,
        radiusMeters: rad,
        gracePeriodMinutes: grace,
        fineAmount: fine,
        assignedStudentIds: initialLab?.assignedStudentIds ?? [],
        assignedAssistantIds: initialLab?.assignedAssistantIds ?? [],
        aslabId: aslabId || initialLab?.aslabId,
        updatedBy: aslabName || 'Asisten Laboratorium',
      });

      onSuccess?.(saved);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan konfigurasi laboratorium.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.iconCircle}>
                <Icon name="business-outline" size={22} color={Colors.primary} />
              </View>
              <View style={styles.headerTextCol}>
                <AppText variant="h2">
                  {initialLab ? 'Edit Laboratorium' : 'Tambah Laboratorium'}
                </AppText>
                <AppText variant="caption" color={Colors.textMuted}>
                  Lokasi, cakupan radius, batas keterlambatan & denda
                </AppText>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Tutup modal"
            >
              <Icon name="close" size={20} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {errorMsg ? (
              <View style={styles.errorBox}>
                <Icon name="alert-circle" size={18} color={Colors.danger} />
                <AppText variant="caption" color={Colors.danger} style={styles.flexText}>
                  {errorMsg}
                </AppText>
              </View>
            ) : null}

            {/* Pilihan Mata Kuliah */}
            <SearchablePicker
              presentation="inline"
              label="MATA KULIAH TERKAIT *"
              placeholder="Pilih mata kuliah..."
              searchPlaceholder="Cari mata kuliah..."
              value={courseName}
              options={OFFICIAL_COURSES.map((course) => ({
                value: course,
                label: course,
              }))}
              onSelect={setCourseName}
            />

            {/* Nama Lab & Gedung */}
            <View style={styles.formGroup}>
              <AppText variant="caption" color={Colors.textMuted} weight="bold">
                NAMA LABORATORIUM *
              </AppText>
              <TextInput
                style={styles.input}
                value={labName}
                onChangeText={setLabName}
                placeholder="Contoh: Lab D"
                placeholderTextColor={Colors.textLight}
              />
            </View>

            <View style={styles.formGroup}>
              <AppText variant="caption" color={Colors.textMuted} weight="bold">
                LOKASI / GEDUNG *
              </AppText>
              <TextInput
                style={styles.input}
                value={building}
                onChangeText={setBuilding}
                placeholder="Contoh: Gedung E Lt. 2"
                placeholderTextColor={Colors.textLight}
              />
            </View>

            {/* Koordinat GPS */}
            <View style={styles.rowHeader}>
              <AppText variant="caption" color={Colors.textMuted} weight="bold">
                TITIK KOORDINAT GPS *
              </AppText>
              <Pressable
                onPress={handleUseCurrentLocation}
                disabled={loadingGps}
                style={styles.gpsBtn}
              >
                {loadingGps ? (
                  <ActivityIndicator size="small" color={Colors.primary} />
                ) : (
                  <Icon name="locate" size={14} color={Colors.primary} />
                )}
                <AppText variant="caption" weight="semibold" color={Colors.primary}>
                  {loadingGps ? 'Membaca GPS...' : 'Gunakan Posisi Saya'}
                </AppText>
              </Pressable>
            </View>

            <View style={styles.twoColRow}>
              <View style={styles.colItem}>
                <AppText variant="caption" color={Colors.textSecondary}>
                  Latitude
                </AppText>
                <TextInput
                  style={styles.input}
                  value={latitude}
                  onChangeText={setLatitude}
                  placeholder="-7.048043"
                  keyboardType="numeric"
                  placeholderTextColor={Colors.textLight}
                />
              </View>
              <View style={styles.colItem}>
                <AppText variant="caption" color={Colors.textSecondary}>
                  Longitude
                </AppText>
                <TextInput
                  style={styles.input}
                  value={longitude}
                  onChangeText={setLongitude}
                  placeholder="110.440956"
                  keyboardType="numeric"
                  placeholderTextColor={Colors.textLight}
                />
              </View>
            </View>

            {gpsNotice ? (
              <View
                style={
                  gpsNotice.type === 'success'
                    ? styles.gpsSuccessBox
                    : styles.errorBox
                }
              >
                <Icon
                  name={
                    gpsNotice.type === 'success'
                      ? 'checkmark-circle'
                      : 'alert-circle'
                  }
                  size={16}
                  color={
                    gpsNotice.type === 'success'
                      ? Colors.success
                      : Colors.danger
                  }
                />
                <AppText
                  variant="caption"
                  color={
                    gpsNotice.type === 'success'
                      ? Colors.success
                      : Colors.danger
                  }
                  style={styles.flexText}
                >
                  {gpsNotice.text}
                </AppText>
              </View>
            ) : null}

            {/* Radius Validasi Lokasi */}
            <View style={styles.formGroup}>
              <View style={styles.rowHeader}>
                <AppText variant="caption" color={Colors.textMuted} weight="bold">
                  CAKUPAN RADIUS PRESENSI (METER)
                </AppText>
                <Badge label={`${radiusMeters || '0'} m`} variant="attended" size="sm" />
              </View>
              <View style={styles.presetRow}>
                {RADIUS_PRESETS.map((preset) => {
                  const active = String(preset) === radiusMeters;
                  return (
                    <Pressable
                      key={preset}
                      onPress={() => setRadiusMeters(String(preset))}
                      style={[styles.presetChip, active && styles.presetChipActive]}
                    >
                      <AppText
                        variant="caption"
                        weight={active ? 'bold' : 'regular'}
                        color={active ? Colors.textWhite : Colors.textSecondary}
                      >
                        {preset} m
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                style={styles.input}
                value={radiusMeters}
                onChangeText={setRadiusMeters}
                keyboardType="number-pad"
                placeholder="50"
                placeholderTextColor={Colors.textLight}
              />
            </View>

            {/* Batas Keterlambatan (Grace Period) */}
            <View style={styles.formGroup}>
              <View style={styles.rowHeader}>
                <AppText variant="caption" color={Colors.textMuted} weight="bold">
                  BATAS KETERLAMBATAN / GRACE PERIOD (MENIT)
                </AppText>
                <Badge label={`${gracePeriodMinutes || '0'} mnt`} variant="waiting" size="sm" />
              </View>
              <View style={styles.presetRow}>
                {GRACE_PRESETS.map((preset) => {
                  const active = String(preset) === gracePeriodMinutes;
                  return (
                    <Pressable
                      key={preset}
                      onPress={() => setGracePeriodMinutes(String(preset))}
                      style={[styles.presetChip, active && styles.presetChipActive]}
                    >
                      <AppText
                        variant="caption"
                        weight={active ? 'bold' : 'regular'}
                        color={active ? Colors.textWhite : Colors.textSecondary}
                      >
                        {preset} mnt
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                style={styles.input}
                value={gracePeriodMinutes}
                onChangeText={setGracePeriodMinutes}
                keyboardType="number-pad"
                placeholder="15"
                placeholderTextColor={Colors.textLight}
              />
            </View>

            {/* Nominal Denda Tetap */}
            <View style={styles.formGroup}>
              <View style={styles.rowHeader}>
                <AppText variant="caption" color={Colors.textMuted} weight="bold">
                  NOMINAL DENDA TETAP (IDR)
                </AppText>
                <Badge
                  label={formatRupiah(Number(fineAmount) || 0)}
                  variant="danger"
                  size="sm"
                />
              </View>
              <View style={styles.presetRow}>
                {FINE_PRESETS.map((preset) => {
                  const active = String(preset) === fineAmount;
                  return (
                    <Pressable
                      key={preset}
                      onPress={() => setFineAmount(String(preset))}
                      style={[styles.presetChip, active && styles.presetChipActive]}
                    >
                      <AppText
                        variant="caption"
                        weight={active ? 'bold' : 'regular'}
                        color={active ? Colors.textWhite : Colors.textSecondary}
                      >
                        {preset / 1000}rb
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                style={styles.input}
                value={fineAmount}
                onChangeText={setFineAmount}
                keyboardType="number-pad"
                placeholder="10000"
                placeholderTextColor={Colors.textLight}
              />
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <CustomButton
              title="Batal"
              variant="outline"
              size="md"
              onPress={onClose}
              disabled={saving}
              style={styles.cancelBtn}
            />
            <CustomButton
              title={saving ? 'Menyimpan...' : 'Simpan Laboratorium'}
              variant="primary"
              size="md"
              loading={saving}
              onPress={handleSave}
              style={styles.saveBtn}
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
    backgroundColor: Colors.midnightBorder,
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    maxHeight: '92%',
    paddingBottom: Spacing.lg,
    borderTopWidth: 1,
    borderColor: Colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  headerTextCol: {
    flex: 1,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    paddingHorizontal: Spacing.lg,
  },
  scrollContent: {
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    padding: Spacing.sm,
    borderRadius: Radius.md,
  },
  gpsSuccessBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    padding: Spacing.sm,
    borderRadius: Radius.md,
  },
  flexText: {
    flex: 1,
  },
  formGroup: {
    gap: Spacing.xs,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryBg,
    paddingVertical: Spacing.xxs + 2,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  colItem: {
    flex: 1,
    gap: Spacing.xxs,
  },
  input: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    color: Colors.text,
    fontSize: 14,
  },
  presetRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  presetChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  presetChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  cancelBtn: {
    flex: 1,
  },
  saveBtn: {
    flex: 2,
  },
});
