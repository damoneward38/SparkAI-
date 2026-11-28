import type { StudioPreferences } from '../types';

export type StudioTheme = StudioPreferences['theme'];

export interface StudioPalette {
  id: StudioTheme;
  labelEn: string;
  labelHe: string;
  knotColorHex: number;
  knotEmissiveHex: number;
  sparkColorHex: number;
  ringColorHex: number;
}

export const STUDIO_PALETTES: Record<StudioTheme, StudioPalette> = {
  amber: {
    id: 'amber',
    labelEn: 'Spark Amber',
    labelHe: 'זהב זַהַר',
    knotColorHex: 0xd97706,
    knotEmissiveHex: 0x78350f,
    sparkColorHex: 0xfbbf24,
    ringColorHex: 0xfbbf24,
  },
  cyan: {
    id: 'cyan',
    labelEn: 'Electric Cyan',
    labelHe: 'ציאן קוואנטי',
    knotColorHex: 0x0284c7,
    knotEmissiveHex: 0x0c4a6e,
    sparkColorHex: 0x38bdf8,
    ringColorHex: 0x38bdf8,
  },
  solar: {
    id: 'solar',
    labelEn: 'Solar Plasma',
    labelHe: 'להבת פלזמה',
    knotColorHex: 0xe11d48,
    knotEmissiveHex: 0x881337,
    sparkColorHex: 0xfb7185,
    ringColorHex: 0xfb7185,
  },
};

export const STUDIO_PREFS_STORAGE_KEY = 'sparkai.studio.prefs.v1';

export const DEFAULT_STUDIO_PREFERENCES: StudioPreferences = {
  theme: 'amber',
  wireframe: false,
  autoRotate: true,
  controlsOpen: true,
};

export function loadStudioPreferences(prefersReducedMotion = false): StudioPreferences {
  try {
    const raw = window.localStorage.getItem(STUDIO_PREFS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_STUDIO_PREFERENCES,
        autoRotate: prefersReducedMotion ? false : DEFAULT_STUDIO_PREFERENCES.autoRotate,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StudioPreferences>;
    return {
      theme: parsed.theme && parsed.theme in STUDIO_PALETTES ? parsed.theme : 'amber',
      wireframe: typeof parsed.wireframe === 'boolean' ? parsed.wireframe : false,
      autoRotate:
        typeof parsed.autoRotate === 'boolean'
          ? parsed.autoRotate
          : !prefersReducedMotion,
      controlsOpen: typeof parsed.controlsOpen === 'boolean' ? parsed.controlsOpen : true,
    };
  } catch {
    return {
      ...DEFAULT_STUDIO_PREFERENCES,
      autoRotate: prefersReducedMotion ? false : DEFAULT_STUDIO_PREFERENCES.autoRotate,
    };
  }
}

export function saveStudioPreferences(prefs: StudioPreferences): void {
  try {
    window.localStorage.setItem(STUDIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota or sandbox restriction
  }
}
