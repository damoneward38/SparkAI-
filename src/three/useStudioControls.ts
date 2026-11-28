import { useEffect, useState } from 'react';
import type { StudioPreferences } from '../types';
import { loadStudioPreferences, saveStudioPreferences, type StudioTheme } from './StudioSettings';

export function useStudioControls() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [prefs, setPrefs] = useState<StudioPreferences>(() =>
    loadStudioPreferences(
      typeof window !== 'undefined' &&
        Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    )
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    saveStudioPreferences(prefs);
  }, [prefs]);

  return {
    theme: prefs.theme,
    wireframe: prefs.wireframe,
    autoRotate: prefs.autoRotate,
    controlsOpen: prefs.controlsOpen,
    prefersReducedMotion,
    setTheme: (theme: StudioTheme) => setPrefs((p) => ({ ...p, theme })),
    toggleWireframe: () => setPrefs((p) => ({ ...p, wireframe: !p.wireframe })),
    toggleAutoRotate: () => setPrefs((p) => ({ ...p, autoRotate: !p.autoRotate })),
    toggleControlsOpen: () => setPrefs((p) => ({ ...p, controlsOpen: !p.controlsOpen })),
  };
}
