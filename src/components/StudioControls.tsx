import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { STUDIO_PALETTES, type StudioTheme } from '../three/StudioSettings';
import type { Language } from '../types';

interface StudioControlsProps {
  lang: Language;
  theme: StudioTheme;
  wireframe: boolean;
  autoRotate: boolean;
  controlsOpen: boolean;
  onSelectTheme: (theme: StudioTheme) => void;
  onToggleWireframe: () => void;
  onToggleAutoRotate: () => void;
  onToggleControlsOpen: () => void;
}

export const StudioControls: React.FC<StudioControlsProps> = ({
  lang,
  theme,
  wireframe,
  autoRotate,
  controlsOpen,
  onSelectTheme,
  onToggleWireframe,
  onToggleAutoRotate,
  onToggleControlsOpen,
}) => {
  const isHe = lang === 'he';

  return (
    <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-3xl">
      <div className="flex justify-center -mb-px">
        <button
          type="button"
          onClick={onToggleControlsOpen}
          aria-expanded={controlsOpen}
          className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-neutral-300 bg-neutral-900/90 hover:bg-neutral-800 border-t border-x border-neutral-700 rounded-t-lg transition-colors cursor-pointer"
        >
          {controlsOpen ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>{isHe ? 'הסתר בקרת תלת-ממד' : 'Hide 3D Controls'}</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>{isHe ? 'הצג בקרת תלת-ממד' : 'Show 3D Controls'}</span>
            </>
          )}
        </button>
      </div>

      {controlsOpen && (
        <div className="p-3 bg-neutral-900/95 border border-neutral-700 rounded-xl shadow-2xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-neutral-400 font-mono">{isHe ? 'ערכת גוונים:' : 'Finish:'}</span>
            {(['amber', 'cyan', 'solar'] as const).map((key) => {
              const pal = STUDIO_PALETTES[key];
              const active = theme === key;
              const activeCls =
                key === 'amber'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : key === 'cyan'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectTheme(key)}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer ${
                    active ? activeCls : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {isHe ? pal.labelHe : pal.labelEn}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleWireframe}
              className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                wireframe
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:border-neutral-600'
              }`}
            >
              {wireframe ? (isHe ? 'מצב מלא' : 'PBR Surface') : isHe ? 'רשת Wireframe' : 'Wireframe'}
            </button>

            <button
              type="button"
              onClick={onToggleAutoRotate}
              className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                autoRotate
                  ? 'bg-neutral-800 text-neutral-200 border-neutral-700'
                  : 'bg-neutral-800/40 text-neutral-500 border-neutral-800'
              }`}
            >
              {autoRotate ? (isHe ? 'סיבוב פעיל' : 'Rotating') : isHe ? 'מושהה' : 'Paused'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
