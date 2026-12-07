import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CustomButton } from '@/components/ui/CustomButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { PaymentStatusBadge } from '@/features/fines/components/PaymentStatusBadge';
import { getCurrentUser } from '@/services/auth';
import {
  createPaymentTransaction,
  subscribeFineDoc,
  subscribePaymentDoc,
  syncPaymentStatus,
} from '@/services/payments';
import { useCurrentUser } from '@/store/hooks';
import { FineRecord, PaymentTransaction } from '@/types/fine';
import { formatDateIndonesian, formatTime } from '@/utils/formatTime';
import { formatRupiah } from '@/utils/lateness';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const NativeWebView = Platform.OS !== 'web' ? require('react-native-webview').WebView : null;

/**
 * Halaman Checkout Pembayaran Denda via Midtrans Sandbox (SRS-S4-05).
 * - Hanya 1 tombol aksi utama (anti-double payment & anti-hanging transaction).
 * - Membuka Midtrans Snap di dalam In-App WebView Modal (APK/Native) dan otomatis
 *   menyinkronkan status pembayaran saat selesai/ditutup.
 */
export default function StudentPaymentCheckoutScreen() {
  const { fineId } = useLocalSearchParams<{ fineId: string }>();
  const { currentUser } = useCurrentUser();
  const authUser = getCurrentUser();
  const activeStudentId = authUser?.uid || currentUser.id;

  const [fine, setFine] = useState<FineRecord | null>(null);
  const [activePayment, setActivePayment] = useState<PaymentTransaction | null>(
    null
  );
  const [snapModalUrl, setSnapModalUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!fineId) return;
    const unsubFine = subscribeFineDoc(fineId, (docData) => {
      setFine(docData);
    });
    return () => unsubFine();
  }, [fineId]);

  const paymentIdToWatch = activePayment?.id || fine?.latestPaymentId || '';

  useEffect(() => {
    if (!paymentIdToWatch) return;
    const unsubPay = subscribePaymentDoc(paymentIdToWatch, (payData) => {
      if (payData) {
        setActivePayment(payData);
      }
    });
    return () => unsubPay();
  }, [paymentIdToWatch]);

  // Auto-sync otomatis tiap 5 detik saat transaksi masih `pending`
  // (agar begitu user klik Pay di Simulator VA/QRIS, status langsung berubah jadi LUNAS tanpa perlu tombol refresh)
  useEffect(() => {
    if (!activePayment?.id || activePayment.status !== 'pending') return;

    const interval = setInterval(() => {
      void syncPaymentStatus(activePayment.id);
    }, 5000);

    return () => clearInterval(interval);
  }, [activePayment?.id, activePayment?.status]);

  const openSnapCheckout = async (redirectUrl: string) => {
    if (Platform.OS === 'web' || !NativeWebView) {
      await Linking.openURL(redirectUrl);
      return;
    }
    setSnapModalUrl(redirectUrl);
  };

  const handleCloseSnapModalAndSync = async () => {
    setSnapModalUrl(null);
    if (!activePayment?.id) return;
    setIsSyncing(true);
    try {
      await syncPaymentStatus(activePayment.id);
    } finally {
      setIsSyncing(false);
    }
  };

  /**
   * 1 Tombol Cerdas (Anti-Double & Anti-Hanging):
   * - Jika ada transaksi `pending`, cek dulu statusnya di Midtrans:
   *   1) Sudah settlement -> langsung jadi PAID (cegah bayar 2x).
   *   2) Masih pending aktif -> buka ulang halaman Snap yang sama (tidak bikin duplikat).
   *   3) Hanging / expire / Transaction doesn't exist -> otomatis buat order_id baru.
   */
  const handlePayNow = async () => {
    if (!fine || !activeStudentId) return;
    setErrorMessage(null);
    setIsProcessing(true);

    try {
      if (
        activePayment?.status === 'pending' &&
        activePayment.snapRedirectUrl
      ) {
        const syncRes = await syncPaymentStatus(activePayment.id);
        const tx = (syncRes.transactionStatus || '').toLowerCase();

        if (syncRes.success && (tx === 'settlement' || tx === 'capture')) {
          return;
        }
        if (syncRes.success && tx === 'pending') {
          await openSnapCheckout(activePayment.snapRedirectUrl);
          return;
        }
      }

      const result = await createPaymentTransaction(fine.id, activeStudentId);
      if (!result.success || !result.payment) {
        setErrorMessage(result.message);
        return;
      }

      setActivePayment(result.payment);
      if (result.payment.snapRedirectUrl) {
        await openSnapCheckout(result.payment.snapRedirectUrl);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (!fine) {
    return (
      <Screen>
        <View style={styles.topNav}>
          <Pressable
            onPress={() => router.back()}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Kembali"
          >
            <Icon name="arrow-back" size={20} color={Colors.text} />
          </Pressable>
        </View>
        <EmptyState
          title="Tagihan Tidak Ditemukan"
          message="Data tagihan denda tidak ditemukan atau sedang dimuat dari Cloud Firestore."
          iconName="alert-circle-outline"
        />
      </Screen>
    );
  }

  const isPaid = fine.status === 'PAID' || activePayment?.status === 'success';
  const isWaived = fine.status === 'WAIVED';

  return (
    <Screen>
      <View style={styles.content}>
        <View style={styles.topNav}>
          <Pressable
            onPress={() => router.back()}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Kembali"
          >
            <Icon name="arrow-back" size={20} color={Colors.text} />
          </Pressable>
          <AppText variant="title" weight="bold">
            Pembayaran Denda
          </AppText>
        </View>

        <Card variant="default" padding="lg" style={styles.summaryCard}>
          <View style={styles.rowBetween}>
            <AppText variant="caption" weight="bold" color={Colors.primary}>
              KELAS {fine.classCode}
            </AppText>
            <Badge
              label={
                isPaid
                  ? 'LUNAS'
                  : isWaived
                  ? 'DIBEBASKAN'
                  : fine.status === 'PENDING'
                  ? 'MENUNGGU PEMBAYARAN'
                  : 'BELUM DIBAYAR'
              }
              variant={isPaid || isWaived ? 'open' : 'waiting'}
              showDot
            />
          </View>

          <AppText variant="h2" weight="bold">
            {fine.sessionName}
          </AppText>

          <View style={styles.metaCol}>
            <AppText variant="caption" color={Colors.textSecondary}>
              Keterlambatan: {fine.lateMinutes} menit
            </AppText>
            <AppText variant="caption" color={Colors.textSecondary}>
              Tanggal Tagihan: {formatDateIndonesian(fine.createdAt)} •{' '}
              {formatTime(fine.createdAt)}
            </AppText>
          </View>

          <View style={styles.totalBox}>
            <AppText variant="caption" color={Colors.textMuted}>
              Total Tagihan
            </AppText>
            <AppText
              variant="hero"
              weight="bold"
              color={isPaid || isWaived ? Colors.success : Colors.primary}
            >
              {formatRupiah(fine.amount)}
            </AppText>
          </View>
        </Card>

        {activePayment && (
          <Card variant="default" padding="md" style={styles.txCard}>
            <View style={styles.rowBetween}>
              <AppText variant="caption" weight="bold" color={Colors.textMuted}>
                STATUS TRANSAKSI MIDTRANS
              </AppText>
              <PaymentStatusBadge status={activePayment.status} />
            </View>
            <AppText variant="caption" color={Colors.textSecondary}>
              Order ID: {activePayment.id}
            </AppText>
            {isSyncing && (
              <AppText variant="caption" color={Colors.primary} weight="semibold">
                Memeriksa status pembayaran terbaru dari Midtrans...
              </AppText>
            )}
            {!isSyncing && activePayment.status === 'pending' && (
              <AppText variant="caption" color={Colors.warning}>
                Menunggu konfirmasi pembayaran Midtrans Sandbox. Status akan otomatis diperbarui setelah pembayaran selesai.
              </AppText>
            )}
            {activePayment.status === 'success' && (
              <AppText variant="caption" color={Colors.success} weight="semibold">
                Pembayaran telah diverifikasi oleh server! Tagihan denda Anda berstatus LUNAS.
              </AppText>
            )}
            {activePayment.status === 'failed' && (
              <AppText variant="caption" color={Colors.danger}>
                Pembayaran sebelumnya gagal atau kedaluwarsa. Tekan tombol Bayar untuk membuat transaksi baru.
              </AppText>
            )}
          </Card>
        )}

        {errorMessage && (
          <Card variant="flat" padding="md" style={styles.errorCard}>
            <Icon name="alert-circle" size={18} color={Colors.danger} />
            <AppText
              variant="caption"
              color={Colors.danger}
              style={styles.flexText}
            >
              {errorMessage}
            </AppText>
          </Card>
        )}

        {!isPaid && !isWaived ? (
          <CustomButton
            title={
              activePayment?.status === 'pending'
                ? 'Lanjutkan Pembayaran'
                : 'Bayar via Midtrans Sandbox'
            }
            variant="primary"
            size="lg"
            loading={isProcessing || isSyncing}
            onPress={handlePayNow}
            icon={<Icon name="card-outline" size={18} color={Colors.textWhite} />}
          />
        ) : (
          <CustomButton
            title="Kembali ke Daftar Denda"
            variant="secondary"
            size="md"
            onPress={() => router.replace('/student/fines' as any)}
          />
        )}
      </View>

      {/* In-App Midtrans Snap Checkout WebView Modal (APK / Native) */}
      {NativeWebView && (
        <Modal
          visible={Boolean(snapModalUrl)}
          animationType="slide"
          onRequestClose={handleCloseSnapModalAndSync}
        >
          <View style={styles.webViewModalRoot}>
            <View style={styles.webViewHeader}>
              <AppText variant="title" weight="bold">
                Midtrans Sandbox Checkout
              </AppText>
              <Pressable
                onPress={handleCloseSnapModalAndSync}
                style={styles.closeSnapBtn}
                accessibilityRole="button"
                accessibilityLabel="Selesai dan periksa status pembayaran"
              >
                <AppText variant="caption" weight="bold" color={Colors.primary}>
                  Selesai / Tutup
                </AppText>
              </Pressable>
            </View>
            {snapModalUrl && (
              <NativeWebView
                source={{ uri: snapModalUrl }}
                style={styles.webViewFlex}
                javaScriptEnabled
                domStorageEnabled
                onNavigationStateChange={(navState: { url?: string }) => {
                  const url = (navState?.url || '').toLowerCase();
                  if (
                    url.includes('transaction_status=settlement') ||
                    url.includes('transaction_status=capture') ||
                    url.includes('status_code=200')
                  ) {
                    void handleCloseSnapModalAndSync();
                  }
                }}
              />
            )}
          </View>
        </Modal>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
    gap: Spacing.md,
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  metaCol: {
    gap: 2,
  },
  totalBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 2,
    marginTop: Spacing.xs,
  },
  txCard: {
    gap: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.dangerBorder,
    borderWidth: 1,
  },
  flexText: {
    flex: 1,
  },
  webViewModalRoot: {
    flex: 1,
    backgroundColor: Colors.surface,
    paddingTop: Spacing.xl,
  },
  webViewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  closeSnapBtn: {
    backgroundColor: Colors.primaryBg,
    borderColor: Colors.primaryBorder,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
  },
  webViewFlex: {
    flex: 1,
  },
});
