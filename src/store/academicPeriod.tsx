import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import {
  AcademicPeriod,
  AcademicSemesterNumber,
  detectAcademicPeriodFromDate,
  getSemestersForPeriod,
  PERIOD_INFO,
  PeriodControlMode,
} from '@/constants/courses';
import { Colors, GradientMeshes, GradientMeshName } from '@/constants/theme';
import {
  AcademicPeriodSettings,
  getCurrentAcademicPeriodSettings,
  getEffectiveAcademicPeriod,
  subscribeAcademicPeriodSettings,
  updateAcademicPeriodSettings,
} from '@/services/academicPeriod';

export interface AcademicInterfaceTheme {
  period: AcademicPeriod;
  title: string;
  shortTitle: string;
  monthsLabel: string;
  accentColor: string;
  accentDark: string;
  accentBg: string;
  accentBorder: string;
  heroGradient: string;
  meshName: GradientMeshName;
  meshSource: typeof GradientMeshes.indigo | typeof GradientMeshes.emerald;
  iconName: 'sunny-outline' | 'leaf-outline';
}

const PERIOD_THEMES: Record<AcademicPeriod, AcademicInterfaceTheme> = {
  GANJIL: {
    period: 'GANJIL',
    title: PERIOD_INFO.GANJIL.title,
    shortTitle: PERIOD_INFO.GANJIL.shortTitle,
    monthsLabel: PERIOD_INFO.GANJIL.monthsLabel,
    accentColor: Colors.primary,
    accentDark: Colors.primaryDark,
    accentBg: Colors.primaryBg,
    accentBorder: Colors.primaryBorder,
    heroGradient: Colors.heroGradient,
    meshName: 'indigo',
    meshSource: GradientMeshes.indigo,
    iconName: 'sunny-outline',
  },
  GENAP: {
    period: 'GENAP',
    title: PERIOD_INFO.GENAP.title,
    shortTitle: PERIOD_INFO.GENAP.shortTitle,
    monthsLabel: PERIOD_INFO.GENAP.monthsLabel,
    accentColor: Colors.genapPrimary,
    accentDark: Colors.genapDark,
    accentBg: Colors.genapBg,
    accentBorder: Colors.genapBorder,
    heroGradient: Colors.genapHeroGradient,
    meshName: 'emerald',
    meshSource: GradientMeshes.emerald,
    iconName: 'leaf-outline',
  },
};

export interface AcademicPeriodContextValue {
  settings: AcademicPeriodSettings;
  effectivePeriod: AcademicPeriod;
  periodTheme: AcademicInterfaceTheme;
  semesters: AcademicSemesterNumber[];
  updatePeriodSettings: (params: {
    mode: PeriodControlMode;
    selectedPeriod: AcademicPeriod;
    updatedBy?: string;
  }) => Promise<AcademicPeriodSettings>;
}

const AcademicPeriodContext = createContext<AcademicPeriodContextValue | null>(
  null
);

export function AcademicPeriodProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState<AcademicPeriodSettings>(() =>
    getCurrentAcademicPeriodSettings()
  );

  useEffect(() => {
    const unsub = subscribeAcademicPeriodSettings((next) => {
      setSettings(next);
    });
    return () => unsub();
  }, []);

  const effectivePeriod = useMemo(
    () => getEffectiveAcademicPeriod(settings),
    [settings]
  );

  const value = useMemo<AcademicPeriodContextValue>(
    () => ({
      settings,
      effectivePeriod,
      periodTheme: PERIOD_THEMES[effectivePeriod],
      semesters: getSemestersForPeriod(effectivePeriod),
      updatePeriodSettings: updateAcademicPeriodSettings,
    }),
    [settings, effectivePeriod]
  );

  return React.createElement(
    AcademicPeriodContext.Provider,
    { value },
    children
  );
}

export function useAcademicPeriod(): AcademicPeriodContextValue {
  const ctx = useContext(AcademicPeriodContext);
  if (ctx) return ctx;

  const fallbackPeriod = detectAcademicPeriodFromDate();
  return {
    settings: {
      mode: 'AUTO',
      selectedPeriod: fallbackPeriod,
    },
    effectivePeriod: fallbackPeriod,
    periodTheme: PERIOD_THEMES[fallbackPeriod],
    semesters: getSemestersForPeriod(fallbackPeriod),
    updatePeriodSettings: updateAcademicPeriodSettings,
  };
}
