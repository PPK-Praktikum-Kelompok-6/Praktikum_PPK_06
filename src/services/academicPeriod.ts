import { doc, onSnapshot, setDoc } from 'firebase/firestore';

import {
  AcademicPeriod,
  detectAcademicPeriodFromDate,
  PeriodControlMode,
} from '@/constants/courses';
import { db, isFirebaseConfigured } from '@/services/firebase';

export interface AcademicPeriodSettings {
  mode: PeriodControlMode;
  selectedPeriod: AcademicPeriod;
  updatedBy?: string;
  updatedAt?: string;
}

const SETTINGS_COLLECTION = 'system_settings';
const PERIOD_DOC_ID = 'academic_period';

let localSettings: AcademicPeriodSettings = {
  mode: 'AUTO',
  selectedPeriod: detectAcademicPeriodFromDate(),
  updatedBy: 'Sistem Otomatis',
  updatedAt: new Date().toISOString(),
};

const listeners = new Set<(settings: AcademicPeriodSettings) => void>();

function notifyListeners() {
  listeners.forEach((cb) => cb(localSettings));
}

export function getEffectiveAcademicPeriod(
  settings: AcademicPeriodSettings
): AcademicPeriod {
  if (settings.mode === 'AUTO') {
    return detectAcademicPeriodFromDate();
  }
  return settings.selectedPeriod;
}

export function getCurrentAcademicPeriodSettings(): AcademicPeriodSettings {
  return localSettings;
}

export function subscribeAcademicPeriodSettings(
  onUpdate: (settings: AcademicPeriodSettings) => void
): () => void {
  listeners.add(onUpdate);
  onUpdate(localSettings);

  let unsubFirestore: (() => void) | null = null;
  if (isFirebaseConfigured) {
    try {
      const ref = doc(db, SETTINGS_COLLECTION, PERIOD_DOC_ID);
      unsubFirestore = onSnapshot(
        ref,
        (snap) => {
          if (snap.exists()) {
            const raw = snap.data() as Partial<AcademicPeriodSettings>;
            localSettings = {
              mode: raw.mode === 'MANUAL' ? 'MANUAL' : 'AUTO',
              selectedPeriod:
                raw.selectedPeriod === 'GENAP' ? 'GENAP' : 'GANJIL',
              updatedBy: raw.updatedBy || 'Admin Sistem',
              updatedAt: raw.updatedAt || new Date().toISOString(),
            };
          }
          onUpdate(localSettings);
        },
        (err) => {
          console.warn('Academic period settings sync error:', err);
          onUpdate(localSettings);
        }
      );
    } catch (err) {
      console.warn('Failed to subscribe academic period settings:', err);
    }
  }

  return () => {
    listeners.delete(onUpdate);
    unsubFirestore?.();
  };
}

export async function updateAcademicPeriodSettings(
  next: Pick<AcademicPeriodSettings, 'mode' | 'selectedPeriod'> & {
    updatedBy?: string;
  }
): Promise<AcademicPeriodSettings> {
  const payload: AcademicPeriodSettings = {
    mode: next.mode,
    selectedPeriod: next.selectedPeriod,
    updatedBy: next.updatedBy || 'Administrator Sistem',
    updatedAt: new Date().toISOString(),
  };

  localSettings = payload;
  notifyListeners();

  if (isFirebaseConfigured) {
    await setDoc(doc(db, SETTINGS_COLLECTION, PERIOD_DOC_ID), payload, {
      merge: true,
    });
  }

  return payload;
}
