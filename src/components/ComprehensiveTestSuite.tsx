import React, { useEffect, useState } from 'react';
import { AuthUser, Language } from '../types';
import { ShieldCheck } from 'lucide-react';
import { DiagnosticsDashboard } from './DiagnosticsDashboard';

interface ComprehensiveTestSuiteProps {
  lang: Language;
  currentUser: AuthUser | null;
  onNavigateLogin: () => void;
  initialCategory?: 'ALL' | 'SYSTEM' | 'PIPELINES' | 'SECURITY';
}

export const ComprehensiveTestSuite: React.FC<ComprehensiveTestSuiteProps> = ({
  lang,
  currentUser,
  onNavigateLogin,
  initialCategory = 'ALL',
}) => {
  const [publicReady, setPublicReady] = useState<{ status: string; database: string; uptimeSeconds: number } | null>(
    null
  );

  useEffect(() => {
    if (!currentUser) {
      fetch('/api/health/ready')
        .then((r) => r.json())
        .then((d) => setPublicReady(d))
        .catch(() => {});
    }
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="space-y-6">
        <div className="p-6 bg-neutral-900 border border-neutral-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Public Readiness Probe Active</span>
            </div>
            <h2 className="text-lg font-bold text-white font-mono">
              Sign in to execute the full 28-check Diagnostics, Pipeline &amp; Security suite
            </h2>
            {publicReady && (
              <p className="text-xs font-mono text-neutral-400">
                GET /api/health/ready → status={publicReady.status} · SQLite={publicReady.database} · uptime=
                {publicReady.uptimeSeconds}s
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onNavigateLogin}
            className="px-4 py-2 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer shrink-0"
          >
            Sign In to Portal
          </button>
        </div>
      </div>
    );
  }

  return <DiagnosticsDashboard lang={lang} initialCategory={initialCategory} />;
};
