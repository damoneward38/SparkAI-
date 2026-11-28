import React from 'react';
import { Globe, UserCheck, Shield } from 'lucide-react';
import { AuthUser, Language } from '../types';

interface TopNavProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  lang: Language;
  onToggleLang: () => void;
  onOpenCheckout: () => void;
  currentUser: AuthUser | null;
}

export const TopNav: React.FC<TopNavProps> = ({
  currentTab,
  onTabChange,
  lang,
  onToggleLang,
  onOpenCheckout,
  currentUser,
}) => {
  const isHe = lang === 'he';

  const navItems = [
    { id: '3d', label: isHe ? 'סטודיו 3D' : '3D Studio' },
    { id: 'pipeline', label: isHe ? 'צינור אימון' : 'Pipeline & Train' },
    { id: 'registry', label: isHe ? 'מרשם מודלים' : 'Model Registry' },
    { id: 'playground', label: isHe ? 'לוח הסקה' : 'Inference Panel' },
    { id: 'test_suite', label: isHe ? 'דיאגנוסטיקה' : 'Diagnostics & Test' },
    { id: 'architecture', label: isHe ? 'ארכיטקטורה' : 'Architecture' },
    ...(currentUser?.role === 'admin' ? [{ id: 'admin', label: isHe ? 'ניהול' : 'Admin' }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-neutral-950/95 border-b border-neutral-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          onClick={() => onTabChange('3d')}
          className="text-left cursor-pointer group flex items-baseline gap-2 whitespace-nowrap shrink-0"
        >
          <span className="text-xl font-bold tracking-tight text-white group-hover:text-amber-400 transition-colors whitespace-nowrap">
            SparkAI
          </span>
          <span className="text-sm font-semibold text-amber-500/90 font-mono whitespace-nowrap">
            זַהַר‑איי
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-4 text-sm font-medium text-neutral-300 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentTab === item.id
                  ? 'text-amber-400 underline decoration-amber-400 decoration-2 underline-offset-8 font-semibold'
                  : 'hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Language, Account Portal & Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onToggleLang}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-medium text-neutral-300 hover:text-white bg-neutral-900 border border-neutral-800 hover:border-neutral-700 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Switch Language / החלף שפה"
          >
            <Globe className="w-3.5 h-3.5 text-amber-400" />
            <span>{isHe ? 'EN' : 'עברית'}</span>
          </button>

          <button
            onClick={() => onTabChange('login')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              currentTab === 'login'
                ? 'bg-neutral-800 text-white border-amber-400'
                : 'bg-neutral-900 text-neutral-300 border-neutral-800 hover:text-white'
            }`}
          >
            {currentUser?.role === 'admin' ? (
              <Shield className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <UserCheck className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span className="hidden sm:inline max-w-[130px] truncate">
              {currentUser ? `${currentUser.name} · Portal` : isHe ? 'פורטל והתחברות' : 'Portal'}
            </span>
          </button>

          <button
            onClick={onOpenCheckout}
            className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isHe ? 'התחל ב-$310' : 'Start for $310'}
          </button>
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <div className="lg:hidden border-t border-neutral-900 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-neutral-300">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onTabChange(item.id)}
            className={`whitespace-nowrap shrink-0 cursor-pointer ${
              currentTab === item.id ? 'text-amber-400 font-semibold' : 'hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </header>
  );
};
