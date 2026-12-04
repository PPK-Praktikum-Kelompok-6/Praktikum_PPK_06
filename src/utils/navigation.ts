import { Href, router } from 'expo-router';

/**
 * Kembali ke layar sebelumnya jika navigation stack tersedia.
 * Jika stack kosong (misal setelah reload web atau deep-link), alihkan ke `fallbackHref`
 * agar tidak memunculkan error `'GO_BACK' was not handled by any navigator`.
 */
export function safeBack(fallbackHref: Href): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallbackHref);
  }
}
