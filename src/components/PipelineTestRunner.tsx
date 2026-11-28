import React, { useState } from 'react';
import { ChevronDown, ChevronRight, GitBranch, Play, RefreshCw } from 'lucide-react';
import type { DiagnosticTestItem } from '../types';

interface PipelineTestRunnerProps {
  tests: DiagnosticTestItem[];
  runningTestId: string | null;
  onRunTest: (testId: string) => void;
}

export const PipelineTestRunner: React.FC<PipelineTestRunnerProps> = ({
  tests,
  runningTestId,
  onRunTest,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-mono uppercase text-neutral-400 flex items-center gap-1.5">
        <GitBranch className="w-3.5 h-3.5 text-amber-400" />
        <span>PIPELINES Integration &amp; Training Verification ({tests.length})</span>
      </h3>

      <div className="space-y-2">
        {tests.map((t) => {
          const isOpen = Boolean(expanded[t.id]);
          const isRunning = runningTestId === t.id;
          return (
            <div key={t.id} className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded ${
                        t.status === 'PASS'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : t.status === 'FAIL'
                          ? 'bg-rose-500/20 text-rose-300'
                          : t.status === 'NOT_CONFIGURED'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      {t.status}
                    </span>
                    <span className="text-sm font-bold text-white font-mono">{t.name}</span>
                    <code className="text-[11px] text-amber-400 bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800">
                      {t.endpoint}
                    </code>
                  </div>
                  <p className="text-xs font-mono text-neutral-400">{t.details}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono text-neutral-500 tabular-nums">{t.durationMs}ms</span>
                  <button
                    type="button"
                    onClick={() => onRunTest(t.id)}
                    disabled={runningTestId !== null}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono text-neutral-200 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 rounded cursor-pointer disabled:opacity-40"
                  >
                    {isRunning ? <RefreshCw className="w-3 h-3 animate-spin text-amber-400" /> : <Play className="w-3 h-3 text-amber-400" />}
                    <span>Run Test</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpanded((p) => ({ ...p, [t.id]: !p[t.id] }))}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-neutral-400 hover:text-white cursor-pointer"
                  >
                    {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    <span>Logs</span>
                  </button>
                </div>
              </div>

              {isOpen && t.logs.length > 0 && (
                <div className="p-2.5 bg-neutral-950 border border-neutral-800 rounded-lg text-[11px] font-mono text-neutral-300 space-y-0.5">
                  {t.logs.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
