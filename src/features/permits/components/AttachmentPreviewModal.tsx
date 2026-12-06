import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { CustomButton } from '@/components/ui/CustomButton';
import { Icon } from '@/components/ui/Icon';
import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';
import { PermitAttachment } from '@/types/permit';

export interface AttachmentPreviewModalProps {
  visible: boolean;
  attachment: PermitAttachment | null;
  onClose: () => void;
}

function isImageAttachment(attachment: PermitAttachment): boolean {
  const mime = (attachment.mimeType || '').toLowerCase();
  const name = (attachment.name || '').toLowerCase();
  return (
    mime.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif|heic)$/.test(name)
  );
}

function resolveAttachmentDataUri(
  attachment: PermitAttachment,
  fallbackMime: string
): string | null {
  if (attachment.base64) {
    const mime = attachment.mimeType || fallbackMime;
    return `data:${mime};base64,${attachment.base64}`;
  }
  if (attachment.uri) {
    return attachment.uri;
  }
  return null;
}

/**
 * Modal pratinjau berkas bukti izin praktikum (mendukung base64 lintas perangkat & URI lokal).
 */
export function AttachmentPreviewModal({
  visible,
  attachment,
  onClose,
}: AttachmentPreviewModalProps) {
  const insets = useSafeAreaInsets();
  const [failedAttachmentKey, setFailedAttachmentKey] = useState<string | null>(null);
  const [openingPdf, setOpeningPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  if (!attachment) {
    return null;
  }

  const attachmentKey = `${attachment.name}_${attachment.uri}_${attachment.size}`;
  const imageLoadError = failedAttachmentKey === attachmentKey;

  const handleClose = () => {
    setFailedAttachmentKey(null);
    setPdfNotice(null);
    onClose();
  };

  const isImage = isImageAttachment(attachment);
  const sizeKb = (attachment.size / 1024).toFixed(1);
  const imageUri = isImage
    ? resolveAttachmentDataUri(attachment, 'image/jpeg')
    : null;
  const hasRemoteOrEmbeddedSource = Boolean(
    attachment.base64 ||
      (attachment.uri &&
        /^(https?:|data:|blob:)/i.test(attachment.uri))
  );

  const handleOpenPdf = async () => {
    setPdfNotice(null);
    setOpeningPdf(true);
    try {
      if (Platform.OS === 'web') {
        const targetUri = resolveAttachmentDataUri(attachment, 'application/pdf');
        if (!targetUri || typeof document === 'undefined') {
          setPdfNotice(
            'Isi dokumen PDF ini tidak tersedia untuk diunduh dari perangkat Anda.'
          );
          return;
        }
        const anchor = document.createElement('a');
        anchor.href = targetUri;
        anchor.download = attachment.name || 'bukti-izin.pdf';
        anchor.target = '_blank';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        return;
      }

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        setPdfNotice('Fitur buka/bagikan dokumen tidak tersedia di perangkat ini.');
        return;
      }

      if (attachment.base64) {
        const safeName = (attachment.name || 'bukti-izin.pdf').replace(
          /[^a-zA-Z0-9._-]/g,
          '_'
        );
        const targetFile = new File(Paths.cache, safeName);
        targetFile.create({ intermediates: true, overwrite: true });
        await targetFile.write(attachment.base64, { encoding: 'base64' });
        await Sharing.shareAsync(targetFile.uri, {
          mimeType: 'application/pdf',
          dialogTitle: attachment.name || 'Bukti Izin PDF',
        });
        return;
      }

      if (attachment.uri) {
        await Sharing.shareAsync(attachment.uri, {
          mimeType: 'application/pdf',
          dialogTitle: attachment.name || 'Bukti Izin PDF',
        });
        return;
      }

      setPdfNotice(
        'Berkas PDF belum tersinkronisasi lintas perangkat. Minta praktikan mengunggah ulang.'
      );
    } catch {
      setPdfNotice(
        'Berkas tidak dapat dibuka di perangkat ini karena hanya tersimpan lokal di perangkat pengirim.'
      );
    } finally {
      setOpeningPdf(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View
        style={[
          styles.overlay,
          {
            paddingTop: Math.max(insets.top, Spacing.md) + Spacing.xs,
            paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.xs,
          },
        ]}
      >
        {/* Header Modal */}
        <View style={styles.header}>
          <View style={styles.headerInfo}>
            <AppText
              variant="bodySm"
              weight="bold"
              color={Colors.textWhite}
              numberOfLines={1}
            >
              {attachment.name}
            </AppText>
            <AppText variant="caption" color={Colors.textWhiteMuted}>
              {sizeKb} KB • {isImage ? 'Foto Bukti' : 'Dokumen Lampiran'}
            </AppText>
          </View>
          <Pressable
            onPress={handleClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Tutup pratinjau bukti"
            style={styles.closeBtn}
          >
            <Icon name="close" size={20} color={Colors.textWhite} />
          </Pressable>
        </View>

        {/* Konten Pratinjau */}
        <View style={styles.body}>
          {isImage ? (
            imageUri && !imageLoadError ? (
              <View style={styles.imageFrame}>
                <Image
                  source={{ uri: imageUri }}
                  style={styles.previewImage}
                  resizeMode="contain"
                  onError={() => setFailedAttachmentKey(attachmentKey)}
                />
              </View>
            ) : (
              <View style={styles.unavailableCard}>
                <View style={styles.unavailableIcon}>
                  <Icon
                    name="image-outline"
                    size={32}
                    color={Colors.warning}
                  />
                </View>
                <AppText variant="title" weight="bold" align="center">
                  Foto Tidak Tersedia di Perangkat Ini
                </AppText>
                <AppText
                  variant="bodySm"
                  color={Colors.textSecondary}
                  align="center"
                >
                  {hasRemoteOrEmbeddedSource
                    ? 'Gambar gagal dimuat. Periksa koneksi atau coba beberapa saat lagi.'
                    : 'Berkas ini diunggah sebelum fitur sinkronisasi bukti lintas perangkat aktif (hanya menyimpan alamat file lokal pengirim). Minta praktikan mengirim ulang bukti atau menunjukkannya langsung.'}
                </AppText>
                <CustomButton
                  title="Tutup"
                  variant="primary"
                  size="sm"
                  onPress={handleClose}
                />
              </View>
            )
          ) : (
            <View style={styles.unavailableCard}>
              <View style={styles.pdfIconCircle}>
                <Icon name="document-text" size={32} color={Colors.primary} />
              </View>
              <AppText variant="title" weight="bold" align="center">
                {attachment.name}
              </AppText>
              <AppText variant="caption" color={Colors.textMuted} align="center">
                Ukuran: {sizeKb} KB • Format PDF/Dokumen
              </AppText>

              {pdfNotice ? (
                <View style={styles.noticeBox}>
                  <AppText variant="caption" color={Colors.warning} align="center">
                    {pdfNotice}
                  </AppText>
                </View>
              ) : null}

              <View style={styles.pdfActions}>
                <CustomButton
                  title={
                    Platform.OS === 'web'
                      ? 'Buka / Unduh Dokumen PDF'
                      : 'Buka Dokumen PDF'
                  }
                  variant="primary"
                  size="md"
                  loading={openingPdf}
                  onPress={handleOpenPdf}
                  icon={<Icon name="open-outline" size={16} color={Colors.textWhite} />}
                />
                <CustomButton
                  title="Tutup"
                  variant="outline"
                  size="sm"
                  onPress={handleClose}
                />
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.90)',
    paddingHorizontal: Spacing.md,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  headerInfo: {
    flex: 1,
    gap: 2,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: Colors.glassOverlay,
    borderWidth: 1,
    borderColor: Colors.midnightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageFrame: {
    width: '100%',
    height: '100%',
    maxWidth: 680,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    borderRadius: Radius.md,
  },
  unavailableCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.sm,
    ...Shadows.lg,
  },
  unavailableIcon: {
    width: 60,
    height: 60,
    borderRadius: Radius.full,
    backgroundColor: Colors.warningBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfIconCircle: {
    width: 60,
    height: 60,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBox: {
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    width: '100%',
  },
  pdfActions: {
    width: '100%',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
});
