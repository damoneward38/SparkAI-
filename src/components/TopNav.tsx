import React from 'react';
import { Globe, UserCheck, ShieldCheck } from 'lucide-react';
import { Language } from '../types';

interface TopNavProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  lang: Language;
  onToggleLang: () => void;
  onOpenCheckout: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  currentTab,
  onTabChange,
  lang,
  onToggleLang,
  onOpenCheckout,
}) => {
  const isHe = lang === 'he';

  return (
    <header className="sticky top-0 z-40 w-full bg-neutral-950/90 backdrop-blur-md border-b border-neutral-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark (Single text element wordmark) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onTabChange('3d')}
            className="text-left cursor-pointer group flex items-baseline gap-2"
          >
            <span className="text-xl font-bold tracking-tight text-white group-hover:text-amber-400 transition-colors whitespace-nowrap">
              SparkAI
            </span>
            <span className="text-sm font-semibold text-amber-500/90 font-mono whitespace-nowrap">
              זַהַר‑איי
            </span>
          </button>
        </div>

        {/* Zone 2: Navigation Links (Clean single-line text links) */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-neutral-300">
          <button
            onClick={() => onTabChange('3d')}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              currentTab === '3d'
                ? 'text-amber-400 underline decoration-amber-400 decoration-2 underline-offset-8 font-semibold'
                : 'hover:text-white'
            }`}
          >
            {isHe ? 'סטודיו 3D' : '3D Studio'}
          </button>
          <button
            onClick={() => onTabChange('pipeline')}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              currentTab === 'pipeline'
                ? 'text-amber-400 underline decoration-amber-400 decoration-2 underline-offset-8 font-semibold'
                : 'hover:text-white'
            }`}
          >
            {isHe ? 'צינור אימון' : 'Pipeline & Train'}
          </button>
          <button
            onClick={() => onTabChange('registry')}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              currentTab === 'registry'
                ? 'text-amber-400 underline decoration-amber-400 decoration-2 underline-offset-8 font-semibold'
                : 'hover:text-white'
            }`}
          >
            {isHe ? 'מרשם מודלים' : 'Model Registry'}
          </button>
          <button
            onClick={() => onTabChange('playground')}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              currentTab === 'playground'
                ? 'text-amber-400 underline decoration-amber-400 decoration-2 underline-offset-8 font-semibold'
                : 'hover:text-white'
            }`}
          >
            {isHe ? 'הסקה חיה' : 'Inference Panel'}
          </button>
          <button
            onClick={() => onTabChange('test_suite')}
            className={`transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              currentTab === 'test_suite'
                ? 'text-amber-400 underline decoration-amber-400 decoration-2 underline-offset-8 font-semibold'
                : 'hover:text-white'
            }`}
          >
            <span>{isHe ? 'מבדק מערכת' : 'Diagnostics & Test'}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          </button>
          <button
            onClick={() => onTabChange('architecture')}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              currentTab === 'architecture'
                ? 'text-amber-400 underline decoration-amber-400 decoration-2 underline-offset-8 font-semibold'
                : 'hover:text-white'
            }`}
          >
            {isHe ? 'ארכיטקטורה' : 'Architecture'}
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action + Auth & Language Selectors */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Language Toggle */}
          <button
            onClick={onToggleLang}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-medium text-neutral-300 hover:text-white bg-neutral-900 border border-neutral-800 hover:border-neutral-700 rounded-md transition-colors cursor-pointer"
            title="Switch Language / החלף שפה"
          >
            <Globe className="w-3.5 h-3.5 text-amber-400" />
            <span>{isHe ? 'EN' : 'עברית'}</span>
          </button>

          {/* Account / Login Portal Button */}
          <button
            onClick={() => onTabChange('login')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
              currentTab === 'login'
                ? 'bg-neutral-800 text-white border-amber-400'
                : 'bg-neutral-900 text-neutral-300 border-neutral-800 hover:text-white'
            }`}
            title="Account & API Keys"
          >
            <UserCheck className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Portal</span>
          </button>

          {/* Primary CTA (Navigates to Full Checkout Page) */}
          <button
            onClick={onOpenCheckout}
            className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-sm transition-colors whitespace-nowrap cursor-pointer"
          >
            {isHe ? 'רכישת רישיון $310' : 'Start for $310'}
          </button>
        </div>
      </div>
    </header>
  );
};
